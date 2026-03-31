/**
 * Floorplan parser — OpenCV (Python) primary, TypeScript fallback.
 *
 * Primary path: calls scripts/floorplan/parse_floorplan.py which uses
 *   OpenCV adaptive thresholding, Hough line detection, arc/gap-based
 *   door detection, and cross-section window detection.
 *
 * Fallback path: pure TypeScript pipeline (sharp + Otsu + morphology +
 *   connected-component room detection + enhanced door/window detection).
 *
 * Both paths produce the same FloorplanResult shape and run wall-splitting
 * so that doors and windows leave appropriate gaps in wall segments.
 */

import sharp from "sharp";
import { execFile } from "node:child_process";
import { writeFile, unlink, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { randomUUID } from "node:crypto";

/* ------------------------------------------------------------------ */
/*  Public types                                                       */
/* ------------------------------------------------------------------ */

export interface FloorplanResult {
  rooms: { name: string; polygon: [number, number][]; ceilingHeight: number }[];
  walls: {
    start: [number, number];
    end: [number, number];
    thickness: number;
  }[];
  doors: {
    position: [number, number];
    width: number;
    wallStart?: [number, number];
    wallEnd?: [number, number];
  }[];
  windows: {
    position: [number, number];
    width: number;
    wallStart?: [number, number];
    wallEnd?: [number, number];
  }[];
  overallWidth: number;
  overallDepth: number;
  scale: string;
  confidence: string;
}

/* ------------------------------------------------------------------ */
/*  Python runner                                                      */
/* ------------------------------------------------------------------ */

const SCRIPT_PATH = resolve(
  process.cwd(),
  "../../scripts/floorplan/parse_floorplan.py",
);

async function tryPythonParser(
  imageBuffer: Buffer,
): Promise<FloorplanResult | null> {
  const id = randomUUID();
  const inPath = join(tmpdir(), `floorplan-in-${id}.png`);
  const outPath = join(tmpdir(), `floorplan-out-${id}.json`);

  try {
    // Write image to temp file (convert to PNG for OpenCV compatibility)
    const pngBuf = await sharp(imageBuffer).png().toBuffer();
    await writeFile(inPath, pngBuf);

    // Try python3 first, fall back to python
    const python = await findPython();
    if (!python) return null;

    const result = await new Promise<string>((resolve, reject) => {
      execFile(
        python,
        [SCRIPT_PATH, "--input", inPath, "--output", outPath],
        { timeout: 30_000 },
        (err, _stdout, stderr) => {
          if (err) reject(new Error(stderr || err.message));
          else resolve(outPath);
        },
      );
    });

    const json = await readFile(result, "utf-8");
    const parsed = JSON.parse(json) as FloorplanResult;

    // Apply wall-splitting for doors and windows
    return splitWallsAtOpenings(parsed);
  } catch {
    // Python/OpenCV not available — fall through to TS fallback
    return null;
  } finally {
    await unlink(inPath).catch(() => {});
    await unlink(outPath).catch(() => {});
  }
}

async function findPython(): Promise<string | null> {
  for (const cmd of ["python3", "python"]) {
    try {
      await new Promise<void>((resolve, reject) => {
        execFile(cmd, ["--version"], { timeout: 5000 }, (err) =>
          err ? reject(err) : resolve(),
        );
      });
      // Check that opencv is importable
      await new Promise<void>((resolve, reject) => {
        execFile(
          cmd,
          ["-c", "import cv2; import numpy"],
          { timeout: 5000 },
          (err) => (err ? reject(err) : resolve()),
        );
      });
      return cmd;
    } catch {
      continue;
    }
  }
  return null;
}

/* ------------------------------------------------------------------ */
/*  Wall-splitting: create gaps at door/window positions               */
/* ------------------------------------------------------------------ */

function splitWallsAtOpenings(result: FloorplanResult): FloorplanResult {
  let walls = [...result.walls];

  const openings = [
    ...result.doors.map((d) => ({ ...d, type: "door" as const })),
    ...result.windows.map((w) => ({ ...w, type: "window" as const })),
  ];

  for (const opening of openings) {
    const pos = opening.position;
    const halfW = opening.width / 2;

    // Find the wall this opening belongs to
    let bestIdx = -1;
    let bestDist = Infinity;

    for (let i = 0; i < walls.length; i++) {
      const wall = walls[i]!;
      const dist = pointToSegmentDist(
        pos[0],
        pos[1],
        wall.start[0],
        wall.start[1],
        wall.end[0],
        wall.end[1],
      );
      // Also check wallStart/wallEnd hint if available
      let hintMatch = false;
      if (opening.wallStart && opening.wallEnd) {
        const ws = opening.wallStart;
        const we = opening.wallEnd;
        const dStart = Math.sqrt(
          (wall.start[0] - ws[0]) ** 2 + (wall.start[1] - ws[1]) ** 2,
        );
        const dEnd = Math.sqrt(
          (wall.end[0] - we[0]) ** 2 + (wall.end[1] - we[1]) ** 2,
        );
        if (dStart < 0.5 && dEnd < 0.5) hintMatch = true;
        // Also reversed
        const dStartR = Math.sqrt(
          (wall.start[0] - we[0]) ** 2 + (wall.start[1] - we[1]) ** 2,
        );
        const dEndR = Math.sqrt(
          (wall.end[0] - ws[0]) ** 2 + (wall.end[1] - ws[1]) ** 2,
        );
        if (dStartR < 0.5 && dEndR < 0.5) hintMatch = true;
      }

      const wallLen = Math.sqrt(
        (wall.end[0] - wall.start[0]) ** 2 +
          (wall.end[1] - wall.start[1]) ** 2,
      );

      if (hintMatch || (dist < wall.thickness * 3 && wallLen > opening.width)) {
        if (hintMatch || dist < bestDist) {
          bestDist = hintMatch ? -1 : dist;
          bestIdx = i;
          if (hintMatch) break;
        }
      }
    }

    if (bestIdx === -1) continue;

    const wall = walls[bestIdx]!;
    const wx = wall.end[0] - wall.start[0];
    const wz = wall.end[1] - wall.start[1];
    const wallLen = Math.sqrt(wx * wx + wz * wz);
    if (wallLen < 0.01) continue;

    // Project opening center onto wall
    const t =
      ((pos[0] - wall.start[0]) * wx + (pos[1] - wall.start[1]) * wz) /
      (wallLen * wallLen);
    const tClamped = Math.max(0, Math.min(1, t));

    const tHalf = halfW / wallLen;
    const tStart = Math.max(0, tClamped - tHalf);
    const tEnd = Math.min(1, tClamped + tHalf);

    // Split wall into up to 2 segments (before and after the gap)
    const newWalls: typeof walls = [];
    const minSegLen = 0.05; // minimum remaining segment length in meters

    if (tStart > 0) {
      const segEnd: [number, number] = [
        round2(wall.start[0] + wx * tStart),
        round2(wall.start[1] + wz * tStart),
      ];
      const segLen = Math.sqrt(
        (segEnd[0] - wall.start[0]) ** 2 + (segEnd[1] - wall.start[1]) ** 2,
      );
      if (segLen > minSegLen) {
        newWalls.push({
          start: wall.start,
          end: segEnd,
          thickness: wall.thickness,
        });
      }
    }

    if (tEnd < 1) {
      const segStart: [number, number] = [
        round2(wall.start[0] + wx * tEnd),
        round2(wall.start[1] + wz * tEnd),
      ];
      const segLen = Math.sqrt(
        (wall.end[0] - segStart[0]) ** 2 + (wall.end[1] - segStart[1]) ** 2,
      );
      if (segLen > minSegLen) {
        newWalls.push({
          start: segStart,
          end: wall.end,
          thickness: wall.thickness,
        });
      }
    }

    // Replace the original wall with the split segments
    walls.splice(bestIdx, 1, ...newWalls);
  }

  return { ...result, walls };
}

function pointToSegmentDist(
  px: number,
  py: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
): number {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-10)
    return Math.sqrt((px - x1) ** 2 + (py - y1) ** 2);
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / lenSq));
  const projX = x1 + t * dx;
  const projY = y1 + t * dy;
  return Math.sqrt((px - projX) ** 2 + (py - projY) ** 2);
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/* ------------------------------------------------------------------ */
/*  BinaryImage with fast separable morphology (O(w*h) per op)         */
/* ------------------------------------------------------------------ */

