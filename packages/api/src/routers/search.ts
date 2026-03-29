import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { router, publicProcedure, adminProcedure } from "../trpc.js";
import { searchProductsSchema, suggestSchema } from "@milkdog/validators";
import {
  searchProducts as typesenseSearch,
  suggestProducts,
  syncProduct,
} from "../lib/typesense.js";

export const searchRouter = router({
  /**
   * Full-text product search with filters, pagination, and sorting.
   * Uses Typesense for fast search.
   */
  products: publicProcedure
    .input(searchProductsSchema)
    .query(async ({ input }) => {
      const result = await typesenseSearch({
        query: input.query,
        category: input.category,
        minPrice: input.minPrice,
        maxPrice: input.maxPrice,
        minWidth: input.minWidth,
        maxWidth: input.maxWidth,
        minHeight: input.minHeight,
        maxHeight: input.maxHeight,
        minDepth: input.minDepth,
        maxDepth: input.maxDepth,
        vendors: input.vendors,
        inStock: input.inStock,
        page: input.page,
        perPage: input.perPage,
        sortBy: input.sortBy,
      });

      return {
        products: result.hits.map((hit) => hit.document),
        total: result.found,
        page: result.page,
      };
    }),

  /**
   * Autocomplete / suggest products by name prefix.
   */
  suggest: publicProcedure
    .input(suggestSchema)
    .query(async ({ input }) => {
      return suggestProducts(input.query);
    }),

  /**
   * Sync all products from the database to Typesense (admin only).
   */
  syncAll: adminProcedure.mutation(async ({ ctx }) => {
    const products = await ctx.db.product.findMany({
      where: { status: "ACTIVE" },
      include: {
        variants: {
          include: {
            vendorMappings: {
              select: { vendorName: true },
            },
          },
        },
      },
    });

    let synced = 0;
    for (const product of products) {
      const vendorNames = [
        ...new Set(
          product.variants.flatMap((v) =>
            v.vendorMappings.map((vm) => vm.vendorName),
          ),
        ),
      ];

      await syncProduct({
        id: product.id,
        name: product.name,
        description: product.description ?? "",
        category: product.category,
        subcategory: product.subcategory ?? undefined,
        tags: product.tags,
        priceMin: Number(product.priceMin),
        priceMax: Number(product.priceMax),
        dimWidth: product.dimWidth ?? undefined,
        dimHeight: product.dimHeight ?? undefined,
        dimDepth: product.dimDepth ?? undefined,
        thumbnail: product.thumbnail ?? undefined,
        status: product.status,
        vendorNames,
        createdAt: Math.floor(product.createdAt.getTime() / 1000),
      });

      // Mark as synced
      await ctx.db.product.update({
        where: { id: product.id },
        data: { searchSyncedAt: new Date() },
      });

      synced++;
    }

    return { synced };
  }),

  /**
   * Sync products that haven't been synced yet (searchSyncedAt is null).
   */
  syncDirty: adminProcedure.mutation(async ({ ctx }) => {
    const products = await ctx.db.product.findMany({
      where: {
        status: "ACTIVE",
        searchSyncedAt: null,
      },
      include: {
        variants: {
          include: {
            vendorMappings: {
              select: { vendorName: true },
            },
          },
        },
      },
    });

    let synced = 0;
    for (const product of products) {
      const vendorNames = [
        ...new Set(
          product.variants.flatMap((v) =>
            v.vendorMappings.map((vm) => vm.vendorName),
          ),
        ),
      ];

      await syncProduct({
        id: product.id,
        name: product.name,
        description: product.description ?? "",
        category: product.category,
        subcategory: product.subcategory ?? undefined,
        tags: product.tags,
        priceMin: Number(product.priceMin),
        priceMax: Number(product.priceMax),
        dimWidth: product.dimWidth ?? undefined,
        dimHeight: product.dimHeight ?? undefined,
        dimDepth: product.dimDepth ?? undefined,
        thumbnail: product.thumbnail ?? undefined,
        status: product.status,
        vendorNames,
        createdAt: Math.floor(product.createdAt.getTime() / 1000),
      });

      await ctx.db.product.update({
        where: { id: product.id },
        data: { searchSyncedAt: new Date() },
      });

      synced++;
    }

    return { synced };
  }),
});
