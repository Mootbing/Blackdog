import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { router, publicProcedure, protectedProcedure, adminProcedure } from "../trpc.js";
import {
  createProductSchema,
  updateProductSchema,
  listProductsSchema,
  findSimilarSchema,
  findCheaperAlternativesSchema,
  idSchema,
} from "@milkdog/validators";
import { dimensionMatch } from "../lib/similarity.js";

export const productRouter = router({
  /**
   * List products with filters and cursor-based pagination.
   */
  list: publicProcedure
    .input(listProductsSchema)
    .query(async ({ ctx, input }) => {
      const { cursor, limit, category, status, minPrice, maxPrice } = input;

      const where: Record<string, unknown> = {};
      if (category) where.category = category;
      if (status) {
        where.status = status;
      } else {
        where.status = "ACTIVE";
      }
      if (minPrice !== undefined) where.priceMin = { gte: minPrice };
      if (maxPrice !== undefined) where.priceMax = { lte: maxPrice };

      const products = await ctx.db.product.findMany({
        where,
        take: limit + 1,
        ...(cursor && { cursor: { id: cursor }, skip: 1 }),
        orderBy: { createdAt: "desc" },
        include: {
          variants: {
            select: {
              id: true,
              sku: true,
              name: true,
              color: true,
              colorHex: true,
              price: true,
              inStock: true,
              thumbnail: true,
            },
          },
        },
      });

      let nextCursor: string | undefined;
      if (products.length > limit) {
        const next = products.pop();
        nextCursor = next?.id;
      }

      return { items: products, nextCursor };
    }),

  /**
   * Get a single product by ID with all variants.
   */
  getById: publicProcedure
    .input(idSchema)
    .query(async ({ ctx, input }) => {
      const product = await ctx.db.product.findUnique({
        where: { id: input.id },
        include: {
          variants: {
            include: {
              model3D: {
                select: {
                  id: true,
                  fileUrl: true,
                  format: true,
                  status: true,
                  usdzUrl: true,
                },
              },
              vendorMappings: true,
            },
          },
        },
      });

      if (!product) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Product not found" });
      }

      return product;
    }),

  /**
   * Get a product by slug.
   */
  getBySlug: publicProcedure
    .input(z.object({ slug: z.string() }))
    .query(async ({ ctx, input }) => {
      const product = await ctx.db.product.findUnique({
        where: { slug: input.slug },
        include: {
          variants: {
            include: {
              model3D: {
                select: {
                  id: true,
                  fileUrl: true,
                  format: true,
                  status: true,
                  usdzUrl: true,
                },
              },
              vendorMappings: true,
            },
          },
        },
      });

      if (!product) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Product not found" });
      }

      return product;
    }),

  /**
   * Create a new product (admin only).
   */
  create: adminProcedure
    .input(createProductSchema)
    .mutation(async ({ ctx, input }) => {
      return ctx.db.product.create({
        data: {
          name: input.name,
          slug: input.slug,
          description: input.description,
          category: input.category,
          subcategory: input.subcategory,
          tags: input.tags,
          priceMin: input.priceMin,
          priceMax: input.priceMax,
          dimWidth: input.dimWidth,
          dimHeight: input.dimHeight,
          dimDepth: input.dimDepth,
        },
      });
    }),

  /**
   * Update a product (admin only).
   */
  update: adminProcedure
    .input(z.object({ id: z.string() }).merge(updateProductSchema))
    .mutation(async ({ ctx, input }) => {
      const { id, ...data } = input;

      const existing = await ctx.db.product.findUnique({ where: { id } });
      if (!existing) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Product not found" });
      }

      return ctx.db.product.update({
        where: { id },
        data: {
          ...data,
          // Clear search sync timestamp so it gets re-synced
          searchSyncedAt: null,
        },
      });
    }),

  /**
   * Delete a product (admin only).
   */
  delete: adminProcedure
    .input(idSchema)
    .mutation(async ({ ctx, input }) => {
      const existing = await ctx.db.product.findUnique({ where: { id: input.id } });
      if (!existing) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Product not found" });
      }

      await ctx.db.product.delete({ where: { id: input.id } });
      return { success: true };
    }),

  /**
   * List distinct product categories.
   */
  listCategories: publicProcedure.query(async ({ ctx }) => {
    const results = await ctx.db.product.findMany({
      where: { status: "ACTIVE" },
      select: { category: true },
      distinct: ["category"],
      orderBy: { category: "asc" },
    });

    return results.map((r) => r.category);
  }),

  /**
   * List products by category.
   */
  byCategory: publicProcedure
    .input(
      z.object({
        category: z.string(),
        cursor: z.string().optional(),
        limit: z.number().int().min(1).max(100).default(20),
      }),
    )
    .query(async ({ ctx, input }) => {
      const { category, cursor, limit } = input;

      const products = await ctx.db.product.findMany({
        where: { category, status: "ACTIVE" },
        take: limit + 1,
        ...(cursor && { cursor: { id: cursor }, skip: 1 }),
        orderBy: { createdAt: "desc" },
        include: {
          variants: {
            select: {
              id: true,
              sku: true,
              name: true,
              price: true,
              inStock: true,
              thumbnail: true,
            },
          },
        },
      });

      let nextCursor: string | undefined;
      if (products.length > limit) {
        const next = products.pop();
        nextCursor = next?.id;
      }

      return { items: products, nextCursor };
    }),

  /**
   * Find products similar to a given product based on dimensions and category.
   */
  findSimilar: publicProcedure
    .input(findSimilarSchema)
    .query(async ({ ctx, input }) => {
      const source = await ctx.db.product.findUnique({
        where: { id: input.productId },
      });

      if (!source) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Product not found" });
      }

      // Find candidates in the same category
      const candidates = await ctx.db.product.findMany({
        where: {
          category: source.category,
          status: "ACTIVE",
          id: { not: source.id },
        },
        take: 200, // Limit candidates for performance
      });

      // Filter by dimension tolerance
      const similar = candidates
        .filter((c) =>
          dimensionMatch(
            { width: source.dimWidth, height: source.dimHeight, depth: source.dimDepth },
            { width: c.dimWidth, height: c.dimHeight, depth: c.dimDepth },
            input.dimTolerance,
          ),
        )
        .filter((c) => {
          // Price range filter
          const sourceAvgPrice =
            (Number(source.priceMin) + Number(source.priceMax)) / 2;
          const candidateAvgPrice =
            (Number(c.priceMin) + Number(c.priceMax)) / 2;
          if (sourceAvgPrice === 0) return true;
          return (
            Math.abs(candidateAvgPrice - sourceAvgPrice) / sourceAvgPrice <=
            input.priceRange
          );
        })
        .slice(0, input.maxResults);

      return similar;
    }),

  /**
   * Find cheaper alternatives for a product in the same category
   * with similar dimensions.
   */
  findCheaperAlternatives: publicProcedure
    .input(findCheaperAlternativesSchema)
    .query(async ({ ctx, input }) => {
      const source = await ctx.db.product.findUnique({
        where: { id: input.productId },
      });

      if (!source) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Product not found" });
      }

      const alternatives = await ctx.db.product.findMany({
        where: {
          category: source.category,
          status: "ACTIVE",
          id: { not: source.id },
          priceMax: { lt: source.priceMin },
        },
        orderBy: { priceMin: "asc" },
        take: 50, // Wider candidate pool for dimension filtering
        include: {
          variants: {
            select: {
              id: true,
              name: true,
              price: true,
              inStock: true,
              thumbnail: true,
            },
            take: 1,
          },
        },
      });

      // Filter by similar dimensions (15% tolerance)
      const filtered = alternatives
        .filter((c) =>
          dimensionMatch(
            { width: source.dimWidth, height: source.dimHeight, depth: source.dimDepth },
            { width: c.dimWidth, height: c.dimHeight, depth: c.dimDepth },
            0.15,
          ),
        )
        .slice(0, input.maxResults);

      return filtered;
    }),
});
