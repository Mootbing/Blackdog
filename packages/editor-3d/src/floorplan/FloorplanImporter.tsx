import React, { useState, useCallback, useRef } from 'react';
import { nanoid } from 'nanoid';
import type { SceneState, WallSegment, Room, Point2D } from '@blackdog/types';
import { Button } from '@blackdog/ui';
import { detectRooms } from './roomDetector';

interface FloorplanImporterProps {
  onImport: (scene: SceneState) => void;
  onCancel: () => void;
}

interface ParsedFloorplan {
  walls: WallSegment[];
  rooms: Room[];
}

/**
 * Parse an SVG string and extract wall segments from path/line/rect elements.
 * Paths are interpreted as wall lines; each path element becomes one or more wall segments.
 */
function parseSvgFloorplan(svgText: string): WallSegment[] {
  const parser = new DOMParser();
  const doc = parser.parseFromString(svgText, 'image/svg+xml');
  const walls: WallSegment[] = [];

  // Extract lines
  const lines = doc.querySelectorAll('line');
  lines.forEach((line) => {
    const x1 = parseFloat(line.getAttribute('x1') ?? '0') / 100;
    const y1 = parseFloat(line.getAttribute('y1') ?? '0') / 100;
    const x2 = parseFloat(line.getAttribute('x2') ?? '0') / 100;
    const y2 = parseFloat(line.getAttribute('y2') ?? '0') / 100;

    walls.push({
      id: nanoid(),
      start: { x: x1, z: y1 },
      end: { x: x2, z: y2 },
      height: 2.7,
      thickness: 0.15,
    });
  });

  // Extract rects (as 4 wall segments)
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
      walls.push({
        id: nanoid(),
        start: corners[i]!,
        end: corners[(i + 1) % 4]!,
        height: 2.7,
        thickness: 0.15,
      });
    }
  });

  // Extract polylines and polygons
  const polyElements = doc.querySelectorAll('polyline, polygon');
  polyElements.forEach((el) => {
    const pointsStr = el.getAttribute('points') ?? '';
    const points: Point2D[] = pointsStr
      .trim()
      .split(/\s+/)
      .map((pair) => {
        const [px, pz] = pair.split(',').map(Number);
        return { x: (px ?? 0) / 100, z: (pz ?? 0) / 100 };
      });

    for (let i = 0; i < points.length - 1; i++) {
      walls.push({
        id: nanoid(),
        start: points[i]!,
        end: points[i + 1]!,
        height: 2.7,
        thickness: 0.15,
      });
    }

    // Close polygon
    if (el.tagName === 'polygon' && points.length > 2) {
      walls.push({
        id: nanoid(),
        start: points[points.length - 1]!,
        end: points[0]!,
        height: 2.7,
        thickness: 0.15,
      });
    }
  });

  return walls;
}

/**
 * Convert parsed walls + rooms into a full SceneState.
 */
function buildSceneState(parsed: ParsedFloorplan): SceneState {
  return {
    rooms: parsed.rooms,
    doorways: [],
    objects: [],
    measurements: [],
    windows: [],
    northBearing: 0,
  };
}

export const FloorplanImporter: React.FC<FloorplanImporterProps> = function FloorplanImporter({
  onImport,
  onCancel,
}) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [parsed, setParsed] = useState<ParsedFloorplan | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [previewSvg, setPreviewSvg] = useState<string | null>(null);

  const handleFileChange = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;

      setError(null);

      try {
        const text = await file.text();
        const isSvg = file.name.endsWith('.svg') || file.type === 'image/svg+xml';

        if (isSvg) {
          setPreviewSvg(text);
          const walls = parseSvgFloorplan(text);
          if (walls.length === 0) {
            setError('No wall segments found in SVG. Make sure your floorplan uses line, rect, polyline, or polygon elements.');
            return;
          }
          const rooms = detectRooms(walls);
          setParsed({ walls, rooms });
        } else {
          setError('Currently only SVG files are supported for floorplan import.');
        }
      } catch (err) {
        setError(`Failed to parse floorplan: ${err instanceof Error ? err.message : 'Unknown error'}`);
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
          Upload an SVG floorplan file. Wall segments will be automatically detected
          and rooms will be identified.
        </p>

        <input
          ref={fileInputRef}
          type="file"
          accept=".svg,image/svg+xml"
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

        {previewSvg && (
          <div
            style={{
              border: '1px solid #e5e7eb',
              borderRadius: 8,
              padding: 16,
              marginBottom: 16,
              background: '#fafafa',
              maxHeight: 300,
              overflow: 'auto',
            }}
            dangerouslySetInnerHTML={{ __html: previewSvg }}
          />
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
            Detected {parsed.walls.length} wall segment(s) and{' '}
            {parsed.rooms.length} room(s).
          </div>
        )}

        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
          <Button variant="outline" onClick={onCancel}>
            Cancel
          </Button>
          <Button onClick={handleConfirmImport} disabled={!parsed}>
            Import
          </Button>
        </div>
      </div>
    </div>
  );
};
