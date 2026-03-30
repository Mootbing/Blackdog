import { z } from "zod";

export const trackEventSchema = z.object({
  projectId: z.string(),
  eventType: z.enum(["VIEW", "ITEM_CLICK", "ADD_TO_CART", "CHECKOUT"]),
  visitorFingerprint: z.string().optional(),
  productVariantId: z.string().optional(),
});

export type TrackEventInput = z.infer<typeof trackEventSchema>;

export const getShareStatsSchema = z.object({
  projectId: z.string(),
});

export type GetShareStatsInput = z.infer<typeof getShareStatsSchema>;

export const setEditPasswordSchema = z.object({
  projectId: z.string(),
  password: z.string().min(1).max(100),
});

export type SetEditPasswordInput = z.infer<typeof setEditPasswordSchema>;

export const removeEditPasswordSchema = z.object({
  projectId: z.string(),
});

export type RemoveEditPasswordInput = z.infer<typeof removeEditPasswordSchema>;

export const verifyEditPasswordSchema = z.object({
  shareToken: z.string(),
  password: z.string(),
});

export type VerifyEditPasswordInput = z.infer<typeof verifyEditPasswordSchema>;
