"use client";

import { useState, useCallback } from "react";
import { Badge } from "@blackdog/ui";
import { useCartStore } from "@/lib/cartStore";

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
}

export function ProductCard({ product, onPlace }: ProductCardProps) {
  const addItem = useCartStore((s) => s.addItem);
  const [added, setAdded] = useState(false);
  const [dragging, setDragging] = useState(false);

  const handleAddToCart = () => {
    addItem({
      id: product.asin ?? product.id,
      name: product.name,
      price: product.price,
      thumbnail: product.thumbnail,
      url: product.url ?? "",
    });
    setAdded(true);
    setTimeout(() => setAdded(false), 1500);
  };

  const handleDragStart = useCallback(
    (e: React.DragEvent) => {
      setDragging(true);
      // Store product data in the drag event
      e.dataTransfer.setData("application/json", JSON.stringify(product));
      e.dataTransfer.effectAllowed = "copy";

      // Create a small drag preview
      const img = new Image();
      if (product.thumbnail) {
        img.src = product.thumbnail.includes("amazon.com")
          ? `/api/img?url=${encodeURIComponent(product.thumbnail)}`
          : product.thumbnail;
      }
      img.width = 60;
      img.height = 60;
      try {
        e.dataTransfer.setDragImage(img, 30, 30);
      } catch {
        // setDragImage may fail if image not loaded yet
      }
    },
    [product],
  );

  const handleDragEnd = useCallback(() => {
    setDragging(false);
  }, []);

  const vendorLabel =
    product.vendor === "ikea"
      ? "IKEA"
      : product.vendor === "walmart"
        ? "Walmart"
        : product.vendor === "target"
          ? "Target"
          : "View";

  return (
    <div
      draggable
      onDragStart={handleDragStart}
      onDragEnd={handleDragEnd}
      className={`group flex flex-col overflow-hidden rounded-lg border transition-shadow cursor-grab active:cursor-grabbing ${
        dragging
          ? "border-primary shadow-lg opacity-60 scale-95"
          : "border-border dark:border-gray-700 hover:shadow-md"
      } bg-white dark:bg-gray-900`}
    >
      {/* Thumbnail */}
      <div className="relative aspect-square overflow-hidden bg-gray-50 dark:bg-gray-800/50">
        {product.thumbnail ? (
          <img
            src={
              product.thumbnail.includes("amazon.com")
                ? `/api/img?url=${encodeURIComponent(product.thumbnail)}`
                : product.thumbnail
            }
            alt={product.name}
            className="h-full w-full object-contain p-2 transition-transform group-hover:scale-105"
            loading="lazy"
            draggable={false}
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

        {/* Drag hint */}
        <div className="absolute inset-0 flex items-center justify-center bg-black/0 opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none">
          <span className="bg-black/70 text-white text-[10px] px-2 py-1 rounded-full font-medium">
            Drag to place
          </span>
        </div>
      </div>

      {/* Info */}
      <div className="flex flex-1 flex-col p-2">
        <p
          className="line-clamp-2 text-xs font-medium text-gray-900 dark:text-gray-100"
          title={product.name}
        >
          {product.name}
        </p>

        <div className="mt-1 flex items-center gap-1">
          {product.price > 0 ? (
            <span className="text-sm font-bold text-gray-900 dark:text-gray-100">
              ${product.price.toFixed(2)}
            </span>
          ) : (
            <span className="text-xs text-gray-400">Price unavailable</span>
          )}
        </div>

        {product.rating ? (
          <div className="mt-0.5 flex items-center gap-1">
            <span className="text-yellow-500">
              {"★".repeat(Math.round(product.rating))}
            </span>
            <span className="text-[10px] text-gray-400">{product.rating}</span>
          </div>
        ) : null}

        <div className="mt-2 flex gap-1">
          {product.url && (
            <a
              href={product.url}
              target="_blank"
              rel="noopener noreferrer"
              className="flex-1 inline-flex items-center justify-center rounded-md border border-border dark:border-gray-700 px-2 py-1 text-[10px] font-medium text-gray-500 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-gray-800"
              onClick={(e) => e.stopPropagation()}
              draggable={false}
            >
              {vendorLabel}
            </a>
          )}
          <button
            onClick={(e) => {
              e.stopPropagation();
              handleAddToCart();
            }}
            disabled={product.price <= 0}
            className="inline-flex items-center justify-center rounded-md border border-border dark:border-gray-700 px-1.5 text-gray-500 dark:text-gray-400 transition-colors hover:bg-gray-50 dark:hover:bg-gray-800 hover:text-primary disabled:opacity-30 disabled:cursor-not-allowed"
            title={added ? "Added!" : "Add to cart"}
            draggable={false}
          >
            {added ? (
              <svg className="h-3.5 w-3.5 text-green-500" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" />
              </svg>
            ) : (
              <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 3h1.386c.51 0 .955.343 1.087.835l.383 1.437M7.5 14.25a3 3 0 0 0-3 3h15.75m-12.75-3h11.218c1.121-2.3 2.1-4.684 2.924-7.138a60.114 60.114 0 0 0-16.536-1.84M7.5 14.25 5.106 5.272M6 20.25a.75.75 0 1 1-1.5 0 .75.75 0 0 1 1.5 0Zm12.75 0a.75.75 0 1 1-1.5 0 .75.75 0 0 1 1.5 0Z" />
              </svg>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
