import { Queue } from "bullmq";
import { Redis } from "ioredis";

const REDIS_URL = process.env.REDIS_URL ?? "redis://localhost:6379";

const connection = new Redis(REDIS_URL, { maxRetriesPerRequest: null });

// ---------------------------------------------------------------------------
// Queue definitions
// ---------------------------------------------------------------------------

export const assetPipelineQueue = new Queue("asset-pipeline", { connection });
export const scanProcessorQueue = new Queue("scan-processor", { connection });
export const stockCheckerQueue = new Queue("stock-checker", { connection });
export const ogImageQueue = new Queue("og-image", { connection });

// ---------------------------------------------------------------------------
// Helper functions to add jobs
// ---------------------------------------------------------------------------

export interface AssetPipelineJobData {
  assetJobId: string;
  model3DId: string;
  s3StagingKey: string;
  type: "FULL_PIPELINE" | "NORMALIZE" | "COMPRESS" | "LOD" | "USDZ" | "THUMBNAIL" | "QA";
}

export async function addAssetPipelineJob(data: AssetPipelineJobData) {
  return assetPipelineQueue.add("process", data, {
    attempts: 3,
    backoff: { type: "exponential", delay: 5_000 },
    removeOnComplete: 100,
    removeOnFail: 200,
  });
}

export interface ScanProcessorJobData {
  assetJobId: string;
  scanFileS3Key: string;
  projectId: string;
  format: "usdz" | "obj" | "ply" | "fbx" | "gltf";
}

export async function addScanProcessorJob(data: ScanProcessorJobData) {
  return scanProcessorQueue.add("process-scan", data, {
    attempts: 2,
    backoff: { type: "exponential", delay: 10_000 },
    removeOnComplete: 50,
    removeOnFail: 100,
  });
}

export async function scheduleStockChecker() {
  // Remove existing repeatable jobs first to avoid duplicates
  const existing = await stockCheckerQueue.getRepeatableJobs();
  for (const job of existing) {
    await stockCheckerQueue.removeRepeatableByKey(job.key);
  }

  return stockCheckerQueue.add(
    "check-stock",
    {},
    {
      repeat: { every: 6 * 60 * 60 * 1000 }, // every 6 hours
      removeOnComplete: 10,
      removeOnFail: 20,
    },
  );
}

export interface OgImageJobData {
  projectId: string;
}

export async function addOgImageJob(data: OgImageJobData) {
  return ogImageQueue.add("render-og", data, {
    attempts: 2,
    backoff: { type: "fixed", delay: 3_000 },
    removeOnComplete: 50,
    removeOnFail: 100,
  });
}
