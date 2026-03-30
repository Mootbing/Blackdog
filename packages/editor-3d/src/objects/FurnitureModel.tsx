import React, { useRef, useCallback, Suspense } from 'react';
import * as THREE from 'three';
import { useGLTF, Edges } from '@react-three/drei';
import type { SceneObject } from '@blackdog/types';

interface FurnitureModelProps {
  sceneObject: SceneObject;
  isSelected: boolean;
  isColliding?: boolean;
  onSelect: () => void;
}

/** Inner component that loads the GLB model. */
const ModelMesh: React.FC<{
  modelId: string;
  isSelected: boolean;
}> = React.memo(function ModelMesh({ modelId, isSelected }) {
  const { scene } = useGLTF(modelId, true /* useDraco */);

  return (
    <group>
      <primitive object={scene.clone()} castShadow receiveShadow />
      {isSelected && <boxHelper args={[scene, new THREE.Color('#2196f3')]} />}
    </group>
  );
});

/** Fallback box when no model URL or while loading — transparent with a thin border. */
const FallbackBox: React.FC<{ isSelected: boolean; isColliding?: boolean }> = React.memo(
  function FallbackBox({ isSelected, isColliding }) {
    const edgeColor = isColliding ? '#ef4444' : isSelected ? '#2196f3' : '#000000';
    return (
      <group>
        <mesh castShadow>
          <boxGeometry args={[0.5, 0.5, 0.5]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
          <Edges
            threshold={15}
            color={edgeColor}
            lineWidth={isColliding ? 2 : 1}
          />
        </mesh>
      </group>
    );
  },
);

export const FurnitureModel: React.FC<FurnitureModelProps> = React.memo(
  function FurnitureModel({ sceneObject, isSelected, isColliding, onSelect }) {
    const groupRef = useRef<THREE.Group>(null);

    const handleClick = useCallback(
      (e: { stopPropagation: () => void }) => {
        e.stopPropagation();
        if (!sceneObject.locked) {
          onSelect();
        }
      },
      [onSelect, sceneObject.locked],
    );

    if (!sceneObject.visible) return null;

    return (
      <group
        ref={groupRef}
        position={[
          sceneObject.position.x,
          sceneObject.position.y,
          sceneObject.position.z,
        ]}
        rotation={[
          sceneObject.rotation.x,
          sceneObject.rotation.y,
          sceneObject.rotation.z,
        ]}
        scale={[
          sceneObject.scale.x,
          sceneObject.scale.y,
          sceneObject.scale.z,
        ]}
        onClick={handleClick}
        userData={{
          type: 'furniture',
          objectId: sceneObject.id,
          productVariantId: sceneObject.productVariantId,
        }}
      >
        {sceneObject.modelId ? (
          <Suspense fallback={<FallbackBox isSelected={isSelected} isColliding={isColliding} />}>
            <ModelMesh
              modelId={sceneObject.modelId}
              isSelected={isSelected}
            />
          </Suspense>
        ) : (
          <FallbackBox isSelected={isSelected} isColliding={isColliding} />
        )}
      </group>
    );
  },
);
