"use client";

import Image from "next/image";
import { Button, Badge, Tooltip } from "@blackdog/ui";
import { trpc } from "@/lib/trpc";

interface CartItemRowProps {
  item: {
    id: string;
    quantity: number;
    productVariant: {
      id: string;
      name: string;
      price: number | string;
      product: {
        id: string;
        name: string;
        slug: string;
        category: string;
        thumbnail?: string | null;
        dimWidth?: number | null;
        dimHeight?: number | null;
        dimDepth?: number | null;
      };
    };
  };
  deliveryEstimate?: string | null;
  fitCheckStatus?: "FITS" | "TIGHT" | "NO_FIT" | null;
}

export function CartItemRow({ item, deliveryEstimate, fitCheckStatus }: CartItemRowProps) {
  const utils = trpc.useUtils();

  const updateQuantity = trpc.cart.updateQuantity.useMutation({
    onSuccess: () => utils.cart.get.invalidate(),
  });

  const removeItem = trpc.cart.remove.useMutation({
    onSuccess: () => utils.cart.get.invalidate(),
  });

  const price = typeof item.productVariant.price === "string"
    ? parseFloat(item.productVariant.price)
    : item.productVariant.price;

  const lineTotal = price * item.quantity;

  return (
    <div className="flex gap-4 rounded-lg border border-border dark:border-gray-700 bg-white dark:bg-gray-900 p-4">
      {/* Thumbnail */}
      <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-md bg-gray-100 dark:bg-gray-800">
        {item.productVariant.product.thumbnail ? (
          <Image
            src={item.productVariant.product.thumbnail}
            alt={item.productVariant.product.name}
            fill
            className="object-cover"
          />
        ) : (
          <div className="flex h-full items-center justify-center text-gray-300">
            <svg className="h-8 w-8" fill="none" viewBox="0 0 24 24" strokeWidth={1} stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" d="m21 7.5-9-5.25L3 7.5m18 0-9 5.25m9-5.25v9l-9 5.25M3 7.5l9 5.25M3 7.5v9l9 5.25m0-9v9" />
            </svg>
          </div>
        )}
      </div>

      {/* Details */}
      <div className="flex min-w-0 flex-1 flex-col justify-between">
        <div>
          <h3 className="truncate text-sm font-medium text-gray-900 dark:text-gray-100">
            {item.productVariant.product.name}
          </h3>
          <p className="text-xs text-gray-500 dark:text-gray-400">{item.productVariant.name}</p>
        </div>

        <div className="flex items-center gap-3">
          {/* Delivery Estimate */}
          {deliveryEstimate && (
            <Badge variant="secondary" className="text-[10px]">
              Est. {deliveryEstimate}
            </Badge>
          )}

          {/* Fit Check Status */}
          {fitCheckStatus && (
            <Tooltip
              content={
                fitCheckStatus === "FITS"
                  ? "Fits through all doorways"
                  : fitCheckStatus === "TIGHT"
                    ? "Tight fit - may need careful maneuvering"
                    : "May not fit through doorways"
              }
            >
              <span className="inline-flex items-center">
                {fitCheckStatus === "FITS" && (
                  <svg className="h-4 w-4 text-success" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75 11.25 15 15 9.75M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z" />
                  </svg>
                )}
                {fitCheckStatus === "TIGHT" && (
                  <svg className="h-4 w-4 text-warning" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126ZM12 15.75h.007v.008H12v-.008Z" />
                  </svg>
                )}
                {fitCheckStatus === "NO_FIT" && (
                  <svg className="h-4 w-4 text-destructive" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" d="m9.75 9.75 4.5 4.5m0-4.5-4.5 4.5M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z" />
                  </svg>
                )}
              </span>
            </Tooltip>
          )}
        </div>
      </div>

      {/* Price + Quantity + Remove */}
      <div className="flex flex-col items-end justify-between">
        <p className="text-sm font-semibold text-gray-900 dark:text-gray-100">
          ${lineTotal.toFixed(2)}
        </p>

        <div className="flex items-center gap-2">
          {/* Quantity Selector */}
          <div className="flex items-center rounded-md border border-border dark:border-gray-700">
            <button
              onClick={() => {
                if (item.quantity > 1) {
                  updateQuantity.mutate({
                    cartItemId: item.id,
                    quantity: item.quantity - 1,
                  });
                }
              }}
              disabled={item.quantity <= 1 || updateQuantity.isPending}
              className="px-2 py-1 text-gray-500 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-gray-800 dark:bg-gray-800/50 disabled:opacity-50"
            >
              -
            </button>
            <span className="min-w-[2rem] text-center text-sm tabular-nums">
              {item.quantity}
            </span>
            <button
              onClick={() =>
                updateQuantity.mutate({
                  cartItemId: item.id,
                  quantity: item.quantity + 1,
                })
              }
              disabled={updateQuantity.isPending}
              className="px-2 py-1 text-gray-500 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-gray-800 dark:bg-gray-800/50 disabled:opacity-50"
            >
              +
            </button>
          </div>

          {/* Remove */}
          <button
            onClick={() => removeItem.mutate({ cartItemId: item.id })}
            disabled={removeItem.isPending}
            className="rounded-md p-1 text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800 dark:bg-gray-800 hover:text-destructive"
          >
            <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" d="m14.74 9-.346 9m-4.788 0L9.26 9m9.968-3.21c.342.052.682.107 1.022.166m-1.022-.165L18.16 19.673a2.25 2.25 0 0 1-2.244 2.077H8.084a2.25 2.25 0 0 1-2.244-2.077L4.772 5.79m14.456 0a48.108 48.108 0 0 0-3.478-.397m-12 .562c.34-.059.68-.114 1.022-.165m0 0a48.11 48.11 0 0 1 3.478-.397m7.5 0v-.916c0-1.18-.91-2.164-2.09-2.201a51.964 51.964 0 0 0-3.32 0c-1.18.037-2.09 1.022-2.09 2.201v.916m7.5 0a48.667 48.667 0 0 0-7.5 0" />
            </svg>
          </button>
        </div>
      </div>
    </div>
  );
}
