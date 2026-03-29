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
