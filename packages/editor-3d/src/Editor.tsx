import React, { Suspense, useEffect, useRef, useState, useCallback, useImperativeHandle, forwardRef } from 'react';
import * as THREE from 'three';
import { Canvas } from '@react-three/fiber';
import { OrbitControls, Grid, Edges, useGLTF, Html } from '@react-three/drei';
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

// Renders an actual GLB model from Amazon's CDN
function GlbModel({ url, dimensions, onClick, selected }: {
  url: string;
  dimensions: { width: number; height: number; depth: number };
  onClick: (e: { stopPropagation: () => void }) => void;
  selected: boolean;
}) {
  const { scene } = useGLTF(url);
  const groupRef = useRef<THREE.Group>(null);

  // Clone the scene so each instance is independent
  const clonedScene = React.useMemo(() => scene.clone(true), [scene]);

  // Auto-scale the model to fit the expected dimensions
  React.useEffect(() => {
    if (!groupRef.current) return;
    const box = new THREE.Box3().setFromObject(clonedScene);
    const size = box.getSize(new THREE.Vector3());

    // Scale to fit the target dimensions
    const scaleX = size.x > 0 ? dimensions.width / size.x : 1;
    const scaleY = size.y > 0 ? dimensions.height / size.y : 1;
    const scaleZ = size.z > 0 ? dimensions.depth / size.z : 1;
    const scale = Math.min(scaleX, scaleY, scaleZ);

    clonedScene.scale.setScalar(scale);

    // Recompute after scaling
    const newBox = new THREE.Box3().setFromObject(clonedScene);
    const newCenter = newBox.getCenter(new THREE.Vector3());
    const newMin = newBox.min;

    // Center horizontally, sit on floor
    clonedScene.position.x -= newCenter.x;
    clonedScene.position.z -= newCenter.z;
    clonedScene.position.y -= newMin.y;
  }, [clonedScene, dimensions]);

  return (
    <group ref={groupRef} onClick={onClick}>
      <primitive object={clonedScene} />
      {selected && (
        <mesh>
          <boxGeometry args={[dimensions.width, dimensions.height, dimensions.depth]} />
          <meshBasicMaterial color="#facc15" wireframe transparent opacity={0.5} />
        </mesh>
      )}
    </group>
  );
}

// Fallback colored box when no GLB model is available or loading fails
function FallbackBox({ dimensions, color, onClick, selected }: {
  dimensions: { width: number; height: number; depth: number };
  color: string;
  onClick: (e: { stopPropagation: () => void }) => void;
  selected: boolean;
}) {
  const { width, height, depth } = dimensions;
  return (
    <mesh position={[0, height / 2, 0]} onClick={onClick} castShadow>
      <boxGeometry args={[width, height, depth]} />
      <meshStandardMaterial color={color} transparent opacity={0.85} />
      {selected && <Edges color="#facc15" lineWidth={3} />}
    </mesh>
  );
}

// Loading indicator while GLB downloads
function LoadingIndicator({ name }: { name: string }) {
  return (
    <Html center>
      <div style={{
        background: 'rgba(0,0,0,0.7)',
        color: 'white',
        padding: '4px 12px',
        borderRadius: '6px',
        fontSize: '11px',
        whiteSpace: 'nowrap',
      }}>
        Loading {name}...
      </div>
    </Html>
  );
}

// Error boundary for GLB loading failures
class ModelErrorBoundary extends React.Component<
  { children: React.ReactNode; fallback: React.ReactNode },
  { hasError: boolean }
> {
  constructor(props: { children: React.ReactNode; fallback: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  render() {
    if (this.state.hasError) return this.props.fallback;
    return this.props.children;
  }
}

// Single placed furniture item — tries GLB first, falls back to box
function PlacedItem({ obj, selected, onSelect }: {
  obj: PlacedObject;
  selected: boolean;
  onSelect: (id: string | null) => void;
}) {
  const handleClick = useCallback(
    (e: { stopPropagation: () => void }) => {
      e.stopPropagation();
      onSelect(obj.id);
    },
    [obj.id, onSelect],
  );

  const fallback = (
    <FallbackBox
      dimensions={obj.dimensions}
      color={obj.color}
      onClick={handleClick}
      selected={selected}
    />
  );

  return (
    <group position={[obj.position[0], obj.position[1], obj.position[2]]}>
      {obj.modelUrl ? (
        <ModelErrorBoundary fallback={fallback}>
          <Suspense fallback={<LoadingIndicator name={obj.name} />}>
            <GlbModel
              url={obj.modelUrl}
              dimensions={obj.dimensions}
              onClick={handleClick}
              selected={selected}
            />
          </Suspense>
        </ModelErrorBoundary>
      ) : (
        fallback
      )}
      {/* Name label on hover */}
      {selected && (
        <Html position={[0, obj.dimensions.height + 0.2, 0]} center>
          <div style={{
            background: 'rgba(0,0,0,0.8)',
            color: 'white',
            padding: '3px 10px',
            borderRadius: '4px',
            fontSize: '11px',
            whiteSpace: 'nowrap',
            maxWidth: '200px',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
          }}>
            {obj.name}
          </div>
        </Html>
      )}
    </group>
  );
}

function SceneContent({ placedObjects, selectedId, onSelect }: {
  placedObjects: PlacedObject[];
  selectedId: string | null;
  onSelect: (id: string | null) => void;
}) {
  const handleBackgroundClick = useCallback(() => {
    onSelect(null);
  }, [onSelect]);

  return (
    <>
      <ambientLight intensity={0.6} />
      <directionalLight
        position={[10, 15, 5]}
        intensity={1.2}
        castShadow
        shadow-mapSize-width={2048}
        shadow-mapSize-height={2048}
        shadow-camera-far={50}
        shadow-camera-left={-10}
        shadow-camera-right={10}
        shadow-camera-top={10}
        shadow-camera-bottom={-10}
      />
      <hemisphereLight args={['#b1e1ff', '#b97a20', 0.3]} />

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
      {/* Placed furniture */}
      {placedObjects.map((obj) => (
        <PlacedItem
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

    // Delete key removes selected object
    useEffect(() => {
      const handleKeyDown = (e: KeyboardEvent) => {
        if ((e.key === 'Delete' || e.key === 'Backspace') && selectedId) {
          setPlacedObjects((prev) => prev.filter((o) => o.id !== selectedId));
          setSelectedId(null);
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
          gl={{ antialias: true, toneMapping: THREE.ACESFilmicToneMapping }}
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
