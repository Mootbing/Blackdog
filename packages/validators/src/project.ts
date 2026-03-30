import { z } from "zod";

export const createProjectSchema = z.object({
  name: z.string().min(1).max(200),
  description: z.string().optional(),

  address: z.string().optional(),
  latitude: z.number().optional(),
  longitude: z.number().optional(),
  budget: z.number().positive().optional(),
  currency: z.string().default("USD"),
});

export type CreateProjectInput = z.infer<typeof createProjectSchema>;

export const updateProjectSchema = z.object({
  name: z.string().min(1).max(200).optional(),
  description: z.string().optional(),
  thumbnail: z.string().optional(),

  address: z.string().optional(),
  budget: z.number().positive().optional(),
  currency: z.string().optional(),
  isPublic: z.boolean().optional(),
  northBearing: z.number().optional(),
  floorLevel: z.number().int().optional(),
  elevatorWidth: z.number().positive().optional(),
  elevatorDepth: z.number().positive().optional(),
  elevatorHeight: z.number().positive().optional(),
  frontDoorWidth: z.number().positive().optional(),
  frontDoorHeight: z.number().positive().optional(),
});

export type UpdateProjectInput = z.infer<typeof updateProjectSchema>;

export const geocodeSchema = z.object({
  address: z.string().min(1).max(500),
});

export type GeocodeInput = z.infer<typeof geocodeSchema>;
