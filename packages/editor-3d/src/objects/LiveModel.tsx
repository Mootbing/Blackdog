import React, { useMemo, useRef, useEffect } from 'react';
import * as THREE from 'three';
import { Edges, Html } from '@react-three/drei';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';

interface LiveModelProps {
  gltf: GLTF;
  /** Target bounding box to fit the model into (meters) */
  targetWidth: number;
  targetHeight: number;
  targetDepth: number;
  isSelected: boolean;
  isColliding?: boolean;
  onClick: (e: { stopPropagation: () => void }) => void;
}

/**
 * Renders a loaded GLTF model, auto-scaled and centered to fit within
 * the given bounding box dimensions. The model is uniformly scaled
 * (preserving aspect ratio) so that it fits entirely inside the box.
 */
export const LiveModel: React.FC<LiveModelProps> = React.memo(
  function LiveModel({
    gltf,
    targetWidth,
    targetHeight,
    targetDepth,
    isSelected,
    isColliding,
    onClick,
  }) {
    const groupRef = useRef<THREE.Group>(null);

    // Clone the scene so each instance is independent
    const clonedScene = useMemo(() => gltf.scene.clone(true), [gltf]);

    // Calculate the bounding box of the original model and derive
    // the scale + offset needed to fit it inside the target dimensions
    const { scale, offset } = useMemo(() => {
      const box = new THREE.Box3().setFromObject(clonedScene);
      const size = new THREE.Vector3();
      box.getSize(size);

      // Avoid division by zero
      const sx = size.x > 0.001 ? targetWidth / size.x : 1;
      const sy = size.y > 0.001 ? targetHeight / size.y : 1;
      const sz = size.z > 0.001 ? targetDepth / size.z : 1;

      // Uniform scale to fit (use the smallest factor so it fits entirely)
      const uniformScale = Math.min(sx, sy, sz);

      // Center the model: compute the center of the bounding box, scaled
      const center = new THREE.Vector3();
      box.getCenter(center);

      return {
        scale: uniformScale,
        offset: new THREE.Vector3(
          -center.x * uniformScale,
          -box.min.y * uniformScale, // sit on the floor (y=0)
          -center.z * uniformScale,
        ),
      };
    }, [clonedScene, targetWidth, targetHeight, targetDepth]);

    // Enable shadows on all meshes
    useEffect(() => {
      clonedScene.traverse((child) => {
        if (child instanceof THREE.Mesh) {
          child.castShadow = true;
          child.receiveShadow = true;
        }
      });
    }, [clonedScene]);

    const edgeColor = isColliding ? '#ef4444' : isSelected ? '#2196f3' : undefined;

    return (
      <group ref={groupRef} onClick={onClick}>
        {/* Scaled + centered model */}
        <group position={[offset.x, offset.y, offset.z]} scale={[scale, scale, scale]}>
          <primitive object={clonedScene} />
        </group>

        {/* Selection / collision bounding box overlay */}
        {(isSelected || isColliding) && (
          <mesh position={[0, targetHeight / 2, 0]}>
            <boxGeometry args={[targetWidth, targetHeight, targetDepth]} />
            <meshBasicMaterial
              transparent
              opacity={0}
              depthWrite={false}
            />
            <Edges
              threshold={15}
              color={edgeColor}
              lineWidth={isColliding ? 2 : 1}
            />
          </mesh>
        )}
      </group>
    );
  },
);
