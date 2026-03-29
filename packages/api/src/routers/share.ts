import { TRPCError } from "@trpc/server";
import { z } from "zod";
import crypto from "node:crypto";
import { router, publicProcedure, protectedProcedure } from "../trpc.js";
import { trackEventSchema, getShareStatsSchema, idSchema } from "@milkdog/validators";

export const shareRouter = router({
  /**
   * Create a share link for a project (generates a random 12-char token).
   */
  createShareLink: protectedProcedure
    .input(idSchema)
    .mutation(async ({ ctx, input }) => {
      const project = await ctx.db.project.findUnique({
        where: { id: input.id },
        select: { userId: true, shareToken: true },
      });

      if (!project) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Project not found" });
      }
      if (project.userId !== ctx.session.user.id) {
        throw new TRPCError({ code: "FORBIDDEN", message: "Access denied" });
      }

      // If a share token already exists, return it
      if (project.shareToken) {
        return {
          shareToken: project.shareToken,
          url: `${process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000"}/share/${project.shareToken}`,
        };
      }

      // Generate a random 12-character token
      const shareToken = crypto.randomBytes(9).toString("base64url").slice(0, 12);

      await ctx.db.project.update({
        where: { id: input.id },
        data: {
          shareToken,
          shareCreatedAt: new Date(),
          isPublic: true,
        },
      });

      return {
        shareToken,
        url: `${process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000"}/share/${shareToken}`,
      };
    }),

  /**
   * Revoke a share link for a project.
   */
  revokeShareLink: protectedProcedure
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

      await ctx.db.project.update({
        where: { id: input.id },
        data: {
          shareToken: null,
          shareCreatedAt: null,
          isPublic: false,
        },
      });

      return { success: true };
    }),

  /**
   * Get share analytics for a project (aggregate events).
   */
  getShareStats: protectedProcedure
    .input(getShareStatsSchema)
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

      const events = await ctx.db.shareEvent.groupBy({
        by: ["eventType"],
        where: { projectId: input.projectId },
        _count: { id: true },
      });

      const uniqueVisitors = await ctx.db.shareEvent.findMany({
        where: {
          projectId: input.projectId,
          visitorFingerprint: { not: null },
        },
        select: { visitorFingerprint: true },
        distinct: ["visitorFingerprint"],
      });

      const stats = {
        totalViews: 0,
        totalItemClicks: 0,
        totalAddToCarts: 0,
        totalCheckouts: 0,
        uniqueVisitors: uniqueVisitors.length,
      };

      for (const event of events) {
        switch (event.eventType) {
          case "VIEW":
            stats.totalViews = event._count.id;
            break;
          case "ITEM_CLICK":
            stats.totalItemClicks = event._count.id;
            break;
          case "ADD_TO_CART":
            stats.totalAddToCarts = event._count.id;
            break;
          case "CHECKOUT":
            stats.totalCheckouts = event._count.id;
            break;
        }
      }

      return stats;
    }),

  /**
   * Track a share event (public — no auth required).
   */
  trackEvent: publicProcedure
    .input(trackEventSchema)
    .mutation(async ({ ctx, input }) => {
      // Verify the project exists and has sharing enabled
      const project = await ctx.db.project.findUnique({
        where: { id: input.projectId },
        select: { shareToken: true },
      });

      if (!project?.shareToken) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Shared project not found",
        });
      }

      await ctx.db.shareEvent.create({
        data: {
          projectId: input.projectId,
          eventType: input.eventType,
          visitorFingerprint: input.visitorFingerprint,
          productVariantId: input.productVariantId,
        },
      });

      return { success: true };
    }),

  /**
   * Get a shared room (public — loads project + scene by share token).
   */
  getSharedRoom: publicProcedure
    .input(z.object({ shareToken: z.string() }))
    .query(async ({ ctx, input }) => {
      const project = await ctx.db.project.findUnique({
        where: { shareToken: input.shareToken },
        select: {
          id: true,
          name: true,
          description: true,
          thumbnail: true,
          roomType: true,
          budget: true,
          currency: true,
          scenes: {
            where: { isActive: true },
            orderBy: { version: "desc" },
            take: 1,
          },
        },
      });

      if (!project) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Shared room not found",
        });
      }

      return {
        project: {
          id: project.id,
          name: project.name,
          description: project.description,
          thumbnail: project.thumbnail,
          roomType: project.roomType,
          budget: project.budget,
          currency: project.currency,
        },
        scene: project.scenes[0] ?? null,
      };
    }),
});
