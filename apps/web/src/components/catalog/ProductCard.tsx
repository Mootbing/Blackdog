"use client";

import { Button, Badge } from "@blackdog/ui";

interface Product {
  id: string;
  asin?: string;
  name: string;
  price: number;
  thumbnail: string;
  url?: string;
  modelUrl?: string | null;
  rating?: number | null;
  vendor?: string;
}

interface ProductCardProps {
  product: Product;
  onPlace?: (product: Product) => void;
}

export function ProductCard({ product, onPlace }: ProductCardProps) {
  return (
    <div className="group flex flex-col overflow-hidden rounded-lg border border-border bg-white transition-shadow hover:shadow-md">
      {/* Thumbnail */}
      <div className="relative aspect-square overflow-hidden bg-gray-50">
        {product.thumbnail ? (
          <img
            src={`/api/img?url=${encodeURIComponent(product.thumbnail)}`}
            alt={product.name}
            className="h-full w-full object-contain p-2 transition-transform group-hover:scale-105"
            loading="lazy"
          />
        ) : (
          <div className="flex h-full items-center justify-center text-gray-300">
            <svg
              className="h-10 w-10"
              fill="none"
              viewBox="0 0 24 24"
              strokeWidth={1}
              stroke="currentColor"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="m21 7.5-9-5.25L3 7.5m18 0-9 5.25m9-5.25v9l-9 5.25M3 7.5l9 5.25M3 7.5v9l9 5.25m0-9v9"
              />
            </svg>
          </div>
        )}

        {product.modelUrl && (
          <Badge
            variant="success"
            className="absolute right-1 top-1 text-[10px]"
          >
            3D
          </Badge>
        )}
      </div>

      {/* Info */}
      <div className="flex flex-1 flex-col p-2">
        <p
          className="line-clamp-2 text-xs font-medium text-gray-900"
          title={product.name}
        >
          {product.name}
        </p>

        <div className="mt-1 flex items-center gap-1">
          {product.price > 0 ? (
            <span className="text-sm font-bold text-gray-900">
              ${product.price.toFixed(2)}
            </span>
          ) : (
            <span className="text-xs text-gray-400">Price unavailable</span>
          )}
        </div>

        {product.rating && (
          <div className="mt-0.5 flex items-center gap-1">
            <span className="text-yellow-500">
              {"★".repeat(Math.round(product.rating))}
            </span>
            <span className="text-[10px] text-gray-400">{product.rating}</span>
          </div>
        )}

        <div className="mt-2 flex gap-1">
          <Button
            size="sm"
            className="flex-1 text-[10px]"
            onClick={() => onPlace?.(product)}
          >
            Place
          </Button>
          {product.url && (
            <a
              href={product.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center rounded-md border border-border px-2 text-[10px] text-gray-500 hover:bg-gray-50"
            >
              View
            </a>
          )}
        </div>
      </div>
    </div>
  );
}
