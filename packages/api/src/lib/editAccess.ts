import { TRPCError } from "@trpc/server";
import crypto from "node:crypto";
import type { PrismaClient } from "@blackdog/db";

export function hashEditPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

export function verifyEditPasswordHash(
  password: string,
  stored: string,
): boolean {
  const [salt, hash] = stored.split(":");
  if (!salt || !hash) return false;
  const computed = crypto.scryptSync(password, salt, 64).toString("hex");
  return crypto.timingSafeEqual(Buffer.from(hash), Buffer.from(computed));
}

export function generateEditToken(): string {
  return crypto.randomBytes(32).toString("base64url");
}

export async function assertEditToken(
  db: PrismaClient,
  projectId: string,
  editToken: string,
): Promise<void> {
  const project = await db.project.findUnique({
    where: { id: projectId },
    select: { editToken: true },
  });
  if (!project || !project.editToken || project.editToken !== editToken) {
    throw new TRPCError({ code: "FORBIDDEN", message: "Invalid edit token" });
  }
}