class BinaryImage {
  constructor(
    readonly width: number,
    readonly height: number,
    readonly data: Uint8Array = new Uint8Array(width * height),
  ) {}

  get(x: number, y: number): boolean {
    if (x < 0 || x >= this.width || y < 0 || y >= this.height) return false;
    return this.data[y * this.width + x] === 1;
  }

  set(x: number, y: number, v: boolean) {
    if (x >= 0 && x < this.width && y >= 0 && y < this.height)
      this.data[y * this.width + x] = v ? 1 : 0;
  }

  dilate(r: number): BinaryImage {
    const w = this.width,
      h = this.height;
    const temp = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) {
      const row = y * w;
      let last = -(r + 1);
      for (let x = 0; x < w; x++) {
        if (this.data[row + x]) last = x;
        if (x - last <= r) temp[row + x] = 1;
      }
      last = w + r + 1;
      for (let x = w - 1; x >= 0; x--) {
        if (this.data[row + x]) last = x;
        if (last - x <= r) temp[row + x] = 1;
      }
    }
    const out = new Uint8Array(w * h);
    for (let x = 0; x < w; x++) {
      let last = -(r + 1);
      for (let y = 0; y < h; y++) {
        if (temp[y * w + x]) last = y;
        if (y - last <= r) out[y * w + x] = 1;
      }
      last = h + r + 1;
      for (let y = h - 1; y >= 0; y--) {
        if (temp[y * w + x]) last = y;
        if (last - y <= r) out[y * w + x] = 1;
      }
    }
    return new BinaryImage(w, h, out);
  }

  erode(r: number): BinaryImage {
    const inv = new Uint8Array(this.data.length);
    for (let i = 0; i < inv.length; i++) inv[i] = this.data[i] ? 0 : 1;
    const dilInv = new BinaryImage(this.width, this.height, inv).dilate(r);
    const out = new Uint8Array(this.data.length);
    for (let i = 0; i < out.length; i++) out[i] = dilInv.data[i] ? 0 : 1;
    return new BinaryImage(this.width, this.height, out);
  }

  close(r: number): BinaryImage {
    return this.dilate(r).erode(r);
  }
}

