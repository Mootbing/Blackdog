import { z } from "zod";

export const getUploadUrlSchema = z.object({
  filename: z.string(),
  contentType: z.string(),
  fileSize: z.number().int().positive(),
});

export type GetUploadUrlInput = z.infer<typeof getUploadUrlSchema>;

export const confirmUploadSchema = z.object({
  model3DId: z.string(),
  fileUrl: z.string().url(),
});

export type ConfirmUploadInput = z.infer<typeof confirmUploadSchema>;

export const updateMetadataSchema = z.object({
  model3DId: z.string(),
  vertexCount: z.number().int().optional(),
  faceCount: z.number().int().optional(),
  dracoCompressed: z.boolean().optional(),
});

export type UpdateMetadataInput = z.infer<typeof updateMetadataSchema>;
