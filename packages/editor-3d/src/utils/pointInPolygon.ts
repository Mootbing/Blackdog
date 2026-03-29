import type { Point2D } from '@blackdog/types';

/**
 * Test if a 2D point lies inside a polygon using the ray casting algorithm.
 *
 * Casts a ray from the point in the +X direction and counts how many times
 * it crosses polygon edges. An odd number of crossings means inside.
 *
 * @param point - The test point
 * @param polygon - Array of vertices defining the polygon (order doesn't matter)
 * @returns true if the point is inside the polygon
 */
export function isPointInPolygon(
  point: Point2D,
  polygon: Point2D[],
): boolean {
  const n = polygon.length;
  if (n < 3) return false;

  let inside = false;

  for (let i = 0, j = n - 1; i < n; j = i++) {
    const xi = polygon[i]!.x;
    const zi = polygon[i]!.z;
    const xj = polygon[j]!.x;
    const zj = polygon[j]!.z;

    const intersects =
      zi > point.z !== zj > point.z &&
      point.x < ((xj - xi) * (point.z - zi)) / (zj - zi) + xi;

    if (intersects) {
      inside = !inside;
    }
  }

  return inside;
}

/**
 * Compute the area of a 2D polygon using the shoelace formula.
 * Returns the absolute area (always positive).
 */
export function polygonArea(polygon: Point2D[]): number {
  let area = 0;
  const n = polygon.length;
  for (let i = 0; i < n; i++) {
    const current = polygon[i]!;
    const next = polygon[(i + 1) % n]!;
    area += current.x * next.z - next.x * current.z;
  }
  return Math.abs(area) / 2;
}
