import { z } from "zod";

export const createSessionSchema = z.object({
  projectId: z.string(),
  maxEditors: z.number().int().min(2).max(20).default(20),
});

export type CreateSessionInput = z.infer<typeof createSessionSchema>;

export const joinSessionSchema = z.object({
  sessionId: z.string(),
  displayName: z.string().min(1).max(50),
  role: z.enum(["editor", "viewer"]).default("editor"),
});

export type JoinSessionInput = z.infer<typeof joinSessionSchema>;

export const updateRoleSchema = z.object({
  participantId: z.string(),
  role: z.enum(["editor", "viewer"]),
});

export type UpdateRoleInput = z.infer<typeof updateRoleSchema>;
