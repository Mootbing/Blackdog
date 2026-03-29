import "dotenv/config";

import { createHTTPServer } from "@trpc/server/adapters/standalone";
import { prisma } from "@blackdog/db";
import { appRouter } from "@blackdog/api";
import { createContext } from "./context";
import { handleStripeWebhook } from "./webhook";

const port = Number(process.env.API_PORT) || 4001;

const allowedOrigins = [
  "http://localhost:3000",
  ...(process.env.CORS_ORIGINS?.split(",").map((o) => o.trim()).filter(Boolean) ?? []),
];

const server = createHTTPServer({
  router: appRouter,
  createContext: (opts) => createContext(opts, prisma),
  middleware: (req, res, next) => {
    // --- Health check ---
    if (req.method === "GET" && req.url === "/health") {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ status: "ok" }));
      return;
    }

    // --- Stripe webhook ---
    if (req.method === "POST" && req.url === "/api/webhooks/stripe") {
      void handleStripeWebhook(req, res, prisma);
      return;
    }

    // --- CORS ---
    const origin = req.headers.origin;
    if (origin && allowedOrigins.includes(origin)) {
      res.setHeader("Access-Control-Allow-Origin", origin);
      res.setHeader("Access-Control-Allow-Credentials", "true");
      res.setHeader(
        "Access-Control-Allow-Methods",
        "GET, POST, PUT, DELETE, OPTIONS",
      );
      res.setHeader(
        "Access-Control-Allow-Headers",
        "Content-Type, Authorization, x-trpc-source",
      );
    }

    if (req.method === "OPTIONS") {
      res.writeHead(204);
      res.end();
      return;
    }

    next();
  },
});

server.listen(port);
console.log(`API server listening on port ${port}`);
