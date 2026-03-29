import Stripe from "stripe";

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY ?? "", {
  apiVersion: "2025-02-24.acacia",
});

export interface CartLineItem {
  name: string;
  unitPrice: number;
  quantity: number;
  image?: string;
}

/**
 * Create a Stripe Checkout Session from cart line items.
 * Returns the session URL for redirect.
 */
export async function createCheckoutSession(
  items: CartLineItem[],
  currency: string,
  metadata?: Record<string, string>,
): Promise<{ sessionId: string; url: string }> {
  const lineItems: Stripe.Checkout.SessionCreateParams.LineItem[] = items.map(
    (item) => ({
      price_data: {
        currency: currency.toLowerCase(),
        product_data: {
          name: item.name,
          images: item.image ? [item.image] : undefined,
        },
        unit_amount: Math.round(item.unitPrice * 100), // Convert to cents
      },
      quantity: item.quantity,
    }),
  );

  const session = await stripe.checkout.sessions.create({
    mode: "payment",
    line_items: lineItems,
    success_url: `${process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000"}/checkout/success?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000"}/checkout/cancel`,
    metadata,
  });

  return {
    sessionId: session.id,
    url: session.url ?? "",
  };
}

export { stripe };
