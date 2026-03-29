import { z } from "zod";

export const paginationSchema = z.object({
  cursor: z.string().optional(),
  limit: z.number().int().min(1).max(100).default(20),
});

export type PaginationInput = z.infer<typeof paginationSchema>;

export const idSchema = z.object({
  id: z.string().cuid(),
});

export type IdInput = z.infer<typeof idSchema>;
