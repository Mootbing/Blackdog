"use client";

import { Badge } from "@blackdog/ui";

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
  dimensions?: { width: number; height: number; depth: number } | null;
}

interface ProductCardProps {
  product: Product;
  onPlace?: (product: Product) => void;
  onDragStart?: (product: Product) => void;
}

export function ProductCard({ product, onPlace, onDragStart }: ProductCardProps) {
  const vendorLabel =
    product.vendor === "ikea"
      ? "IKEA"
      : product.vendor === "walmart"
        ? "Walmart"
        : product.vendor === "target"
          ? "Target"
          : "View";

  const imgSrc = product.thumbnail
    ? product.thumbnail.includes("amazon.com") || product.thumbnail.includes("ikea.com")
      ? `/api/img?url=${encodeURIComponent(product.thumbnail)}`
      : product.thumbnail
    : "";

  return (
    <div
      draggable
      onDragStart={(e) => {
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', product.id);
        onDragStart?.(product);
      }}
      className="group flex flex-col overflow-hidden rounded-lg border border-border bg-white transition-all hover:shadow-md hover:border-primary/50 cursor-grab active:cursor-grabbing"
    >
      {/* Thumbnail */}
      <div className="relative aspect-square overflow-hidden bg-[#f7f7f7]">
        {imgSrc ? (
          <img
            src={imgSrc}
            alt={product.name}
            className="h-full w-full object-contain p-2 transition-transform group-hover:scale-105"
            loading="lazy"
            draggable={false}
          />
        ) : (
          <div className="flex h-full items-center justify-center text-[#b0b0b0]">
            <svg className="h-10 w-10" fill="none" viewBox="0 0 24 24" strokeWidth={1} stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" d="m21 7.5-9-5.25L3 7.5m18 0-9 5.25m9-5.25v9l-9 5.25M3 7.5l9 5.25M3 7.5v9l9 5.25m0-9v9" />
            </svg>
          </div>
        )}

        {product.modelUrl && (
          <Badge variant="success" className="absolute right-1 top-1 text-[10px]">
            3D
          </Badge>
        )}

        {/* Drag hint */}
        <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none">
          <span className="bg-black/70 text-white text-[10px] px-2 py-1 rounded-full font-medium">
            Drag to place
          </span>
        </div>
      </div>

      {/* Info */}
      <div className="flex flex-1 flex-col p-2">
        <p className="line-clamp-2 text-xs font-medium text-[#222222]" title={product.name}>
          {product.name}
        </p>

        <div className="mt-1 flex items-center gap-1">
          {product.price > 0 ? (
            <span className="text-sm font-bold text-[#222222]">
              ${product.price.toFixed(2)}
            </span>
          ) : (
            <span className="text-xs text-[#b0b0b0]">Price unavailable</span>
          )}
        </div>

        {product.rating ? (
          <div className="mt-0.5 flex items-center gap-1">
            <span className="text-yellow-500">{"★".repeat(Math.round(product.rating))}</span>
            <span className="text-[10px] text-[#b0b0b0]">{product.rating}</span>
          </div>
        ) : null}

        {product.url && (
          <div className="mt-2" onClick={(e) => e.stopPropagation()}>
            <a
              href={product.url}
              target="_blank"
              rel="noopener noreferrer"
              draggable={false}
              onMouseDown={(e) => e.stopPropagation()}
              className="inline-flex w-full items-center justify-center rounded-md border border-border px-2 py-1 text-[10px] font-medium text-[#717171] hover:bg-[#f7f7f7]"
            >
              {vendorLabel}
            </a>
          </div>
        )}
      </div>
    </div>
  );
}
