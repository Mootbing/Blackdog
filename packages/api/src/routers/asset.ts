import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { Queue } from "bullmq";
import { router, protectedProcedure, adminProcedure } from "../trpc.js";
import { enqueueJobSchema, listJobsSchema, idSchema } from "@milkdog/validators";

// BullMQ queue for asset processing jobs
const assetQueue = new Queue("asset-pipeline", {
  connection: {
    host: process.env.REDIS_HOST ?? "localhost",
    port: Number(process.env.REDIS_PORT ?? 6379),
  },
});

export const assetRouter = router({
  /**
   * Enqueue a new asset processing job.
   */
  enqueueJob: protectedProcedure
    .input(enqueueJobSchema)
    .mutation(async ({ ctx, input }) => {
      // Verify the model exists
      const model = await ctx.db.model3D.findUnique({
        where: { id: input.model3DId },
      });

      if (!model) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Model not found" });
      }

      // Create the job record in the database
      const job = await ctx.db.assetJob.create({
        data: {
          model3DId: input.model3DId,
          type: input.type,
          priority: input.priority,
          status: "QUEUED",
        },
      });

      // Add to BullMQ queue
      await assetQueue.add(
        input.type,
        {
          jobId: job.id,
          model3DId: input.model3DId,
          type: input.type,
          fileUrl: model.fileUrl,
        },
        {
          priority: input.priority,
          jobId: job.id,
        },
      );

      return job;
    }),

  /**
   * Get the status of a specific asset job.
   */
  getJobStatus: protectedProcedure
    .input(idSchema)
    .query(async ({ ctx, input }) => {
      const job = await ctx.db.assetJob.findUnique({
        where: { id: input.id },
        include: {
          qaResults: true,
        },
      });

      if (!job) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Job not found" });
      }

      return job;
    }),

  /**
   * List asset jobs with optional status filter (admin only, paginated).
   */
  listJobs: adminProcedure
    .input(listJobsSchema)
    .query(async ({ ctx, input }) => {
      const { status, cursor, limit } = input;

      const where: Record<string, unknown> = {};
      if (status) where.status = status;

      const jobs = await ctx.db.assetJob.findMany({
        where,
        take: limit + 1,
        ...(cursor && { cursor: { id: cursor }, skip: 1 }),
        orderBy: { createdAt: "desc" },
        include: {
          model3D: {
            select: {
              id: true,
              productVariant: {
                select: { name: true, sku: true },
              },
            },
          },
        },
      });

      let nextCursor: string | undefined;
      if (jobs.length > limit) {
        const next = jobs.pop();
        nextCursor = next?.id;
      }

      return { items: jobs, nextCursor };
    }),

  /**
   * Cancel a queued or running job.
   */
  cancelJob: protectedProcedure
    .input(idSchema)
    .mutation(async ({ ctx, input }) => {
      const job = await ctx.db.assetJob.findUnique({
        where: { id: input.id },
      });

      if (!job) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Job not found" });
      }

      if (job.status === "COMPLETED" || job.status === "FAILED") {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Cannot cancel a completed or failed job",
        });
      }

      // Remove from BullMQ queue
      const bullJob = await assetQueue.getJob(input.id);
      if (bullJob) {
        await bullJob.remove();
      }

      return ctx.db.assetJob.update({
        where: { id: input.id },
        data: { status: "FAILED", error: "Cancelled by user" },
      });
    }),

  /**
   * Retry a failed job by re-enqueuing it.
   */
  retryJob: protectedProcedure
    .input(idSchema)
    .mutation(async ({ ctx, input }) => {
      const job = await ctx.db.assetJob.findUnique({
        where: { id: input.id },
        include: { model3D: true },
      });

      if (!job) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Job not found" });
      }

      if (job.status !== "FAILED") {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Only failed jobs can be retried",
        });
      }

      // Reset job status
      const updatedJob = await ctx.db.assetJob.update({
        where: { id: input.id },
        data: {
          status: "QUEUED",
          error: null,
          progress: 0,
          startedAt: null,
          completedAt: null,
        },
      });

      // Re-enqueue in BullMQ
      await assetQueue.add(
        job.type,
        {
          jobId: job.id,
          model3DId: job.model3DId,
          type: job.type,
          fileUrl: job.model3D.fileUrl,
        },
        {
          priority: job.priority,
          jobId: job.id,
        },
      );

      return updatedJob;
    }),

  /**
   * Get QA results for a specific job.
   */
  getQAResults: protectedProcedure
    .input(idSchema)
    .query(async ({ ctx, input }) => {
      const results = await ctx.db.assetQAResult.findMany({
        where: { assetJobId: input.id },
        orderBy: { createdAt: "asc" },
      });

      return results;
    }),

  /**
   * Get a summary of QA results for a job (pass/fail counts by severity).
   */
  getQASummary: protectedProcedure
    .input(idSchema)
    .query(async ({ ctx, input }) => {
      const results = await ctx.db.assetQAResult.findMany({
        where: { assetJobId: input.id },
      });

      const summary = {
        total: results.length,
        passed: results.filter((r) => r.passed).length,
        failed: results.filter((r) => !r.passed).length,
        bySeverity: {
          info: results.filter((r) => r.severity === "INFO").length,
          warning: results.filter((r) => r.severity === "WARNING").length,
          error: results.filter((r) => r.severity === "ERROR").length,
        },
        criticalFailures: results.filter(
          (r) => !r.passed && r.severity === "ERROR",
        ),
      };

      return summary;
    }),
});
