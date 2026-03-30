import { TRPCError } from "@trpc/server";
import { z } from "zod";
import crypto from "node:crypto";
import { router, publicProcedure, protectedProcedure } from "../trpc";
import {
  trackEventSchema,
  getShareStatsSchema,
  setEditPasswordSchema,
  removeEditPasswordSchema,
  verifyEditPasswordSchema,
  idSchema,
} from "@blackdog/validators";
import {
  hashEditPassword,
  verifyEditPasswordHash,
  generateEditToken,
} from "../lib/editAccess";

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
          url: `${process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000"}/r/${project.shareToken}`,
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
        url: `${process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000"}/r/${shareToken}`,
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
   * Hydrates scene objects with product variant details (name, price, thumbnail, vendor links).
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
          budget: true,
          currency: true,
          editPassword: true,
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

      const scene = project.scenes[0] ?? null;

      // Hydrate scene objects with product variant details
      let items: Array<{
        id: string;
        productVariantId: string;
        name: string;
        price: number;
        currency: string;
        thumbnail: string | null;
        colorHex: string | null;
        dimWidth: number | null;
        dimHeight: number | null;
        dimDepth: number | null;
        vendorName: string | null;
        vendorUrl: string | null;
        position: { x: number; y: number; z: number };
        rotation: { x: number; y: number; z: number };
        scale: { x: number; y: number; z: number };
      }> = [];

      if (scene) {
        const sceneState = scene.state as {
          objects?: Array<{
            id: string;
            productVariantId?: string;
            position: { x: number; y: number; z: number };
            rotation: { x: number; y: number; z: number };
            scale: { x: number; y: number; z: number };
          }>;
        };

        const variantIds = (sceneState.objects ?? [])
          .map((o) => o.productVariantId)
          .filter((id): id is string => !!id);

        if (variantIds.length > 0) {
          const variants = await ctx.db.productVariant.findMany({
            where: { id: { in: variantIds } },
            select: {
              id: true,
              name: true,
              price: true,
              thumbnail: true,
              colorHex: true,
              product: {
                select: {
                  dimWidth: true,
                  dimHeight: true,
                  dimDepth: true,
                },
              },
              vendorMappings: {
                take: 1,
                select: {
                  vendorName: true,
                  vendorUrl: true,
                  affiliateUrl: true,
                },
              },
            },
          });

          const variantMap = new Map(variants.map((v) => [v.id, v]));

          items = (sceneState.objects ?? [])
            .filter((o) => o.productVariantId && variantMap.has(o.productVariantId))
            .map((o) => {
              const v = variantMap.get(o.productVariantId!)!;
              const vendor = v.vendorMappings[0];
              return {
                id: o.id,
                productVariantId: o.productVariantId!,
                name: v.name,
                price: Number(v.price),
                currency: project.currency,
                thumbnail: v.thumbnail,
                colorHex: v.colorHex,
                dimWidth: v.product.dimWidth,
                dimHeight: v.product.dimHeight,
                dimDepth: v.product.dimDepth,
                vendorName: vendor?.vendorName ?? null,
                vendorUrl: vendor?.affiliateUrl ?? vendor?.vendorUrl ?? null,
                position: o.position,
                rotation: o.rotation,
                scale: o.scale,
              };
            });
        }
      }

      return {
        project: {
          id: project.id,
          name: project.name,
          description: project.description,
          thumbnail: project.thumbnail,
          budget: project.budget,
          currency: project.currency,
          hasEditPassword: !!project.editPassword,
        },
        scene,
        items,
      };
    }),

  /**
   * Set or update the edit password for a project.
   * Generates a new editToken (invalidating any existing edit sessions).
   */
  setEditPassword: protectedProcedure
    .input(setEditPasswordSchema)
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

      const hashed = hashEditPassword(input.password);
      const editToken = generateEditToken();

      await ctx.db.project.update({
        where: { id: input.projectId },
        data: { editPassword: hashed, editToken },
      });

      return { success: true };
    }),

  /**
   * Remove the edit password (disables shared edit access).
   */
  removeEditPassword: protectedProcedure
    .input(removeEditPasswordSchema)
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

      await ctx.db.project.update({
        where: { id: input.projectId },
        data: { editPassword: null, editToken: null },
      });

      return { success: true };
    }),

  /**
   * Verify edit password for a shared project.
   * Returns projectId + editToken on success.
   */
  verifyEditPassword: publicProcedure
    .input(verifyEditPasswordSchema)
    .mutation(async ({ ctx, input }) => {
      const project = await ctx.db.project.findUnique({
        where: { shareToken: input.shareToken },
        select: { id: true, editPassword: true, editToken: true },
      });

      if (!project || !project.editPassword || !project.editToken) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Edit access not available for this project",
        });
      }

      if (!verifyEditPasswordHash(input.password, project.editPassword)) {
        throw new TRPCError({
          code: "FORBIDDEN",
          message: "Incorrect password",
        });
      }

      return { projectId: project.id, editToken: project.editToken };
    }),
});
