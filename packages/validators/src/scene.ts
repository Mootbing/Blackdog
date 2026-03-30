import { z } from "zod";

export const saveSceneSchema = z.object({
  projectId: z.string().cuid(),
  state: z.any(),
  label: z.string().optional().default("manual"),
});

export type SaveSceneInput = z.infer<typeof saveSceneSchema>;

export const autosaveSceneSchema = z.object({
  projectId: z.string().cuid(),
  state: z.any(),
});

export type AutosaveSceneInput = z.infer<typeof autosaveSceneSchema>;

export const rollbackSchema = z.object({
  projectId: z.string().cuid(),
  version: z.number().int().positive(),
});

export type RollbackInput = z.infer<typeof rollbackSchema>;

export const loadSceneSchema = z.object({
  projectId: z.string().cuid(),
});

export type LoadSceneInput = z.infer<typeof loadSceneSchema>;

export const versionHistorySchema = z.object({
  projectId: z.string().cuid(),
  cursor: z.string().optional(),
  limit: z.number().int().min(1).max(100).default(20),
});

export type VersionHistoryInput = z.infer<typeof versionHistorySchema>;

export const loadVersionSchema = z.object({
  projectId: z.string().cuid(),
  version: z.number().int().positive(),
});

export type LoadVersionInput = z.infer<typeof loadVersionSchema>;