/* ------------------------------------------------------------------ */
/*  Otsu threshold                                                     */
/* ------------------------------------------------------------------ */

function otsuThreshold(data: Uint8Array): number {
  const hist = new Float64Array(256);
  for (let i = 0; i < data.length; i++) hist[data[i]!]! += 1;
  const total = data.length;
  let sumAll = 0;
  for (let i = 0; i < 256; i++) sumAll += i * hist[i]!;
  let best = 128,
    maxVar = 0,
    w0 = 0,
    sum0 = 0;
  for (let t = 0; t < 256; t++) {
    w0 += hist[t]!;
    if (w0 === 0) continue;
    const w1 = total - w0;
    if (w1 === 0) break;
    sum0 += t * hist[t]!;
    const v = w0 * w1 * ((sum0 / w0 - (sumAll - sum0) / w1) ** 2);
    if (v > maxVar) {
      maxVar = v;
      best = t;
    }
  }
  return best;
}

/* ------------------------------------------------------------------ */
/*  Connected-component labeling                                       */
/* ------------------------------------------------------------------ */

interface Components {
  labels: Int32Array;
  count: number;
  sizes: Map<number, number>;
}

function labelComponents(img: BinaryImage, fg: boolean): Components {
  const w = img.width,
    h = img.height;
  const labels = new Int32Array(w * h);
  const sizes = new Map<number, number>();
  let next = 1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = y * w + x;
      if (labels[idx] || img.get(x, y) !== fg) continue;
      let size = 0;
      const q: number[] = [idx];
      labels[idx] = next;
      while (q.length) {
        const ci = q.pop()!;
        size++;
        const cx = ci % w,
          cy = (ci - cx) / w;
        for (const [dx, dy] of [
          [0, 1],
          [0, -1],
          [1, 0],
          [-1, 0],
        ] as const) {
          const nx = cx + dx,
            ny = cy + dy;
          if (nx < 0 || nx >= w || ny < 0 || ny >= h) continue;
          const ni = ny * w + nx;
          if (labels[ni] || img.get(nx, ny) !== fg) continue;
          labels[ni] = next;
          q.push(ni);
        }
      }
      sizes.set(next, size);
      next++;
    }
  }
  return { labels, count: next - 1, sizes };
}

