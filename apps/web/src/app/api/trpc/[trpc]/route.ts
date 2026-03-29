import { fetchRequestHandler } from "@trpc/server/adapters/fetch";
import { appRouter } from "@blackdog/api";
import { prisma } from "@blackdog/db";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";

const handler = async (req: Request) => {
  const session = await getServerSession(authOptions);

  return fetchRequestHandler({
    endpoint: "/api/trpc",
    req,
    router: appRouter,
    createContext: () => ({
      db: prisma,
      session: session
        ? {
            user: {
              id: (session.user as { id: string }).id,
              role: (session.user as { role: string }).role ?? "USER",
            },
          }
        : null,
    }),
  });
};

export { handler as GET, handler as POST };
