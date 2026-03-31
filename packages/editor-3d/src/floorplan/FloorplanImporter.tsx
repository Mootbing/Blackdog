import React, { useState, useCallback, useRef } from 'react';
import { nanoid } from 'nanoid';
import type { SceneState, WallSegment, Room, Doorway, WindowOpening, Point2D, RoomType } from '@blackdog/types';
import { Button } from '@blackdog/ui';
import { detectRooms } from './roomDetector';

interface FloorplanImporterProps {
  onImport: (scene: SceneState) => void;
  onCancel: () => void;
}

interface ParsedFloorplan {
  walls: WallSegment[];
  rooms: Room[];
  doorways: Doorway[];
  windows: WindowOpening[];
}

/* ------------------------------------------------------------------ */
/*  SVG parsing (existing, for .svg files)                             */
/* ------------------------------------------------------------------ */

function parseSvgFloorplan(svgText: string): WallSegment[] {
  const parser = new DOMParser();
  const doc = parser.parseFromString(svgText, 'image/svg+xml');
  const walls: WallSegment[] = [];

  const lines = doc.querySelectorAll('line');
  lines.forEach((line) => {
    const x1 = parseFloat(line.getAttribute('x1') ?? '0') / 100;
    const y1 = parseFloat(line.getAttribute('y1') ?? '0') / 100;
    const x2 = parseFloat(line.getAttribute('x2') ?? '0') / 100;
    const y2 = parseFloat(line.getAttribute('y2') ?? '0') / 100;
    walls.push({ id: nanoid(), start: { x: x1, z: y1 }, end: { x: x2, z: y2 }, height: 2.7, thickness: 0.15 });
  });

  const rects = doc.querySelectorAll('rect');
  rects.forEach((rect) => {
    const x = parseFloat(rect.getAttribute('x') ?? '0') / 100;
    const y = parseFloat(rect.getAttribute('y') ?? '0') / 100;
    const w = parseFloat(rect.getAttribute('width') ?? '0') / 100;
    const h = parseFloat(rect.getAttribute('height') ?? '0') / 100;
    const corners: Point2D[] = [
      { x, z: y },
      { x: x + w, z: y },
      { x: x + w, z: y + h },
      { x, z: y + h },
    ];
    for (let i = 0; i < 4; i++) {
      walls.push({ id: nanoid(), start: corners[i]!, end: corners[(i + 1) % 4]!, height: 2.7, thickness: 0.15 });
    }
  });

  const polyElements = doc.querySelectorAll('polyline, polygon');
  polyElements.forEach((el) => {
    const pointsStr = el.getAttribute('points') ?? '';
    const points: Point2D[] = pointsStr.trim().split(/\s+/).map((pair) => {
      const [px, pz] = pair.split(',').map(Number);
      return { x: (px ?? 0) / 100, z: (pz ?? 0) / 100 };
    });
    for (let i = 0; i < points.length - 1; i++) {
      walls.push({ id: nanoid(), start: points[i]!, end: points[i + 1]!, height: 2.7, thickness: 0.15 });
    }
    if (el.tagName === 'polygon' && points.length > 2) {
      walls.push({ id: nanoid(), start: points[points.length - 1]!, end: points[0]!, height: 2.7, thickness: 0.15 });
    }
  });

  return walls;
}

/* ------------------------------------------------------------------ */
/*  Convert AI / CV API response → ParsedFloorplan                     */
/* ------------------------------------------------------------------ */

interface CVApiResponse {
  rooms: { name: string; polygon: [number, number][]; ceilingHeight: number }[];
  walls: { start: [number, number]; end: [number, number]; thickness: number }[];
  doors: { position: [number, number]; width: number; wallStart?: [number, number]; wallEnd?: [number, number] }[];
  windows: { position: [number, number]; width: number; wallStart?: [number, number]; wallEnd?: [number, number] }[];
}

function inferRoomType(name: string): RoomType {
  const lower = name.toLowerCase();
  if (lower.includes('living')) return 'living_room';
  if (lower.includes('bed')) return 'bedroom';
  if (lower.includes('kitchen')) return 'kitchen';
  if (lower.includes('bath') || lower.includes('wc') || lower.includes('toilet')) return 'bathroom';
  if (lower.includes('dining')) return 'dining_room';
  if (lower.includes('office') || lower.includes('study')) return 'office';
  if (lower.includes('hall') || lower.includes('corridor') || lower.includes('entry')) return 'hallway';
  if (lower.includes('closet') || lower.includes('storage') || lower.includes('wardrobe')) return 'closet';
  if (lower.includes('laundry')) return 'laundry';
  return 'other';
}