/* ------------------------------------------------------------------ */
/*  Contour tracing + simplification                                   */
/* ------------------------------------------------------------------ */

function traceContour(
  labels: Int32Array,
  label: number,
  w: number,
  h: number,
): [number, number][] {
  let sx = -1,
    sy = -1;
  for (let y = 0; y < h && sx === -1; y++)
    for (let x = 0; x < w && sx === -1; x++)
      if (labels[y * w + x] === label) {
        sx = x;
        sy = y;
      }
  if (sx === -1) return [];
  const is = (x: number, y: number) =>
    x >= 0 && x < w && y >= 0 && y < h && labels[y * w + x] === label;
  const dx = [1, 1, 0, -1, -1, -1, 0, 1];
  const dy = [0, 1, 1, 1, 0, -1, -1, -1];
  const pts: [number, number][] = [[sx, sy]];
  let cx = sx,
    cy = sy;
  let bt = 6;
  const max = w * h * 2;
  for (let i = 0; i < max; i++) {
    const start = (bt + 1) % 8;
    let found = false;
    for (let j = 0; j < 8; j++) {
      const d = (start + j) % 8;
      const nx = cx + dx[d]!,
        ny = cy + dy[d]!;
      if (is(nx, ny)) {
        bt = (d + 4) % 8;
        cx = nx;
        cy = ny;
        found = true;
        break;
      }
    }
    if (!found || (cx === sx && cy === sy)) break;
    pts.push([cx, cy]);
  }
  return pts;
}

function simplifyPoly(
  pts: [number, number][],
  eps: number,
): [number, number][] {
  if (pts.length <= 2) return pts;
  const a = pts[0]!,
    b = pts[pts.length - 1]!;
  let maxD = 0,
    maxI = 0;
  for (let i = 1; i < pts.length - 1; i++) {
    const d = ptLineDist(pts[i]!, a, b);
    if (d > maxD) {
      maxD = d;
      maxI = i;
    }
  }
  if (maxD > eps) {
    const left = simplifyPoly(pts.slice(0, maxI + 1), eps);
    const right = simplifyPoly(pts.slice(maxI), eps);
    return [...left.slice(0, -1), ...right];
  }
  return [a, b];
}

function ptLineDist(
  p: [number, number],
  a: [number, number],
  b: [number, number],
): number {
  const dx = b[0] - a[0],
    dy = b[1] - a[1];
  const len = Math.sqrt(dx * dx + dy * dy);
  if (len < 1e-10)
    return Math.sqrt((p[0] - a[0]) ** 2 + (p[1] - a[1]) ** 2);
  return Math.abs(dx * (a[1] - p[1]) - (a[0] - p[0]) * dy) / len;
}

