import * as THREE from 'three';
import type { WallSegment } from '@blackdog/types';

/**
 * Creates a box-like 3D geometry for a wall segment.
 *
 * The wall goes from segment.start to segment.end in the XZ plane,
 * with the given height (Y axis) and thickness (perpendicular to the wall direction).
 *
 * Uses THREE.Shape + ExtrudeGeometry for clean, CSG-friendly geometry.
 */
export function wallSegmentToGeometry(segment: WallSegment): THREE.BufferGeometry {
  const dx = segment.end.x - segment.start.x;
  const dz = segment.end.z - segment.start.z;
  const wallLength = Math.sqrt(dx * dx + dz * dz);

  if (wallLength === 0) {
    return new THREE.BufferGeometry();
  }

  const halfThickness = segment.thickness / 2;

  // Create a 2D cross-section shape (width x height)
  // The shape is in the wall's local coordinate system:
  // - x axis = along wall thickness
  // - y axis = along wall height
  const shape = new THREE.Shape();
  shape.moveTo(-halfThickness, 0);
  shape.lineTo(halfThickness, 0);
  shape.lineTo(halfThickness, segment.height);
  shape.lineTo(-halfThickness, segment.height);
  shape.lineTo(-halfThickness, 0);

  // Extrude along the wall length
  const extrudeSettings: THREE.ExtrudeGeometryOptions = {
    steps: 1,
    depth: wallLength,
    bevelEnabled: false,
  };

  const geometry = new THREE.ExtrudeGeometry(shape, extrudeSettings);

  // The extruded geometry goes along Z by default.
  // We need to rotate and position it to match the wall's world position.
  const angle = Math.atan2(dz, dx);

  const matrix = new THREE.Matrix4();
  // First rotate so the extrusion direction aligns with the wall direction
  matrix.makeRotationY(-angle);
  // Then translate to the start position
  matrix.setPosition(segment.start.x, 0, segment.start.z);

  const rotationMatrix = new THREE.Matrix4().makeRotationY(-angle);
  geometry.applyMatrix4(rotationMatrix);
  geometry.translate(segment.start.x, 0, segment.start.z);

  return geometry;
}

/**
 * Creates wall geometries for an entire room boundary polygon.
 * Returns an array of geometries, one per wall segment.
 */
export function roomWallGeometries(
  wallSegments: WallSegment[],
): THREE.BufferGeometry[] {
  return wallSegments.map(wallSegmentToGeometry);
}
