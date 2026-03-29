import { z } from "zod";

export const createProductSchema = z.object({
  name: z.string().min(1).max(300),
  slug: z
    .string()
    .min(1)
    .max(200)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  description: z.string().optional(),
  category: z.string(),
  subcategory: z.string().optional(),
  tags: z.array(z.string()),
  priceMin: z.number().positive(),
  priceMax: z.number().positive(),
  dimWidth: z.number().positive().optional(),
  dimHeight: z.number().positive().optional(),
  dimDepth: z.number().positive().optional(),
});

export type CreateProductInput = z.infer<typeof createProductSchema>;

export const updateProductSchema = z.object({
  name: z.string().min(1).max(300).optional(),
  slug: z
    .string()
    .min(1)
    .max(200)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
    .optional(),
  description: z.string().optional(),
  category: z.string().optional(),
  subcategory: z.string().optional(),
  tags: z.array(z.string()).optional(),
  priceMin: z.number().positive().optional(),
  priceMax: z.number().positive().optional(),
  dimWidth: z.number().positive().optional(),
  dimHeight: z.number().positive().optional(),
  dimDepth: z.number().positive().optional(),
  status: z.enum(["DRAFT", "ACTIVE", "ARCHIVED"]).optional(),
});

export type UpdateProductInput = z.infer<typeof updateProductSchema>;

export const listProductsSchema = z.object({
  cursor: z.string().optional(),
  limit: z.number().int().min(1).max(100).default(20),
  category: z.string().optional(),
  status: z.enum(["DRAFT", "ACTIVE", "ARCHIVED"]).optional(),
  minPrice: z.number().optional(),
  maxPrice: z.number().optional(),
});

export type ListProductsInput = z.infer<typeof listProductsSchema>;

export const findSimilarSchema = z.object({
  productId: z.string(),
  maxResults: z.number().int().min(1).max(50).default(10),
  priceRange: z.number().min(0).max(1).default(0.3),
  dimTolerance: z.number().min(0).max(0.5).default(0.15),
});

export type FindSimilarInput = z.infer<typeof findSimilarSchema>;

export const findCheaperAlternativesSchema = z.object({
  productId: z.string(),
  maxResults: z.number().int().min(1).max(20).default(5),
});

export type FindCheaperAlternativesInput = z.infer<
  typeof findCheaperAlternativesSchema
>;
