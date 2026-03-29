"use client";

import Image from "next/image";
import { Button, Badge } from "@blackdog/ui";

interface ItemInfoCardProps {
  item: {
    id: string;
    name: string;
    thumbnail?: string | null;
    price: number;
    currency?: string;
    dimWidth?: number | null;
    dimHeight?: number | null;
    dimDepth?: number | null;
    vendorName?: string;
    vendorUrl?: string;
    productVariantId?: string;
  };
  onClose: () => void;
  onAddToCart?: (productVariantId: string) => void;
}

export function ItemInfoCard({ item, onClose, onAddToCart }: ItemInfoCardProps) {
  const dimensions = [item.dimWidth, item.dimHeight, item.dimDepth]
    .filter((d): d is number => d != null)
    .map((d) => `${d}"`)
    .join(" x ");

  const formattedPrice = new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: item.currency ?? "USD",
  }).format(item.price);

  return (
    <div className="absolute right-4 top-4 z-10 w-72 animate-slide-in-from-right rounded-xl border border-border dark:border-gray-700 bg-white dark:bg-gray-900 shadow-xl">
      {/* Close button */}
      <button
        onClick={onClose}
        className="absolute right-2 top-2 z-10 rounded-full bg-white dark:bg-gray-900/80 p-1 text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800 dark:bg-gray-800 hover:text-gray-700 dark:text-gray-300"
      >
        <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" d="M6 18 18 6M6 6l12 12" />
        </svg>
      </button>

      {/* Thumbnail */}
      <div className="relative aspect-square w-full overflow-hidden rounded-t-xl bg-gray-100 dark:bg-gray-800">
        {item.thumbnail ? (
          <Image
            src={item.thumbnail}
            alt={item.name}
            fill
            className="object-cover"
          />
        ) : (
          <div className="flex h-full items-center justify-center text-gray-300">
            <svg className="h-12 w-12" fill="none" viewBox="0 0 24 24" strokeWidth={1} stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" d="m21 7.5-9-5.25L3 7.5m18 0-9 5.25m9-5.25v9l-9 5.25M3 7.5l9 5.25M3 7.5v9l9 5.25m0-9v9" />
            </svg>
          </div>
        )}
      </div>

      {/* Info */}
      <div className="p-4">
        <h3 className="text-sm font-semibold text-gray-900 dark:text-gray-100">{item.name}</h3>
        <p className="mt-1 text-lg font-bold text-primary">{formattedPrice}</p>

        {dimensions && (
          <p className="mt-2 text-xs text-gray-500 dark:text-gray-400">
            Dimensions: {dimensions}
          </p>
        )}

        {item.vendorName && (
          <Badge variant="secondary" className="mt-2 text-xs">
            {item.vendorName}
          </Badge>
        )}

        <div className="mt-4 space-y-2">
          {item.vendorUrl && (
            <a
              href={item.vendorUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="block"
            >
              <Button variant="outline" size="sm" className="w-full text-xs">
                View on {item.vendorName ?? "Retailer"}
              </Button>
            </a>
          )}

          {item.productVariantId && onAddToCart && (
            <Button
              size="sm"
              className="w-full text-xs"
              onClick={() => onAddToCart(item.productVariantId!)}
            >
              Add to Cart
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
