import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { router, protectedProcedure } from "../trpc.js";
import {
  addToCartSchema,
  updateQuantitySchema,
  removeFromCartSchema,
  addFromSceneSchema,
  checkoutSchema,
  fitCheckSchema,
} from "@milkdog/validators";
import { createCheckoutSession } from "../lib/stripe.js";
import { getDeliveryTimeline } from "../lib/vendors/delivery.js";
import { canFitThroughDoorway, findDoorwayPath, runFitCheck } from "../lib/fitcheck.js";
import type { SceneState } from "@milkdog/types";

export const cartRouter = router({
  /**
   * Get the current user's cart with product details.
   */
  get: protectedProcedure.query(async ({ ctx }) => {
    const items = await ctx.db.cartItem.findMany({
      where: { userId: ctx.session.user.id },
      include: {
        productVariant: {
          include: {
            product: {
              select: {
                id: true,
                name: true,
                slug: true,
                category: true,
                thumbnail: true,
                dimWidth: true,
                dimHeight: true,
                dimDepth: true,
              },
            },
          },
        },
      },
      orderBy: { productVariant: { product: { name: "asc" } } },
    });

    const subtotal = items.reduce(
      (sum, item) => sum + Number(item.productVariant.price) * item.quantity,
      0,
    );

    return { items, subtotal, itemCount: items.length };
  }),

  /**
   * Add an item to the cart (or increment quantity if already present).
   */
  add: protectedProcedure
    .input(addToCartSchema)
    .mutation(async ({ ctx, input }) => {
      // Verify the product variant exists
      const variant = await ctx.db.productVariant.findUnique({
        where: { id: input.productVariantId },
      });

      if (!variant) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Product variant not found",
        });
      }

      // Upsert: create or increment quantity
      const cartItem = await ctx.db.cartItem.upsert({
        where: {
          userId_productVariantId: {
            userId: ctx.session.user.id,
            productVariantId: input.productVariantId,
          },
        },
        create: {
          userId: ctx.session.user.id,
          productVariantId: input.productVariantId,
          quantity: input.quantity,
          sceneId: input.sceneId,
        },
        update: {
          quantity: { increment: input.quantity },
        },
      });

      return cartItem;
    }),

  /**
   * Update the quantity of an item in the cart.
   */
  updateQuantity: protectedProcedure
    .input(updateQuantitySchema)
    .mutation(async ({ ctx, input }) => {
      const cartItem = await ctx.db.cartItem.findUnique({
        where: { id: input.cartItemId },
      });

      if (!cartItem || cartItem.userId !== ctx.session.user.id) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Cart item not found" });
      }

      return ctx.db.cartItem.update({
        where: { id: input.cartItemId },
        data: { quantity: input.quantity },
      });
    }),

  /**
   * Remove an item from the cart.
   */
  remove: protectedProcedure
    .input(removeFromCartSchema)
    .mutation(async ({ ctx, input }) => {
      const cartItem = await ctx.db.cartItem.findUnique({
        where: { id: input.cartItemId },
      });

      if (!cartItem || cartItem.userId !== ctx.session.user.id) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Cart item not found" });
      }

      await ctx.db.cartItem.delete({ where: { id: input.cartItemId } });
      return { success: true };
    }),

  /**
   * Clear all items from the user's cart.
   */
  clear: protectedProcedure.mutation(async ({ ctx }) => {
    await ctx.db.cartItem.deleteMany({
      where: { userId: ctx.session.user.id },
    });
    return { success: true };
  }),

  /**
   * Add all placed items from a scene to the cart.
   */
  addFromScene: protectedProcedure
    .input(addFromSceneSchema)
    .mutation(async ({ ctx, input }) => {
      const scene = await ctx.db.scene.findUnique({
        where: { id: input.sceneId },
        include: {
          project: { select: { userId: true } },
        },
      });

      if (!scene) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Scene not found" });
      }
      if (scene.project.userId !== ctx.session.user.id) {
        throw new TRPCError({ code: "FORBIDDEN", message: "Access denied" });
      }

      const state = scene.state as unknown as SceneState;

      // Extract unique product variant IDs from scene objects
      const variantIds = [
        ...new Set(
          state.objects
            .filter((obj) => obj.productVariantId)
            .map((obj) => obj.productVariantId!),
        ),
      ];

      if (variantIds.length === 0) {
        return { added: 0 };
      }

      // Upsert each variant into the cart
      let added = 0;
      for (const variantId of variantIds) {
        await ctx.db.cartItem.upsert({
          where: {
            userId_productVariantId: {
              userId: ctx.session.user.id,
              productVariantId: variantId,
            },
          },
          create: {
            userId: ctx.session.user.id,
            productVariantId: variantId,
            quantity: 1,
            sceneId: input.sceneId,
          },
          update: {
            // Don't change quantity if already in cart
          },
        });
        added++;
      }

      return { added };
    }),

  /**
   * Create a Stripe Checkout session for the cart.
   */
  checkout: protectedProcedure
    .input(checkoutSchema)
    .mutation(async ({ ctx, input }) => {
      const cartItems = await ctx.db.cartItem.findMany({
        where: { userId: ctx.session.user.id },
        include: {
          productVariant: {
            include: {
              product: {
                select: { name: true, thumbnail: true },
              },
            },
          },
        },
      });

      if (cartItems.length === 0) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "Cart is empty" });
      }

      const lineItems = cartItems.map((item) => ({
        name: `${item.productVariant.product.name} - ${item.productVariant.name}`,
        unitPrice: Number(item.productVariant.price),
        quantity: item.quantity,
        image: item.productVariant.product.thumbnail ?? undefined,
      }));

      const { sessionId, url } = await createCheckoutSession(
        lineItems,
        input.currency,
        { userId: ctx.session.user.id },
      );

      return { sessionId, url };
    }),

  /**
   * Get the total item count in the cart.
   */
  getItemCount: protectedProcedure.query(async ({ ctx }) => {
    const result = await ctx.db.cartItem.aggregate({
      where: { userId: ctx.session.user.id },
      _sum: { quantity: true },
    });

    return { count: result._sum.quantity ?? 0 };
  }),

  /**
   * Get delivery estimates for all cart items.
   */
  getDeliveryEstimates: protectedProcedure.query(async ({ ctx }) => {
    const cartItems = await ctx.db.cartItem.findMany({
      where: { userId: ctx.session.user.id },
      select: { productVariantId: true },
    });

    const variantIds = cartItems.map((item) => item.productVariantId);

    if (variantIds.length === 0) {
      return { items: [], lastArrival: null, bottleneckItem: null, allEstimated: true };
    }

    return getDeliveryTimeline(ctx.db, variantIds);
  }),

  /**
   * Run fit check on all cart items against the project's doorways.
   */
  runFitCheck: protectedProcedure
    .input(fitCheckSchema)
    .mutation(async ({ ctx, input }) => {
      const project = await ctx.db.project.findUnique({
        where: { id: input.projectId },
        select: {
          userId: true,
          frontDoorWidth: true,
          frontDoorHeight: true,
          elevatorWidth: true,
          elevatorDepth: true,
          elevatorHeight: true,
        },
      });

      if (!project) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Project not found" });
      }
      if (project.userId !== ctx.session.user.id) {
        throw new TRPCError({ code: "FORBIDDEN", message: "Access denied" });
      }

      // Get the active scene for doorway info
      const scene = await ctx.db.scene.findFirst({
        where: { projectId: input.projectId, isActive: true },
        orderBy: { version: "desc" },
      });

      const state = scene?.state as unknown as SceneState | undefined;
      const doorways = state?.doorways ?? [];

      // Get cart items with dimensions
      const cartItems = await ctx.db.cartItem.findMany({
        where: { userId: ctx.session.user.id },
        include: {
          productVariant: {
            include: {
              product: {
                select: {
                  name: true,
                  dimWidth: true,
                  dimHeight: true,
                  dimDepth: true,
                },
              },
            },
          },
        },
      });

      const buildingConstraints = {
        frontDoor:
          project.frontDoorWidth && project.frontDoorHeight
            ? { width: project.frontDoorWidth, height: project.frontDoorHeight }
            : undefined,
        elevator:
          project.elevatorWidth &&
          project.elevatorDepth &&
          project.elevatorHeight
            ? {
                width: project.elevatorWidth,
                depth: project.elevatorDepth,
                height: project.elevatorHeight,
              }
            : undefined,
      };

      const results = cartItems
        .filter(
          (item) =>
            item.productVariant.product.dimWidth &&
            item.productVariant.product.dimHeight &&
            item.productVariant.product.dimDepth,
        )
        .map((item) => {
          const product = item.productVariant.product;

          // For simplicity, check against all doorways (since we don't know
          // which room the item targets, use the full doorway list as path)
          const path = doorways.map((d) => ({
            doorwayId: d.id,
            doorwayName: d.id,
            width: d.width,
            height: d.height,
          }));

          return runFitCheck(
            {
              id: item.productVariantId,
              name: `${product.name} - ${item.productVariant.name}`,
              dimensions: {
                width: product.dimWidth!,
                height: product.dimHeight!,
                depth: product.dimDepth!,
              },
            },
            path,
            buildingConstraints,
          );
        });

      return {
        results,
        allFit: results.every((r) => r.fits),
        failedCount: results.filter((r) => !r.fits).length,
      };
    }),
});
