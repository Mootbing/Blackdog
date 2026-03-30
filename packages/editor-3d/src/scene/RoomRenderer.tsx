import React, { useMemo } from 'react';
import * as THREE from 'three';
import type { Room, Doorway, WindowOpening, Point2D } from '@blackdog/types';

interface RoomRendererProps {
  room: Room;
  doorways: Doorway[];
  windows: WindowOpening[];
  isActive: boolean;
  showCeiling: boolean;
}

/** Compute the centroid of a 2D polygon. */
function polygonCentroid(points: Point2D[]): { x: number; z: number } {
  let cx = 0;
  let cz = 0;
  for (const p of points) {
    cx += p.x;
    cz += p.z;
  }
  return { x: cx / points.length, z: cz / points.length };
}

/** Build a THREE.Shape from a boundary polygon (XZ plane). */
function buildFloorShape(boundary: Point2D[]): THREE.Shape {
  const shape = new THREE.Shape();
  if (boundary.length === 0) return shape;
  const first = boundary[0]!;
  shape.moveTo(first.x, -first.z);
  for (let i = 1; i < boundary.length; i++) {
    const pt = boundary[i]!;
    shape.lineTo(pt.x, -pt.z);
  }
  shape.lineTo(first.x, -first.z);
  return shape;
}

/** Compute roughness from wall finish. */
function finishToRoughness(finish: 'matte' | 'satin' | 'gloss'): number {
  switch (finish) {
    case 'matte':
      return 0.9;
    case 'satin':
      return 0.7;
    case 'gloss':
      return 0.3;
    default:
      return 0.8;
  }
}

export const RoomRenderer: React.FC<RoomRendererProps> = React.memo(
  function RoomRenderer({ room, doorways: _doorways, windows: _windows, isActive, showCeiling }) {
    const floorShape = useMemo(
      () => buildFloorShape(room.boundaryPolygon),
      [room.boundaryPolygon],
    );

    const floorGeometry = useMemo(() => {
      const geo = new THREE.ShapeGeometry(floorShape);
      // Rotate from XY plane to XZ plane
      geo.rotateX(-Math.PI / 2);
      return geo;
    }, [floorShape]);

    const wallGeometries = useMemo(() => {
      const boundary = room.boundaryPolygon;
      if (boundary.length < 2) return [];

      const walls: {
        geometry: THREE.BufferGeometry;
        segmentId: string;
      }[] = [];

      for (let i = 0; i < boundary.length; i++) {
        const start = boundary[i]!;
        const end = boundary[(i + 1) % boundary.length]!;
        const segmentId =
          room.wallSegments[i] ?? `wall_${room.id}_${i}`;

        const wallShape = new THREE.Shape();
        wallShape.moveTo(0, 0);
        const wallLength = Math.sqrt(
          (end.x - start.x) ** 2 + (end.z - start.z) ** 2,
        );
        wallShape.lineTo(wallLength, 0);
        wallShape.lineTo(wallLength, room.ceilingHeight);
        wallShape.lineTo(0, room.ceilingHeight);
        wallShape.lineTo(0, 0);

        const geo = new THREE.ShapeGeometry(wallShape);

        // Position and rotate the wall
        const angle = Math.atan2(end.z - start.z, end.x - start.x);
        const matrix = new THREE.Matrix4();
        matrix.makeRotationY(-angle);
        matrix.setPosition(start.x, 0, start.z);

        // Apply rotation around Y-axis then position
        const rotMatrix = new THREE.Matrix4().makeRotationY(-angle);
        geo.applyMatrix4(rotMatrix);
        geo.translate(start.x, 0, start.z);

        walls.push({ geometry: geo, segmentId });
      }

      return walls;
    }, [room.boundaryPolygon, room.ceilingHeight, room.wallSegments, room.id]);

    const centroid = useMemo(
      () => polygonCentroid(room.boundaryPolygon),
      [room.boundaryPolygon],
    );

    const opacity = isActive ? 1 : 0.4;

    return (
      <group>
        {/* Floor */}
        <mesh geometry={floorGeometry} receiveShadow>
          <meshStandardMaterial
            color="#e8e0d4"
            roughness={0.8}
            transparent={!isActive}
            opacity={opacity}
          />
        </mesh>

        {/* Walls */}
        {wallGeometries.map(({ geometry, segmentId }) => {
          const wallMat = room.wallMaterials[segmentId];
          const color = wallMat?.color ?? '#f5f5f5';
          const roughness = wallMat
            ? finishToRoughness(wallMat.finish)
            : 0.8;

          return (
            <mesh
              key={segmentId}
              geometry={geometry}
              receiveShadow
              userData={{ type: 'wall', roomId: room.id, wallId: segmentId }}
            >
              <meshStandardMaterial
                color={color}
                roughness={roughness}
                transparent={!isActive}
                opacity={opacity}
                side={THREE.DoubleSide}
              />
            </mesh>
          );
        })}

        {/* Ceiling (optional) */}
        {showCeiling && (
          <mesh
            geometry={floorGeometry.clone()}
            position={[0, room.ceilingHeight, 0]}
            receiveShadow
          >
            <meshStandardMaterial
              color="#ffffff"
              roughness={0.9}
              side={THREE.DoubleSide}
              transparent={!isActive}
              opacity={opacity}
            />
          </mesh>
        )}

        {/* Room label */}
        {isActive && (
          <group position={[centroid.x, 0.01, centroid.z]}>
            {/* Label rendered via HTML overlay in the UI layer */}
          </group>
        )}
      </group>
    );
  },
);
