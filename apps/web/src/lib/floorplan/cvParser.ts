/**
 * Computer-vision floorplan parser.
 *
 * Replaces the Claude-vision API call with a local pipeline:
 *   sharp (preprocess) -> Otsu threshold -> morphological ops
 *   -> connected-component room detection -> contour tracing
 *   -> polygon simplification -> wall/door extraction -> scale estimation
 *
 * Open-source dependencies: sharp (libvips, LGPL-2.1).
 * Everything else is pure TypeScript — no external CV library needed.
 */

import sharp from "sharp";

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
  doors: { position: [number, number]; width: number }[];
  windows: { position: [number, number]; width: number }[];
  overallWidth: number;
  overallDepth: number;
  scale: string;
  confidence: string;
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

  /** Square dilation via separable nearest-foreground scan — O(w*h). */
  dilate(r: number): BinaryImage {
    const w = this.width,
      h = this.height;
    const temp = new Uint8Array(w * h);

    // Horizontal pass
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

    // Vertical pass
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

  /** Square erosion = complement of dilation of complement. */
  erode(r: number): BinaryImage {
    const inv = new Uint8Array(this.data.length);
    for (let i = 0; i < inv.length; i++) inv[i] = this.data[i] ? 0 : 1;
    const dilInv = new BinaryImage(this.width, this.height, inv).dilate(r);
    const out = new Uint8Array(this.data.length);
    for (let i = 0; i < out.length; i++) out[i] = dilInv.data[i] ? 0 : 1;
    return new BinaryImage(this.width, this.height, out);
  }

  /** Morphological closing (dilate then erode). Fills gaps ≤ 2r wide. */
  close(r: number): BinaryImage {
    return this.dilate(r).erode(r);
  }
}

/* ------------------------------------------------------------------ */
/*  Otsu's method — optimal binarisation threshold                     */
/* ------------------------------------------------------------------ */

