import { z } from "zod";

export const mapSkuSchema = z.object({
  productVariantId: z.string(),
  vendorName: z.string(),
  vendorSku: z.string(),
  vendorUrl: z.string().url().optional(),
  affiliateUrl: z.string().url().optional(),
  vendorPrice: z.number().positive().optional(),
  deliveryMinDays: z.number().int().positive().optional(),
  deliveryMaxDays: z.number().int().positive().optional(),
  deliveryNote: z.string().optional(),
});

export type MapSkuInput = z.infer<typeof mapSkuSchema>;
