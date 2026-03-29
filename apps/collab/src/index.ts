import "dotenv/config";

import http from "node:http";
import { Server } from "@hocuspocus/server";
import { Database } from "@hocuspocus/extension-database";
import * as Y from "yjs";
import { prisma } from "@milkdog/db";
import { verifyToken, type AuthPayload } from "./auth.js";
import {
  loadDocument,
  saveDocument,
  flushPendingSaves,
} from "./persistence.js";
import { getParticipantColor } from "./awareness.js";

// ---------------------------------------------------------------------------
// Configuration
// ---------------------------------------------------------------------------

const PORT = parseInt(process.env.COLLAB_PORT ?? "4000", 10);
const REDIS_URL = process.env.REDIS_URL;

// Track connected participant count per document (for color assignment).
const participantCounters = new Map<string, number>();

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/**
 * Extract the projectId from a Hocuspocus document name.
 * Expected format: "project:{projectId}"
 */
function parseDocumentName(name: string): string | null {
  const match = name.match(/^project:(.+)$/);
  return match?.[1] ?? null;
}

// ---------------------------------------------------------------------------
// Extensions
// ---------------------------------------------------------------------------

async function buildExtensions() {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const extensions: any[] = [];

  // Database extension for persistence
  extensions.push(
    new Database({
      fetch: async ({ documentName }) => {
        const projectId = parseDocumentName(documentName);
        if (!projectId) return null;

        const state = await loadDocument(projectId);
        return state ?? null;
      },

      store: async ({ documentName, state }) => {
        const projectId = parseDocumentName(documentName);
        if (!projectId) return;

        saveDocument(projectId, state);
      },
    }),
  );

  // Redis extension for multi-instance sync (optional)
  if (REDIS_URL) {
    try {
      const { Redis } = await import("@hocuspocus/extension-redis");
      const IORedis = (await import("ioredis")).default;

      extensions.push(
        new Redis({
          redis: new IORedis(REDIS_URL),
        }),
      );

      console.log("[collab] Redis extension enabled for multi-instance sync");
    } catch (error) {
      console.warn(
        "[collab] Failed to initialise Redis extension, running in single-instance mode:",
        error,
      );
    }
  }

  return extensions;
}

// ---------------------------------------------------------------------------
// Server
// ---------------------------------------------------------------------------

