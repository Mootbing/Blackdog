import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { router, protectedProcedure } from "../trpc.js";
import {
  createSessionSchema,
  joinSessionSchema,
  updateRoleSchema,
  idSchema,
} from "@milkdog/validators";

export const collabRouter = router({
  /**
   * Create a new collaboration session for a project.
   */
  createSession: protectedProcedure
    .input(createSessionSchema)
    .mutation(async ({ ctx, input }) => {
      const project = await ctx.db.project.findUnique({
        where: { id: input.projectId },
        select: { userId: true },
      });

      if (!project) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Project not found" });
      }
      if (project.userId !== ctx.session.user.id) {
        throw new TRPCError({ code: "FORBIDDEN", message: "Access denied" });
      }

      // Check for existing active session
      const existing = await ctx.db.collabSession.findFirst({
        where: { projectId: input.projectId, status: "ACTIVE" },
      });

      if (existing) {
        throw new TRPCError({
          code: "CONFLICT",
          message: "An active session already exists for this project",
        });
      }

      const session = await ctx.db.collabSession.create({
        data: {
          projectId: input.projectId,
          createdBy: ctx.session.user.id,
          maxEditors: input.maxEditors,
        },
      });

      // Add the creator as the owner participant
      const user = await ctx.db.user.findUnique({
        where: { id: ctx.session.user.id },
        select: { name: true },
      });

      await ctx.db.collabParticipant.create({
        data: {
          sessionId: session.id,
          userId: ctx.session.user.id,
          displayName: user?.name ?? "Owner",
          role: "OWNER",
        },
      });

      return session;
    }),

  /**
   * Join an existing collaboration session.
   */
  joinSession: protectedProcedure
    .input(joinSessionSchema)
    .mutation(async ({ ctx, input }) => {
      const session = await ctx.db.collabSession.findUnique({
        where: { id: input.sessionId },
        include: {
          participants: true,
        },
      });

      if (!session) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Session not found",
        });
      }

      if (session.status !== "ACTIVE") {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Session has ended",
        });
      }

      // Check if user is already a participant
      const existing = session.participants.find(
        (p) => p.userId === ctx.session.user.id && !p.leftAt,
      );
      if (existing) {
        return existing;
      }

      // Check editor limit
      if (input.role === "editor") {
        const editorCount = session.participants.filter(
          (p) =>
            (p.role === "EDITOR" || p.role === "OWNER") && !p.leftAt,
        ).length;
        if (editorCount >= session.maxEditors) {
          throw new TRPCError({
            code: "FORBIDDEN",
            message: "Maximum number of editors reached",
          });
        }
      }

      const participant = await ctx.db.collabParticipant.create({
        data: {
          sessionId: input.sessionId,
          userId: ctx.session.user.id,
          displayName: input.displayName,
          role: input.role === "editor" ? "EDITOR" : "VIEWER",
        },
      });

      return participant;
    }),

  /**
   * End a collaboration session (owner only).
   */
  endSession: protectedProcedure
    .input(idSchema)
    .mutation(async ({ ctx, input }) => {
      const session = await ctx.db.collabSession.findUnique({
        where: { id: input.id },
      });

      if (!session) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Session not found",
        });
      }

      if (session.createdBy !== ctx.session.user.id) {
        throw new TRPCError({
          code: "FORBIDDEN",
          message: "Only the session creator can end it",
        });
      }

      // Mark all participants as left
      await ctx.db.collabParticipant.updateMany({
        where: { sessionId: input.id, leftAt: null },
        data: { leftAt: new Date() },
      });

      return ctx.db.collabSession.update({
        where: { id: input.id },
        data: { status: "ENDED", endedAt: new Date() },
      });
    }),

  /**
   * List participants of a collaboration session.
   */
  listParticipants: protectedProcedure
    .input(idSchema)
    .query(async ({ ctx, input }) => {
      const session = await ctx.db.collabSession.findUnique({
        where: { id: input.id },
        include: {
          participants: {
            orderBy: { joinedAt: "asc" },
          },
        },
      });

      if (!session) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Session not found",
        });
      }

      return session.participants.map((p) => ({
        id: p.id,
        displayName: p.displayName,
        role: p.role,
        isOnline: p.leftAt === null,
        joinedAt: p.joinedAt,
        leftAt: p.leftAt,
      }));
    }),

  /**
   * Update a participant's role (owner only).
   */
  updateRole: protectedProcedure
    .input(updateRoleSchema)
    .mutation(async ({ ctx, input }) => {
      const participant = await ctx.db.collabParticipant.findUnique({
        where: { id: input.participantId },
        include: {
          session: { select: { createdBy: true } },
        },
      });

      if (!participant) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Participant not found",
        });
      }

      if (participant.session.createdBy !== ctx.session.user.id) {
        throw new TRPCError({
          code: "FORBIDDEN",
          message: "Only the session creator can change roles",
        });
      }

      if (participant.role === "OWNER") {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Cannot change the owner's role",
        });
      }

      return ctx.db.collabParticipant.update({
        where: { id: input.participantId },
        data: {
          role: input.role === "editor" ? "EDITOR" : "VIEWER",
        },
      });
    }),
});
