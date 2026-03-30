import React, { useMemo } from 'react';
import * as THREE from 'three';
import { Html } from '@react-three/drei';
import type { Measurement, Point3D } from '@blackdog/types';

const MEASUREMENT_COLORS = [
  '#ef4444', // red
  '#3b82f6', // blue
  '#10b981', // green
  '#f59e0b', // amber
  '#444444', // dark gray
  '#ec4899', // pink
  '#06b6d4', // cyan
  '#f97316', // orange
];

interface MeasurementLineProps {
  measurement: Measurement;
  colorIndex: number;
  unit: 'metric' | 'imperial';
}

function formatDistance(meters: number, unit: 'metric' | 'imperial'): string {
  if (unit === 'imperial') {
    const totalInches = meters * 39.3701;
    const feet = Math.floor(totalInches / 12);
    const inches = Math.round(totalInches % 12);
    return `${feet}' ${inches}"`;
  }
  if (meters < 1) {
    return `${Math.round(meters * 100)} cm`;
  }
  return `${meters.toFixed(2)} m`;
}

function midpoint(a: Point3D, b: Point3D): [number, number, number] {
  return [(a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2];
}

function distance3D(a: Point3D, b: Point3D): number {
  return Math.sqrt(
    (b.x - a.x) ** 2 + (b.y - a.y) ** 2 + (b.z - a.z) ** 2,
  );
}

export const MeasurementLine: React.FC<MeasurementLineProps> = React.memo(
  function MeasurementLine({ measurement, colorIndex, unit }) {
    const color = MEASUREMENT_COLORS[colorIndex % MEASUREMENT_COLORS.length]!;

    const linePoints = useMemo(() => {
      return measurement.points.map(
        (p) => new THREE.Vector3(p.x, p.y, p.z),
      );
    }, [measurement.points]);

    const lineGeometry = useMemo(() => {
      const geo = new THREE.BufferGeometry().setFromPoints(linePoints);
      return geo;
    }, [linePoints]);

    if (measurement.points.length < 2) return null;

    const pointA = measurement.points[0]!;
    const pointB = measurement.points[1]!;
    const dist = distance3D(pointA, pointB);
    const mid = midpoint(pointA, pointB);
    const label = formatDistance(dist, unit);

    return (
      <group>
        {/* Dashed line (R3F v9 renames <line> to <threeLine>) */}
        <threeLine geometry={lineGeometry}>
          <lineDashedMaterial
            color={color}
            dashSize={0.05}
            gapSize={0.03}
            linewidth={2}
          />
        </threeLine>

        {/* Endpoint markers */}
        <mesh position={[pointA.x, pointA.y, pointA.z]}>
          <sphereGeometry args={[0.02, 12, 12]} />
          <meshBasicMaterial color={color} />
        </mesh>
        <mesh position={[pointB.x, pointB.y, pointB.z]}>
          <sphereGeometry args={[0.02, 12, 12]} />
          <meshBasicMaterial color={color} />
        </mesh>

        {/* Distance label at midpoint */}
        <Html position={mid} center style={{ pointerEvents: 'none' }}>
          <div
            style={{
              background: 'rgba(0,0,0,0.8)',
              color: '#fff',
              padding: '2px 8px',
              borderRadius: 4,
              fontSize: 12,
              fontWeight: 600,
              whiteSpace: 'nowrap',
              borderLeft: `3px solid ${color}`,
            }}
          >
            {label}
          </div>
        </Html>
      </group>
    );
  },
);
