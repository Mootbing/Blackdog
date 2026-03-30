import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { Prisma } from "@blackdog/db";
import { router, publicProcedure, protectedProcedure } from "../trpc";
import {
  createProjectSchema,
  updateProjectSchema,
  paginationSchema,
  idSchema,
} from "@blackdog/validators";
import { assertEditToken } from "../lib/editAccess";

export const projectRouter = router({
  /**
   * List the current user's projects (paginated, cursor-based).
   */
  list: protectedProcedure
    .input(paginationSchema)
    .query(async ({ ctx, input }) => {
      const { cursor, limit } = input;

      const projects = await ctx.db.project.findMany({
        where: { userId: ctx.session.user.id },
        take: limit + 1,
        ...(cursor && { cursor: { id: cursor }, skip: 1 }),
        orderBy: { updatedAt: "desc" },
        select: {
          id: true,
          name: true,
          description: true,
          thumbnail: true,
          isPublic: true,
          budget: true,
          currency: true,
          createdAt: true,
          updatedAt: true,
        },
      });

      let nextCursor: string | undefined;
      if (projects.length > limit) {
        const next = projects.pop();
        nextCursor = next?.id;
      }

      return { items: projects, nextCursor };
    }),

  /**
   * Get a project by ID. Only the owner can view non-public projects.
   */
  getById: protectedProcedure
    .input(idSchema)
    .query(async ({ ctx, input }) => {
      const project = await ctx.db.project.findUnique({
        where: { id: input.id },
        include: {
          scenes: {
            where: { isActive: true },
            orderBy: { version: "desc" },
            take: 1,
          },
        },
      });

      if (!project) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Project not found" });
      }

      if (project.userId !== ctx.session.user.id && !project.isPublic) {
        throw new TRPCError({ code: "FORBIDDEN", message: "Access denied" });
      }

      return project;
    }),

  /**
   * Create a new project.
   */
  create: protectedProcedure
    .input(createProjectSchema)
    .mutation(async ({ ctx, input }) => {
      const project = await ctx.db.project.create({
        data: {
          userId: ctx.session.user.id,
          name: input.name,
          description: input.description,
          address: input.address,
          latitude: input.latitude,
          longitude: input.longitude,
          budget: input.budget,
          currency: input.currency,
        },
      });

      // Create an initial empty scene
      await ctx.db.scene.create({
        data: {
          projectId: project.id,
          version: 1,
          label: "initial",
          state: {
            rooms: [],
            doorways: [],
            objects: [],
            measurements: [],
            windows: [],
            northBearing: 0,
          },
          isActive: true,
        },
      });

      return project;
    }),

  /**
   * Update a project's metadata.
   */
  update: protectedProcedure
    .input(
      z.object({
        id: z.string(),
      }).merge(updateProjectSchema),
    )
    .mutation(async ({ ctx, input }) => {
      const { id, ...data } = input;

      const project = await ctx.db.project.findUnique({
        where: { id },
        select: { userId: true },
      });

      if (!project) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Project not found" });
      }
      if (project.userId !== ctx.session.user.id) {
        throw new TRPCError({ code: "FORBIDDEN", message: "Access denied" });
      }

      return ctx.db.project.update({
        where: { id },
        data,
      });
    }),

  /**
   * Delete a project.
   */
  delete: protectedProcedure
    .input(idSchema)
    .mutation(async ({ ctx, input }) => {
      const project = await ctx.db.project.findUnique({
        where: { id: input.id },
        select: { userId: true },
      });

      if (!project) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Project not found" });
      }
      if (project.userId !== ctx.session.user.id) {
        throw new TRPCError({ code: "FORBIDDEN", message: "Access denied" });
      }

      await ctx.db.project.delete({ where: { id: input.id } });
      return { success: true };
    }),

  /**
   * Duplicate a project. Deep copies the latest scene.
   */
  duplicate: protectedProcedure
    .input(idSchema)
    .mutation(async ({ ctx, input }) => {
      const source = await ctx.db.project.findUnique({
        where: { id: input.id },
        include: {
          scenes: {
            where: { isActive: true },
            orderBy: { version: "desc" },
            take: 1,
          },
        },
      });

      if (!source) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Project not found" });
      }
      if (source.userId !== ctx.session.user.id) {
        throw new TRPCError({ code: "FORBIDDEN", message: "Access denied" });
      }

      const newProject = await ctx.db.project.create({
        data: {
          userId: ctx.session.user.id,
          name: `${source.name} (copy)`,
          description: source.description,
          address: source.address,
          latitude: source.latitude,
          longitude: source.longitude,
          floorLevel: source.floorLevel,
          northBearing: source.northBearing,
          budget: source.budget,
          currency: source.currency,
          elevatorWidth: source.elevatorWidth,
          elevatorDepth: source.elevatorDepth,
          elevatorHeight: source.elevatorHeight,
          frontDoorWidth: source.frontDoorWidth,
          frontDoorHeight: source.frontDoorHeight,
        },
      });

      // Copy the latest scene
      const latestScene = source.scenes[0];
      if (latestScene) {
        await ctx.db.scene.create({
          data: {
            projectId: newProject.id,
            version: 1,
            label: "duplicated",
            state: latestScene.state ?? Prisma.JsonNull,
            isActive: true,
          },
        });
      }

      return newProject;
    }),

  /**
   * Update the project budget.
   */
  updateBudget: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        budget: z.number().positive().nullable(),
        currency: z.string().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const project = await ctx.db.project.findUnique({
        where: { id: input.id },
        select: { userId: true },
      });

      if (!project) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Project not found" });
      }
      if (project.userId !== ctx.session.user.id) {
        throw new TRPCError({ code: "FORBIDDEN", message: "Access denied" });
      }

      return ctx.db.project.update({
        where: { id: input.id },
        data: {
          budget: input.budget,
          ...(input.currency && { currency: input.currency }),
        },
      });
    }),

  /**
   * Get a project by ID using an edit token (no auth required).
   */
  getByEditToken: publicProcedure
    .input(z.object({ id: z.string(), editToken: z.string() }))
    .query(async ({ ctx, input }) => {
      await assertEditToken(ctx.db, input.id, input.editToken);

      const project = await ctx.db.project.findUnique({
        where: { id: input.id },
        include: {
          scenes: {
            where: { isActive: true },
            orderBy: { version: "desc" },
            take: 1,
          },
        },
      });

      if (!project) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Project not found" });
      }

      return project;
    }),

  /**
   * Update a project using an edit token (no auth required).
   */
  updateByEditToken: publicProcedure
    .input(
      z.object({ id: z.string(), editToken: z.string() }).merge(updateProjectSchema),
    )
    .mutation(async ({ ctx, input }) => {
      const { id, editToken, ...data } = input;
      await assertEditToken(ctx.db, id, editToken);
      return ctx.db.project.update({ where: { id }, data });
    }),
});
