/**
 * Convert a wall's outward normal vector to a compass heading (degrees from north).
 *
 * @param wallNormal - The outward-facing normal of the wall in scene space { x, z }
 * @param northBearing - The rotation from scene +Z axis to true north (degrees)
 * @returns Compass heading in degrees (0-360, clockwise from north)
 */
export function wallNormalToHeading(
  wallNormal: { x: number; z: number },
  northBearing: number,
): number {
  // Scene angle: atan2 gives angle from +Z axis (scene "forward")
  // Three.js convention: +Z is towards camera, +X is right
  const sceneAngle = Math.atan2(wallNormal.x, wallNormal.z);
  const sceneAngleDeg = (sceneAngle * 180) / Math.PI;

  // Add north bearing offset to get compass heading
  let heading = sceneAngleDeg + northBearing;

  // Normalize to 0-360
  heading = ((heading % 360) + 360) % 360;

  return heading;
}

/**
 * Convert a compass heading to Google Street View API parameters.
 *
 * @param heading - Compass heading in degrees (0-360)
 * @returns Parameters for the Street View Static API
 */
export function headingToStreetViewParams(heading: number): {
  heading: number;
  pitch: number;
} {
  return {
    heading: Math.round(heading),
    pitch: 0, // Level view
  };
}
