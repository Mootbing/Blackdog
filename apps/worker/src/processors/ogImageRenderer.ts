import { Worker, type Job } from "bullmq";
import type { Redis } from "ioredis";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";

import { prisma } from "@milkdog/db";

import { uploadFile } from "../lib/s3.js";
import type { OgImageJobData } from "../queues.js";

// ---------------------------------------------------------------------------
// OG image dimensions (Open Graph standard)
// ---------------------------------------------------------------------------

const OG_WIDTH = 1200;
const OG_HEIGHT = 630;

// ---------------------------------------------------------------------------
// Render OG image
// ---------------------------------------------------------------------------

/**
 * Creates a placeholder OG image with the project name overlaid.
 * In production, this would use headless Three.js or a Blender snapshot
 * to render an actual 3D scene preview.
 */
async function renderOgImage(
  projectName: string,
  outputPath: string,
): Promise<void> {
  // Truncate project name for SVG display
  const displayName =
    projectName.length > 40
      ? projectName.substring(0, 37) + "..."
      : projectName;

  // Escape XML special characters
  const escapedName = displayName
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

  // Create an SVG overlay with project name and branding
  const svgOverlay = Buffer.from(`
    <svg width="${OG_WIDTH}" height="${OG_HEIGHT}" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" style="stop-color:#1a1a2e;stop-opacity:1" />
          <stop offset="50%" style="stop-color:#16213e;stop-opacity:1" />
          <stop offset="100%" style="stop-color:#0f3460;stop-opacity:1" />
        </linearGradient>
      </defs>
      <rect width="100%" height="100%" fill="url(#bg)" />
      <rect x="40" y="40" width="${OG_WIDTH - 80}" height="${OG_HEIGHT - 80}"
            rx="16" ry="16" fill="none" stroke="rgba(255,255,255,0.1)" stroke-width="2" />
      <text x="${OG_WIDTH / 2}" y="${OG_HEIGHT / 2 - 40}"
            font-family="system-ui, -apple-system, sans-serif"
            font-size="48" font-weight="700" fill="white"
            text-anchor="middle" dominant-baseline="middle">
        ${escapedName}
      </text>
      <text x="${OG_WIDTH / 2}" y="${OG_HEIGHT / 2 + 30}"
            font-family="system-ui, -apple-system, sans-serif"
            font-size="24" fill="rgba(255,255,255,0.6)"
            text-anchor="middle" dominant-baseline="middle">
        Milkdog — 3D Room Design
      </text>
      <text x="${OG_WIDTH / 2}" y="${OG_HEIGHT - 60}"
            font-family="system-ui, -apple-system, sans-serif"
            font-size="16" fill="rgba(255,255,255,0.3)"
            text-anchor="middle" dominant-baseline="middle">
        milkdog.app
      </text>
    </svg>
  `);

  await sharp({
    create: {
      width: OG_WIDTH,
      height: OG_HEIGHT,
      channels: 4,
      background: { r: 26, g: 26, b: 46, alpha: 1 },
    },
  })
    .composite([{ input: svgOverlay, top: 0, left: 0 }])
    .png({ quality: 90 })
    .toFile(outputPath);
}

// ---------------------------------------------------------------------------
// Main processor
// ---------------------------------------------------------------------------

async function processOgImage(job: Job<OgImageJobData>) {
  const { projectId } = job.data;
  let workDir: string | null = null;

  try {
    console.log(`[og-image] Rendering OG image for project ${projectId}`);

    // Fetch project details
    const project = await prisma.project.findUnique({
      where: { id: projectId },
    });

    if (!project) {
      throw new Error(`Project not found: ${projectId}`);
    }

    await job.updateProgress(20);

    // Create temp directory for rendering
    workDir = await mkdtemp(join(tmpdir(), "milkdog-og-"));
    const outputPath = join(workDir, "og.png");

    // Render the OG image
    await renderOgImage(project.name, outputPath);
    await job.updateProgress(60);

    // Upload to S3
    const s3Key = `og-images/${projectId}.png`;
    const publicUrl = await uploadFile(outputPath, s3Key, "image/png");
    await job.updateProgress(90);

    // Update project thumbnail
    await prisma.project.update({
      where: { id: projectId },
      data: { thumbnail: publicUrl },
    });

    await job.updateProgress(100);

    console.log(
      `[og-image] OG image for project ${projectId} uploaded to ${publicUrl}`,
    );

    return { url: publicUrl };
  } catch (err) {
    const errorMessage = err instanceof Error ? err.message : String(err);
    console.error(
      `[og-image] Failed to render OG image for project ${projectId}:`,
      errorMessage,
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

export function createOgImageWorker(connection: Redis) {
  const worker = new Worker<OgImageJobData>("og-image", processOgImage, {
    connection,
    concurrency: 3,
  });

  worker.on("completed", (job) => {
    console.log(`[og-image] Job ${job.id} completed`);
  });

  worker.on("failed", (job, err) => {
    console.error(`[og-image] Job ${job?.id} failed:`, err.message);
  });

  return worker;
}
