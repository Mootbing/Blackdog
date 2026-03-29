import { Worker, type Job } from "bullmq";
import type { Redis } from "ioredis";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { prisma } from "@milkdog/db";
import type { ScanResult, ScanQuality } from "@milkdog/types";

import { runBlenderScript } from "../lib/blenderRunner.js";
import { downloadFile } from "../lib/s3.js";
import type { ScanProcessorJobData } from "../queues.js";

const SCRIPTS_DIR = process.env.BLENDER_SCRIPTS_DIR ?? "/app/scripts/blender";

// ---------------------------------------------------------------------------
// Quality validation
// ---------------------------------------------------------------------------

function validateQuality(result: ScanResult): ScanQuality {
  const warnings: string[] = [];

  if (result.walls.length < 3) {
    warnings.push(
      `Only ${result.walls.length} walls detected — room may not be fully scanned.`,
    );
  }

  // Check for large gaps between walls
  const maxGap = computeMaxWallGap(result);
  if (maxGap > 1.0) {
    warnings.push(
      `Large gap detected between walls: ${maxGap.toFixed(2)}m. Rescan recommended.`,
    );
  }

  const quality: ScanQuality = {
    wallCount: result.walls.length,
    hasGaps: maxGap > 0.5,
    gapSize: maxGap,
    meshSizeMB: 0, // will be filled by caller if known
    isAcceptable: warnings.length === 0,
    warnings,
  };

  return quality;
}

function computeMaxWallGap(result: ScanResult): number {
  if (result.walls.length < 2) return 0;

  let maxGap = 0;
  for (let i = 0; i < result.walls.length; i++) {
    for (let j = i + 1; j < result.walls.length; j++) {
      const wallA = result.walls[i]!;
      const wallB = result.walls[j]!;

      // Check gap between end of wallA and start of wallB
      const distEndToStart = Math.sqrt(
        (wallA.end.x - wallB.start.x) ** 2 +
          (wallA.end.y - wallB.start.y) ** 2 +
          (wallA.end.z - wallB.start.z) ** 2,
      );

      // Only consider gaps for walls that should be adjacent (same room)
      const sharedRooms = wallA.roomIds.filter((r) =>
        wallB.roomIds.includes(r),
      );
      if (sharedRooms.length > 0 && distEndToStart < 3.0) {
        maxGap = Math.max(maxGap, distEndToStart);
      }
    }
  }

  return maxGap;
}

// ---------------------------------------------------------------------------
// Parse RoomPlan USDZ structured data
// ---------------------------------------------------------------------------

async function parseRoomPlanUSDZ(
  filePath: string,
): Promise<ScanResult> {
  // RoomPlan exports structured USDZ files with metadata.
  // In production this would use Apple's RoomPlan API output or a USDZ parser.
  // For now, run the Blender process_scan.py script which handles RoomPlan USDZ.
  const workDir = await mkdtemp(join(tmpdir(), "milkdog-roomplan-"));

  try {
    const result = await runBlenderScript(
      join(SCRIPTS_DIR, "process_scan.py"),
      filePath,
      workDir,
      ["--format", "roomplan-usdz"],
    );

    if (result.exitCode === 0 && result.stdout) {
      const parsed = JSON.parse(result.stdout.trim()) as ScanResult;
      parsed.isRoomPlan = true;
      parsed.quality = validateQuality(parsed);
      return parsed;
    }

    // If Blender is unavailable, return a placeholder
    console.warn("[scan-processor] Could not parse RoomPlan USDZ, returning empty result");
    return {
      format: "usdz",
      isRoomPlan: true,
      rooms: [],
      walls: [],
      openings: [],
      quality: {
        wallCount: 0,
        hasGaps: false,
        gapSize: 0,
        meshSizeMB: 0,
        isAcceptable: false,
        warnings: ["RoomPlan parsing not available — Blender not found."],
      },
    };
  } finally {
    await rm(workDir, { recursive: true, force: true }).catch(() => {});
  }
}

// ---------------------------------------------------------------------------
// Process generic scan formats via Blender
// ---------------------------------------------------------------------------