/* ------------------------------------------------------------------ */
/*  Helpers                                                            */
/* ------------------------------------------------------------------ */

function subsample(pts: [number, number][], n: number): [number, number][] {
  if (pts.length <= n * 3) return pts;
  const r: [number, number][] = [];
  for (let i = 0; i < pts.length; i += n) r.push(pts[i]!);
  return r;
}

function snapOrtho(
  poly: [number, number][],
  thr: number,
): [number, number][] {
  return poly.map((p, i) => {
    const prev = poly[(i + poly.length - 1) % poly.length]!;
    let [rx, ry] = p;
    if (Math.abs(rx - prev[0]) < thr) rx = prev[0];
    if (Math.abs(ry - prev[1]) < thr) ry = prev[1];
    return [rx, ry] as [number, number];
  });
}

function polygonArea(pts: [number, number][]): number {
  let a = 0;
  for (let i = 0; i < pts.length; i++) {
    const [ax, ay] = pts[i]!;
    const [bx, by] = pts[(i + 1) % pts.length]!;
    a += ax * by - bx * ay;
  }
  return Math.abs(a) / 2;
}

function detectWallThickness(img: BinaryImage): number {
  const runs: number[] = [];
  const ystep = Math.max(1, Math.floor(img.height / 80));
  const xstep = Math.max(1, Math.floor(img.width / 80));
  for (let y = 0; y < img.height; y += ystep) {
    let s = -1;
    for (let x = 0; x <= img.width; x++) {
      const w = x < img.width && img.get(x, y);
      if (w && s === -1) s = x;
      else if (!w && s !== -1) {
        const len = x - s;
        if (len >= 3 && len <= img.width / 6) runs.push(len);
        s = -1;
      }
    }
  }
  for (let x = 0; x < img.width; x += xstep) {
    let s = -1;
    for (let y = 0; y <= img.height; y++) {
      const w = y < img.height && img.get(x, y);
      if (w && s === -1) s = y;
      else if (!w && s !== -1) {
        const len = y - s;
        if (len >= 3 && len <= img.height / 6) runs.push(len);
        s = -1;
      }
    }
  }
  if (!runs.length) return 10;
  const buckets = new Map<number, number>();
  for (const r of runs) {
    const b = Math.round(r / 2) * 2;
    buckets.set(b, (buckets.get(b) ?? 0) + 1);
  }
  let best = 10,
    bc = 0;
  for (const [b, c] of buckets)
    if (c > bc) {
      bc = c;
      best = b;
    }
  return Math.max(4, best);
}

function findBgLabel(labels: Int32Array, w: number, h: number): number {
  const counts = new Map<number, number>();
  for (let x = 0; x < w; x++) {
    const t = labels[x]!;
    const b = labels[(h - 1) * w + x]!;
    if (t) counts.set(t, (counts.get(t) ?? 0) + 1);
    if (b) counts.set(b, (counts.get(b) ?? 0) + 1);
  }
  for (let y = 0; y < h; y++) {
    const l = labels[y * w]!;
    const r = labels[y * w + w - 1]!;
    if (l) counts.set(l, (counts.get(l) ?? 0) + 1);
    if (r) counts.set(r, (counts.get(r) ?? 0) + 1);
  }
  let bg = 0,
    mx = 0;
  for (const [l, c] of counts)
    if (c > mx) {
      mx = c;
      bg = l;
    }
  return bg;
}

function classifyRoom(areaSqM: number, idx: number): string {
  if (areaSqM < 2) return "Closet";
  if (areaSqM < 4) return "Bathroom";
  if (areaSqM < 6) return "Hallway";
  if (areaSqM < 10) return "Bedroom";
  if (areaSqM < 14) return "Kitchen";
  if (idx === 0) return "Living Room";
  return "Bedroom";
}

