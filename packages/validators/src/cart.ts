import { z } from "zod";

export const addToCartSchema = z.object({
  productVariantId: z.string(),
  quantity: z.number().int().min(1).max(99).default(1),
  sceneId: z.string().optional(),
});

export type AddToCartInput = z.infer<typeof addToCartSchema>;

export const updateQuantitySchema = z.object({
  cartItemId: z.string(),
  quantity: z.number().int().min(1).max(99),
});

export type UpdateQuantityInput = z.infer<typeof updateQuantitySchema>;

export const removeFromCartSchema = z.object({
  cartItemId: z.string(),
});

export type RemoveFromCartInput = z.infer<typeof removeFromCartSchema>;

export const addFromSceneSchema = z.object({
  sceneId: z.string(),
});

export type AddFromSceneInput = z.infer<typeof addFromSceneSchema>;

export const checkoutSchema = z.object({
  currency: z.string().default("USD"),
});

export type CheckoutInput = z.infer<typeof checkoutSchema>;

export const fitCheckSchema = z.object({
  projectId: z.string(),
});

export type FitCheckInput = z.infer<typeof fitCheckSchema>;
