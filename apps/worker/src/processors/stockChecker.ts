import { Worker, type Job } from "bullmq";
import type { Redis } from "ioredis";

import { prisma } from "@blackdog/db";

// ---------------------------------------------------------------------------
// Vendor availability check (stub)
// ---------------------------------------------------------------------------

interface VendorCheckResult {
  inStock: boolean;
  price: number | null;
}

/**
 * Simulates checking vendor availability.
 * In production, this would call real vendor APIs (Amazon Product Advertising,
 * IKEA API, etc.) to check stock and price.
 */
async function checkVendorAvailability(
  vendorName: string,
  vendorSku: string,
): Promise<VendorCheckResult> {
  // Simulate network latency
  await new Promise((resolve) => setTimeout(resolve, 50 + Math.random() * 100));

  // Stub: 95% chance product is in stock
  const inStock = Math.random() > 0.05;

  // Stub: price fluctuates +/- 5% from base
  const basePriceMultiplier = 0.95 + Math.random() * 0.1;

  return {
    inStock,
    price: inStock ? Math.round(basePriceMultiplier * 100) / 100 : null,
  };
}

// ---------------------------------------------------------------------------
// Main processor
// ---------------------------------------------------------------------------

async function processStockCheck(job: Job) {
  console.log("[stock-checker] Starting stock check run");

  // Fetch all product variants that have active vendor mappings
  const vendorMappings = await prisma.vendorMapping.findMany({
    include: {
      productVariant: true,
    },
  });

  console.log(
    `[stock-checker] Checking ${vendorMappings.length} vendor mappings`,
  );

  let checkedCount = 0;
  let changedCount = 0;
  let errorCount = 0;

  for (const mapping of vendorMappings) {
    try {
      const result = await checkVendorAvailability(
        mapping.vendorName,
        mapping.vendorSku,
      );

      const previousInStock = mapping.productVariant.inStock;
      const stockChanged = previousInStock !== result.inStock;

      if (stockChanged) {
        changedCount++;
      }

      // Update VendorMapping with current price and sync timestamp
      await prisma.vendorMapping.update({
        where: { id: mapping.id },
        data: {
          vendorPrice: result.price,
          lastSyncedAt: new Date(),
        },
      });

      // Update ProductVariant stock status
      await prisma.productVariant.update({
        where: { id: mapping.productVariantId },
        data: { inStock: result.inStock },
      });

      checkedCount++;

      // Update progress periodically
      if (checkedCount % 50 === 0) {
        const progress = Math.round(
          (checkedCount / vendorMappings.length) * 100,
        );
        await job.updateProgress(progress);
      }
    } catch (err) {
      errorCount++;
      console.error(
        `[stock-checker] Error checking ${mapping.vendorName}/${mapping.vendorSku}:`,
        err instanceof Error ? err.message : err,
      );
    }
  }

  await job.updateProgress(100);

  console.log(
    `[stock-checker] Stock check complete: ` +
      `${checkedCount} checked, ${changedCount} changed, ${errorCount} errors`,
  );

  return {
    checkedCount,
    changedCount,
    errorCount,
    totalMappings: vendorMappings.length,
  };
}

// ---------------------------------------------------------------------------
// Worker factory
// ---------------------------------------------------------------------------

export function createStockCheckerWorker(connection: Redis) {
  const worker = new Worker("stock-checker", processStockCheck, {
    connection,
    concurrency: 1, // Only one stock check at a time
  });

  worker.on("completed", (job, result) => {
    console.log(
      `[stock-checker] Job ${job.id} completed:`,
      JSON.stringify(result),
    );
  });

  worker.on("failed", (job, err) => {
    console.error(`[stock-checker] Job ${job?.id} failed:`, err.message);
  });

  return worker;
}
