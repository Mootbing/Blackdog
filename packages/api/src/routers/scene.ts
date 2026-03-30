import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { Prisma } from "@blackdog/db";
import type { PrismaClient } from "@blackdog/db";
import { router, publicProcedure, protectedProcedure } from "../trpc";
import {
  loadSceneSchema,
  saveSceneSchema,
  autosaveSceneSchema,
  versionHistorySchema,
  rollbackSchema,
  loadVersionSchema,
} from "@blackdog/validators";
import { assertEditToken } from "../lib/editAccess";

// ---------------------------------------------------------------------------
// Helpers — shared save/autosave logic
// ---------------------------------------------------------------------------

const MAX_RETRIES = 5;

async function performSave(
  db: PrismaClient,
  projectId: string,
  label: string | undefined,
  state: unknown,
) {
  for (let attempt = 0; attempt < MAX_RETRIES; attempt++) {
    try {
      const scene = await db.$transaction(async (tx) => {
        const latest = await tx.scene.findFirst({
          where: { projectId },
          orderBy: { version: "desc" },
          select: { version: true },
        });

        const nextVersion = (latest?.version ?? 0) + 1;

        await tx.scene.updateMany({
          where: { projectId, isActive: true },
          data: { isActive: false },
        });

        return tx.scene.create({
          data: {
            projectId,
            version: nextVersion,
            label: label ?? "manual",
            state: state as Prisma.InputJsonValue,
            isActive: true,
          },
        });
      }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });

      return scene;
    } catch (e) {
      const isRetryable =
        e instanceof Prisma.PrismaClientKnownRequestError &&
        (e.code === "P2002" || e.code === "P2034");
      if (!isRetryable || attempt === MAX_RETRIES - 1) throw e;
      await new Promise((r) => setTimeout(r, 50 * (attempt + 1)));
    }
  }

  throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Failed to save scene after retries" });
}

async function performAutosave(
  db: PrismaClient,
  projectId: string,
  state: unknown,
) {
  for (let attempt = 0; attempt < MAX_RETRIES; attempt++) {
    try {
      const scene = await db.$transaction(async (tx) => {
        const latest = await tx.scene.findFirst({
          where: { projectId },
          orderBy: { version: "desc" },
          select: { version: true },
        });

        const nextVersion = (latest?.version ?? 0) + 1;

        await tx.scene.updateMany({
          where: { projectId, isActive: true },
          data: { isActive: false },
        });

        const created = await tx.scene.create({
          data: {
            projectId,
            version: nextVersion,
            label: "autosave",
            state: state as Prisma.InputJsonValue,
            isActive: true,
          },
        });

        // Prune old autosave versions, keeping the last 50
        const autosaves = await tx.scene.findMany({
          where: { projectId, label: "autosave" },
          orderBy: { version: "desc" },
          select: { id: true },
        });

        if (autosaves.length > 50) {
          const toDelete = autosaves.slice(50).map((s) => s.id);
          await tx.scene.deleteMany({
            where: { id: { in: toDelete } },
          });
        }

        return created;
      }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });

      return scene;
    } catch (e) {
      const isRetryable =
        e instanceof Prisma.PrismaClientKnownRequestError &&
        (e.code === "P2002" || e.code === "P2034");
      if (!isRetryable || attempt === MAX_RETRIES - 1) throw e;
      await new Promise((r) => setTimeout(r, 50 * (attempt + 1)));
    }
  }

  throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Failed to autosave scene after retries" });
}

// ---------------------------------------------------------------------------
// Router
// ---------------------------------------------------------------------------

