import { z } from "zod";

export const searchProductsSchema = z.object({
  query: z.string().max(500).default(""),
  category: z.string().optional(),
  minPrice: z.number().optional(),
  maxPrice: z.number().optional(),
  minWidth: z.number().optional(),
  maxWidth: z.number().optional(),
  minHeight: z.number().optional(),
  maxHeight: z.number().optional(),
  minDepth: z.number().optional(),
  maxDepth: z.number().optional(),
  vendors: z.array(z.string()).optional(),
  inStock: z.boolean().optional(),
  page: z.number().int().min(1).default(1),
  perPage: z.number().int().min(1).max(100).default(20),
  sortBy: z
    .enum(["relevance", "price_asc", "price_desc", "newest"])
    .default("relevance"),
});

export type SearchProductsInput = z.infer<typeof searchProductsSchema>;

export const suggestSchema = z.object({
  query: z.string().min(1).max(200),
});

export type SuggestInput = z.infer<typeof suggestSchema>;
