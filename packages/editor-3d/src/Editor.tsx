import React, { useEffect, useRef, useState, useCallback, useImperativeHandle, forwardRef } from 'react';
import { Canvas, ThreeEvent } from '@react-three/fiber';
import { OrbitControls, Grid, Edges } from '@react-three/drei';
import type { SceneState } from '@blackdog/types';
import { useEditorStore } from './store/editorStore';

export interface PlacedObject {
  id: string;
  name: string;
  position: [number, number, number];
  dimensions: { width: number; height: number; depth: number };
  color: string;
  modelUrl?: string | null;
}

export interface EditorHandle {
  placeProduct: (obj: PlacedObject) => void;
}

export interface EditorProps {
  projectId: string;
  sceneState?: SceneState;
  onSave?: (state: SceneState) => void;
}

interface PlacedBoxProps {
  obj: PlacedObject;
  selected: boolean;
  onSelect: (id: string) => void;
}

function PlacedBox({ obj, selected, onSelect }: PlacedBoxProps) {
  const { width, height, depth } = obj.dimensions;

  const handleClick = useCallback(
    (e: ThreeEvent<MouseEvent>) => {
      e.stopPropagation();
      onSelect(obj.id);
    },
    [obj.id, onSelect],
  );

  return (
    <mesh
      position={[obj.position[0], obj.position[1] + height / 2, obj.position[2]]}
      onClick={handleClick}
      castShadow
    >
      <boxGeometry args={[width, height, depth]} />
      <meshStandardMaterial color={obj.color} />
      {selected && <Edges color="#facc15" lineWidth={3} />}
    </mesh>
  );
}

interface SceneContentProps {
  placedObjects: PlacedObject[];
  selectedId: string | null;
  onSelect: (id: string | null) => void;
}

function SceneContent({ placedObjects, selectedId, onSelect }: SceneContentProps) {
  const handleBackgroundClick = useCallback(() => {
    onSelect(null);
  }, [onSelect]);

  return (
    <>
      <ambientLight intensity={0.5} />
      <directionalLight position={[10, 10, 5]} intensity={1} castShadow />
      <Grid
        args={[40, 40]}
        position={[0, -0.005, 0]}
        cellSize={1}
        cellThickness={0.5}
        cellColor="#c0c0c0"
        sectionSize={5}
        sectionThickness={1}
        sectionColor="#999999"
        fadeDistance={30}
        fadeStrength={1}
        infiniteGrid
      />
      <OrbitControls
        makeDefault
        minPolarAngle={0.1}
        maxPolarAngle={Math.PI / 2 - 0.05}
        minDistance={1}
        maxDistance={50}
        enableDamping
        dampingFactor={0.1}
      />
      {/* Floor plane */}
      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        receiveShadow
        onClick={handleBackgroundClick}
      >
        <planeGeometry args={[20, 20]} />
        <meshStandardMaterial color="#f5f5f0" />
      </mesh>
      {/* Placed furniture objects */}
      {placedObjects.map((obj) => (
        <PlacedBox
          key={obj.id}
          obj={obj}
          selected={selectedId === obj.id}
          onSelect={onSelect}
        />
      ))}
    </>
  );
}

export const Editor = React.memo(
  forwardRef<EditorHandle, EditorProps>(function Editor(
    { projectId, sceneState, onSave },
    ref,
  ) {
    const initializedRef = useRef(false);
    const [placedObjects, setPlacedObjects] = useState<PlacedObject[]>([]);
    const [selectedId, setSelectedId] = useState<string | null>(null);

    useEffect(() => {
      if (initializedRef.current) return;
      initializedRef.current = true;

      const store = useEditorStore.getState();
      if (store.setProjectId) store.setProjectId(projectId);
      if (sceneState && store.setScene) store.setScene(sceneState);
    }, []);

    const placeProduct = useCallback((obj: PlacedObject) => {
      setPlacedObjects((prev) => [...prev, obj]);
    }, []);

    useImperativeHandle(ref, () => ({ placeProduct }), [placeProduct]);

    // Handle Delete key to remove selected object
    useEffect(() => {
      const handleKeyDown = (e: KeyboardEvent) => {
        if (e.key === 'Delete' || e.key === 'Backspace') {
          if (selectedId) {
            setPlacedObjects((prev) => prev.filter((o) => o.id !== selectedId));
            setSelectedId(null);
          }
        }
      };
      window.addEventListener('keydown', handleKeyDown);
      return () => window.removeEventListener('keydown', handleKeyDown);
    }, [selectedId]);

    return (
      <div style={{ width: '100%', height: '100%', minHeight: '400px' }}>
        <Canvas
          shadows
          camera={{ position: [5, 8, 5], fov: 50, near: 0.1, far: 500 }}
          style={{ background: '#1a1a2e' }}
        >
          <SceneContent
            placedObjects={placedObjects}
            selectedId={selectedId}
            onSelect={setSelectedId}
          />
        </Canvas>
      </div>
    );
  }),
);
