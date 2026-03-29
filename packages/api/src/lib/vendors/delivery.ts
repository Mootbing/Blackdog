import type { DeliveryEstimate, DeliveryTimeline } from "@blackdog/types";
import type { PrismaClient } from "@blackdog/db";

/**
 * Get delivery estimate for a single product variant by aggregating
 * estimates from all vendor mappings.
 */
export async function getDeliveryEstimate(
  db: PrismaClient,
  productVariantId: string,
): Promise<DeliveryEstimate[]> {
  const mappings = await db.vendorMapping.findMany({
    where: { productVariantId },
  });

  return mappings.map((m) => ({
    productVariantId,
    vendorName: m.vendorName,
    minDays: m.deliveryMinDays,
    maxDays: m.deliveryMaxDays,
    note: m.deliveryNote,
    estimatedArrival:
      m.deliveryMaxDays != null
        ? new Date(Date.now() + m.deliveryMaxDays * 24 * 60 * 60 * 1000)
        : null,
  }));
}

/**
 * Get a delivery timeline for a list of product variant IDs.
 * Finds the best (fastest) vendor for each item and computes
 * the overall timeline bottleneck.
 */
export async function getDeliveryTimeline(
  db: PrismaClient,
  productVariantIds: string[],
): Promise<DeliveryTimeline> {
  const allEstimates: DeliveryEstimate[] = [];

  for (const variantId of productVariantIds) {
    const estimates = await getDeliveryEstimate(db, variantId);
    if (estimates.length > 0) {
      // Pick the fastest vendor (lowest maxDays)
      const sorted = estimates
        .filter((e) => e.maxDays != null)
        .sort((a, b) => (a.maxDays ?? Infinity) - (b.maxDays ?? Infinity));

      allEstimates.push(sorted[0] ?? estimates[0]!);
    } else {
      // No vendor mappings — push a placeholder
      allEstimates.push({
        productVariantId: variantId,
        vendorName: "unknown",
        minDays: null,
        maxDays: null,
        note: "No vendor mapping found",
        estimatedArrival: null,
      });
    }
  }

  const allEstimated = allEstimates.every((e) => e.maxDays != null);

  // Find the bottleneck (latest arrival)
  let lastArrival: Date | null = null;
  let bottleneckItem: DeliveryEstimate | null = null;

  for (const est of allEstimates) {
    if (est.estimatedArrival && (!lastArrival || est.estimatedArrival > lastArrival)) {
      lastArrival = est.estimatedArrival;
      bottleneckItem = est;
    }
  }

  return {
    items: allEstimates,
    lastArrival,
    bottleneckItem,
    allEstimated,
  };
}
