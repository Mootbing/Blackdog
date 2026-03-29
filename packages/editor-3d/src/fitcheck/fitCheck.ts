import type { BoxDimensions } from '@blackdog/types';

interface DoorwayDimensions {
  width: number;
  height: number;
}

/**
 * Check if a box (furniture item) can fit through a doorway.
 *
 * Tries all 3 principal orientations of the box:
 *   1. (width, height) - standing upright, passing through width-first
 *   2. (width, depth)  - tilted on its side, passing width-first
 *   3. (height, depth) - tilted on its side, passing height-first
 *
 * For each orientation, the two chosen dimensions must fit within
 * the doorway's width and height.
 *
 * Returns true if any orientation allows the item to pass through.
 */
export function canFitThroughDoorway(
  box: BoxDimensions,
  doorway: DoorwayDimensions,
): boolean {
  const orientations = getOrientations(box);

  return orientations.some(
    ([w, h]) =>
      (w <= doorway.width && h <= doorway.height) ||
      (h <= doorway.width && w <= doorway.height),
  );
}

/**
 * Get all 3 possible orientations of a box for passing through a doorway.
 * Each orientation is a [passWidth, passHeight] pair -- the two dimensions
 * that face the doorway opening. The third dimension is the depth (passes through).
 */
export function getOrientations(
  box: BoxDimensions,
): [number, number][] {
  return [
    [box.width, box.height],  // depth passes through
    [box.width, box.depth],   // height passes through
    [box.height, box.depth],  // width passes through
  ];
}

/**
 * Detailed fit check with per-orientation results.
 */
export function detailedFitCheck(
  box: BoxDimensions,
  doorway: DoorwayDimensions,
): { fits: boolean; orientations: { dims: [number, number]; fits: boolean }[] } {
  const orientations = getOrientations(box);
  const results = orientations.map(([w, h]) => {
    const fitsNormal = w <= doorway.width && h <= doorway.height;
    const fitsRotated = h <= doorway.width && w <= doorway.height;
    return {
      dims: [w, h] as [number, number],
      fits: fitsNormal || fitsRotated,
    };
  });

  return {
    fits: results.some((r) => r.fits),
    orientations: results,
  };
}
