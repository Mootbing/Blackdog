"use client";

import { useSession } from "next-auth/react";
import { Button, Spinner } from "@blackdog/ui";
import { trpc } from "@/lib/trpc";
import { CartItemRow } from "@/components/cart/CartItemRow";
import { DeliveryOverview } from "@/components/cart/DeliveryOverview";

export default function CartPage() {
  const { status } = useSession();

  const { data: cart, isLoading: cartLoading } = trpc.cart.get.useQuery(
    undefined,
    { enabled: status === "authenticated" },
  );

  const { data: deliveryData } = trpc.cart.getDeliveryEstimates.useQuery(
    undefined,
    { enabled: status === "authenticated" && (cart?.items?.length ?? 0) > 0 },
  );

  const checkoutMutation = trpc.cart.checkout.useMutation({
    onSuccess: (data) => {
      if (data.url) {
        window.location.href = data.url;
      }
    },
  });

  if (status === "loading" || cartLoading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <Spinner size="lg" />
      </div>
    );
  }

  if (status === "unauthenticated") {
    return (
      <div className="mx-auto max-w-7xl px-4 py-16 text-center sm:px-6 lg:px-8">
        <h1 className="text-2xl font-bold text-gray-900">Sign in to view your cart</h1>
        <p className="mt-2 text-gray-600">
          Create an account or sign in to manage your shopping cart.
        </p>
      </div>
    );
  }

  if (!cart || cart.items.length === 0) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-16 text-center sm:px-6 lg:px-8">
        <svg className="mx-auto h-16 w-16 text-gray-300" fill="none" viewBox="0 0 24 24" strokeWidth={1} stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 3h1.386c.51 0 .955.343 1.087.835l.383 1.437M7.5 14.25a3 3 0 0 0-3 3h15.75m-12.75-3h11.218c1.121-2.3 2.1-4.684 2.924-7.138a60.114 60.114 0 0 0-16.536-1.84M7.5 14.25 5.106 5.272M6 20.25a.75.75 0 1 1-1.5 0 .75.75 0 0 1 1.5 0Zm12.75 0a.75.75 0 1 1-1.5 0 .75.75 0 0 1 1.5 0Z" />
        </svg>
        <h1 className="mt-4 text-xl font-bold text-gray-900">Your cart is empty</h1>
        <p className="mt-2 text-sm text-gray-600">
          Start designing a room and add furniture to your cart.
        </p>
      </div>
    );
  }

  // Estimate tax at 8.5%
  const taxRate = 0.085;
  const subtotal = cart.subtotal;
  const tax = subtotal * taxRate;
  const total = subtotal + tax;

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <h1 className="text-2xl font-bold text-gray-900">Shopping Cart</h1>
      <p className="mt-1 text-sm text-gray-600">
        {cart.itemCount} item{cart.itemCount !== 1 ? "s" : ""} in your cart
      </p>

      <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-3">
        {/* Cart Items */}
        <div className="space-y-4 lg:col-span-2">
          {cart.items.map((item: any) => (
            <CartItemRow key={item.id} item={item} />
          ))}

          {/* Delivery Overview */}
          {deliveryData && (
            <div className="mt-6">
              <DeliveryOverview
                items={deliveryData.items as any}
                lastArrival={deliveryData.lastArrival as any}
                bottleneckItem={deliveryData.bottleneckItem as any}
                allEstimated={deliveryData.allEstimated}
              />
            </div>
          )}
        </div>

        {/* Order Summary */}
        <div className="lg:col-span-1">
          <div className="sticky top-24 rounded-lg border border-border bg-white p-6">
            <h2 className="text-lg font-semibold text-gray-900">
              Order Summary
            </h2>

            <div className="mt-4 space-y-3">
              <div className="flex justify-between text-sm">
                <span className="text-gray-600">Subtotal</span>
                <span className="font-medium text-gray-900">
                  ${subtotal.toFixed(2)}
                </span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-gray-600">Estimated Tax</span>
                <span className="font-medium text-gray-900">
                  ${tax.toFixed(2)}
                </span>
              </div>
              <div className="border-t border-border pt-3">
                <div className="flex justify-between">
                  <span className="text-base font-semibold text-gray-900">
                    Total
                  </span>
                  <span className="text-base font-semibold text-gray-900">
                    ${total.toFixed(2)}
                  </span>
                </div>
              </div>
            </div>

            <Button
              className="mt-6 w-full"
              size="lg"
              onClick={() => checkoutMutation.mutate({ currency: "usd" })}
              disabled={checkoutMutation.isPending}
            >
              {checkoutMutation.isPending && (
                <Spinner size="sm" className="mr-2" />
              )}
              Checkout
            </Button>

            {checkoutMutation.isError && (
              <p className="mt-2 text-xs text-destructive">
                Failed to create checkout session. Please try again.
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
