import { TRPCError } from "@trpc/server";
import { Prisma } from "@blackdog/db";
import { router, protectedProcedure } from "../trpc";
import {
  loadSceneSchema,
  saveSceneSchema,
  autosaveSceneSchema,
  versionHistorySchema,
  rollbackSchema,
} from "@blackdog/validators";

export const sceneRouter = router({
  /**
   * Load the active scene for a project.
   * Returns the latest active scene version.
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
   * Save a scene. Increments the version and creates a new row.
   * Uses an interactive transaction with retry to avoid unique constraint
   * violations on (projectId, version) from concurrent requests.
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

      const MAX_RETRIES = 5;
      for (let attempt = 0; attempt < MAX_RETRIES; attempt++) {
        try {
          const scene = await ctx.db.$transaction(async (tx) => {
            // Get the latest version number inside the transaction
            const latest = await tx.scene.findFirst({
              where: { projectId: input.projectId },
              orderBy: { version: "desc" },
              select: { version: true },
            });

            const nextVersion = (latest?.version ?? 0) + 1;

            // Mark all existing scenes as inactive
            await tx.scene.updateMany({
              where: { projectId: input.projectId, isActive: true },
              data: { isActive: false },
            });

            // Create the new scene version
            return tx.scene.create({
              data: {
                projectId: input.projectId,
                version: nextVersion,
                label: input.label ?? "manual",
                state: input.state,
                isActive: true,
              },
            });
          }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });

          return scene;
        } catch (e) {
          // Retry on unique constraint violations or serialization failures
          const isRetryable =
            e instanceof Prisma.PrismaClientKnownRequestError &&
            (e.code === "P2002" || e.code === "P2034");
          if (!isRetryable || attempt === MAX_RETRIES - 1) {
            throw e;
          }
          // Brief backoff before retrying
          await new Promise((r) => setTimeout(r, 50 * (attempt + 1)));
        }
      }

      // Should not reach here, but satisfy TS
      throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Failed to save scene after retries" });
    }),

  /**
   * Autosave a scene. Creates a new version with "autosave" label, and prunes
   * to keep only the last 50 autosave versions.
   * Uses a serializable transaction with retry to avoid unique constraint
   * violations on (projectId, version) from concurrent requests.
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

      const MAX_RETRIES = 5;
      for (let attempt = 0; attempt < MAX_RETRIES; attempt++) {
        try {
          const scene = await ctx.db.$transaction(async (tx) => {
            // Get the latest version number inside the transaction
            const latest = await tx.scene.findFirst({
              where: { projectId: input.projectId },
              orderBy: { version: "desc" },
              select: { version: true },
            });

            const nextVersion = (latest?.version ?? 0) + 1;

            // Mark all existing active scenes as inactive
            await tx.scene.updateMany({
              where: { projectId: input.projectId, isActive: true },
              data: { isActive: false },
            });

            // Create new autosave version
            const created = await tx.scene.create({
              data: {
                projectId: input.projectId,
                version: nextVersion,
                label: "autosave",
                state: input.state,
                isActive: true,
              },
            });

            // Prune old autosave versions, keeping the last 50
            const autosaves = await tx.scene.findMany({
              where: { projectId: input.projectId, label: "autosave" },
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
          // Retry on unique constraint violations or serialization failures
          const isRetryable =
            e instanceof Prisma.PrismaClientKnownRequestError &&
            (e.code === "P2002" || e.code === "P2034");
          if (!isRetryable || attempt === MAX_RETRIES - 1) {
            throw e;
          }
          // Brief backoff before retrying
          await new Promise((r) => setTimeout(r, 50 * (attempt + 1)));
        }
      }

      // Should not reach here, but satisfy TS
      throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Failed to autosave scene after retries" });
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
   * Rollback to a specific version. Creates a new version with
   * the target version's state.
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

      // Find the target version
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

      const MAX_RETRIES = 5;
      for (let attempt = 0; attempt < MAX_RETRIES; attempt++) {
        try {
          const scene = await ctx.db.$transaction(async (tx) => {
            // Get latest version number inside the transaction
            const latest = await tx.scene.findFirst({
              where: { projectId: input.projectId },
              orderBy: { version: "desc" },
              select: { version: true },
            });

            const nextVersion = (latest?.version ?? 0) + 1;

            // Mark all active scenes as inactive
            await tx.scene.updateMany({
              where: { projectId: input.projectId, isActive: true },
              data: { isActive: false },
            });

            // Create a new version from the target state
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
          if (!isRetryable || attempt === MAX_RETRIES - 1) {
            throw e;
          }
          await new Promise((r) => setTimeout(r, 50 * (attempt + 1)));
        }
      }

      throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Failed to rollback scene after retries" });
    }),
});
