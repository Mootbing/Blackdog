import { Worker, type Job } from "bullmq";
import type { Redis } from "ioredis";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { prisma } from "@milkdog/db";

import { runBlenderScript } from "../lib/blenderRunner.js";
import { downloadFile, uploadFile } from "../lib/s3.js";
import type { AssetPipelineJobData } from "../queues.js";

// Paths to Blender pipeline scripts (mounted in container or local dev)
const SCRIPTS_DIR = process.env.BLENDER_SCRIPTS_DIR ?? "/app/scripts/blender";

const TOTAL_STEPS = 10;

// ---------------------------------------------------------------------------
// Step helpers
// ---------------------------------------------------------------------------

async function updateProgress(
  job: Job,
  assetJobId: string,
  step: number,
  message: string,
) {
  const progress = Math.round((step / TOTAL_STEPS) * 100);
  await job.updateProgress(progress);
  await prisma.assetJob.update({
    where: { id: assetJobId },
    data: { progress: progress / 100 },
  });
  console.log(`[asset-pipeline] [${assetJobId}] Step ${step}/${TOTAL_STEPS}: ${message}`);
}

// ---------------------------------------------------------------------------
// Main processor
// ---------------------------------------------------------------------------

async function processAssetPipeline(job: Job<AssetPipelineJobData>) {
  const { assetJobId, model3DId, s3StagingKey } = job.data;
  let workDir: string | null = null;

  try {
    // Mark job as running
    await prisma.assetJob.update({
      where: { id: assetJobId },
      data: { status: "RUNNING", startedAt: new Date() },
    });
    await prisma.model3D.update({
      where: { id: model3DId },
      data: { status: "PROCESSING" },
    });

    // Create a temp working directory
    workDir = await mkdtemp(join(tmpdir(), "milkdog-asset-"));
    const inputPath = join(workDir, "input.glb");

    // Step 1: Download model from S3 staging
    await updateProgress(job, assetJobId, 1, "Downloading model from S3 staging");
    await downloadFile(s3StagingKey, inputPath);

    // Step 2: Run Blender normalize
    await updateProgress(job, assetJobId, 2, "Running Blender normalize");
    const normalizeResult = await runBlenderScript(
      join(SCRIPTS_DIR, "normalize.py"),
      inputPath,
      workDir,
    );
    if (normalizeResult.exitCode > 0) {
      throw new Error(`Normalize failed: ${normalizeResult.stderr}`);
    }
    const normalizedPath = join(workDir, "normalized.glb");

    // Step 3: Compute bounding box
    await updateProgress(job, assetJobId, 3, "Computing bounding box");
    const bboxResult = await runBlenderScript(
      join(SCRIPTS_DIR, "compute_bbox.py"),
      normalizedPath,
      workDir,
    );
    if (bboxResult.exitCode === 0 && bboxResult.stdout) {
      try {
        // Expected output: JSON with min/max coordinates
        const bbox = JSON.parse(bboxResult.stdout.trim()) as {
          minX: number; minY: number; minZ: number;
          maxX: number; maxY: number; maxZ: number;
        };
        await prisma.boundingBox.upsert({
          where: { model3DId },
          create: { model3DId, ...bbox },
          update: bbox,
        });
      } catch (parseErr) {
        console.warn("[asset-pipeline] Could not parse bbox output:", bboxResult.stdout);
      }
    }

    // Step 4: Draco compress
    await updateProgress(job, assetJobId, 4, "Running Draco compression");
    const dracoResult = await runBlenderScript(
      join(SCRIPTS_DIR, "draco_compress.py"),
      normalizedPath,
      workDir,
    );
    if (dracoResult.exitCode > 0) {
      throw new Error(`Draco compression failed: ${dracoResult.stderr}`);
    }
    const compressedPath = join(workDir, "compressed.glb");
    const prodKey = `models/${model3DId}/model.glb`;
    const prodUrl = await uploadFile(compressedPath, prodKey, "model/gltf-binary");
    await prisma.model3D.update({
      where: { id: model3DId },
      data: { fileUrl: prodUrl, dracoCompressed: true },
    });

    // Step 5: Generate LODs (3 levels)
    await updateProgress(job, assetJobId, 5, "Generating LODs");
    const lodResult = await runBlenderScript(
      join(SCRIPTS_DIR, "generate_lods.py"),
      compressedPath,
      workDir,
      ["--levels", "3"],
    );
    if (lodResult.exitCode === 0) {
      for (let level = 0; level < 3; level++) {
        const lodPath = join(workDir, `lod_${level}.glb`);
        const lodKey = `models/${model3DId}/lod_${level}.glb`;
        try {
          const lodUrl = await uploadFile(lodPath, lodKey, "model/gltf-binary");
          await prisma.modelLOD.upsert({
            where: { model3DId_level: { model3DId, level } },
            create: {
              model3DId,
              level,
              fileUrl: lodUrl,
              maxDistance: [10, 25, 50][level],
            },
            update: {
              fileUrl: lodUrl,
              maxDistance: [10, 25, 50][level],
            },
          });
        } catch (lodErr) {
          console.warn(`[asset-pipeline] LOD ${level} upload failed:`, lodErr);
        }
      }
    }

    // Step 6: Export USDZ
    await updateProgress(job, assetJobId, 6, "Exporting USDZ");
    const usdzResult = await runBlenderScript(
      join(SCRIPTS_DIR, "export_usdz.py"),
      compressedPath,
      workDir,
    );
    if (usdzResult.exitCode === 0) {
      const usdzPath = join(workDir, "model.usdz");
      const usdzKey = `models/${model3DId}/model.usdz`;
      try {
        const usdzUrl = await uploadFile(usdzPath, usdzKey, "model/vnd.usdz+zip");
        await prisma.model3D.update({
          where: { id: model3DId },
          data: { usdzUrl },
        });
      } catch (usdzErr) {
        console.warn("[asset-pipeline] USDZ upload failed:", usdzErr);
      }
    }

    // Step 7: Render thumbnail
    await updateProgress(job, assetJobId, 7, "Rendering thumbnail");
    const thumbResult = await runBlenderScript(
      join(SCRIPTS_DIR, "render_thumbnail.py"),
      compressedPath,
      workDir,
      ["--resolution", "512"],
    );
    if (thumbResult.exitCode === 0) {
      const thumbPath = join(workDir, "thumbnail.png");
      const thumbKey = `models/${model3DId}/thumbnail.png`;
      try {
        const thumbUrl = await uploadFile(thumbPath, thumbKey, "image/png");
        // Update the product variant's thumbnail via the model3D relation
        const model = await prisma.model3D.findUnique({
          where: { id: model3DId },
          include: { productVariant: { include: { product: true } } },
        });
        if (model?.productVariant) {
          await prisma.productVariant.update({
            where: { id: model.productVariant.id },
            data: { thumbnail: thumbUrl },
          });
        }
      } catch (thumbErr) {
        console.warn("[asset-pipeline] Thumbnail upload failed:", thumbErr);
      }
    }

    // Step 8: Run QA checks
    await updateProgress(job, assetJobId, 8, "Running QA checks");
    const qaResult = await runBlenderScript(
      join(SCRIPTS_DIR, "qa_checks.py"),
      compressedPath,
      workDir,
    );
    if (qaResult.exitCode === 0 && qaResult.stdout) {
      try {
        const qaChecks = JSON.parse(qaResult.stdout.trim()) as Array<{
          checkName: string;
          passed: boolean;
          severity: "INFO" | "WARNING" | "ERROR";
          message?: string;
          details?: Record<string, unknown>;
        }>;
        for (const check of qaChecks) {
          await prisma.assetQAResult.create({
            data: {
              assetJobId,
              checkName: check.checkName,
              passed: check.passed,
              severity: check.severity,
              message: check.message ?? null,
              details: check.details ?? null,
            },
          });
        }
      } catch (qaParseErr) {
        console.warn("[asset-pipeline] Could not parse QA output:", qaResult.stdout);
      }
    }

    // Step 9: Update Model3D status to READY
    await updateProgress(job, assetJobId, 9, "Finalizing model status");
    await prisma.model3D.update({
      where: { id: model3DId },
      data: { status: "READY" },
    });

    // Step 10: Mark AssetJob as COMPLETED
    await updateProgress(job, assetJobId, 10, "Asset pipeline completed");
    await prisma.assetJob.update({
      where: { id: assetJobId },
      data: {
        status: "COMPLETED",
        completedAt: new Date(),
        progress: 1,
      },
    });

    console.log(`[asset-pipeline] Job ${assetJobId} completed successfully`);
  } catch (err) {
    const errorMessage = err instanceof Error ? err.message : String(err);
    console.error(`[asset-pipeline] Job ${assetJobId} failed:`, errorMessage);

    // Update AssetJob as FAILED
    await prisma.assetJob
      .update({
        where: { id: assetJobId },
        data: {
          status: "FAILED",
          error: errorMessage,
          completedAt: new Date(),
        },
      })
      .catch((e) => console.error("[asset-pipeline] Failed to update job status:", e));

    // Update Model3D status to FAILED
    await prisma.model3D
      .update({
        where: { id: model3DId },
        data: { status: "FAILED", processingError: errorMessage },
      })
      .catch((e) => console.error("[asset-pipeline] Failed to update model status:", e));

    throw err;
  } finally {
    // Clean up temp directory
    if (workDir) {
      await rm(workDir, { recursive: true, force: true }).catch(() => {});
    }
  }
}

// ---------------------------------------------------------------------------
// Worker factory
// ---------------------------------------------------------------------------

export function createAssetPipelineWorker(connection: Redis) {
  const worker = new Worker<AssetPipelineJobData>(
    "asset-pipeline",
    processAssetPipeline,
    {
      connection,
      concurrency: 2,
      limiter: { max: 4, duration: 60_000 },
    },
  );

  worker.on("completed", (job) => {
    console.log(`[asset-pipeline] Job ${job.id} completed`);
  });

  worker.on("failed", (job, err) => {
    console.error(`[asset-pipeline] Job ${job?.id} failed:`, err.message);
  });

  return worker;
}
