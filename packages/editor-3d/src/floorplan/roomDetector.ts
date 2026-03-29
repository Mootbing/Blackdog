import { nanoid } from 'nanoid';
import type { WallSegment, Room, Point2D, RoomType } from '@blackdog/types';

const ENDPOINT_TOLERANCE = 0.05; // 5cm tolerance for matching endpoints

/**
 * Check if two points are approximately equal within tolerance.
 */
function pointsEqual(a: Point2D, b: Point2D, tolerance = ENDPOINT_TOLERANCE): boolean {
  return (
    Math.abs(a.x - b.x) < tolerance && Math.abs(a.z - b.z) < tolerance
  );
}

/**
 * Build an adjacency graph from wall segment endpoints.
 * Each unique point maps to a list of connected points (via wall segments).
 */
interface AdjNode {
  point: Point2D;
  neighbors: AdjNode[];
  wallIds: string[];
}

function buildAdjacencyGraph(walls: WallSegment[]): Map<string, AdjNode> {
  const nodes = new Map<string, AdjNode>();

  function pointKey(p: Point2D): string {
    const rx = Math.round(p.x / ENDPOINT_TOLERANCE) * ENDPOINT_TOLERANCE;
    const rz = Math.round(p.z / ENDPOINT_TOLERANCE) * ENDPOINT_TOLERANCE;
    return `${rx.toFixed(3)},${rz.toFixed(3)}`;
  }

  function getOrCreateNode(p: Point2D): AdjNode {
    const key = pointKey(p);
    let node = nodes.get(key);
    if (!node) {
      node = { point: { x: p.x, z: p.z }, neighbors: [], wallIds: [] };
      nodes.set(key, node);
    }
    return node;
  }

  for (const wall of walls) {
    const startNode = getOrCreateNode(wall.start);
    const endNode = getOrCreateNode(wall.end);

    if (!startNode.neighbors.includes(endNode)) {
      startNode.neighbors.push(endNode);
      startNode.wallIds.push(wall.id);
    }
    if (!endNode.neighbors.includes(startNode)) {
      endNode.neighbors.push(startNode);
      endNode.wallIds.push(wall.id);
    }
  }

  return nodes;
}

/**
 * Find minimal cycles (rooms) in the adjacency graph using a planar graph traversal.
 * Uses the "next edge" approach: at each node, pick the next edge in clockwise order.
 */
function findCycles(nodes: Map<string, AdjNode>): Point2D[][] {
  const visited = new Set<string>();
  const cycles: Point2D[][] = [];

  function edgeKey(from: AdjNode, to: AdjNode): string {
    return `${from.point.x.toFixed(3)},${from.point.z.toFixed(3)}->${to.point.x.toFixed(3)},${to.point.z.toFixed(3)}`;
  }

  function angle(from: Point2D, to: Point2D): number {
    return Math.atan2(to.z - from.z, to.x - from.x);
  }

  // For each directed edge, try to trace a minimal cycle
  for (const node of nodes.values()) {
    for (const neighbor of node.neighbors) {
      const key = edgeKey(node, neighbor);
      if (visited.has(key)) continue;

      const cycle: AdjNode[] = [node];
      let current = neighbor;
      let prev = node;
      let steps = 0;
      const maxSteps = nodes.size + 1;

      while (steps < maxSteps) {
        const ek = edgeKey(prev, current);
        if (visited.has(ek)) break;
        visited.add(ek);

        cycle.push(current);

        if (pointsEqual(current.point, node.point)) {
          // Found a closed cycle
          if (cycle.length >= 4) {
            const polygon = cycle.slice(0, -1).map((n) => n.point);
            const area = computePolygonArea(polygon);
            if (area > 0.5) {
              // Minimum 0.5 sq meters for a valid room
              cycles.push(polygon);
            }
          }
          break;
        }

        // Find the next edge: turn right (clockwise)
        const incomingAngle = angle(current.point, prev.point);
        let bestNeighbor: AdjNode | null = null;
        let bestAngleDiff = Infinity;

        for (const n of current.neighbors) {
          if (n === prev && current.neighbors.length > 1) continue;
          const outAngle = angle(current.point, n.point);
          let diff = outAngle - incomingAngle;
          if (diff <= 0) diff += 2 * Math.PI;
          if (diff < bestAngleDiff) {
            bestAngleDiff = diff;
            bestNeighbor = n;
          }
        }

        if (!bestNeighbor) break;

        prev = current;
        current = bestNeighbor;
        steps++;
      }
    }
  }

  return cycles;
}

/**
 * Compute the signed area of a polygon (shoelace formula).
 * Positive = counter-clockwise, Negative = clockwise.
 */
function computePolygonArea(polygon: Point2D[]): number {
  let area = 0;
  for (let i = 0; i < polygon.length; i++) {
    const current = polygon[i]!;
    const next = polygon[(i + 1) % polygon.length]!;
    area += current.x * next.z - next.x * current.z;
  }
  return Math.abs(area) / 2;
}

/**
 * Classify a room type based on area heuristics.
 */
function classifyRoom(area: number, index: number): RoomType {
  if (area < 3) return 'closet';
  if (area < 5) return 'bathroom';
  if (area < 8) return 'hallway';
  if (area < 12) return 'bedroom';
  if (area < 15) return 'kitchen';
  if (index === 0) return 'living_room';
  return 'bedroom';
}

/**
 * Detect rooms from a list of wall segments.
 *
 * Algorithm:
 * 1. Build an adjacency graph from wall endpoints
 * 2. Find minimal cycles (enclosed polygonal regions) via planar graph traversal
 * 3. Classify rooms by area/shape heuristics
 * 4. Return Room objects with boundary polygons
 */
export function detectRooms(walls: WallSegment[]): Room[] {
  const graph = buildAdjacencyGraph(walls);
  const cycles = findCycles(graph);

  // Sort by area descending (largest room first, usually living room)
  const sorted = cycles
    .map((polygon) => ({
      polygon,
      area: computePolygonArea(polygon),
    }))
    .sort((a, b) => b.area - a.area);

  return sorted.map(({ polygon, area }, index) => {
    const roomType = classifyRoom(area, index);
    const roomId = nanoid();

    // Assign wall segment IDs for this room's boundary
    const wallSegmentIds: string[] = [];
    for (let i = 0; i < polygon.length; i++) {
      const start = polygon[i]!;
      const end = polygon[(i + 1) % polygon.length]!;
      // Find matching wall segment
      const matchingWall = walls.find(
        (w) =>
          (pointsEqual(w.start, start) && pointsEqual(w.end, end)) ||
          (pointsEqual(w.start, end) && pointsEqual(w.end, start)),
      );
      wallSegmentIds.push(matchingWall?.id ?? `wall_${roomId}_${i}`);
    }

    return {
      id: roomId,
      name: `${roomType.replace('_', ' ').replace(/\b\w/g, (c) => c.toUpperCase())} ${index + 1}`,
      roomType,
      boundaryPolygon: polygon,
      wallSegments: wallSegmentIds,
      floorMaterial: { type: 'hardwood' },
      wallMaterials: {},
      ceilingHeight: 2.7,
    };
  });
}
