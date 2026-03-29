import { z } from "zod";

export const chatSchema = z.object({
  projectId: z.string(),
  message: z.string().min(1).max(5000),
  context: z.any(),
});

export type ChatInput = z.infer<typeof chatSchema>;

export const getHistorySchema = z.object({
  projectId: z.string(),
  cursor: z.string().optional(),
  limit: z.number().int().min(1).max(100).default(50),
});

export type GetHistoryInput = z.infer<typeof getHistorySchema>;

export const clearHistorySchema = z.object({
  projectId: z.string(),
});

export type ClearHistoryInput = z.infer<typeof clearHistorySchema>;
