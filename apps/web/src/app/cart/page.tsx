"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Button } from "@blackdog/ui";
import { useCartStore, type CartItem } from "@/lib/cartStore";

function CartItemRow({ item }: { item: CartItem }) {
  const { updateQuantity, removeItem } = useCartStore();

  const lineTotal = item.price * item.quantity;

  return (
    <div className="flex gap-4 rounded-lg border border-border dark:border-gray-700 bg-white dark:bg-gray-900 p-4">
      {/* Thumbnail */}
      <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-md bg-gray-100 dark:bg-gray-800">
        {item.thumbnail ? (
          <img
            src={`/api/img?url=${encodeURIComponent(item.thumbnail)}`}
            alt={item.name}
            className="h-full w-full object-contain p-1"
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
          <h3 className="line-clamp-2 text-sm font-medium text-gray-900 dark:text-gray-100">
            {item.name}
          </h3>
          <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
            ${item.price.toFixed(2)} each
          </p>
        </div>

        {item.url && (
          <a
            href={item.url}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-1 inline-flex items-center gap-1 text-xs text-amber-600 dark:text-amber-400 hover:underline"
          >
            <svg className="h-3 w-3" viewBox="0 0 24 24" fill="currentColor">
              <path d="M.045 18.02c.072-.116.187-.124.348-.022 2.344 1.476 4.895 2.216 7.652 2.216 5.463 0 9.882-3.976 10.74-9.348l1.015-.164c-.093.553-.224 1.092-.394 1.614a12.255 12.255 0 01-4.213 5.88A12.152 12.152 0 018.047 21.5a12.14 12.14 0 01-7.466-2.566c-.247-.194-.305-.393-.173-.597l.637-.317zM21.054 13.12c-.116.072-.188-.022-.348-.116-2.344-1.476-4.895-2.216-7.652-2.216-5.463 0-9.882 3.976-10.74 9.348l-1.015.164c.093-.553.224-1.092.394-1.614a12.255 12.255 0 014.213-5.88A12.152 12.152 0 0113.953 9.5a12.14 12.14 0 017.466 2.566c.247.194.305.393.173.597l-.538.457z" />
            </svg>
            View on Amazon
          </a>
        )}
      </div>

      {/* Price + Quantity + Remove */}
      <div className="flex flex-col items-end justify-between">
        <p className="text-sm font-semibold text-gray-900 dark:text-gray-100">
          ${lineTotal.toFixed(2)}
        </p>

        <div className="flex items-center gap-2">
          <div className="flex items-center rounded-md border border-border dark:border-gray-700">
            <button
              onClick={() => updateQuantity(item.id, item.quantity - 1)}
              disabled={item.quantity <= 1}
              className="px-2 py-1 text-gray-500 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-gray-800 disabled:opacity-50"
            >
              -
            </button>
            <span className="min-w-[2rem] text-center text-sm tabular-nums">
              {item.quantity}
            </span>
            <button
              onClick={() => updateQuantity(item.id, item.quantity + 1)}
              className="px-2 py-1 text-gray-500 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-gray-800"
            >
              +
            </button>
          </div>

          <button
            onClick={() => removeItem(item.id)}
            className="rounded-md p-1 text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800 hover:text-destructive"
            title="Remove item"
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

export default function CartPage() {
  const { items, getTotal, getItemCount, clearCart } = useCartStore();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  if (!mounted) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-gray-200 dark:border-gray-700 border-t-primary" />
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-16 text-center sm:px-6 lg:px-8">
        <svg className="mx-auto h-16 w-16 text-gray-300" fill="none" viewBox="0 0 24 24" strokeWidth={1} stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 3h1.386c.51 0 .955.343 1.087.835l.383 1.437M7.5 14.25a3 3 0 0 0-3 3h15.75m-12.75-3h11.218c1.121-2.3 2.1-4.684 2.924-7.138a60.114 60.114 0 0 0-16.536-1.84M7.5 14.25 5.106 5.272M6 20.25a.75.75 0 1 1-1.5 0 .75.75 0 0 1 1.5 0Zm12.75 0a.75.75 0 1 1-1.5 0 .75.75 0 0 1 1.5 0Z" />
        </svg>
        <h1 className="mt-4 text-xl font-bold text-gray-900 dark:text-gray-100">Your cart is empty</h1>
        <p className="mt-2 text-sm text-gray-600 dark:text-gray-400">Browse the catalog and add furniture to your cart.</p>
        <Link href="/projects">
          <Button className="mt-6">Browse Projects</Button>
        </Link>
      </div>
    );
  }

  const subtotal = getTotal();
  const itemCount = getItemCount();

  const amazonItems = items.filter((i) => i.url);
  const allHaveUrls = amazonItems.length === items.length;

  const handleBuyAllOnAmazon = () => {
    // Open each Amazon product page in a new tab
    for (const item of amazonItems) {
      if (item.url) {
        window.open(item.url, "_blank", "noopener,noreferrer");
      }
    }
  };

  const handleBuySingle = (url: string) => {
    window.open(url, "_blank", "noopener,noreferrer");
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-gray-100">Shopping List</h1>
          <p className="mt-1 text-sm text-gray-600 dark:text-gray-400">
            {itemCount} item{itemCount !== 1 ? "s" : ""} &middot; All products from Amazon
          </p>
        </div>
        <button
          onClick={() => {
            if (window.confirm("Remove all items from your list?")) {
              clearCart();
            }
          }}
          className="text-sm text-gray-500 dark:text-gray-400 hover:text-destructive"
        >
          Clear all
        </button>
      </div>

      <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-3">
        {/* Cart Items */}
        <div className="space-y-4 lg:col-span-2">
          {items.map((item) => (
            <CartItemRow key={item.id} item={item} />
          ))}
        </div>

        {/* Summary */}
        <div className="lg:col-span-1">
          <div className="sticky top-24 rounded-lg border border-border dark:border-gray-700 bg-white dark:bg-gray-900 p-6">
            <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100">
              Summary
            </h2>

            <div className="mt-4 space-y-3">
              <div className="flex justify-between text-sm">
                <span className="text-gray-600 dark:text-gray-400">Items</span>
                <span className="font-medium text-gray-900 dark:text-gray-100">
                  {itemCount}
                </span>
              </div>
              <div className="border-t border-border dark:border-gray-700 pt-3">
                <div className="flex justify-between">
                  <span className="text-base font-semibold text-gray-900 dark:text-gray-100">
                    Estimated Total
                  </span>
                  <span className="text-base font-semibold text-gray-900 dark:text-gray-100">
                    ${subtotal.toFixed(2)}
                  </span>
                </div>
                <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                  Prices may vary on Amazon. Tax calculated at checkout.
                </p>
              </div>
            </div>

            {/* Buy All on Amazon */}
            <button
              onClick={handleBuyAllOnAmazon}
              disabled={amazonItems.length === 0}
              className="mt-6 flex w-full items-center justify-center gap-2 rounded-lg bg-[#FF9900] px-4 py-3 text-sm font-bold text-black transition-colors hover:bg-[#e68a00] disabled:opacity-50"
            >
              <svg className="h-5 w-5" viewBox="0 0 24 24" fill="currentColor">
                <path d="M.045 18.02c.072-.116.187-.124.348-.022 2.344 1.476 4.895 2.216 7.652 2.216 5.463 0 9.882-3.976 10.74-9.348l1.015-.164c-.093.553-.224 1.092-.394 1.614a12.255 12.255 0 01-4.213 5.88A12.152 12.152 0 018.047 21.5a12.14 12.14 0 01-7.466-2.566c-.247-.194-.305-.393-.173-.597l.637-.317zM21.054 13.12c-.116.072-.188-.022-.348-.116-2.344-1.476-4.895-2.216-7.652-2.216-5.463 0-9.882 3.976-10.74 9.348l-1.015.164c.093-.553.224-1.092.394-1.614a12.255 12.255 0 014.213-5.88A12.152 12.152 0 0113.953 9.5a12.14 12.14 0 017.466 2.566c.247.194.305.393.173.597l-.538.457z" />
              </svg>
              Buy All on Amazon ({amazonItems.length} items)
            </button>

            {!allHaveUrls && (
              <p className="mt-2 text-center text-xs text-amber-600 dark:text-amber-400">
                {items.length - amazonItems.length} item{items.length - amazonItems.length !== 1 ? "s" : ""} not available on Amazon
              </p>
            )}

            {/* Individual Buy Links */}
            <div className="mt-6 space-y-2">
              <p className="text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                Or buy individually
              </p>
              {items.map((item) => (
                <div key={item.id} className="flex items-center justify-between text-sm">
                  <span className="truncate text-gray-700 dark:text-gray-300 mr-2">
                    {item.name}
                  </span>
                  {item.url ? (
                    <button
                      onClick={() => handleBuySingle(item.url!)}
                      className="shrink-0 text-xs font-medium text-amber-600 dark:text-amber-400 hover:underline"
                    >
                      Buy ${item.price.toFixed(0)}
                    </button>
                  ) : (
                    <span className="shrink-0 text-xs text-gray-400">N/A</span>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