export const sceneRouter = router({
  /**
   * Load the active scene for a project.
   */
  load: protectedProcedure
    .input(loadSceneSchema)
    .query(async ({ ctx, input }) => {
      const project = await ctx.db.project.findUnique({
        where: { id: input.projectId },
        select: { userId: true },
      });

      if (!project) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Project not found" });
      }
      if (project.userId !== ctx.session.user.id) {
        throw new TRPCError({ code: "FORBIDDEN", message: "Access denied" });
      }

      const scene = await ctx.db.scene.findFirst({
        where: { projectId: input.projectId, isActive: true },
        orderBy: { version: "desc" },
      });

      if (!scene) {
        throw new TRPCError({ code: "NOT_FOUND", message: "No active scene found" });
      }

      return scene;
    }),

  /**
   * Save a scene (owner only).
   */
  save: protectedProcedure
    .input(saveSceneSchema)
    .mutation(async ({ ctx, input }) => {
      const project = await ctx.db.project.findUnique({
        where: { id: input.projectId },
        select: { userId: true },
      });

      if (!project) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Project not found" });
      }
      if (project.userId !== ctx.session.user.id) {
        throw new TRPCError({ code: "FORBIDDEN", message: "Access denied" });
      }

      return performSave(ctx.db, input.projectId, input.label, input.state);
    }),

  /**
   * Autosave a scene (owner only).
   */
  autosave: protectedProcedure
    .input(autosaveSceneSchema)
    .mutation(async ({ ctx, input }) => {
      const project = await ctx.db.project.findUnique({
        where: { id: input.projectId },
        select: { userId: true },
      });

      if (!project) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Project not found" });
      }
      if (project.userId !== ctx.session.user.id) {
        throw new TRPCError({ code: "FORBIDDEN", message: "Access denied" });
      }

      return performAutosave(ctx.db, input.projectId, input.state);
    }),

  /**
   * Get version history for a project (paginated).
   */
  versionHistory: protectedProcedure
    .input(versionHistorySchema)
    .query(async ({ ctx, input }) => {
      const project = await ctx.db.project.findUnique({
        where: { id: input.projectId },
        select: { userId: true },
      });

      if (!project) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Project not found" });
      }
      if (project.userId !== ctx.session.user.id) {
        throw new TRPCError({ code: "FORBIDDEN", message: "Access denied" });
      }

      const { cursor, limit } = input;

      const scenes = await ctx.db.scene.findMany({
        where: { projectId: input.projectId },
        take: limit + 1,
        ...(cursor && { cursor: { id: cursor }, skip: 1 }),
        orderBy: { version: "desc" },
        select: {
          id: true,
          version: true,
          label: true,
          isActive: true,
          createdAt: true,
        },
      });

      let nextCursor: string | undefined;
      if (scenes.length > limit) {
        const next = scenes.pop();
        nextCursor = next?.id;
      }

      return { items: scenes, nextCursor };
    }),

  /**
   * Load a specific version's full state (for preview).
   */
  loadVersion: protectedProcedure
    .input(loadVersionSchema)
    .query(async ({ ctx, input }) => {
      const project = await ctx.db.project.findUnique({
        where: { id: input.projectId },
        select: { userId: true },
      });

      if (!project) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Project not found" });
      }
      if (project.userId !== ctx.session.user.id) {
        throw new TRPCError({ code: "FORBIDDEN", message: "Access denied" });
      }

      const scene = await ctx.db.scene.findUnique({
        where: {
          projectId_version: {
            projectId: input.projectId,
            version: input.version,
          },
        },
      });

      if (!scene) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: `Version ${input.version} not found`,
        });
      }

      return scene;
    }),

  /**
   * Rollback to a specific version.
   */
  rollback: protectedProcedure
    .input(rollbackSchema)
    .mutation(async ({ ctx, input }) => {
      const project = await ctx.db.project.findUnique({
        where: { id: input.projectId },
        select: { userId: true },
      });

      if (!project) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Project not found" });
      }
      if (project.userId !== ctx.session.user.id) {
        throw new TRPCError({ code: "FORBIDDEN", message: "Access denied" });
      }

      const targetScene = await ctx.db.scene.findUnique({
        where: {
          projectId_version: {
            projectId: input.projectId,
            version: input.version,
          },
        },
      });

      if (!targetScene) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: `Version ${input.version} not found`,
        });
      }

      for (let attempt = 0; attempt < MAX_RETRIES; attempt++) {
        try {
          const scene = await ctx.db.$transaction(async (tx) => {
            const latest = await tx.scene.findFirst({
              where: { projectId: input.projectId },
              orderBy: { version: "desc" },
              select: { version: true },
            });

            const nextVersion = (latest?.version ?? 0) + 1;

            await tx.scene.updateMany({
              where: { projectId: input.projectId, isActive: true },
              data: { isActive: false },
            });

            return tx.scene.create({
              data: {
                projectId: input.projectId,
                version: nextVersion,
                label: `rollback-from-v${input.version}`,
                state: targetScene.state ?? Prisma.JsonNull,
                isActive: true,
              },
            });
          }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });

          return scene;
        } catch (e) {
          const isRetryable =
            e instanceof Prisma.PrismaClientKnownRequestError &&
            (e.code === "P2002" || e.code === "P2034");
          if (!isRetryable || attempt === MAX_RETRIES - 1) throw e;
          await new Promise((r) => setTimeout(r, 50 * (attempt + 1)));
        }
      }

      throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Failed to rollback scene after retries" });
    }),

  // -------------------------------------------------------------------------
  // Edit-token procedures (public — no auth, verified by edit token)
  // -------------------------------------------------------------------------

  /**
   * Load the active scene using an edit token.
   */
  loadByEditToken: publicProcedure
    .input(z.object({ projectId: z.string(), editToken: z.string() }))
    .query(async ({ ctx, input }) => {
      await assertEditToken(ctx.db, input.projectId, input.editToken);

      const scene = await ctx.db.scene.findFirst({
        where: { projectId: input.projectId, isActive: true },
        orderBy: { version: "desc" },
      });

      if (!scene) {
        throw new TRPCError({ code: "NOT_FOUND", message: "No active scene found" });
      }

      return scene;
    }),

  /**
   * Save a scene using an edit token.
   */
  saveByEditToken: publicProcedure
    .input(saveSceneSchema.extend({ editToken: z.string() }))
    .mutation(async ({ ctx, input }) => {
      await assertEditToken(ctx.db, input.projectId, input.editToken);
      return performSave(ctx.db, input.projectId, input.label, input.state);
    }),

  /**
   * Autosave a scene using an edit token.
   */
  autosaveByEditToken: publicProcedure
    .input(autosaveSceneSchema.extend({ editToken: z.string() }))
    .mutation(async ({ ctx, input }) => {
      await assertEditToken(ctx.db, input.projectId, input.editToken);
      return performAutosave(ctx.db, input.projectId, input.state);
    }),
});