function otsuThreshold(data: Uint8Array): number {
  const hist = new Float64Array(256);
  for (let i = 0; i < data.length; i++) {
    // data[i] is always 0-255 for Uint8Array, hist is 256 wide — both in bounds
    hist[data[i]!] = hist[data[i]!]! + 1;
  }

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
/*  Connected-component labeling (4-connected BFS flood-fill)          */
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
/*  Moore-neighbor contour tracing (8-connected boundary)              */
/* ------------------------------------------------------------------ */

function traceContour(
  labels: Int32Array,
  label: number,
  w: number,
  h: number,
): [number, number][] {
  // Find topmost-leftmost pixel of this label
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

  // 8 directions CW: E SE S SW W NW N NE
  const dx = [1, 1, 0, -1, -1, -1, 0, 1];
  const dy = [0, 1, 1, 1, 0, -1, -1, -1];

  const pts: [number, number][] = [[sx, sy]];
  let cx = sx,
    cy = sy;
  let bt = 6; // backtrack direction — pixel above start is background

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

/* ------------------------------------------------------------------ */
/*  Douglas-Peucker polygon simplification                             */
/* ------------------------------------------------------------------ */

function simplify(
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
    const left = simplify(pts.slice(0, maxI + 1), eps);
    const right = simplify(pts.slice(maxI), eps);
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

/** Snap near-orthogonal edges so walls come out perfectly straight. */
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

/** Estimate wall thickness as the mode of horizontal/vertical dark-pixel run lengths. */
function detectWallThickness(img: BinaryImage): number {
  const runs: number[] = [];
  const ystep = Math.max(1, Math.floor(img.height / 80));
  const xstep = Math.max(1, Math.floor(img.width / 80));

  // Horizontal runs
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
  // Vertical runs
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

  // Mode in 2-px buckets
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

/** Background = the non-wall component that touches the most image-border pixels. */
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

function classifyRoom(
  areaSqM: number,
  idx: number,
  _total: number,
): string {
  if (areaSqM < 2) return "Closet";
  if (areaSqM < 4) return "Bathroom";
  if (areaSqM < 6) return "Hallway";
  if (areaSqM < 10) return "Bedroom";
  if (areaSqM < 14) return "Kitchen";
  if (idx === 0) return "Living Room";
  return "Bedroom";
}

/**
 * Scale estimation (meters-per-pixel).
 * Two heuristics blended:
 *   1. Wall thickness should be ~0.15 m (average of outer/inner).
 *   2. Total room area should be ~70 sq m (typical apartment).
 */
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

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/* ------------------------------------------------------------------ */
/*  Main entry point                                                   */
/* ------------------------------------------------------------------ */

export async function parseFloorplanImage(
  imageBuffer: Buffer,
): Promise<FloorplanResult> {
  const TARGET = 1000;

  // ---- 1. Preprocess with sharp: grayscale, resize, slight blur ----
  const { data, info } = await sharp(imageBuffer)
    .grayscale()
    .resize(TARGET, null, { withoutEnlargement: true, fit: "inside" })
    .blur(1.2)
    .raw()
    .toBuffer({ resolveWithObject: true });

  const w = info.width;
  const h = info.height;

  // ---- 2. Otsu threshold → binary ----
  const thr = otsuThreshold(data);

  // Detect if image is inverted (light walls on dark background)
  let darkCount = 0;
  for (let i = 0; i < data.length; i++) if (data[i]! < thr) darkCount++;
  const inverted = darkCount > data.length * 0.5;

  const wallImg = new BinaryImage(w, h);
  for (let i = 0; i < data.length; i++) {
    const isDark = data[i]! < thr;
    wallImg.set(i % w, Math.floor(i / w), inverted ? !isDark : isDark);
  }

  // ---- 3. Wall thickness detection ----
  const wallTh = detectWallThickness(wallImg);

  // ---- 4. Clean noise (small morphological close) ----
  const clean = wallImg.close(Math.max(1, Math.round(wallTh * 0.3)));

  // ---- 5. Seal door gaps for room detection (heavier close) ----
  const sealR = Math.max(5, Math.round(wallTh * 2.5));
  const sealed = clean.close(sealR);

  // ---- 6. Find room regions (non-wall connected components) ----
  const comp = labelComponents(sealed, false);

  // ---- 7. Identify and remove background + tiny regions ----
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

  // ---- 8. Trace and simplify room contours ----
  const eps = Math.max(2, wallTh * 0.7);
  const polys: [number, number][][] = [];

  for (const label of roomLabels) {
    let contour = traceContour(comp.labels, label, w, h);
    if (contour.length < 8) continue;

    contour = subsample(
      contour,
      Math.max(1, Math.floor(contour.length / 400)),
    );
    let poly = simplify(contour, eps);
    poly = snapOrtho(poly, wallTh * 0.4);

    // Remove consecutive near-duplicate vertices
    poly = poly.filter((p, i) => {
      const prev = poly[(i + poly.length - 1) % poly.length]!;
      return Math.abs(p[0] - prev[0]) > 0.5 || Math.abs(p[1] - prev[1]) > 0.5;
    });

    if (poly.length >= 3) polys.push(poly);
  }

  if (!polys.length) {
    throw new Error("Failed to extract room polygons from floorplan");
  }

  // ---- 9. Estimate scale (meters per pixel) ----
  const scale = estimateScale(polys, wallTh);
  const wallThM = round2(wallTh * scale);

  // ---- 10. Build room output ----
  const rooms = polys.map((poly, idx) => {
    const scaled = poly.map(
      ([x, y]) => [round2(x * scale), round2(y * scale)] as [number, number],
    );
    const area = polygonArea(scaled);
    return {
      name: classifyRoom(area, idx, polys.length),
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

  // ---- 11. Extract walls from polygon edges ----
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

  // ---- 12. Detect doors (pixels added by the sealing close) ----
  const doors: FloorplanResult["doors"] = [];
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
    if (doorW > 0.4 && doorW < 2.0) {
      doors.push({
        position: [
          round2(((bb.minX + bb.maxX) / 2) * scale),
          round2(((bb.minY + bb.maxY) / 2) * scale),
        ],
        width: round2(doorW),
      });
    }
  }

  // ---- 13. Overall dimensions ----
  let maxX = 0,
    maxY = 0;
  for (const poly of polys)
    for (const [x, y] of poly) {
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
    }

  return {
    rooms,
    walls: wallSegs,
    doors,
    windows: [],
    overallWidth: round2(maxX * scale),
    overallDepth: round2(maxY * scale),
    scale: "meters",
    confidence: "medium",
  };
}
