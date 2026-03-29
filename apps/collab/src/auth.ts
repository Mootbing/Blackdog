import jwt from "jsonwebtoken";
import { prisma } from "@blackdog/db";

export interface AuthPayload {
  userId: string;
  role: string;
  displayName: string;
}

const JWT_SECRET = process.env.NEXTAUTH_SECRET ?? "";

/**
 * Verify an authentication token and extract user info.
 *
 * Supports two strategies:
 * 1. JWT — verify the token signature against NEXTAUTH_SECRET and extract
 *    the embedded userId / role / displayName.
 * 2. Session-token fallback — look the token up in the Session table. If a
 *    matching, non-expired session exists, load the associated user.
 *
 * Returns null if the token is invalid, expired, or unrecognised.
 */
export async function verifyToken(
  token: string,
): Promise<AuthPayload | null> {
  // --- Strategy 1: JWT ---
  if (JWT_SECRET) {
    try {
      const decoded = jwt.verify(token, JWT_SECRET) as Record<string, unknown>;

      if (typeof decoded === "object" && decoded !== null && decoded.sub) {
        return {
          userId: decoded.sub as string,
          role: (decoded.role as string) ?? "USER",
          displayName: (decoded.name as string) ?? "Anonymous",
        };
      }
    } catch {
      // JWT verification failed — fall through to session lookup.
    }
  }

  // --- Strategy 2: session token lookup in the database ---
  try {
    const session = await prisma.session.findUnique({
      where: { sessionToken: token },
      include: { user: true },
    });

    if (!session) return null;
    if (session.expires < new Date()) return null;

    return {
      userId: session.user.id,
      role: session.user.role,
      displayName: session.user.name ?? "Anonymous",
    };
  } catch (error) {
    console.error("[auth] Session lookup failed:", error);
    return null;
  }
}