function cvResponseToFloorplan(data: CVApiResponse): ParsedFloorplan {
  const walls: WallSegment[] = data.walls.map((w, idx) => ({
    id: `wall-${idx}`,
    start: { x: w.start[0], z: w.start[1] },
    end: { x: w.end[0], z: w.end[1] },
    height: 2.7,
    thickness: w.thickness ?? 0.15,
  }));

  const rooms: Room[] = data.rooms.map((r) => ({
    id: nanoid(),
    name: r.name,
    roomType: inferRoomType(r.name),
    boundaryPolygon: r.polygon.map(([x, z]) => ({ x, z })),
    wallSegments: [],
    floorMaterial: { type: 'hardwood' },
    wallMaterials: {},
    ceilingHeight: r.ceilingHeight ?? 2.7,
  }));

  // Associate wall segments with rooms that share edges
  rooms.forEach((room) => {
    room.wallSegments = walls
      .filter((wall) =>
        room.boundaryPolygon.some((p1, i) => {
          const p2 = room.boundaryPolygon[(i + 1) % room.boundaryPolygon.length]!;
          const midWx = (wall.start.x + wall.end.x) / 2;
          const midWz = (wall.start.z + wall.end.z) / 2;
          const midEx = (p1.x + p2.x) / 2;
          const midEz = (p1.z + p2.z) / 2;
          return Math.sqrt((midWx - midEx) ** 2 + (midWz - midEz) ** 2) < 0.5;
        }),
      )
      .map((w) => w.id);
  });

  // Build Doorway objects from detected doors
  const doorways: Doorway[] = (data.doors ?? []).map((d, idx) => {
    // Find the two rooms adjacent to this door position
    const nearRooms = rooms
      .filter((room) => {
        const cx = room.boundaryPolygon.reduce((s, p) => s + p.x, 0) / room.boundaryPolygon.length;
        const cz = room.boundaryPolygon.reduce((s, p) => s + p.z, 0) / room.boundaryPolygon.length;
        const dist = Math.sqrt((d.position[0] - cx) ** 2 + (d.position[1] - cz) ** 2);
        return dist < 10; // within 10m
      })
      .sort((a, b) => {
        const distA = minDistToPolygon(d.position[0], d.position[1], a.boundaryPolygon);
        const distB = minDistToPolygon(d.position[0], d.position[1], b.boundaryPolygon);
        return distA - distB;
      });

    // Find nearest wall segment
    const nearestWallId = findNearestWallId(d.position[0], d.position[1], walls);

    return {
      id: `door-${idx}`,
      roomA: nearRooms[0]?.id ?? '',
      roomB: nearRooms[1]?.id ?? '',
      position: { x: d.position[0], y: 0, z: d.position[1] },
      width: d.width,
      height: 2.1,
      wallId: nearestWallId,
    };
  });

  // Build WindowOpening objects from detected windows
  const windowOpenings: WindowOpening[] = (data.windows ?? []).map((w, idx) => {
    const nearestWallId = findNearestWallId(w.position[0], w.position[1], walls);
    return {
      id: `window-${idx}`,
      wallId: nearestWallId,
      position: { x: w.position[0], y: 1.2, z: w.position[1] },
      width: w.width,
      height: 1.2,
      sillHeight: 0.9,
    };
  });

  return { walls, rooms, doorways, windows: windowOpenings };
}

function minDistToPolygon(px: number, pz: number, polygon: Point2D[]): number {
  let minD = Infinity;
  for (let i = 0; i < polygon.length; i++) {
    const a = polygon[i]!;
    const b = polygon[(i + 1) % polygon.length]!;
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const lenSq = dx * dx + dz * dz;
    const t = lenSq > 0 ? Math.max(0, Math.min(1, ((px - a.x) * dx + (pz - a.z) * dz) / lenSq)) : 0;
    const projX = a.x + t * dx;
    const projZ = a.z + t * dz;
    const d = Math.sqrt((px - projX) ** 2 + (pz - projZ) ** 2);
    if (d < minD) minD = d;
  }
  return minD;
}

function findNearestWallId(px: number, pz: number, walls: WallSegment[]): string {
  let bestId = '';
  let bestDist = Infinity;
  for (const wall of walls) {
    const dx = wall.end.x - wall.start.x;
    const dz = wall.end.z - wall.start.z;
    const lenSq = dx * dx + dz * dz;
    const t = lenSq > 0 ? Math.max(0, Math.min(1, ((px - wall.start.x) * dx + (pz - wall.start.z) * dz) / lenSq)) : 0;
    const projX = wall.start.x + t * dx;
    const projZ = wall.start.z + t * dz;
    const d = Math.sqrt((px - projX) ** 2 + (pz - projZ) ** 2);
    if (d < bestDist) {
      bestDist = d;
      bestId = wall.id;
    }
  }
  return bestId;
}

/* ------------------------------------------------------------------ */
/*  Build SceneState from parsed data                                  */
/* ------------------------------------------------------------------ */

function buildSceneState(parsed: ParsedFloorplan): SceneState {
  return {
    rooms: parsed.rooms,
    doorways: parsed.doorways,
    objects: [],
    measurements: [],
    windows: parsed.windows,
    northBearing: 0,
  };
}

/* ------------------------------------------------------------------ */
/*  Component                                                          */
/* ------------------------------------------------------------------ */