function estimateScale(
  polys: [number, number][][],
  wallThPx: number,
): number {
  const s1 = 0.15 / wallThPx;
  let totalPx = 0;
  for (const p of polys) totalPx += polygonArea(p);
  const s2 = totalPx > 0 ? Math.sqrt(70 / totalPx) : s1;
  return s1 * 0.6 + s2 * 0.4;
}

function getBBox(labels: Int32Array, label: number, w: number, h: number) {
  let minX = w,
    minY = h,
    maxX = 0,
    maxY = 0;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++)
      if (labels[y * w + x] === label) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
  return { minX, minY, maxX, maxY };
}

/* ------------------------------------------------------------------ */
/*  TS fallback: enhanced door detection (gap analysis)                */
/* ------------------------------------------------------------------ */

function detectDoorsTS(
  clean: BinaryImage,
  sealed: BinaryImage,
  wallTh: number,
  scale: number,
  wallSegs: FloorplanResult["walls"],
): FloorplanResult["doors"] {
  const w = clean.width;
  const h = clean.height;
  const doors: FloorplanResult["doors"] = [];

  // Find pixels that were added by the sealing close — these are door gaps
  const doorFill = new BinaryImage(w, h);
  for (let i = 0; i < w * h; i++) {
    doorFill.data[i] = sealed.data[i] === 1 && clean.data[i] === 0 ? 1 : 0;
  }

  const dc = labelComponents(doorFill, true);
  for (let dl = 1; dl <= dc.count; dl++) {
    const size = dc.sizes.get(dl) ?? 0;
    if (size < wallTh * 2) continue;

    const bb = getBBox(dc.labels, dl, w, h);
    const bw = bb.maxX - bb.minX;
    const bh = bb.maxY - bb.minY;
    const doorW = Math.min(bw, bh) * scale;
    const doorPos: [number, number] = [
      round2(((bb.minX + bb.maxX) / 2) * scale),
      round2(((bb.minY + bb.maxY) / 2) * scale),
    ];

    if (doorW < 0.4 || doorW > 2.0) continue;

    // Find nearest wall to associate with
    let bestWall: FloorplanResult["walls"][0] | undefined;
    let bestDist = Infinity;
    for (const wall of wallSegs) {
      const d = pointToSegmentDist(
        doorPos[0], doorPos[1],
        wall.start[0], wall.start[1],
        wall.end[0], wall.end[1],
      );
      if (d < bestDist) {
        bestDist = d;
        bestWall = wall;
      }
    }

    doors.push({
      position: doorPos,
      width: round2(doorW),
      wallStart: bestWall ? bestWall.start : undefined,
      wallEnd: bestWall ? bestWall.end : undefined,
    });
  }

  return doors;
}

/* ------------------------------------------------------------------ */
/*  TS fallback: window detection via wall cross-section analysis      */
/* ------------------------------------------------------------------ */

