import React, { useCallback } from 'react';
import type { ThreeEvent } from '@react-three/fiber';
import { useEditorStore } from '../store/editorStore';
import { ApartmentRenderer } from './ApartmentRenderer';
import { FurnitureModel } from '../objects/FurnitureModel';
import { MeasurementLine } from '../tools/MeasurementLine';

export const SceneRenderer: React.FC = React.memo(function SceneRenderer() {
  const scene = useEditorStore((s) => s.scene);
  const selectedObjectId = useEditorStore((s) => s.selectedObjectId);
  const showMeasurements = useEditorStore((s) => s.showMeasurements);
  const measurementUnit = useEditorStore((s) => s.measurementUnit);
  const selectObject = useEditorStore((s) => s.selectObject);
  const deselectAll = useEditorStore((s) => s.deselectAll);

  const handleBackgroundClick = useCallback(
    (e: ThreeEvent<MouseEvent>) => {
      // Only deselect if clicking the background (no mesh hit beyond the floor/grid)
      if (e.object.userData['isBackground']) {
        deselectAll();
      }
    },
    [deselectAll],
  );

  return (
    <group>
      {/* Room geometry */}
      <ApartmentRenderer
        rooms={scene.rooms}
        doorways={scene.doorways}
        windows={scene.windows}
      />

      {/* Scene objects */}
      {scene.objects.map((obj) => (
        <FurnitureModel
          key={obj.id}
          sceneObject={obj}
          isSelected={obj.id === selectedObjectId}
          onSelect={() => selectObject(obj.id)}
        />
      ))}

      {/* Measurements */}
      {showMeasurements &&
        scene.measurements.map((m, idx) => (
          <MeasurementLine
            key={m.id}
            measurement={m}
            colorIndex={idx}
            unit={measurementUnit}
          />
        ))}

      {/* Click-to-deselect background plane */}
      <mesh
        position={[0, -0.01, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        userData={{ isBackground: true }}
        onClick={handleBackgroundClick}
      >
        <planeGeometry args={[200, 200]} />
        <meshBasicMaterial visible={false} />
      </mesh>
    </group>
  );
});
