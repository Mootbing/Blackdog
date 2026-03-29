import "dotenv/config";

import { Redis } from "ioredis";

import { createAssetPipelineWorker } from "./processors/assetPipeline";
import { createScanProcessorWorker } from "./processors/scanProcessor";
import { createStockCheckerWorker } from "./processors/stockChecker";
import { createOgImageWorker } from "./processors/ogImageRenderer";

const REDIS_URL = process.env.REDIS_URL ?? "redis://localhost:6379";

const connection = new Redis(REDIS_URL, { maxRetriesPerRequest: null });

console.log("[worker] Connecting to Redis at", REDIS_URL);

const workers = [
  createAssetPipelineWorker(connection),
  createScanProcessorWorker(connection),
  createStockCheckerWorker(connection),
  createOgImageWorker(connection),
];

console.log("[worker] Worker service started");
console.log(
  "[worker] Active workers:",
  workers.map((w) => w.name).join(", "),
);

// ---------- Graceful shutdown ----------

async function shutdown(signal: string) {
  console.log(`[worker] Received ${signal}, shutting down gracefully...`);
  await Promise.all(workers.map((w) => w.close()));
  await connection.quit();
  console.log("[worker] All workers closed");
  process.exit(0);
}

process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));