export const FloorplanImporter: React.FC<FloorplanImporterProps> = function FloorplanImporter({
  onImport,
  onCancel,
}) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [parsed, setParsed] = useState<ParsedFloorplan | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleFileChange = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;

      setError(null);
      setParsed(null);
      setPreviewUrl(null);

      const isSvg = file.name.endsWith('.svg') || file.type === 'image/svg+xml';
      const isRaster = /\.(png|jpe?g|webp)$/i.test(file.name) ||
        ['image/png', 'image/jpeg', 'image/webp'].includes(file.type);

      if (!isSvg && !isRaster) {
        setError('Supported formats: SVG, PNG, JPEG, WebP');
        return;
      }

      try {
        if (isSvg) {
          // Local SVG parsing (fast, no server round-trip)
          const text = await file.text();
          setPreviewUrl(`data:image/svg+xml;base64,${btoa(text)}`);
          const walls = parseSvgFloorplan(text);
          if (walls.length === 0) {
            setError('No wall segments found in SVG. Make sure your floorplan uses line, rect, polyline, or polygon elements.');
            return;
          }
          const rooms = detectRooms(walls);
          setParsed({ walls, rooms, doorways: [], windows: [] });
        } else {
          // Raster image → send to CV parser API
          setLoading(true);
          setPreviewUrl(URL.createObjectURL(file));

          const formData = new FormData();
          formData.append('image', file);

          const response = await fetch('/api/ai/floorplan', {
            method: 'POST',
            body: formData,
          });

          if (!response.ok) {
            const err = await response.json().catch(() => ({}));
            throw new Error(err.error || 'Floorplan analysis failed');
          }

          const data: CVApiResponse = await response.json();
          setParsed(cvResponseToFloorplan(data));
        }
      } catch (err) {
        setError(`Failed to parse floorplan: ${err instanceof Error ? err.message : 'Unknown error'}`);
      } finally {
        setLoading(false);
      }
    },
    [],
  );

  const handleConfirmImport = useCallback(() => {
    if (!parsed) return;
    const sceneState = buildSceneState(parsed);
    onImport(sceneState);
  }, [parsed, onImport]);

  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        background: 'rgba(0,0,0,0.6)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 100,
      }}
    >
      <div
        style={{
          background: '#fff',
          borderRadius: 12,
          padding: 24,
          maxWidth: 600,
          width: '100%',
          maxHeight: '80vh',
          overflow: 'auto',
        }}
      >
        <h2 style={{ margin: '0 0 16px', fontSize: 20, fontWeight: 600 }}>
          Import Floorplan
        </h2>

        <p style={{ color: '#666', marginBottom: 16 }}>
          Upload a floorplan image. Walls, rooms, and doors will be automatically
          detected using computer vision.
        </p>

        <input
          ref={fileInputRef}
          type="file"
          accept=".svg,.png,.jpg,.jpeg,.webp,image/svg+xml,image/png,image/jpeg,image/webp"
          onChange={handleFileChange}
          style={{ marginBottom: 16, display: 'block' }}
        />

        {error && (
          <div
            style={{
              background: '#fef2f2',
              color: '#dc2626',
              padding: 12,
              borderRadius: 8,
              marginBottom: 16,
              fontSize: 14,
            }}
          >
            {error}
          </div>
        )}

        {loading && (
          <div
            style={{
              background: '#eff6ff',
              color: '#1d4ed8',
              padding: 12,
              borderRadius: 8,
              marginBottom: 16,
              fontSize: 14,
              display: 'flex',
              alignItems: 'center',
              gap: 8,
            }}
          >
            <span style={{
              display: 'inline-block',
              width: 16,
              height: 16,
              border: '2px solid #1d4ed8',
              borderTopColor: 'transparent',
              borderRadius: '50%',
              animation: 'spin 0.8s linear infinite',
            }} />
            Analyzing floorplan...
          </div>
        )}

        {previewUrl && (
          <div
            style={{
              border: '1px solid #e5e7eb',
              borderRadius: 8,
              padding: 16,
              marginBottom: 16,
              background: '#fafafa',
              maxHeight: 300,
              overflow: 'auto',
              display: 'flex',
              justifyContent: 'center',
            }}
          >
            <img
              src={previewUrl}
              alt="Floorplan preview"
              style={{ maxWidth: '100%', maxHeight: 260, objectFit: 'contain' }}
            />
          </div>
        )}

        {parsed && (
          <div
            style={{
              background: '#f0fdf4',
              color: '#166534',
              padding: 12,
              borderRadius: 8,
              marginBottom: 16,
              fontSize: 14,
            }}
          >
            Detected {parsed.rooms.length} room(s), {parsed.walls.length} wall segment(s)
            {parsed.doorways.length > 0 && <>, {parsed.doorways.length} door(s)</>}
            {parsed.windows.length > 0 && <>, {parsed.windows.length} window(s)</>}.
          </div>
        )}

        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
          <Button variant="outline" onClick={onCancel}>
            Cancel
          </Button>
          <Button onClick={handleConfirmImport} disabled={!parsed || loading}>
            Import
          </Button>
        </div>
      </div>
    </div>
  );
};