async function main() {
  const extensions = await buildExtensions();

  const server = Server.configure({
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    extensions: extensions as any[],

    // -----------------------------------------------------------------------
    // Authentication
    // -----------------------------------------------------------------------
    async onAuthenticate({ token, documentName }) {
      if (!token) {
        throw new Error("Authentication token required");
      }

      const auth = await verifyToken(token);
      if (!auth) {
        throw new Error("Invalid or expired authentication token");
      }

      const projectId = parseDocumentName(documentName);
      if (!projectId) {
        throw new Error(`Invalid document name: ${documentName}`);
      }

      console.log(
        `[collab] User ${auth.displayName} (${auth.userId}) authenticated for project ${projectId}`,
      );

      // Return the auth payload so hooks can access it via context.
      return auth;
    },

    // -----------------------------------------------------------------------
    // Connection lifecycle
    // -----------------------------------------------------------------------
    async onConnect({ documentName, context }) {
      const projectId = parseDocumentName(documentName);
      if (!projectId) return;

      const auth = context as AuthPayload;

      // Assign a color based on connection order.
      const counter = participantCounters.get(documentName) ?? 0;
      participantCounters.set(documentName, counter + 1);
      const color = getParticipantColor(counter);

      console.log(
        `[collab] ${auth.displayName} connected to project ${projectId} (color: ${color})`,
      );

      // Find or create an active collab session for this project.
      try {
        let session = await prisma.collabSession.findFirst({
          where: {
            projectId,
            status: "ACTIVE",
          },
        });

        if (!session) {
          session = await prisma.collabSession.create({
            data: {
              projectId,
              createdBy: auth.userId,
              status: "ACTIVE",
            },
          });
        }

        // Record the participant.
        await prisma.collabParticipant.create({
          data: {
            sessionId: session.id,
            userId: auth.userId,
            displayName: auth.displayName,
            role: "EDITOR",
          },
        });
      } catch (error) {
        console.error(
          `[collab] Failed to create/update CollabParticipant:`,
          error,
        );
      }

      // Store color in context for awareness formatting.
      (context as AuthPayload & { color?: string }).color = color;
    },

    async onDisconnect({ documentName, context }) {
      const projectId = parseDocumentName(documentName);
      if (!projectId) return;

      const auth = context as AuthPayload;

      console.log(
        `[collab] ${auth.displayName} disconnected from project ${projectId}`,
      );

      // Update the most recent participant record for this user to mark
      // the disconnect timestamp.
      try {
        const participant = await prisma.collabParticipant.findFirst({
          where: {
            userId: auth.userId,
            leftAt: null,
            session: {
              projectId,
              status: "ACTIVE",
            },
          },
          orderBy: { joinedAt: "desc" },
        });

        if (participant) {
          await prisma.collabParticipant.update({
            where: { id: participant.id },
            data: { leftAt: new Date() },
          });
        }
      } catch (error) {
        console.error(
          `[collab] Failed to update CollabParticipant.leftAt:`,
          error,
        );
      }
    },

    // -----------------------------------------------------------------------
    // Document lifecycle
    // -----------------------------------------------------------------------
    async onLoadDocument({ document, documentName }) {
      const projectId = parseDocumentName(documentName);
      if (!projectId) return document;

      console.log(
        `[collab] Loading document for project ${projectId}`,
      );

      try {
        const state = await loadDocument(projectId);

        if (state) {
          Y.applyUpdate(document, state);
          console.log(
            `[collab] Loaded existing document state for project ${projectId} (${state.byteLength} bytes)`,
          );
        } else {
          console.log(
            `[collab] No existing state found for project ${projectId}, starting with empty document`,
          );
        }
      } catch (error) {
        console.error(
          `[collab] Failed to load document for project ${projectId}:`,
          error,
        );
      }

      return document;
    },

    async onStoreDocument({ documentName, document }) {
      const projectId = parseDocumentName(documentName);
      if (!projectId) return;

      try {
        const state = Y.encodeStateAsUpdate(document);
        saveDocument(projectId, state);
      } catch (error) {
        console.error(
          `[collab] Failed to store document for project ${projectId}:`,
          error,
        );
      }
    },
  });

  // -------------------------------------------------------------------------
  // HTTP server with health check + WebSocket upgrade
  // -------------------------------------------------------------------------
  const httpServer = http.createServer((req, res) => {
    // Health check endpoint
    if (req.method === "GET" && req.url === "/health") {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(
        JSON.stringify({
          status: "ok",
          uptime: process.uptime(),
          timestamp: new Date().toISOString(),
        }),
      );
      return;
    }

    // All other HTTP requests get a 404
    res.writeHead(404, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ error: "Not found" }));
  });

  // Let Hocuspocus handle WebSocket upgrades
  httpServer.on("upgrade", (request, socket, head) => {
    server.handleUpgrade(request, socket, head);
  });

  httpServer.listen(PORT, () => {
    console.log(`Collab server listening on port ${PORT}`);
  });

  // -------------------------------------------------------------------------
  // Graceful shutdown
  // -------------------------------------------------------------------------
  const shutdown = async (signal: string) => {
    console.log(
      `[collab] Received ${signal}, shutting down gracefully...`,
    );

    try {
      // Flush any pending debounced saves.
      await flushPendingSaves();

      // Close all WebSocket connections and stop the Hocuspocus server.
      await server.destroy();

      // Close the HTTP server.
      httpServer.close();

      // Disconnect from the database.
      await prisma.$disconnect();

      console.log("[collab] Shutdown complete");
      process.exit(0);
    } catch (error) {
      console.error("[collab] Error during shutdown:", error);
      process.exit(1);
    }
  };

  process.on("SIGTERM", () => shutdown("SIGTERM"));
  process.on("SIGINT", () => shutdown("SIGINT"));
}

main().catch((error) => {
  console.error("[collab] Fatal error:", error);
  process.exit(1);
});
