import React, { useState, useCallback, useRef } from 'react';
import * as THREE from 'three';
import { useThree } from '@react-three/fiber';
import { nanoid } from 'nanoid';
import type { Point3D, Measurement } from '@blackdog/types';
import { useEditorStore } from '../store/editorStore';

const SNAP_THRESHOLD = 0.15; // meters

interface MeasureToolProps {
  active: boolean;
}

/**
 * Snap a point to nearby wall corners or object bounding box corners.
 * Returns the original point if no snap candidate is within threshold.
 */
function trySnapPoint(point: Point3D, scene: THREE.Scene): Point3D {
  let bestDist = SNAP_THRESHOLD;
  let bestPoint = point;

  scene.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      const box = new THREE.Box3().setFromObject(obj);
      const corners = [
        new THREE.Vector3(box.min.x, box.min.y, box.min.z),
        new THREE.Vector3(box.max.x, box.min.y, box.min.z),
        new THREE.Vector3(box.min.x, box.min.y, box.max.z),
        new THREE.Vector3(box.max.x, box.min.y, box.max.z),
        new THREE.Vector3(box.min.x, box.max.y, box.min.z),
        new THREE.Vector3(box.max.x, box.max.y, box.min.z),
        new THREE.Vector3(box.min.x, box.max.y, box.max.z),
        new THREE.Vector3(box.max.x, box.max.y, box.max.z),
      ];

      for (const corner of corners) {
        const dist = Math.sqrt(
          (corner.x - point.x) ** 2 +
            (corner.y - point.y) ** 2 +
            (corner.z - point.z) ** 2,
        );
        if (dist < bestDist) {
          bestDist = dist;
          bestPoint = { x: corner.x, y: corner.y, z: corner.z };
        }
      }
    }
  });

  return bestPoint;
}

export const MeasureTool: React.FC<MeasureToolProps> = React.memo(
  function MeasureTool({ active }) {
    const { scene: threeScene, camera, gl } = useThree();
    const addMeasurement = useEditorStore((s) => s.addMeasurement);
    const measurementUnit = useEditorStore((s) => s.measurementUnit);

    const [pendingPoints, setPendingPoints] = useState<Point3D[]>([]);
    const raycaster = useRef(new THREE.Raycaster());

    const handleClick = useCallback(
      (event: MouseEvent) => {
        if (!active) return;

        const rect = gl.domElement.getBoundingClientRect();
        const mouse = new THREE.Vector2(
          ((event.clientX - rect.left) / rect.width) * 2 - 1,
          -((event.clientY - rect.top) / rect.height) * 2 + 1,
        );

        raycaster.current.setFromCamera(mouse, camera);
        const intersects = raycaster.current.intersectObjects(
          threeScene.children,
          true,
        );

        if (intersects.length === 0) return;

        const hit = intersects[0]!;
        const rawPoint: Point3D = {
          x: hit.point.x,
          y: hit.point.y,
          z: hit.point.z,
        };

        const snappedPoint = trySnapPoint(rawPoint, threeScene);
        const isChaining = event.shiftKey;

        setPendingPoints((prev) => {
          const newPoints = [...prev, snappedPoint];

          if (newPoints.length >= 2) {
            // Create measurement from last two points
            const measurement: Measurement = {
              id: nanoid(),
              points: [
                newPoints[newPoints.length - 2]!,
                newPoints[newPoints.length - 1]!,
              ],
              unit: measurementUnit,
            };
            addMeasurement(measurement);

            if (isChaining) {
              // Keep the last point as the start of the next measurement
              return [newPoints[newPoints.length - 1]!];
            }
            return [];
          }

          return newPoints;
        });
      },
      [active, camera, gl, threeScene, addMeasurement, measurementUnit],
    );

    // Register click listener
    React.useEffect(() => {
      if (!active) {
        setPendingPoints([]);
        return;
      }

      const canvas = gl.domElement;
      canvas.addEventListener('click', handleClick);
      canvas.style.cursor = 'crosshair';

      return () => {
        canvas.removeEventListener('click', handleClick);
        canvas.style.cursor = 'auto';
      };
    }, [active, gl, handleClick]);

    // Render pending pin marker
    if (!active || pendingPoints.length === 0) return null;

    return (
      <group>
        {pendingPoints.map((pt, idx) => (
          <mesh key={idx} position={[pt.x, pt.y, pt.z]}>
            <sphereGeometry args={[0.03, 16, 16]} />
            <meshBasicMaterial color="#ff4444" />
          </mesh>
        ))}
      </group>
    );
  },
);
