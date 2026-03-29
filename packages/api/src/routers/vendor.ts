import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { router, protectedProcedure, adminProcedure } from "../trpc.js";
import { mapSkuSchema, idSchema, paginationSchema } from "@milkdog/validators";

export const vendorRouter = router({
  /**
   * Map a vendor SKU to a product variant.
   */
  mapSku: protectedProcedure
    .input(mapSkuSchema)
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

      const mapping = await ctx.db.vendorMapping.upsert({
        where: {
          vendorName_vendorSku: {
            vendorName: input.vendorName,
            vendorSku: input.vendorSku,
          },
        },
        create: {
          productVariantId: input.productVariantId,
          vendorName: input.vendorName,
          vendorSku: input.vendorSku,
          vendorUrl: input.vendorUrl,
          affiliateUrl: input.affiliateUrl,
          vendorPrice: input.vendorPrice,
          deliveryMinDays: input.deliveryMinDays,
          deliveryMaxDays: input.deliveryMaxDays,
          deliveryNote: input.deliveryNote,
        },
        update: {
          productVariantId: input.productVariantId,
          vendorUrl: input.vendorUrl,
          affiliateUrl: input.affiliateUrl,
          vendorPrice: input.vendorPrice,
          deliveryMinDays: input.deliveryMinDays,
          deliveryMaxDays: input.deliveryMaxDays,
          deliveryNote: input.deliveryNote,
          lastSyncedAt: new Date(),
        },
      });

      return mapping;
    }),

  /**
   * Remove a vendor SKU mapping.
   */
  removeSku: protectedProcedure
    .input(idSchema)
    .mutation(async ({ ctx, input }) => {
      const mapping = await ctx.db.vendorMapping.findUnique({
        where: { id: input.id },
      });

      if (!mapping) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Vendor mapping not found",
        });
      }

      await ctx.db.vendorMapping.delete({ where: { id: input.id } });
      return { success: true };
    }),

  /**
   * List vendor mappings for a specific product variant.
   */
  listByVariant: protectedProcedure
    .input(z.object({ productVariantId: z.string() }))
    .query(async ({ ctx, input }) => {
      return ctx.db.vendorMapping.findMany({
        where: { productVariantId: input.productVariantId },
        orderBy: { vendorName: "asc" },
      });
    }),

  /**
   * List all mappings for a specific vendor (paginated).
   */
  listByVendor: protectedProcedure
    .input(
      z.object({
        vendorName: z.string(),
        cursor: z.string().optional(),
        limit: z.number().int().min(1).max(100).default(20),
      }),
    )
    .query(async ({ ctx, input }) => {
      const { vendorName, cursor, limit } = input;

      const mappings = await ctx.db.vendorMapping.findMany({
        where: { vendorName },
        take: limit + 1,
        ...(cursor && { cursor: { id: cursor }, skip: 1 }),
        orderBy: { vendorSku: "asc" },
        include: {
          productVariant: {
            select: {
              id: true,
              name: true,
              sku: true,
              product: { select: { name: true } },
            },
          },
        },
      });

      let nextCursor: string | undefined;
      if (mappings.length > limit) {
        const next = mappings.pop();
        nextCursor = next?.id;
      }

      return { items: mappings, nextCursor };
    }),

  /**
   * Sync prices from vendor APIs (admin only).
   * TODO: Implement actual vendor API calls.
   */
  syncPrices: adminProcedure.mutation(async ({ ctx }) => {
    // TODO: Iterate through vendor mappings and call vendor adapters
    // to update prices, stock status, and delivery estimates.
    //
    // const mappings = await ctx.db.vendorMapping.findMany({
    //   where: { lastSyncedAt: { lt: new Date(Date.now() - 24 * 60 * 60 * 1000) } },
    // });
    // for (const mapping of mappings) {
    //   const adapter = getVendorAdapter(mapping.vendorName);
    //   const price = await adapter.getPrice(mapping.vendorSku);
    //   if (price) {
    //     await ctx.db.vendorMapping.update({ ... });
    //   }
    // }

    return { synced: 0, message: "Price sync not yet implemented" };
  }),

  /**
   * List all distinct vendor names.
   */
  listVendors: protectedProcedure.query(async ({ ctx }) => {
    const results = await ctx.db.vendorMapping.findMany({
      select: { vendorName: true },
      distinct: ["vendorName"],
      orderBy: { vendorName: "asc" },
    });

    return results.map((r) => r.vendorName);
  }),
});