function detectWindowsTS(
  wallImg: BinaryImage,
  wallTh: number,
  scale: number,
  wallSegs: FloorplanResult["walls"],
): FloorplanResult["windows"] {
  const windows: FloorplanResult["windows"] = [];
  const w = wallImg.width;
  const h = wallImg.height;

  for (const wall of wallSegs) {
    // Convert back to pixel space
    const x1 = wall.start[0] / scale;
    const y1 = wall.start[1] / scale;
    const x2 = wall.end[0] / scale;
    const y2 = wall.end[1] / scale;
    const length = Math.sqrt((x2 - x1) ** 2 + (y2 - y1) ** 2);

    if (length < wallTh * 5) continue;

    const dx = (x2 - x1) / length;
    const dy = (y2 - y1) / length;
    const nx = -dy;
    const ny = dx;

    const profileHalf = Math.floor(wallTh * 1.5);
    const numSamples = Math.max(10, Math.floor(length / 2));

    let windowStart: [number, number] | null = null;
    let prevIsWindow = false;

    for (let i = 0; i <= numSamples; i++) {
      const t = i / numSamples;
      const px = x1 + (x2 - x1) * t;
      const py = y1 + (y2 - y1) * t;

      // Count transitions in perpendicular cross-section
      let transitions = 0;
      let prevVal = false;
      let filledCount = 0;

      for (let off = -profileHalf; off <= profileHalf; off++) {
        const sx = Math.round(px + nx * off);
        const sy = Math.round(py + ny * off);
        const val = sx >= 0 && sx < w && sy >= 0 && sy < h && wallImg.get(sx, sy);
        if (val !== prevVal && off > -profileHalf) transitions++;
        if (val) filledCount++;
        prevVal = val;
      }

      const totalProfile = profileHalf * 2 + 1;
      const hasMaterial = filledCount > totalProfile * 0.15;
      const isWindow = transitions >= 4 && hasMaterial;

      if (isWindow && !prevIsWindow) {
        windowStart = [px, py];
      } else if (!isWindow && prevIsWindow && windowStart) {
        const winW = Math.sqrt(
          (windowStart[0] - px) ** 2 + (windowStart[1] - py) ** 2,
        ) * scale;

        if (winW > wallTh * scale * 2 && winW < wallTh * scale * 16) {
          const midX = (windowStart[0] + px) / 2;
          const midY = (windowStart[1] + py) / 2;
          windows.push({
            position: [round2(midX * scale), round2(midY * scale)],
            width: round2(winW),
            wallStart: wall.start,
            wallEnd: wall.end,
          });
        }
        windowStart = null;
      }

      prevIsWindow = isWindow;
    }

    // Handle window extending to wall end
    if (prevIsWindow && windowStart) {
      const winW =
        Math.sqrt(
          (windowStart[0] - x2) ** 2 + (windowStart[1] - y2) ** 2,
        ) * scale;
      if (winW > wallTh * scale * 2 && winW < wallTh * scale * 16) {
        const midX = (windowStart[0] + x2) / 2;
        const midY = (windowStart[1] + y2) / 2;
        windows.push({
          position: [round2(midX * scale), round2(midY * scale)],
          width: round2(winW),
          wallStart: wall.start,
          wallEnd: wall.end,
        });
      }
    }
  }

  return windows;
}

/* ------------------------------------------------------------------ */
/*  TypeScript fallback pipeline                                       */
/* ------------------------------------------------------------------ */

