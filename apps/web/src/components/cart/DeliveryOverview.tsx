"use client";

interface DeliveryItem {
  productVariantId: string;
  name: string;
  estimatedDays: number | null;
  estimatedArrival: string | null;
}

interface DeliveryOverviewProps {
  items: DeliveryItem[];
  lastArrival: string | null;
  bottleneckItem: string | null;
  allEstimated: boolean;
}

export function DeliveryOverview({
  items,
  lastArrival,
  bottleneckItem,
  allEstimated,
}: DeliveryOverviewProps) {
  if (items.length === 0) return null;

  const today = new Date();
  const lastDate = lastArrival ? new Date(lastArrival) : null;
  const totalDays = lastDate
    ? Math.ceil((lastDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24))
    : 0;

  return (
    <div className="rounded-lg border border-border dark:border-gray-700 bg-white dark:bg-gray-900 p-4">
      <h3 className="text-sm font-semibold text-gray-900 dark:text-gray-100">Delivery Timeline</h3>

      {!allEstimated && (
        <p className="mt-1 text-xs text-warning">
          Some items don&apos;t have delivery estimates yet.
        </p>
      )}

      {/* Timeline Bar */}
      <div className="relative mt-4">
        <div className="h-2 w-full rounded-full bg-gray-100 dark:bg-gray-800">
          {/* Progress fill */}
          <div className="h-2 rounded-full bg-gradient-to-r from-primary-400 to-primary" style={{ width: "100%" }} />
        </div>

        {/* Item dots */}
        <div className="relative mt-1">
          {items
            .filter((item) => item.estimatedDays != null)
            .map((item) => {
              const position =
                totalDays > 0 && item.estimatedDays
                  ? (item.estimatedDays / totalDays) * 100
                  : 0;
              const isBottleneck = item.productVariantId === bottleneckItem;

              return (
                <div
                  key={item.productVariantId}
                  className="absolute -top-3 -translate-x-1/2"
                  style={{ left: `${Math.min(position, 100)}%` }}
                >
                  <div
                    className={`h-4 w-4 rounded-full border-2 ${
                      isBottleneck
                        ? "border-warning bg-warning"
                        : "border-primary bg-primary"
                    }`}
                    title={`${item.name}: ${item.estimatedDays} days`}
                  />
                </div>
              );
            })}
        </div>

        {/* Labels */}
        <div className="mt-3 flex justify-between text-xs text-gray-500">
          <span>Today</span>
          {lastArrival && (
            <span>
              {new Date(lastArrival).toLocaleDateString("en-US", {
                month: "short",
                day: "numeric",
              })}
            </span>
          )}
        </div>
      </div>

      {/* Summary */}
      <div className="mt-4 rounded-md bg-gray-50 dark:bg-gray-800 p-3">
        {lastDate ? (
          <p className="text-xs text-gray-600 dark:text-gray-400">
            All items estimated to arrive by{" "}
            <span className="font-medium text-gray-900 dark:text-gray-100">
              {lastDate.toLocaleDateString("en-US", {
                weekday: "long",
                month: "long",
                day: "numeric",
              })}
            </span>{" "}
            ({totalDays} days from now).
          </p>
        ) : (
          <p className="text-xs text-gray-600 dark:text-gray-400">
            Delivery estimates are being calculated.
          </p>
        )}

        {bottleneckItem && (
          <p className="mt-1 text-xs text-warning">
            Bottleneck: {items.find((i) => i.productVariantId === bottleneckItem)?.name ?? "Unknown item"} has the longest delivery time.
          </p>
        )}
      </div>
    </div>
  );
}
