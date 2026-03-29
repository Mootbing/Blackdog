import type { IncomingMessage } from "node:http";
import type { PrismaClient } from "@blackdog/db";
import type { Context } from "@blackdog/api";

/**
 * Extract the Bearer token from the Authorization header.
 */
function extractBearerToken(req: IncomingMessage): string | null {
  const header = req.headers.authorization;
  if (!header?.startsWith("Bearer ")) return null;
  return header.slice(7);
}

/**
 * Create the tRPC context for each request.
 *
 * Looks up the session by token in the database. If the session is valid
 * (exists and has not expired), the context includes the authenticated user.
 * Otherwise session is null and only public procedures are accessible.
 */
export async function createContext(
  opts: { req: IncomingMessage },
  db: PrismaClient,
): Promise<Context> {
  const token = extractBearerToken(opts.req);

  if (!token) {
    return { db, session: null };
  }

  try {
    const session = await db.session.findUnique({
      where: { sessionToken: token },
      include: { user: { select: { id: true, role: true } } },
    });

    if (!session || session.expires < new Date()) {
      return { db, session: null };
    }

    return {
      db,
      session: {
        user: {
          id: session.user.id,
          role: session.user.role,
        },
      },
    };
  } catch {
    return { db, session: null };
  }
}
