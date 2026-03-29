"use client";

import Image from "next/image";
import { Button, Badge } from "@milkdog/ui";

interface ProductCardProps {
  product: {
    id: string;
    name: string;
    thumbnail?: string | null;
    priceMin: number;
    priceMax: number;
    dimWidth?: number | null;
    dimHeight?: number | null;
    dimDepth?: number | null;
    category: string;
    vendorNames?: string[];
  };
  onPlace?: (productId: string) => void;
}

export function ProductCard({ product, onPlace }: ProductCardProps) {
  const priceDisplay =
    product.priceMin === product.priceMax
      ? `$${product.priceMin.toFixed(0)}`
      : `$${product.priceMin.toFixed(0)} - $${product.priceMax.toFixed(0)}`;

  const dimensions = [product.dimWidth, product.dimHeight, product.dimDepth]
    .filter((d): d is number => d != null)
    .map((d) => `${d}"`)
    .join(" x ");

  return (
    <div className="group overflow-hidden rounded-lg border border-border bg-white transition-all hover:border-primary-200 hover:shadow-sm">
      <div className="relative aspect-square overflow-hidden bg-gray-100">
        {product.thumbnail ? (
          <Image
            src={product.thumbnail}
            alt={product.name}
            fill
            className="object-cover transition-transform group-hover:scale-105"
            sizes="(max-width: 640px) 50vw, 200px"
          />
        ) : (
          <div className="flex h-full items-center justify-center text-gray-300">
            <svg className="h-10 w-10" fill="none" viewBox="0 0 24 24" strokeWidth={1} stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" d="m21 7.5-9-5.25L3 7.5m18 0-9 5.25m9-5.25v9l-9 5.25M3 7.5l9 5.25M3 7.5v9l9 5.25m0-9v9" />
            </svg>
          </div>
        )}
      </div>

      <div className="p-3">
        <h4 className="truncate text-sm font-medium text-gray-900">{product.name}</h4>
        <p className="mt-0.5 text-sm font-semibold text-primary">{priceDisplay}</p>

        {dimensions && (
          <p className="mt-1 text-xs text-gray-500">{dimensions}</p>
        )}

        {product.vendorNames && product.vendorNames.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-1">
            {product.vendorNames.slice(0, 2).map((vendor) => (
              <Badge key={vendor} variant="secondary" className="text-[10px]">
                {vendor}
              </Badge>
            ))}
          </div>
        )}

        <Button
          size="sm"
          variant="outline"
          className="mt-3 w-full text-xs"
          onClick={() => onPlace?.(product.id)}
        >
          Place in Scene
        </Button>
      </div>
    </div>
  );
}
