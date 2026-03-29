import type { IncomingMessage, ServerResponse } from "node:http";
import type { PrismaClient } from "@blackdog/db";
import Stripe from "stripe";

const stripe = process.env.STRIPE_SECRET_KEY
  ? new Stripe(process.env.STRIPE_SECRET_KEY)
  : null;

const endpointSecret = process.env.STRIPE_WEBHOOK_SECRET ?? "";

/**
 * Collect the raw request body as a Buffer (needed for Stripe signature verification).
 */
function collectBody(req: IncomingMessage): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on("data", (chunk: Buffer) => chunks.push(chunk));
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}

/**
 * Handle Stripe webhook events.
 *
 * Verifies the webhook signature, then processes supported event types:
 * - checkout.session.completed: updates Order status to PAID and clears the user's cart.
 */
export async function handleStripeWebhook(
  req: IncomingMessage,
  res: ServerResponse,
  db: PrismaClient,
): Promise<void> {
  const sig = req.headers["stripe-signature"];

  if (!sig) {
    res.writeHead(400, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ error: "Missing stripe-signature header" }));
    return;
  }

  let event: Stripe.Event;

  try {
    if (!stripe) {
      res.writeHead(500, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: "Stripe not configured" }));
      return;
    }
    const body = await collectBody(req);
    event = stripe.webhooks.constructEvent(body, sig, endpointSecret);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    console.error(`Stripe webhook signature verification failed: ${message}`);
    res.writeHead(400, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ error: `Webhook signature verification failed: ${message}` }));
    return;
  }

  try {
    switch (event.type) {
      case "checkout.session.completed": {
        const session = event.data.object as Stripe.Checkout.Session;
        const stripeSessionId = session.id;

        const order = await db.order.findUnique({
          where: { stripeSessionId },
        });

        if (!order) {
          console.warn(`No order found for Stripe session: ${stripeSessionId}`);
          break;
        }

        await db.$transaction([
          db.order.update({
            where: { id: order.id },
            data: { status: "PAID" },
          }),
          db.cartItem.deleteMany({
            where: { userId: order.userId },
          }),
        ]);

        console.log(`Order ${order.id} marked as PAID, cart cleared for user ${order.userId}`);
        break;
      }
      default:
        // Unhandled event types are logged but not treated as errors.
        console.log(`Unhandled Stripe event type: ${event.type}`);
    }

    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ received: true }));
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    console.error(`Error processing Stripe webhook: ${message}`);
    res.writeHead(500, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ error: "Internal server error" }));
  }
}
