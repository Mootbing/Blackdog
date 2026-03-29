import type { Point2D, Point3D, WallSegment } from '@blackdog/types';

const DEFAULT_SNAP_DISTANCE = 0.1; // meters

interface SnapResult {
  snapped: boolean;
  position: Point3D;
  wallId: string | null;
  wallNormal: Point2D | null;
}

/**
 * Compute the perpendicular distance from a point to a line segment,
 * and the closest point on the segment.
 */
function pointToSegment(
  point: Point2D,
  segStart: Point2D,
  segEnd: Point2D,
): { distance: number; closest: Point2D } {
  const dx = segEnd.x - segStart.x;
  const dz = segEnd.z - segStart.z;
  const lengthSq = dx * dx + dz * dz;

  if (lengthSq === 0) {
    const dist = Math.sqrt(
      (point.x - segStart.x) ** 2 + (point.z - segStart.z) ** 2,
    );
    return { distance: dist, closest: { x: segStart.x, z: segStart.z } };
  }

  let t = ((point.x - segStart.x) * dx + (point.z - segStart.z) * dz) / lengthSq;
  t = Math.max(0, Math.min(1, t));

  const closest: Point2D = {
    x: segStart.x + t * dx,
    z: segStart.z + t * dz,
  };

  const dist = Math.sqrt(
    (point.x - closest.x) ** 2 + (point.z - closest.z) ** 2,
  );

  return { distance: dist, closest };
}

/**
 * Compute the outward normal of a wall segment.
 * Convention: normal points to the right when walking from start to end.
 */
function wallNormal(seg: WallSegment): Point2D {
  const dx = seg.end.x - seg.start.x;
  const dz = seg.end.z - seg.start.z;
  const len = Math.sqrt(dx * dx + dz * dz);
  if (len === 0) return { x: 0, z: 1 };
  return { x: -dz / len, z: dx / len };
}

/**
 * Given an object position and a list of wall segments,
 * snap the position to the nearest wall if within snap distance.
 */
export function snapToWall(
  position: Point3D,
  walls: WallSegment[],
  snapDistance: number = DEFAULT_SNAP_DISTANCE,
): SnapResult {
  const point2D: Point2D = { x: position.x, z: position.z };

  let bestDistance = Infinity;
  let bestClosest: Point2D | null = null;
  let bestWallId: string | null = null;
  let bestNormal: Point2D | null = null;

  for (const wall of walls) {
    const { distance, closest } = pointToSegment(
      point2D,
      wall.start,
      wall.end,
    );

    // Account for wall thickness -- snap to the inner surface
    const halfThickness = wall.thickness / 2;
    const effectiveDistance = distance - halfThickness;

    if (effectiveDistance < bestDistance) {
      bestDistance = effectiveDistance;
      bestClosest = closest;
      bestWallId = wall.id;
      bestNormal = wallNormal(wall);
    }
  }

  if (bestDistance <= snapDistance && bestClosest && bestNormal) {
    // Snap position to the wall surface
    const snappedPosition: Point3D = {
      x: bestClosest.x + bestNormal.x * (snapDistance * 0.01),
      y: position.y,
      z: bestClosest.z + bestNormal.z * (snapDistance * 0.01),
    };

    return {
      snapped: true,
      position: snappedPosition,
      wallId: bestWallId,
      wallNormal: bestNormal,
    };
  }

  return {
    snapped: false,
    position,
    wallId: null,
    wallNormal: null,
  };
}
