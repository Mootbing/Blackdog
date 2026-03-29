import { z } from "zod";

export const enqueueJobSchema = z.object({
  model3DId: z.string(),
  type: z.enum([
    "FULL_PIPELINE",
    "NORMALIZE",
    "COMPRESS",
    "LOD",
    "USDZ",
    "THUMBNAIL",
    "QA",
  ]),
  priority: z.number().int().min(0).max(10).default(0),
});

export type EnqueueJobInput = z.infer<typeof enqueueJobSchema>;

export const listJobsSchema = z.object({
  status: z
    .enum(["PENDING", "RUNNING", "COMPLETED", "FAILED"])
    .optional(),
  cursor: z.string().optional(),
  limit: z.number().int().min(1).max(100).default(20),
});

export type ListJobsInput = z.infer<typeof listJobsSchema>;
