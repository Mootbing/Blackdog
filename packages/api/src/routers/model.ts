import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { router, protectedProcedure, adminProcedure } from "../trpc.js";
import {
  getUploadUrlSchema,
  confirmUploadSchema,
  updateMetadataSchema,
  idSchema,
  paginationSchema,
} from "@milkdog/validators";
import { getPresignedUploadUrl } from "../lib/s3.js";
import crypto from "node:crypto";

export const modelRouter = router({
  /**
   * Generate a presigned S3 upload URL for a 3D model file.
   */
  getUploadUrl: protectedProcedure
    .input(getUploadUrlSchema)
    .mutation(async ({ input }) => {
      const ext = input.filename.split(".").pop() ?? "glb";
      const key = `models/${crypto.randomUUID()}.${ext}`;

      const { uploadUrl } = await getPresignedUploadUrl(
        key,
        input.contentType,
      );

      return {
        uploadUrl,
        key,
        fileUrl: `https://${process.env.S3_BUCKET ?? "milkdog-assets"}.s3.${process.env.AWS_REGION ?? "us-east-1"}.amazonaws.com/${key}`,
      };
    }),

  /**
   * Confirm that a model upload is complete and update the Model3D record.
   */
  confirmUpload: protectedProcedure
    .input(confirmUploadSchema)
    .mutation(async ({ ctx, input }) => {
      const model = await ctx.db.model3D.findUnique({
        where: { id: input.model3DId },
      });

      if (!model) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Model not found" });
      }

      return ctx.db.model3D.update({
        where: { id: input.model3DId },
        data: {
          fileUrl: input.fileUrl,
          status: "PROCESSING",
        },
      });
    }),

  /**
   * Get the processing status of a 3D model.
   */
  getStatus: protectedProcedure
    .input(idSchema)
    .query(async ({ ctx, input }) => {
      const model = await ctx.db.model3D.findUnique({
        where: { id: input.id },
        select: {
          id: true,
          status: true,
          processingError: true,
          fileUrl: true,
          usdzUrl: true,
          format: true,
          vertexCount: true,
          faceCount: true,
          dracoCompressed: true,
        },
      });

      if (!model) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Model not found" });
      }

      return model;
    }),

  /**
   * Get the 3D model associated with a product variant.
   */
  getByVariant: protectedProcedure
    .input(z.object({ productVariantId: z.string() }))
    .query(async ({ ctx, input }) => {
      const model = await ctx.db.model3D.findUnique({
        where: { productVariantId: input.productVariantId },
        include: {
          boundingBox: true,
          lods: {
            orderBy: { level: "asc" },
          },
        },
      });

      if (!model) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Model not found for this variant" });
      }

      return model;
    }),

  /**
   * List pending models awaiting processing (admin only).
   */
  listPending: adminProcedure
    .input(paginationSchema)
    .query(async ({ ctx, input }) => {
      const { cursor, limit } = input;

      const models = await ctx.db.model3D.findMany({
        where: { status: { in: ["PENDING", "PROCESSING"] } },
        take: limit + 1,
        ...(cursor && { cursor: { id: cursor }, skip: 1 }),
        orderBy: { createdAt: "desc" },
        include: {
          productVariant: {
            select: {
              id: true,
              name: true,
              sku: true,
              product: { select: { name: true } },
            },
          },
        },
      });

      let nextCursor: string | undefined;
      if (models.length > limit) {
        const next = models.pop();
        nextCursor = next?.id;
      }

      return { items: models, nextCursor };
    }),

  /**
   * Update model metadata (vertex count, face count, etc.).
   */
  updateMetadata: protectedProcedure
    .input(updateMetadataSchema)
    .mutation(async ({ ctx, input }) => {
      const model = await ctx.db.model3D.findUnique({
        where: { id: input.model3DId },
      });

      if (!model) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Model not found" });
      }

      return ctx.db.model3D.update({
        where: { id: input.model3DId },
        data: {
          ...(input.vertexCount !== undefined && { vertexCount: input.vertexCount }),
          ...(input.faceCount !== undefined && { faceCount: input.faceCount }),
          ...(input.dracoCompressed !== undefined && {
            dracoCompressed: input.dracoCompressed,
          }),
        },
      });
    }),
});