async function processGenericScan(
  filePath: string,
  format: string,
): Promise<ScanResult> {
  const workDir = await mkdtemp(join(tmpdir(), "milkdog-scan-"));

  try {
    const result = await runBlenderScript(
      join(SCRIPTS_DIR, "process_scan.py"),
      filePath,
      workDir,
      ["--format", format],
    );

    if (result.exitCode === 0) {
      // Try to read the JSON output file
      const outputPath = join(workDir, "scan_result.json");
      try {
        const outputContent = await readFile(outputPath, "utf-8");
        const parsed = JSON.parse(outputContent) as ScanResult;
        parsed.quality = validateQuality(parsed);
        return parsed;
      } catch {
        // If no output file, try stdout
        if (result.stdout) {
          const parsed = JSON.parse(result.stdout.trim()) as ScanResult;
          parsed.quality = validateQuality(parsed);
          return parsed;
        }
      }
    }

    // Blender unavailable or failed
    console.warn("[scan-processor] Blender scan processing unavailable, returning empty result");
    return {
      format: format as ScanResult["format"],
      isRoomPlan: false,
      rooms: [],
      walls: [],
      openings: [],
      quality: {
        wallCount: 0,
        hasGaps: false,
        gapSize: 0,
        meshSizeMB: 0,
        isAcceptable: false,
        warnings: ["Scan processing failed — Blender not available or script error."],
      },
    };
  } finally {
    await rm(workDir, { recursive: true, force: true }).catch(() => {});
  }
}

// ---------------------------------------------------------------------------
// Main processor
// ---------------------------------------------------------------------------

async function processScan(job: Job<ScanProcessorJobData>) {
  const { assetJobId, scanFileS3Key, format } = job.data;
  let workDir: string | null = null;

  try {
    // Mark job as running
    await prisma.assetJob.update({
      where: { id: assetJobId },
      data: { status: "RUNNING", startedAt: new Date() },
    });

    console.log(`[scan-processor] Processing scan ${assetJobId} (format: ${format})`);

    // Download the scan file
    workDir = await mkdtemp(join(tmpdir(), "milkdog-scan-dl-"));
    const ext = format === "gltf" ? "gltf" : format;
    const localPath = join(workDir, `scan.${ext}`);
    await downloadFile(scanFileS3Key, localPath);

    await job.updateProgress(30);

    // Process based on format
    let scanResult: ScanResult;

    if (format === "usdz") {
      // Check if this is a RoomPlan USDZ (heuristic: Apple RoomPlan exports)
      scanResult = await parseRoomPlanUSDZ(localPath);
    } else {
      scanResult = await processGenericScan(localPath, format);
    }

    await job.updateProgress(80);

    // Mesh size warning
    if (scanResult.quality.meshSizeMB > 50) {
      scanResult.quality.warnings.push(
        `Mesh size is ${scanResult.quality.meshSizeMB.toFixed(1)}MB — exceeds 50MB recommended limit.`,
      );
      scanResult.quality.isAcceptable = false;
    }

    // Store result in AssetJob output
    await prisma.assetJob.update({
      where: { id: assetJobId },
      data: {
        status: "COMPLETED",
        completedAt: new Date(),
        progress: 1,
        output: scanResult as unknown as Record<string, unknown>,
      },
    });

    await job.updateProgress(100);

    console.log(
      `[scan-processor] Scan ${assetJobId} completed: ${scanResult.rooms.length} rooms, ` +
        `${scanResult.walls.length} walls, ${scanResult.openings.length} openings`,
    );

    if (scanResult.quality.warnings.length > 0) {
      console.warn(
        `[scan-processor] Quality warnings for ${assetJobId}:`,
        scanResult.quality.warnings,
      );
    }
  } catch (err) {
    const errorMessage = err instanceof Error ? err.message : String(err);
    console.error(`[scan-processor] Job ${assetJobId} failed:`, errorMessage);

    await prisma.assetJob
      .update({
        where: { id: assetJobId },
        data: {
          status: "FAILED",
          error: errorMessage,
          completedAt: new Date(),
        },
      })
      .catch((e) =>
        console.error("[scan-processor] Failed to update job status:", e),
      );

    throw err;
  } finally {
    if (workDir) {
      await rm(workDir, { recursive: true, force: true }).catch(() => {});
    }
  }
}

// ---------------------------------------------------------------------------
// Worker factory
// ---------------------------------------------------------------------------

export function createScanProcessorWorker(connection: Redis) {
  const worker = new Worker<ScanProcessorJobData>(
    "scan-processor",
    processScan,
    {
      connection,
      concurrency: 2,
    },
  );

  worker.on("completed", (job) => {
    console.log(`[scan-processor] Job ${job.id} completed`);
  });

  worker.on("failed", (job, err) => {
    console.error(`[scan-processor] Job ${job?.id} failed:`, err.message);
  });

  return worker;
}