async function tsFallback(imageBuffer: Buffer): Promise<FloorplanResult> {
  const TARGET = 1000;

  const { data, info } = await sharp(imageBuffer)
    .grayscale()
    .resize(TARGET, null, { withoutEnlargement: true, fit: "inside" })
    .blur(1.2)
    .raw()
    .toBuffer({ resolveWithObject: true });

  const w = info.width;
  const h = info.height;

  // Otsu threshold
  const thr = otsuThreshold(data);
  let darkCount = 0;
  for (let i = 0; i < data.length; i++) if (data[i]! < thr) darkCount++;
  const inverted = darkCount > data.length * 0.5;

  const wallImg = new BinaryImage(w, h);
  for (let i = 0; i < data.length; i++) {
    const isDark = data[i]! < thr;
    wallImg.set(i % w, Math.floor(i / w), inverted ? !isDark : isDark);
  }

  const wallTh = detectWallThickness(wallImg);
  const clean = wallImg.close(Math.max(1, Math.round(wallTh * 0.3)));

  const sealR = Math.max(5, Math.round(wallTh * 2.5));
  const sealed = clean.close(sealR);

  // Room detection
  const comp = labelComponents(sealed, false);
  const bg = findBgLabel(comp.labels, w, h);
  const minPx = w * h * 0.003;
  const roomLabels = [...comp.sizes.entries()]
    .filter(([l]) => l !== bg)
    .filter(([, s]) => s > minPx)
    .sort((a, b) => b[1] - a[1])
    .map(([l]) => l);

  if (!roomLabels.length) {
    throw new Error("No rooms detected in the floorplan image");
  }

  // Contour tracing
  const eps = Math.max(2, wallTh * 0.7);
  const polys: [number, number][][] = [];

  for (const label of roomLabels) {
    let contour = traceContour(comp.labels, label, w, h);
    if (contour.length < 8) continue;
    contour = subsample(
      contour,
      Math.max(1, Math.floor(contour.length / 400)),
    );
    let poly = simplifyPoly(contour, eps);
    poly = snapOrtho(poly, wallTh * 0.4);
    poly = poly.filter((p, i) => {
      const prev = poly[(i + poly.length - 1) % poly.length]!;
      return Math.abs(p[0] - prev[0]) > 0.5 || Math.abs(p[1] - prev[1]) > 0.5;
    });
    if (poly.length >= 3) polys.push(poly);
  }

  if (!polys.length) {
    throw new Error("Failed to extract room polygons from floorplan");
  }

  const scale = estimateScale(polys, wallTh);
  const wallThM = round2(wallTh * scale);

  // Rooms
  const rooms = polys.map((poly, idx) => {
    const scaled = poly.map(
      ([x, y]) => [round2(x * scale), round2(y * scale)] as [number, number],
    );
    const area = polygonArea(scaled);
    return {
      name: classifyRoom(area, idx),
      polygon: scaled,
      ceilingHeight: 2.7,
    };
  });

  // Deduplicate room names
  const nc = new Map<string, number>();
  for (const r of rooms) nc.set(r.name, (nc.get(r.name) ?? 0) + 1);
  const ni = new Map<string, number>();
  for (const r of rooms) {
    if ((nc.get(r.name) ?? 0) > 1) {
      const i = (ni.get(r.name) ?? 0) + 1;
      ni.set(r.name, i);
      r.name = `${r.name} ${i}`;
    }
  }

  // Walls from polygon edges
  const wallSegs: FloorplanResult["walls"] = [];
  const edgeSet = new Set<string>();
  for (const poly of polys) {
    const scaled = poly.map(
      ([x, y]) => [round2(x * scale), round2(y * scale)] as [number, number],
    );
    for (let i = 0; i < scaled.length; i++) {
      const a = scaled[i]!;
      const b = scaled[(i + 1) % scaled.length]!;
      const key =
        a[0] < b[0] || (a[0] === b[0] && a[1] < b[1])
          ? `${a[0]},${a[1]}-${b[0]},${b[1]}`
          : `${b[0]},${b[1]}-${a[0]},${a[1]}`;
      if (edgeSet.has(key)) continue;
      edgeSet.add(key);
      const len = Math.sqrt((b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2);
      if (len < 0.1) continue;
      wallSegs.push({ start: a, end: b, thickness: wallThM });
    }
  }

  // Doors (enhanced gap detection)
  const doors = detectDoorsTS(clean, sealed, wallTh, scale, wallSegs);

  // Windows (cross-section analysis)
  const windows = detectWindowsTS(wallImg, wallTh, scale, wallSegs);

  // Overall dimensions
  let maxX = 0,
    maxY = 0;
  for (const poly of polys)
    for (const [x, y] of poly) {
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
    }

  const result: FloorplanResult = {
    rooms,
    walls: wallSegs,
    doors,
    windows,
    overallWidth: round2(maxX * scale),
    overallDepth: round2(maxY * scale),
    scale: "meters",
    confidence: doors.length > 0 || windows.length > 0 ? "medium" : "low",
  };

  // Split walls at openings
  return splitWallsAtOpenings(result);
}

/* ------------------------------------------------------------------ */
/*  Main entry point                                                   */
/* ------------------------------------------------------------------ */

export async function parseFloorplanImage(
  imageBuffer: Buffer,
): Promise<FloorplanResult> {
  // Try OpenCV Python parser first (more accurate)
  const pyResult = await tryPythonParser(imageBuffer);
  if (pyResult) return pyResult;

  // Fall back to TypeScript pipeline
  return tsFallback(imageBuffer);
}
