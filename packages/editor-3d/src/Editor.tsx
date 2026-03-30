import React, { useEffect, useRef, useState, useCallback, useMemo, useImperativeHandle, forwardRef, type MutableRefObject } from 'react';
import * as THREE from 'three';
import { Canvas, useThree, useFrame } from '@react-three/fiber';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { useModelPreloader, type ModelEntry } from './hooks/useModelPreloader';
import { LiveModel } from './objects/LiveModel';

import { OrbitControls, PointerLockControls, Grid, Edges, Html, TransformControls } from '@react-three/drei';
import type { SceneState } from '@blackdog/types';
import { useEditorStore } from './store/editorStore';
import { useCollisionDetection } from './collision/useCollisionDetection';

// ─── Chat Types ───────────────────────────────────────────────────────────────

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  suggestions?: AISuggestion[];
}

interface AISuggestion {
  name: string;
  id: string;
  reason: string;
  dimensions?: { width: number; height: number; depth: number };
  color?: string;
  price?: number;
}

export interface Measurement {
  id: string;
  start: [number, number, number];
  end: [number, number, number];
  distance: number;
}

export interface PlacedObject {
  id: string;
  name: string;
  position: [number, number, number];
  rotation?: [number, number, number];
  dimensions: { width: number; height: number; depth: number };
  color: string;
  modelUrl?: string | null;
  thumbnail?: string;
  price: number;
  url?: string;
  vendor?: string;
}

export interface CollisionInfo {
  collidingIds: Set<string>;
  descriptions: Map<string, string[]>;
}

export interface EditorHandle {
  placeProduct: (obj: PlacedObject) => void;
  startPlacing: (obj: PlacedObject) => void;
  cancelPlacing: () => void;
  getPlacedObjects: () => PlacedObject[];
  getRoomDimensions: () => { width: number; depth: number };
  selectObject: (id: string | null) => void;
  removeObject: (id: string) => void;
  focusObject: (id: string) => void;
  getSceneState: () => any;
  getScreenshot: () => string | null;
  getCollisions: () => CollisionInfo;
  exportGLTF: () => Promise<void>;
  undo: () => void;
  redo: () => void;
  canUndo: () => boolean;
  canRedo: () => boolean;
}

export interface EditorProps {
  projectId: string;
  sceneState?: SceneState;
  onSave?: (state: SceneState) => void;
  budget?: number;
  onObjectsChange?: (objects: PlacedObject[]) => void;
  onUndoRedoChange?: (canUndo: boolean, canRedo: boolean) => void;
  timeOfDay?: number;
}


function FallbackBox({ dimensions, color, thumbnail, onClick, selected }: {
  dimensions: { width: number; height: number; depth: number };
  color: string;
  thumbnail?: string;
  onClick: (e: { stopPropagation: () => void }) => void;
  selected: boolean;
}) {
  const { width, height, depth } = dimensions;
  const texture = useMemo(() => {
    if (!thumbnail) return null;
    const tex = new THREE.TextureLoader().load(thumbnail);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }, [thumbnail]);

  return (
    <mesh position={[0, height / 2, 0]} onClick={onClick} castShadow>
      <boxGeometry args={[width, height, depth]} />
      {texture ? (
        <meshStandardMaterial map={texture} />
      ) : (
        <meshStandardMaterial color={color} transparent opacity={0.85} />
      )}
      {selected && <Edges color="#facc15" lineWidth={3} />}
    </mesh>
  );
}


function PlacedItem({ obj, selected, onSelect, meshRefCallback, isColliding, liveModel }: {
  obj: PlacedObject;
  selected: boolean;
  onSelect: (id: string | null) => void;
  meshRefCallback?: (id: string, node: THREE.Group | null) => void;
  isColliding?: boolean;
  /** If provided, render actual 3D model instead of fallback box */
  liveModel?: import('three/examples/jsm/loaders/GLTFLoader.js').GLTF;
}) {
  const handleClick = useCallback(
    (e: { stopPropagation: () => void }) => {
      e.stopPropagation();
      onSelect(obj.id);
    },
    [obj.id, onSelect],
  );

  const setRef = useCallback((node: THREE.Group | null) => {
    meshRefCallback?.(obj.id, node);
  }, [obj.id, meshRefCallback]);

  const content = liveModel ? (
    <LiveModel
      gltf={liveModel}
      targetWidth={obj.dimensions.width}
      targetHeight={obj.dimensions.height}
      targetDepth={obj.dimensions.depth}
      isSelected={selected}
      isColliding={isColliding}
      onClick={handleClick}
    />
  ) : (
    <FallbackBox
      dimensions={obj.dimensions}
      color={obj.color}
      thumbnail={obj.thumbnail}
      onClick={handleClick}
      selected={selected}
    />
  );

  return (
    <group ref={setRef} position={[obj.position[0], obj.position[1], obj.position[2]]} rotation={obj.rotation ? [obj.rotation[0], obj.rotation[1], obj.rotation[2]] : undefined}>
      {content}
      {/* Collision indicator — red wireframe AABB + warning badge */}
      {isColliding && !liveModel && (
        <group>
          <mesh position={[0, obj.dimensions.height / 2, 0]}>
            <boxGeometry args={[obj.dimensions.width + 0.02, obj.dimensions.height + 0.02, obj.dimensions.depth + 0.02]} />
            <meshBasicMaterial color="#ef4444" wireframe transparent opacity={0.6} />
          </mesh>
          <Html position={[0, obj.dimensions.height + 0.35, 0]} center>
            <div style={{
              width: 22,
              height: 22,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              pointerEvents: 'none',
            }}>
              <svg width="20" height="20" viewBox="0 0 16 16" fill="none">
                <path d="M8 1.5L14.9 13.5H1.1L8 1.5Z" fill="#fef2f2" stroke="#dc2626" strokeWidth="1" strokeLinejoin="round" />
                <text x="8" y="12" textAnchor="middle" fill="#dc2626" fontSize="9" fontWeight="bold" fontFamily="sans-serif">!</text>
              </svg>
            </div>
          </Html>
        </group>
      )}
      {selected && (
        <Html position={[0, obj.dimensions.height + (isColliding ? 0.55 : 0.2), 0]} center>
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

function MeasurementDisplay({ measurement, onDelete }: {
  measurement: Measurement;
  onDelete: (id: string) => void;
}) {
  const { start, end, distance, id } = measurement;
  const midpoint: [number, number, number] = [
    (start[0] + end[0]) / 2,
    (start[1] + end[1]) / 2,
    (start[2] + end[2]) / 2,
  ];

  const lineObj = useMemo(() => {
    const geometry = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(...start),
      new THREE.Vector3(...end),
    ]);
    const material = new THREE.LineDashedMaterial({
      color: 0xff4444,
      dashSize: 0.15,
      gapSize: 0.08,
      linewidth: 1,
    });
    const line = new THREE.Line(geometry, material);
    line.computeLineDistances();
    return line;
  }, [start, end]);

  return (
    <group>
      <primitive object={lineObj} />
      <mesh position={start}>
        <sphereGeometry args={[0.06, 16, 16]} />
        <meshBasicMaterial color="#ff4444" />
      </mesh>
      <mesh position={end}>
        <sphereGeometry args={[0.06, 16, 16]} />
        <meshBasicMaterial color="#ff4444" />
      </mesh>
      <Html position={midpoint} center>
        <div
          onClick={(e) => { e.stopPropagation(); onDelete(id); }}
          style={{
            background: 'rgba(200, 30, 30, 0.85)',
            color: 'white',
            padding: '2px 8px',
            borderRadius: '4px',
            fontSize: '12px',
            fontWeight: 'bold',
            whiteSpace: 'nowrap',
            cursor: 'pointer',
            userSelect: 'none',
            border: '1px solid rgba(255,255,255,0.3)',
          }}
          title="Click to delete measurement"
        >
          {distance.toFixed(2)}m
        </div>
      </Html>
    </group>
  );
}

function MeasurePendingPoint({ point }: { point: [number, number, number] }) {
  return (
    <mesh position={point}>
      <sphereGeometry args={[0.08, 16, 16]} />
      <meshBasicMaterial color="#ff0000" />
    </mesh>
  );
}

function MeasureClickPlane({ onMeasureClick }: {
  onMeasureClick: (point: [number, number, number]) => void;
}) {
  const { raycaster, camera, scene } = useThree();

  const handleClick = useCallback((e: any) => {
    e.stopPropagation();
    const point = e.point;
    onMeasureClick([point.x, point.y, point.z]);
  }, [onMeasureClick]);

  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.001, 0]} onClick={handleClick}>
      <planeGeometry args={[100, 100]} />
      <meshBasicMaterial visible={false} />
    </mesh>
  );
}

// ─── Floorplan Room & Wall Rendering ─────────────────────────────────────────

interface FloorplanRoomData {
  id: string;
  name: string;
  boundaryPolygon: { x: number; z: number }[];
  ceilingHeight: number;
}

interface FloorplanWallData {
  id: string;
  start: { x: number; z: number };
  end: { x: number; z: number };
  height: number;
  thickness: number;
}

function FloorplanRoom({ room }: { room: FloorplanRoomData }) {
  const shape = useMemo(() => {
    if (!room.boundaryPolygon || room.boundaryPolygon.length < 3) return null;
    const s = new THREE.Shape();
    const pts = room.boundaryPolygon;
    s.moveTo(pts[0]!.x, pts[0]!.z);
    for (let i = 1; i < pts.length; i++) {
      s.lineTo(pts[i]!.x, pts[i]!.z);
    }
    s.closePath();
    return s;
  }, [room.boundaryPolygon]);

  const centroid = useMemo(() => {
    if (!room.boundaryPolygon || room.boundaryPolygon.length === 0) return { x: 0, z: 0 };
    const cx = room.boundaryPolygon.reduce((s, p) => s + p.x, 0) / room.boundaryPolygon.length;
    const cz = room.boundaryPolygon.reduce((s, p) => s + p.z, 0) / room.boundaryPolygon.length;
    return { x: cx, z: cz };
  }, [room.boundaryPolygon]);

  if (!shape) return null;

  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.01, 0]} receiveShadow>
        <shapeGeometry args={[shape]} />
        <meshStandardMaterial color="#f5e6d3" side={THREE.DoubleSide} />
      </mesh>
      <Html position={[centroid.x, 0.05, centroid.z]} center>
        <div style={{
          background: 'rgba(0,0,0,0.6)', color: 'white', padding: '2px 8px',
          borderRadius: '4px', fontSize: '11px', whiteSpace: 'nowrap', pointerEvents: 'none', userSelect: 'none',
        }}>
          {room.name}
        </div>
      </Html>
    </group>
  );
}

function FloorplanWall({ wall }: { wall: FloorplanWallData }) {
  const { position, rotation, length } = useMemo(() => {
    const dx = wall.end.x - wall.start.x;
    const dz = wall.end.z - wall.start.z;
    const len = Math.sqrt(dx * dx + dz * dz);
    const angle = Math.atan2(dz, dx);
    const cx = (wall.start.x + wall.end.x) / 2;
    const cz = (wall.start.z + wall.end.z) / 2;
    return {
      position: [cx, wall.height / 2, cz] as [number, number, number],
      rotation: [0, -angle, 0] as [number, number, number],
      length: len,
    };
  }, [wall]);

  if (length < 0.01) return null;

  return (
    <mesh position={position} rotation={rotation} castShadow receiveShadow>
      <boxGeometry args={[length, wall.height, wall.thickness]} />
      <meshStandardMaterial color="#e8e8e8" />
    </mesh>
  );
}

function useFloorplanData(sceneState?: SceneState) {
  return useMemo(() => {
    if (!sceneState) return { rooms: [], walls: [], hasFloorplan: false };
    const state = sceneState as any;
    const rooms: FloorplanRoomData[] = [];
    const walls: FloorplanWallData[] = [];

    if (Array.isArray(state.rooms)) {
      for (const room of state.rooms) {
        if (room.boundaryPolygon && Array.isArray(room.boundaryPolygon) && room.boundaryPolygon.length >= 3) {
          rooms.push({
            id: room.id ?? `room-${rooms.length}`,
            name: room.name ?? 'Room',
            boundaryPolygon: room.boundaryPolygon,
            ceilingHeight: room.ceilingHeight ?? 2.8,
          });
        }
      }
    }

    if (Array.isArray(state.wallSegments)) {
      for (const wall of state.wallSegments) {
        if (wall.start && wall.end) {
          walls.push({
            id: wall.id ?? `wall-${walls.length}`,
            start: wall.start,
            end: wall.end,
            height: wall.height ?? 2.8,
            thickness: wall.thickness ?? 0.15,
          });
        }
      }
    }

    return { rooms, walls, hasFloorplan: rooms.length > 0 };
  }, [sceneState]);
}

export type EditorMode = 'edit' | 'review' | 'live';

// ─── First-Person Fly Controls for Review Mode ─────────────────────────────────

function ReviewControls({ onUnlock }: { onUnlock?: () => void }) {
  const { camera } = useThree();
  const controlsRef = useRef<any>(null);
  const keysPressed = useRef<Set<string>>(new Set());
  const speed = 5;

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      keysPressed.current.add(e.code);
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keysPressed.current.delete(e.code);
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      keysPressed.current.clear();
    };
  }, []);

  useEffect(() => {
    const controls = controlsRef.current;
    if (!controls) return;
    const handleUnlock = () => onUnlock?.();
    controls.addEventListener('unlock', handleUnlock);
    return () => controls.removeEventListener('unlock', handleUnlock);
  }, [onUnlock]);

  useFrame((_, delta) => {
    if (!controlsRef.current?.isLocked) return;
    const keys = keysPressed.current;
    const direction = new THREE.Vector3();

    if (keys.has('KeyW')) direction.z -= 1;
    if (keys.has('KeyS')) direction.z += 1;
    if (keys.has('KeyA')) direction.x -= 1;
    if (keys.has('KeyD')) direction.x += 1;

    const yMove =
      (keys.has('Space') ? 1 : 0) +
      (keys.has('ShiftLeft') || keys.has('ShiftRight') ? -1 : 0);

    direction.normalize().multiplyScalar(speed * delta);
    direction.applyQuaternion(camera.quaternion);
    direction.y += yMove * speed * delta;

    camera.position.add(direction);
  });

  return <PointerLockControls ref={controlsRef} />;
}

function SceneContent({ placedObjects, selectedId, onSelect, measureMode, pendingStart, measurements, onMeasureClick, onDeleteMeasurement, sceneState, transformMode, onUpdateTransform, focusObjectId, onFocusComplete, timeOfDay, collidingIds, editorMode, onPointerUnlock, onTransformStart, preloadedModels }: {
  placedObjects: PlacedObject[];
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  measureMode: boolean;
  pendingStart: [number, number, number] | null;
  measurements: Measurement[];
  onMeasureClick: (point: [number, number, number]) => void;
  onDeleteMeasurement: (id: string) => void;
  sceneState?: SceneState;
  transformMode: 'translate' | 'rotate';
  onUpdateTransform: (id: string, pos: [number, number, number], rot: [number, number, number], scale: [number, number, number]) => void;
  focusObjectId: string | null;
  onFocusComplete: () => void;
  timeOfDay: number;
  collidingIds: Set<string>;
  editorMode: EditorMode;
  onPointerUnlock: () => void;
  onTransformStart?: () => void;
  preloadedModels?: Map<string, import('./hooks/useModelPreloader').PreloadedModel>;
}) {
  const handleBackgroundClick = useCallback(() => {
    onSelect(null);
  }, [onSelect]);

  const { rooms, walls, hasFloorplan } = useFloorplanData(sceneState);

  // Track mesh refs for all placed objects so TransformControls can attach
  const meshRefs = useRef<Map<string, THREE.Group>>(new Map());
  const orbitRef = useRef<any>(null);
  const transformRef = useRef<any>(null);

  // ── Preserve camera across mode switches ──────────────────────────
  const { camera } = useThree();
  // Save position + orbit target before controls unmount, then force-apply
  // for several frames so OrbitControls damping doesn't override the restore.
  const cameraRestoreRef = useRef<{
    position: THREE.Vector3;
    target: THREE.Vector3;
    framesLeft: number;
  } | null>(null);
  const prevModeRef = useRef<EditorMode>(editorMode);

  // Save synchronously during render (before React commits & unmounts old controls)
  if (prevModeRef.current !== editorMode) {
    // When coming from pointer-lock modes (review/live), orbitRef is null.
    // Derive the orbit target from the camera's current look direction so
    // orientation is preserved when returning to edit mode.
    let target: THREE.Vector3;
    if (orbitRef.current?.target) {
      target = orbitRef.current.target.clone();
    } else {
      const dir = new THREE.Vector3();
      camera.getWorldDirection(dir);
      target = camera.position.clone().add(dir.multiplyScalar(5));
    }
    cameraRestoreRef.current = {
      position: camera.position.clone(),
      target,
      framesLeft: 10, // keep applying for 10 frames to outlast OrbitControls init
    };
    prevModeRef.current = editorMode;
  }

  // Apply restore every frame until the counter expires
  useFrame(() => {
    const r = cameraRestoreRef.current;
    if (!r || r.framesLeft <= 0) {
      cameraRestoreRef.current = null;
      return;
    }
    r.framesLeft--;

    camera.position.copy(r.position);

    if (orbitRef.current) {
      orbitRef.current.target.copy(r.target);
      orbitRef.current.update();
    }
  });

  const meshRefCallback = useCallback((id: string, node: THREE.Group | null) => {
    if (node) {
      meshRefs.current.set(id, node);
    } else {
      meshRefs.current.delete(id);
    }
  }, []);

  // Animate camera to focus on an object when focusObjectId is set
  const focusTargetRef = useRef<THREE.Vector3 | null>(null);

  useEffect(() => {
    if (!focusObjectId) {
      focusTargetRef.current = null;
      return;
    }
    const obj = placedObjects.find((o) => o.id === focusObjectId);
    if (obj) {
      focusTargetRef.current = new THREE.Vector3(obj.position[0], obj.position[1], obj.position[2]);
    }
  }, [focusObjectId, placedObjects]);

  useFrame(({ camera }) => {
    if (!focusTargetRef.current || !orbitRef.current) return;
    const target = focusTargetRef.current;
    const controls = orbitRef.current;

    // Lerp orbit target toward the object
    controls.target.lerp(target, 0.08);

    // Move camera toward a viewpoint offset from the object (above + to the side)
    const offset = new THREE.Vector3(3, 4, 3);
    const desiredCamPos = target.clone().add(offset);
    camera.position.lerp(desiredCamPos, 0.08);

    controls.update();

    // When close enough, finish the animation
    if (controls.target.distanceTo(target) < 0.05) {
      controls.target.copy(target);
      focusTargetRef.current = null;
      onFocusComplete();
    }
  });

  const selectedMesh = selectedId ? meshRefs.current.get(selectedId) ?? null : null;

  // Disable OrbitControls while dragging the TransformControls gizmo
  useEffect(() => {
    const controls = transformRef.current;
    if (!controls) return;
    const onDraggingChanged = (event: { value: boolean }) => {
      if (orbitRef.current) {
        orbitRef.current.enabled = !event.value;
      }
      if (event.value && onTransformStart) {
        onTransformStart();
      }
    };
    controls.addEventListener('dragging-changed', onDraggingChanged);
    return () => {
      controls.removeEventListener('dragging-changed', onDraggingChanged);
    };
  }, [selectedMesh, onTransformStart]);

  // When transform gizmo drag ends, update the object state
  const handleTransformMouseUp = useCallback(() => {
    if (!selectedId || !selectedMesh) return;
    const pos = selectedMesh.position;
    const rot = selectedMesh.rotation;
    const scl = selectedMesh.scale;
    onUpdateTransform(
      selectedId,
      [pos.x, pos.y, pos.z],
      [rot.x, rot.y, rot.z],
      [scl.x, scl.y, scl.z],
    );
  }, [selectedId, selectedMesh, onUpdateTransform]);

  // Compute sun position from time of day (0-24)
  // At noon (12) sun is directly overhead; at sunrise/sunset it's near the horizon
  const sunPosition = useMemo((): [number, number, number] => {
    const hour = ((timeOfDay % 24) + 24) % 24;
    // Map hour to angle: 6am = sunrise (0°), 12pm = noon (90°), 6pm = sunset (180°)
    const angle = ((hour - 6) / 12) * Math.PI;
    const x = Math.cos(angle) * 15;
    const y = Math.max(Math.sin(angle) * 15, 0.5); // keep slightly above horizon
    const z = 5;
    return [x, y, z];
  }, [timeOfDay]);

  // Adjust light intensity based on sun elevation
  const sunIntensity = useMemo(() => {
    const hour = ((timeOfDay % 24) + 24) % 24;
    if (hour < 5 || hour > 21) return 0.1; // night
    if (hour < 7 || hour > 19) return 0.5; // dawn/dusk
    return 1.2;
  }, [timeOfDay]);

  const ambientIntensity = useMemo(() => {
    const hour = ((timeOfDay % 24) + 24) % 24;
    if (hour < 5 || hour > 21) return 0.2;
    if (hour < 7 || hour > 19) return 0.4;
    return 0.6;
  }, [timeOfDay]);

  return (
    <>
      <ambientLight intensity={ambientIntensity} />
      <directionalLight
        position={sunPosition}
        intensity={sunIntensity}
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

      {editorMode === 'edit' && (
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
      )}

      {editorMode === 'edit' ? (
        <>
          <OrbitControls
            ref={orbitRef}
            makeDefault
            minPolarAngle={0.1}
            maxPolarAngle={Math.PI / 2 - 0.05}
            minDistance={1}
            maxDistance={50}
            enableDamping
            dampingFactor={0.1}
          />
          {/* TransformControls gizmo — attaches to the selected object */}
          {selectedMesh && (
            <TransformControls
              ref={transformRef}
              object={selectedMesh}
              mode={transformMode}
              onMouseUp={handleTransformMouseUp}
              showY={transformMode !== 'translate'}
              rotationSnap={Math.PI / 18}
            />
          )}
        </>
      ) : (
        <ReviewControls onUnlock={onPointerUnlock} />
      )}

      {hasFloorplan ? (
        <>
          {rooms.map((room) => (
            <FloorplanRoom key={room.id} room={room} />
          ))}
          {walls.map((wall) => (
            <FloorplanWall key={wall.id} wall={wall} />
          ))}
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.01, 0]} receiveShadow onClick={handleBackgroundClick}>
            <planeGeometry args={[100, 100]} />
            <meshStandardMaterial color="#f5f5f0" transparent opacity={0} />
          </mesh>
        </>
      ) : (
        <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow onClick={handleBackgroundClick}>
          <planeGeometry args={[20, 20]} />
          <meshStandardMaterial color="#f5f5f0" />
        </mesh>
      )}

      {placedObjects.map((obj) => (
        <PlacedItem
          key={obj.id}
          obj={obj}
          selected={selectedId === obj.id}
          onSelect={onSelect}
          meshRefCallback={meshRefCallback}
          isColliding={collidingIds.has(obj.id)}
          liveModel={editorMode === 'live' ? preloadedModels?.get(obj.id)?.gltf : undefined}
        />
      ))}
      {editorMode === 'edit' && measureMode && (
        <MeasureClickPlane onMeasureClick={onMeasureClick} />
      )}
      {editorMode === 'edit' && pendingStart && <MeasurePendingPoint point={pendingStart} />}
      {editorMode === 'edit' && measurements.map((m) => (
        <MeasurementDisplay key={m.id} measurement={m} onDelete={onDeleteMeasurement} />
      ))}
    </>
  );
}

// ─── Ghost Placement (follows mouse/drag on floor, click/drop to place) ──────

function GhostPlacement({ ghost, onPlace, onCancel }: {
  ghost: PlacedObject;
  onPlace: (pos: [number, number, number]) => void;
  onCancel: () => void;
}) {
  const meshRef = useRef<THREE.Mesh>(null);
  const { camera, raycaster } = useThree();
  const floorPlane = useMemo(() => new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), []);
  const intersectPoint = useMemo(() => new THREE.Vector3(), []);

  const updateGhostPosition = useCallback((clientX: number, clientY: number, canvas: HTMLCanvasElement) => {
    const rect = canvas.getBoundingClientRect();
    const x = ((clientX - rect.left) / rect.width) * 2 - 1;
    const y = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(new THREE.Vector2(x, y), camera);
    if (raycaster.ray.intersectPlane(floorPlane, intersectPoint) && meshRef.current) {
      meshRef.current.position.set(intersectPoint.x, ghost.dimensions.height / 2, intersectPoint.z);
    }
  }, [camera, raycaster, floorPlane, intersectPoint, ghost.dimensions.height]);

  const placeAtPosition = useCallback((clientX: number, clientY: number, canvas: HTMLCanvasElement) => {
    const rect = canvas.getBoundingClientRect();
    const x = ((clientX - rect.left) / rect.width) * 2 - 1;
    const y = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(new THREE.Vector2(x, y), camera);
    if (raycaster.ray.intersectPlane(floorPlane, intersectPoint)) {
      onPlace([intersectPoint.x, 0, intersectPoint.z]);
    }
  }, [camera, raycaster, floorPlane, intersectPoint, onPlace]);

  // Follow mouse/drag on every frame, place on click/drop
  React.useEffect(() => {
    const canvas = document.querySelector('canvas');
    if (!canvas) return;

    const onMove = (e: MouseEvent) => updateGhostPosition(e.clientX, e.clientY, canvas);
    const onClick = (e: MouseEvent) => placeAtPosition(e.clientX, e.clientY, canvas);

    // Drag events — ghost follows dragover, places on drop
    const onDragOver = (e: DragEvent) => {
      e.preventDefault();
      if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
      updateGhostPosition(e.clientX, e.clientY, canvas);
    };
    const onDrop = (e: DragEvent) => {
      e.preventDefault();
      placeAtPosition(e.clientX, e.clientY, canvas);
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel();
    };

    canvas.addEventListener('mousemove', onMove);
    canvas.addEventListener('click', onClick);
    canvas.addEventListener('dragover', onDragOver);
    canvas.addEventListener('drop', onDrop);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      canvas.removeEventListener('mousemove', onMove);
      canvas.removeEventListener('click', onClick);
      canvas.removeEventListener('dragover', onDragOver);
      canvas.removeEventListener('drop', onDrop);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [updateGhostPosition, placeAtPosition, onCancel]);

  const { width, height, depth } = ghost.dimensions;

  const texture = useMemo(() => {
    if (!ghost.thumbnail) return null;
    const tex = new THREE.TextureLoader().load(ghost.thumbnail);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }, [ghost.thumbnail]);

  return (
    <mesh ref={meshRef} position={[0, height / 2, 0]}>
      <boxGeometry args={[width, height, depth]} />
      {texture ? (
        <meshStandardMaterial map={texture} transparent opacity={0.7} />
      ) : (
        <meshStandardMaterial color={ghost.color} transparent opacity={0.5} />
      )}
      <Edges color="#222222" lineWidth={2} />
    </mesh>
  );
}

// ─── Budget helpers ──────────────────────────────────────────────────────────

function formatCurrency(amount: number): string {
  return `$${amount.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`;
}

function budgetBarColor(percentage: number): string {
  if (percentage >= 90) return '#ef4444';
  if (percentage >= 70) return '#eab308';
  return '#22c55e';
}

// ─── Budget Bar Component ────────────────────────────────────────────────────

function BudgetBarOverlay({ placedObjects, budget, onFocus }: {
  placedObjects: PlacedObject[];
  budget?: number;
  onFocus: (id: string) => void;
}) {
  const [expanded, setExpanded] = useState(false);

  const total = useMemo(
    () => placedObjects.reduce((sum, obj) => sum + (obj.price ?? 0), 0),
    [placedObjects],
  );

  const percentage = budget && budget > 0 ? (total / budget) * 100 : 0;
  const barColor = budgetBarColor(percentage);

  const sortedItems = useMemo(
    () => [...placedObjects].sort((a, b) => (b.price ?? 0) - (a.price ?? 0)),
    [placedObjects],
  );

  return (
    <div style={{ position: 'absolute', bottom: 0, left: 0, right: 0, zIndex: 40, pointerEvents: 'auto' }}>
      {expanded && (
        <div style={{ background: 'rgba(255, 255, 255, 0.97)', borderTop: '1px solid #e5e7eb', maxHeight: 280, overflowY: 'auto', backdropFilter: 'blur(8px)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 16px', borderBottom: '1px solid #f0f0f0' }}>
            <span style={{ fontSize: 13, fontWeight: 600, color: '#333' }}>Cost Breakdown</span>
            <button onClick={() => setExpanded(false)} style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: 16, color: '#999', padding: '2px 6px', lineHeight: 1 }}>{'\u2715'}</button>
          </div>
          {sortedItems.length === 0 ? (
            <div style={{ padding: 16, textAlign: 'center', color: '#999', fontSize: 13 }}>No items placed yet</div>
          ) : (
            <>
              {sortedItems.map((item) => {
                const vendorName = item.vendor === 'ikea' ? 'IKEA' : item.vendor === 'walmart' ? 'Walmart' : item.vendor === 'target' ? 'Target' : item.url?.includes('amazon.') ? 'Amazon' : null;
                return (
                  <div key={item.id} style={{ display: 'flex', alignItems: 'center', padding: '8px 16px', borderBottom: '1px solid #f0f0f0', fontSize: 13, gap: 8 }}>
                    <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: '#333' }}>{item.name}</span>
                    {vendorName && item.url && (
                      <a href={item.url} target="_blank" rel="noopener noreferrer" style={{ border: '1px solid #e5e7eb', borderRadius: 4, padding: '2px 8px', fontSize: 11, fontWeight: 500, color: '#555', textDecoration: 'none', whiteSpace: 'nowrap', flexShrink: 0 }}>
                        {vendorName}
                      </a>
                    )}
                    <span style={{ fontWeight: 600, color: '#333', minWidth: 60, textAlign: 'right' }}>{formatCurrency(item.price ?? 0)}</span>
                    <button onClick={() => onFocus(item.id)} style={{ background: 'none', border: '1px solid #e5e7eb', borderRadius: 4, cursor: 'pointer', padding: '3px 6px', lineHeight: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }} title={`Focus on ${item.name}`}>
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#666" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>
                    </button>
                  </div>
                );
              })}
              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '10px 16px', fontWeight: 700, fontSize: 13, color: '#333', borderTop: '2px solid #e5e7eb' }}>
                <span>Total</span>
                <span>{formatCurrency(total)}</span>
              </div>
            </>
          )}
        </div>
      )}
      <div style={{ background: 'rgba(255, 255, 255, 0.95)', borderTop: '1px solid #e5e7eb', backdropFilter: 'blur(8px)', cursor: 'pointer', userSelect: 'none' }} onClick={() => setExpanded((prev) => !prev)}>
        <div style={{ display: 'flex', alignItems: 'center', padding: '8px 16px', gap: 12 }}>
          <span style={{ fontSize: 13, fontWeight: 600, color: '#333', flexShrink: 0, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d="M2.25 3h1.386c.51 0 .955.343 1.087.835l.383 1.437M7.5 14.25a3 3 0 0 0-3 3h15.75m-12.75-3h11.218c1.121-2.3 2.1-4.684 2.924-7.138a60.114 60.114 0 0 0-16.536-1.84M7.5 14.25 5.106 5.272M6 20.25a.75.75 0 1 1-1.5 0 .75.75 0 0 1 1.5 0Zm12.75 0a.75.75 0 1 1-1.5 0 .75.75 0 0 1 1.5 0Z"/></svg>
            Total: {formatCurrency(total)}
            {budget != null && <span style={{ color: '#666', fontWeight: 400 }}>{' / '}{formatCurrency(budget)}</span>}
          </span>
          {budget != null && budget > 0 && (
            <div style={{ flex: 1, maxWidth: 300, height: 8, background: '#e5e7eb', borderRadius: 4, overflow: 'hidden' }}>
              <div style={{ height: '100%', width: `${Math.min(percentage, 100)}%`, background: barColor, borderRadius: 4, transition: 'width 0.3s ease, background 0.3s ease' }} />
            </div>
          )}
          {budget != null && (
            <span style={{ fontSize: 12, fontWeight: 500, color: total > budget ? '#dc2626' : '#16a34a', flexShrink: 0 }}>
              {total > budget ? `Over by ${formatCurrency(total - budget)}` : `${formatCurrency(budget - total)} remaining`}
            </span>
          )}
          <span style={{ fontSize: 14, color: '#666', transform: expanded ? 'rotate(180deg)' : 'rotate(0deg)', transition: 'transform 0.2s', flexShrink: 0 }}>{'\u25B2'}</span>
        </div>
      </div>
    </div>
  );
}

// ─── Chat Panel Component ─────────────────────────────────────────────────────

const SUGGESTED_PROMPTS = [
  'Furnish this room',
  'Find a sofa under $500',
  "What's missing?",
];

function ChatPanel({
  open,
  onClose,
  placedObjects,
  onPlaceProduct,
  roomWidth,
  roomDepth,
  roomNames,
}: {
  open: boolean;
  onClose: () => void;
  placedObjects: PlacedObject[];
  onPlaceProduct: (obj: PlacedObject) => void;
  roomWidth: number;
  roomDepth: number;
  roomNames: string[];
}) {
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [chatLoading, setChatLoading] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const chatInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatMessages]);

  useEffect(() => {
    if (open) setTimeout(() => chatInputRef.current?.focus(), 100);
  }, [open]);

  const sendChatMessage = useCallback(
    async (text: string) => {
      if (!text.trim() || chatLoading) return;

      const userMsg: ChatMessage = { id: `msg-${Date.now()}`, role: 'user', content: text.trim() };
      setChatMessages((prev) => [...prev, userMsg]);
      setChatInput('');
      setChatLoading(true);

      try {
        const history = chatMessages.map((m) => ({ role: m.role, content: m.content }));
        const res = await fetch('/api/ai/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            message: text.trim(),
            context: {
              placedObjects: placedObjects.map((o) => ({
                id: o.id, name: o.name, position: o.position, dimensions: o.dimensions, color: o.color, price: o.price,
              })),
              roomWidth,
              roomDepth,
              roomNames,
              totalSpent: placedObjects.reduce((t, o) => t + (o.price ?? 0), 0),
            },
            history,
          }),
        });
        if (!res.ok) throw new Error(`API error: ${res.status}`);
        const data = await res.json();
        setChatMessages((prev) => [
          ...prev,
          {
            id: `msg-${Date.now()}-ai`,
            role: 'assistant',
            content: data.reply || 'Sorry, I could not generate a response.',
            suggestions: data.suggestions,
          },
        ]);
      } catch (err) {
        const errMsg = err instanceof Error ? err.message : 'Unknown error';
        setChatMessages((prev) => [
          ...prev,
          { id: `msg-${Date.now()}-err`, role: 'assistant', content: `Sorry, something went wrong: ${errMsg}` },
        ]);
      } finally {
        setChatLoading(false);
      }
    },
    [chatMessages, chatLoading, placedObjects],
  );

  const handleChatSubmit = useCallback(
    (e: React.FormEvent) => { e.preventDefault(); sendChatMessage(chatInput); },
    [chatInput, sendChatMessage],
  );

  const handlePlaceSuggestion = useCallback(
    (s: AISuggestion) => {
      const dims = s.dimensions ?? { width: 1, height: 1, depth: 1 };
      // Place within actual room bounds
      const maxX = (roomWidth > 1 ? roomWidth : 10) / 2 - dims.width / 2;
      const maxZ = (roomDepth > 1 ? roomDepth : 10) / 2 - dims.depth / 2;
      const x = (Math.random() - 0.5) * maxX * 1.5;
      const z = (Math.random() - 0.5) * maxZ * 1.5;
      onPlaceProduct({
        id: `ai-${s.id}-${Date.now()}`,
        name: s.name,
        position: [x, 0, z],
        rotation: [0, 0, 0],
        dimensions: dims,
        color: s.color ?? '#808080',
        price: s.price ?? 0,
      });
    },
    [onPlaceProduct, roomWidth, roomDepth],
  );

  if (!open) return null;

  return (
    <div style={{ position: 'absolute', top: 0, right: 0, bottom: 0, width: 350, background: '#fff', borderLeft: '1px solid #e0e0e0', display: 'flex', flexDirection: 'column', zIndex: 50, fontFamily: '-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif' }}>
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px 16px', borderBottom: '1px solid #e0e0e0', background: '#fafafa' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#333333" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M12 3l1.912 5.813a2 2 0 001.275 1.275L21 12l-5.813 1.912a2 2 0 00-1.275 1.275L12 21l-1.912-5.813a2 2 0 00-1.275-1.275L3 12l5.813-1.912a2 2 0 001.275-1.275L12 3z" />
          </svg>
          <span style={{ fontWeight: 600, fontSize: 14, color: '#1a1a2e' }}>AI Design Assistant</span>
        </div>
        <button onClick={onClose} style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 4, color: '#666', fontSize: 18, lineHeight: 1 }} aria-label="Close chat">{'\u2715'}</button>
      </div>

      {/* Messages */}
      <div style={{ flex: 1, overflowY: 'auto', padding: 16, display: 'flex', flexDirection: 'column', gap: 12 }}>
        {chatMessages.length === 0 && !chatLoading && (
          <div style={{ textAlign: 'center', color: '#888', fontSize: 13, marginTop: 40 }}>
            <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="#c0c0c0" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" style={{ margin: '0 auto 12px', display: 'block' }}>
              <path d="M12 3l1.912 5.813a2 2 0 001.275 1.275L21 12l-5.813 1.912a2 2 0 00-1.275 1.275L12 21l-1.912-5.813a2 2 0 00-1.275-1.275L3 12l5.813-1.912a2 2 0 001.275-1.275L12 3z" />
            </svg>
            <div>Ask me about room design, furniture, or layout advice.</div>
          </div>
        )}

        {chatMessages.map((msg) => (
          <div key={msg.id} style={{ display: 'flex', justifyContent: msg.role === 'user' ? 'flex-end' : 'flex-start' }}>
            <div style={{
              maxWidth: '85%', padding: '10px 14px',
              borderRadius: msg.role === 'user' ? '14px 14px 4px 14px' : '14px 14px 14px 4px',
              background: msg.role === 'user' ? '#222222' : '#f3f4f6',
              color: msg.role === 'user' ? '#fff' : '#1f2937',
              fontSize: 13, lineHeight: '1.5', wordBreak: 'break-word',
            }}>
              {msg.content}
              {msg.suggestions && msg.suggestions.length > 0 && (
                <div style={{ marginTop: 10, display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {msg.suggestions.length > 1 && (
                    <button
                      onClick={() => msg.suggestions!.forEach((s) => handlePlaceSuggestion(s))}
                      style={{ background: '#059669', color: '#fff', border: 'none', borderRadius: 6, padding: '7px 14px', fontSize: 12, fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}
                    >
                      Place All ({msg.suggestions.length} items &middot; ${msg.suggestions.reduce((t, s) => t + (s.price ?? 0), 0).toFixed(0)})
                    </button>
                  )}
                  {msg.suggestions.map((s, i) => (
                    <div key={`${s.id}-${i}`} style={{ background: '#fff', border: '1px solid #e5e7eb', borderRadius: 8, padding: 10, color: '#1f2937' }}>
                      <div style={{ fontWeight: 600, fontSize: 12, marginBottom: 4 }}>
                        {s.name}
                        {s.price != null && <span style={{ fontWeight: 400, color: '#6b7280', marginLeft: 6 }}>${s.price}</span>}
                      </div>
                      <div style={{ fontSize: 11, color: '#6b7280', marginBottom: 8 }}>{s.reason}</div>
                      <button
                        onClick={() => handlePlaceSuggestion(s)}
                        style={{ background: '#222222', color: '#fff', border: 'none', borderRadius: 6, padding: '5px 14px', fontSize: 11, fontWeight: 600, cursor: 'pointer' }}
                      >
                        Place in Room
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        ))}

        {chatLoading && (
          <div style={{ display: 'flex', justifyContent: 'flex-start' }}>
            <div style={{ padding: '10px 14px', borderRadius: '14px 14px 14px 4px', background: '#f3f4f6', display: 'flex', alignItems: 'center', gap: 8 }}>
              <span style={{ display: 'inline-block', width: 8, height: 8, borderRadius: '50%', background: '#9ca3af', animation: 'chat-pulse 1.2s ease-in-out infinite' }} />
              <span style={{ display: 'inline-block', width: 8, height: 8, borderRadius: '50%', background: '#9ca3af', animation: 'chat-pulse 1.2s ease-in-out 0.2s infinite' }} />
              <span style={{ display: 'inline-block', width: 8, height: 8, borderRadius: '50%', background: '#9ca3af', animation: 'chat-pulse 1.2s ease-in-out 0.4s infinite' }} />
            </div>
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Suggested prompts */}
      {chatMessages.length === 0 && !chatLoading && (
        <div style={{ padding: '0 16px 12px', display: 'flex', flexWrap: 'wrap', gap: 6 }}>
          {SUGGESTED_PROMPTS.map((prompt) => (
            <button key={prompt} onClick={() => sendChatMessage(prompt)} style={{
              background: '#f3f4f6', border: '1px solid #e5e7eb', borderRadius: 16, padding: '6px 14px', fontSize: 12, color: '#222222', cursor: 'pointer', fontWeight: 500, whiteSpace: 'nowrap',
            }}>
              {prompt}
            </button>
          ))}
        </div>
      )}

      {/* Input */}
      <form onSubmit={handleChatSubmit} style={{ display: 'flex', padding: '12px 16px', borderTop: '1px solid #e0e0e0', background: '#fafafa', gap: 8 }}>
        <input
          ref={chatInputRef}
          value={chatInput}
          onChange={(e) => setChatInput(e.target.value)}
          placeholder="Ask about your room..."
          disabled={chatLoading}
          style={{ flex: 1, padding: '8px 12px', borderRadius: 8, border: '1px solid #d1d5db', fontSize: 13, outline: 'none', background: chatLoading ? '#f3f4f6' : '#fff' }}
        />
        <button
          type="submit"
          disabled={chatLoading || !chatInput.trim()}
          style={{ background: chatLoading || !chatInput.trim() ? '#d1d5db' : '#222222', color: '#fff', border: 'none', borderRadius: 8, padding: '8px 14px', cursor: chatLoading || !chatInput.trim() ? 'not-allowed' : 'pointer', fontSize: 13, fontWeight: 600 }}
        >
          Send
        </button>
      </form>

      <style>{`@keyframes chat-pulse { 0%,80%,100%{opacity:0.3;transform:scale(0.8)} 40%{opacity:1;transform:scale(1.1)} }`}</style>
    </div>
  );
}

// ─── Main Editor Component ────────────────────────────────────────────────────

export const Editor = React.memo(
  forwardRef<EditorHandle, EditorProps>(function Editor(
    { projectId, sceneState, onSave, budget, onObjectsChange, onUndoRedoChange, timeOfDay = 14 },
    ref,
  ) {
    const initializedRef = useRef(false);
    const [placedObjects, setPlacedObjects] = useState<PlacedObject[]>([]);
    const [selectedId, setSelectedId] = useState<string | null>(null);
    const [measurements, setMeasurements] = useState<Measurement[]>([]);
    const [measureMode, setMeasureMode] = useState(false);
    const [pendingStart, setPendingStart] = useState<[number, number, number] | null>(null);
    const [transformMode, setTransformMode] = useState<'translate' | 'rotate'>('translate');
    const [focusObjectId, setFocusObjectId] = useState<string | null>(null);
    const [editorMode, setEditorMode] = useState<EditorMode>('edit');
    const [pointerLocked, setPointerLocked] = useState(false);

    // ── Model preloader for Live mode ────────────────────────────────
    const modelEntries = useMemo<ModelEntry[]>(
      () =>
        placedObjects.map((obj) => ({
          objectId: obj.id,
          vendorUrl: obj.url ?? null,
          modelUrl: obj.modelUrl ?? null,
          vendor: obj.vendor,
          name: obj.name,
        })),
      [placedObjects],
    );
    const modelPreloader = useModelPreloader(modelEntries);

    // ── Undo / Redo (snapshot-based) ──────────────────────────────────
    const undoStackRef = useRef<PlacedObject[][]>([]);
    const redoStackRef = useRef<PlacedObject[][]>([]);
    const placedObjectsRef = useRef<PlacedObject[]>([]);
    const isUndoRedoRef = useRef(false);

    // Keep ref in sync on every render
    placedObjectsRef.current = placedObjects;

    const notifyUndoRedo = useCallback(() => {
      onUndoRedoChange?.(undoStackRef.current.length > 0, redoStackRef.current.length > 0);
    }, [onUndoRedoChange]);

    const pushCheckpoint = useCallback(() => {
      undoStackRef.current = [...undoStackRef.current.slice(-99), [...placedObjectsRef.current]];
      redoStackRef.current = [];
      notifyUndoRedo();
    }, [notifyUndoRedo]);

    const handleUndo = useCallback(() => {
      if (undoStackRef.current.length === 0) return;
      const current = [...placedObjectsRef.current];
      const prev = undoStackRef.current.pop()!;
      redoStackRef.current.push(current);
      isUndoRedoRef.current = true;
      setPlacedObjects(prev);
      notifyUndoRedo();
      requestAnimationFrame(() => { isUndoRedoRef.current = false; });
    }, [notifyUndoRedo]);

    const handleRedo = useCallback(() => {
      if (redoStackRef.current.length === 0) return;
      const current = [...placedObjectsRef.current];
      const next = redoStackRef.current.pop()!;
      undoStackRef.current.push(current);
      isUndoRedoRef.current = true;
      setPlacedObjects(next);
      notifyUndoRedo();
      requestAnimationFrame(() => { isUndoRedoRef.current = false; });
    }, [notifyUndoRedo]);

    // Compute actual room dimensions from sceneState
    const { computedWidth, computedDepth, roomNames } = useMemo(() => {
      if (!sceneState) return { computedWidth: 10, computedDepth: 10, roomNames: [] as string[] };
      const state = sceneState as any;
      const rooms = state.rooms as any[] | undefined;
      if (!rooms || rooms.length === 0) return { computedWidth: 10, computedDepth: 10, roomNames: [] as string[] };

      let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
      const names: string[] = [];
      for (const room of rooms) {
        if (room.name) names.push(room.name);
        const poly = room.boundaryPolygon as { x: number; z: number }[] | undefined;
        if (!poly) continue;
        for (const p of poly) {
          if (p.x < minX) minX = p.x;
          if (p.x > maxX) maxX = p.x;
          if (p.z < minZ) minZ = p.z;
          if (p.z > maxZ) maxZ = p.z;
        }
      }
      if (!isFinite(minX)) return { computedWidth: 10, computedDepth: 10, roomNames: names };
      return {
        computedWidth: Math.round((maxX - minX) * 100) / 100,
        computedDepth: Math.round((maxZ - minZ) * 100) / 100,
        roomNames: names,
      };
    }, [sceneState]);

    useEffect(() => {
      if (initializedRef.current) return;
      initializedRef.current = true;
      const store = useEditorStore.getState();
      if (store.setProjectId) store.setProjectId(projectId);
      if (sceneState && store.setScene) store.setScene(sceneState);
      // Restore placed objects from saved scene state
      const saved = (sceneState as any)?.placedObjects as PlacedObject[] | undefined;
      if (saved && saved.length > 0) {
        setPlacedObjects(saved.map((o) => ({
          ...o,
          rotation: o.rotation ?? [0, 0, 0],
        })));
      }
    }, []);

    // Collision detection
    const collisions = useCollisionDetection(placedObjects, sceneState);
    const collidingIds = collisions.collidingObjectIds;

    const [placingGhost, setPlacingGhost] = useState<PlacedObject | null>(null);

    const placeProduct = useCallback((obj: PlacedObject) => {
      pushCheckpoint();
      setPlacedObjects((prev) => [...prev, obj]);
    }, [pushCheckpoint]);

    const startPlacing = useCallback((obj: PlacedObject) => {
      setPlacingGhost(obj);
      setSelectedId(null);
    }, []);

    const cancelPlacing = useCallback(() => {
      setPlacingGhost(null);
    }, []);

    // Notify parent when placed objects change
    useEffect(() => {
      onObjectsChange?.(placedObjects);
    }, [placedObjects, onObjectsChange]);

    const handleMeasureClick = useCallback((point: [number, number, number]) => {
      if (!pendingStart) {
        setPendingStart(point);
      } else {
        const dx = point[0] - pendingStart[0];
        const dy = point[1] - pendingStart[1];
        const dz = point[2] - pendingStart[2];
        const distance = Math.sqrt(dx * dx + dy * dy + dz * dz);
        const newMeasurement: Measurement = {
          id: `m-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          start: pendingStart,
          end: point,
          distance,
        };
        setMeasurements((prev) => [...prev, newMeasurement]);
        setPendingStart(null);
      }
    }, [pendingStart]);

    const handleDeleteMeasurement = useCallback((id: string) => {
      setMeasurements((prev) => prev.filter((m) => m.id !== id));
    }, []);

    const handleClearMeasurements = useCallback(() => {
      setMeasurements([]);
      setPendingStart(null);
    }, []);

    const toggleMeasureMode = useCallback(() => {
      setMeasureMode((prev) => {
        if (prev) setPendingStart(null);
        return !prev;
      });
    }, []);

    const handleRemoveObject = useCallback((id: string) => {
      pushCheckpoint();
      setPlacedObjects((prev) => prev.filter((o) => o.id !== id));
      setSelectedId((prev) => (prev === id ? null : prev));
    }, [pushCheckpoint]);

    useImperativeHandle(ref, () => ({
      placeProduct,
      startPlacing,
      cancelPlacing,
      getPlacedObjects: () => placedObjects,
      getRoomDimensions: () => ({ width: computedWidth, depth: computedDepth }),
      selectObject: (id: string | null) => setSelectedId(id),
      removeObject: (id: string) => handleRemoveObject(id),
      focusObject: (id: string) => setFocusObjectId(id),
      getCollisions: () => ({
        collidingIds: collisions.collidingObjectIds,
        descriptions: collisions.collisionsByObject,
      }),
      getSceneState: () => {
        const base = sceneState ?? { rooms: [], doorways: [], objects: [], measurements: [], windows: [], northBearing: 0 };
        return { ...base, placedObjects };
      },
      getScreenshot: () => {
        const canvas = document.querySelector('canvas') as HTMLCanvasElement | null;
        if (!canvas) return null;
        const gl = canvas.getContext('webgl2') ?? canvas.getContext('webgl');
        if (!gl) return canvas.toDataURL('image/jpeg', 0.7);
        const w = gl.drawingBufferWidth;
        const h = gl.drawingBufferHeight;
        const pixels = new Uint8Array(w * h * 4);
        gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
        const thumbW = Math.min(480, w);
        const thumbH = Math.round((thumbW / w) * h);
        const off = document.createElement('canvas');
        off.width = w;
        off.height = h;
        const ctx = off.getContext('2d')!;
        const img = ctx.createImageData(w, h);
        for (let y = 0; y < h; y++) {
          for (let x = 0; x < w; x++) {
            const src = ((h - y - 1) * w + x) * 4;
            const dst = (y * w + x) * 4;
            img.data[dst] = pixels[src]!;
            img.data[dst + 1] = pixels[src + 1]!;
            img.data[dst + 2] = pixels[src + 2]!;
            img.data[dst + 3] = pixels[src + 3]!;
          }
        }
        ctx.putImageData(img, 0, 0);
        const thumb = document.createElement('canvas');
        thumb.width = thumbW;
        thumb.height = thumbH;
        const tCtx = thumb.getContext('2d')!;
        tCtx.drawImage(off, 0, 0, thumbW, thumbH);
        return thumb.toDataURL('image/jpeg', 0.7);
      },
      exportGLTF: async () => {
        // Trigger preload in case models haven't loaded yet
        modelPreloader.preloadAll();

        const exportScene = new THREE.Scene();

        // ── Walls & room floors from floorplan ──
        const state = sceneState as any;
        let hasFloorplan = false;

        if (state?.rooms && Array.isArray(state.rooms)) {
          for (const room of state.rooms) {
            if (room.boundaryPolygon && Array.isArray(room.boundaryPolygon) && room.boundaryPolygon.length >= 3) {
              hasFloorplan = true;
              const shape = new THREE.Shape();
              const pts = room.boundaryPolygon as { x: number; z: number }[];
              shape.moveTo(pts[0]!.x, pts[0]!.z);
              for (let i = 1; i < pts.length; i++) {
                shape.lineTo(pts[i]!.x, pts[i]!.z);
              }
              shape.closePath();
              const geo = new THREE.ShapeGeometry(shape);
              const mat = new THREE.MeshStandardMaterial({ color: 0xf5e6d3, side: THREE.DoubleSide });
              const mesh = new THREE.Mesh(geo, mat);
              mesh.rotation.x = -Math.PI / 2;
              mesh.position.y = -0.01;
              exportScene.add(mesh);
            }
          }
        }

        if (state?.wallSegments && Array.isArray(state.wallSegments)) {
          for (const wall of state.wallSegments) {
            if (!wall.start || !wall.end) continue;
            const dx = wall.end.x - wall.start.x;
            const dz = wall.end.z - wall.start.z;
            const len = Math.sqrt(dx * dx + dz * dz);
            if (len < 0.01) continue;
            const angle = Math.atan2(dz, dx);
            const h = wall.height ?? 2.8;
            const t = wall.thickness ?? 0.15;
            const geo = new THREE.BoxGeometry(len, h, t);
            const mat = new THREE.MeshStandardMaterial({ color: 0xe8e8e8 });
            const mesh = new THREE.Mesh(geo, mat);
            mesh.position.set((wall.start.x + wall.end.x) / 2, h / 2, (wall.start.z + wall.end.z) / 2);
            mesh.rotation.y = -angle;
            exportScene.add(mesh);
          }
        }

        // ── Ground plane (if no floorplan rooms) ──
        if (!hasFloorplan) {
          const geo = new THREE.PlaneGeometry(20, 20);
          const mat = new THREE.MeshStandardMaterial({ color: 0xf5f5f0 });
          const mesh = new THREE.Mesh(geo, mat);
          mesh.rotation.x = -Math.PI / 2;
          exportScene.add(mesh);
        }

        // ── Placed objects: live model if available, fallback box otherwise ──
        for (const obj of placedObjects) {
          const group = new THREE.Group();
          group.position.set(obj.position[0], obj.position[1], obj.position[2]);
          if (obj.rotation) group.rotation.set(obj.rotation[0], obj.rotation[1], obj.rotation[2]);

          const preloaded = modelPreloader.models.get(obj.id);
          if (preloaded) {
            // Clone and scale the model the same way LiveModel does
            const cloned = preloaded.gltf.scene.clone(true);
            const box = new THREE.Box3().setFromObject(cloned);
            const size = new THREE.Vector3();
            box.getSize(size);

            const sx = size.x > 0.001 ? obj.dimensions.width / size.x : 1;
            const sy = size.y > 0.001 ? obj.dimensions.height / size.y : 1;
            const sz = size.z > 0.001 ? obj.dimensions.depth / size.z : 1;
            const uniformScale = Math.min(sx, sy, sz);

            const center = new THREE.Vector3();
            box.getCenter(center);

            const inner = new THREE.Group();
            inner.position.set(
              -center.x * uniformScale,
              -box.min.y * uniformScale,
              -center.z * uniformScale,
            );
            inner.scale.set(uniformScale, uniformScale, uniformScale);
            inner.add(cloned);
            group.add(inner);
          } else {
            // Fallback: colored box matching the object dimensions
            const { width, height, depth } = obj.dimensions;
            const geo = new THREE.BoxGeometry(width, height, depth);
            const mat = new THREE.MeshStandardMaterial({
              color: new THREE.Color(obj.color),
              transparent: true,
              opacity: 0.85,
            });
            const mesh = new THREE.Mesh(geo, mat);
            mesh.position.y = height / 2;
            group.add(mesh);
          }

          exportScene.add(group);
        }

        const exporter = new GLTFExporter();
        const gltfData = await exporter.parseAsync(exportScene, { binary: true });
        const blob = new Blob([gltfData as ArrayBuffer], { type: 'model/gltf-binary' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'scene.glb';
        a.click();
        URL.revokeObjectURL(url);
      },
      undo: handleUndo,
      redo: handleRedo,
      canUndo: () => undoStackRef.current.length > 0,
      canRedo: () => redoStackRef.current.length > 0,
    }), [placeProduct, startPlacing, cancelPlacing, placedObjects, computedWidth, computedDepth, handleRemoveObject, sceneState, collisions, handleUndo, handleRedo, modelPreloader.models]);

    const handleUpdateTransform = useCallback(
      (id: string, pos: [number, number, number], rot: [number, number, number], _scale: [number, number, number]) => {
        setPlacedObjects((prev) =>
          prev.map((o) => (o.id === id ? { ...o, position: pos, rotation: rot } : o)),
        );
      },
      [],
    );

    // Keyboard shortcuts: Delete removes selected, W/E/R switch transform mode, Ctrl+Z/Y undo/redo
    useEffect(() => {
      const handleKeyDown = (e: KeyboardEvent) => {
        // Ignore shortcuts when typing in an input/textarea
        const tag = (e.target as HTMLElement)?.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA') return;

        // Undo: Ctrl+Z / Cmd+Z
        if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key === 'z') {
          e.preventDefault();
          handleUndo();
          return;
        }
        // Redo: Ctrl+Shift+Z / Cmd+Shift+Z or Ctrl+Y / Cmd+Y
        if ((e.ctrlKey || e.metaKey) && (e.shiftKey && e.key === 'z' || e.key === 'y')) {
          e.preventDefault();
          handleRedo();
          return;
        }

        if (editorMode === 'review' || editorMode === 'live') {
          if (e.key === 'Escape') {
            setEditorMode('edit');
            setPointerLocked(false);
          }
          return;
        }
        if ((e.key === 'Delete' || e.key === 'Backspace') && selectedId) {
          handleRemoveObject(selectedId);
        }
        if (e.key === 'w' || e.key === 'W') setTransformMode('translate');
        if (e.key === 'e' || e.key === 'E') setTransformMode('rotate');
      };
      window.addEventListener('keydown', handleKeyDown);
      return () => window.removeEventListener('keydown', handleKeyDown);
    }, [selectedId, handleRemoveObject, handleUndo, handleRedo, editorMode]);

    return (
      <div style={{ position: 'relative', width: '100%', height: '100%', minHeight: '400px' }}>
        <Canvas
          shadows
          camera={{ position: [5, 8, 5], fov: 50, near: 0.1, far: 500 }}
          style={{ background: '#e8eaed' }}
          gl={{ antialias: true, toneMapping: THREE.ACESFilmicToneMapping }}
        >
          <SceneContent
            placedObjects={placedObjects}
            selectedId={selectedId}
            onSelect={setSelectedId}
            measureMode={measureMode}
            pendingStart={pendingStart}
            measurements={measurements}
            onMeasureClick={handleMeasureClick}
            onDeleteMeasurement={handleDeleteMeasurement}
            sceneState={sceneState}
            transformMode={transformMode}
            onUpdateTransform={handleUpdateTransform}
            focusObjectId={focusObjectId}
            onFocusComplete={() => setFocusObjectId(null)}
            timeOfDay={timeOfDay}
            collidingIds={collidingIds}
            editorMode={editorMode}
            onPointerUnlock={() => { setPointerLocked(false); setEditorMode('edit'); }}
            onTransformStart={pushCheckpoint}
            preloadedModels={editorMode === 'live' ? modelPreloader.models : undefined}
          />
          {editorMode === 'edit' && placingGhost && (
            <GhostPlacement
              ghost={placingGhost}
              onPlace={(pos) => {
                placeProduct({ ...placingGhost, position: pos });
                setPlacingGhost(null);
              }}
              onCancel={() => setPlacingGhost(null)}
            />
          )}
        </Canvas>

        {/* Top toolbar: mode toggle + transform tools */}
        <div style={{
          position: 'absolute',
          top: 12,
          left: 12,
          display: 'flex',
          gap: 8,
          zIndex: 30,
          pointerEvents: 'auto',
        }}>
          {/* Mode toggle */}
          <div style={{
            display: 'flex',
            background: 'rgba(255,255,255,0.95)',
            borderRadius: 8,
            overflow: 'hidden',
            boxShadow: '0 2px 8px rgba(0,0,0,0.12)',
          }}>
            {([
              { mode: 'edit' as EditorMode, label: 'Edit', icon: (
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7" /><path d="M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z" />
                </svg>
              )},
              { mode: 'review' as EditorMode, label: 'Review', icon: (
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" /><circle cx="12" cy="12" r="3" />
                </svg>
              )},
              { mode: 'live' as EditorMode, label: 'Live', icon: (
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M21 16V8a2 2 0 00-1-1.73l-7-4a2 2 0 00-2 0l-7 4A2 2 0 002 8v8a2 2 0 001 1.73l7 4a2 2 0 002 0l7-4A2 2 0 0022 16z" />
                  <polyline points="3.27 6.96 12 12.01 20.73 6.96" />
                  <line x1="12" y1="22.08" x2="12" y2="12" />
                </svg>
              )},
            ]).map(({ mode, label, icon }) => (
              <button
                key={mode}
                onClick={() => {
                  setEditorMode(mode);
                  if (mode === 'edit') {
                    setPointerLocked(false);
                    setSelectedId(null);
                  }
                  if (mode === 'live') {
                    setPointerLocked(false);
                    setSelectedId(null);
                    // Trigger preloading when entering live mode
                    modelPreloader.preloadAll();
                  }
                }}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                  padding: '8px 14px',
                  border: 'none',
                  cursor: 'pointer',
                  fontSize: 13,
                  fontWeight: editorMode === mode ? 600 : 400,
                  background: editorMode === mode
                    ? mode === 'live' ? '#059669' : '#222'
                    : 'transparent',
                  color: editorMode === mode ? '#fff' : '#555',
                  transition: 'all 0.15s',
                }}
              >
                {icon}
                {label}
              </button>
            ))}
          </div>

          {/* Transform tools — only in edit mode */}
          {editorMode === 'edit' && (
            <div style={{ display: 'flex', gap: 4 }}>
              {([
                { mode: 'translate' as const, label: 'Move (W)', icon: (
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M5 9l-3 3 3 3" /><path d="M9 5l3-3 3 3" /><path d="M15 19l-3 3-3-3" /><path d="M19 9l3 3-3 3" /><line x1="2" y1="12" x2="22" y2="12" /><line x1="12" y1="2" x2="12" y2="22" />
                  </svg>
                )},
                { mode: 'rotate' as const, label: 'Rotate (E)', icon: (
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M21.5 2v6h-6" /><path d="M21.34 15.57a10 10 0 1 1-.57-8.38" />
                  </svg>
                )},
              ]).map(({ mode, label, icon }) => (
                <button
                  key={mode}
                  onClick={() => setTransformMode(mode)}
                  title={label}
                  style={{
                    width: 36,
                    height: 36,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    border: 'none',
                    borderRadius: 6,
                    cursor: 'pointer',
                    background: transformMode === mode ? '#fff' : 'rgba(0,0,0,0.06)',
                    color: transformMode === mode ? '#1a1a2e' : '#555',
                    boxShadow: transformMode === mode ? '0 2px 8px rgba(0,0,0,0.15)' : 'none',
                    transition: 'background 0.15s, color 0.15s',
                  }}
                >
                  {icon}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Review/Live mode overlay — crosshair + instructions */}
        {(editorMode === 'review' || editorMode === 'live') && (
          <>
            {/* Crosshair */}
            <div style={{
              position: 'absolute',
              top: '50%',
              left: '50%',
              transform: 'translate(-50%, -50%)',
              zIndex: 35,
              pointerEvents: 'none',
              opacity: pointerLocked ? 0.6 : 0,
              transition: 'opacity 0.2s',
            }}>
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="1.5">
                <line x1="12" y1="4" x2="12" y2="10" />
                <line x1="12" y1="14" x2="12" y2="20" />
                <line x1="4" y1="12" x2="10" y2="12" />
                <line x1="14" y1="12" x2="20" y2="12" />
              </svg>
            </div>

            {/* Instructions — shown when pointer is NOT locked */}
            {!pointerLocked && (
              <div
                onClick={() => {
                  const canvas = document.querySelector('canvas');
                  if (canvas) {
                    canvas.requestPointerLock();
                    setPointerLocked(true);
                  }
                }}
                style={{
                  position: 'absolute',
                  inset: 0,
                  zIndex: 34,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  background: 'rgba(0,0,0,0.4)',
                  cursor: 'pointer',
                }}
              >
                <div style={{
                  background: 'rgba(0,0,0,0.85)',
                  color: '#fff',
                  padding: '24px 36px',
                  borderRadius: 12,
                  textAlign: 'center',
                  fontSize: 14,
                  lineHeight: 1.7,
                  maxWidth: 340,
                }}>
                  <div style={{ fontSize: 18, fontWeight: 700, marginBottom: 12 }}>{editorMode === 'live' ? 'Live Mode' : 'Review Mode'}</div>
                  <div>Click anywhere to look around</div>
                  <div style={{ fontSize: 12, color: '#aaa', marginTop: 8 }}>
                    <b>WASD</b> move &nbsp; <b>Space</b> up &nbsp; <b>Shift</b> down &nbsp; <b>ESC</b> exit
                  </div>
                </div>
              </div>
            )}
          </>
        )}

        {/* Live mode — loading progress overlay */}
        {editorMode === 'live' && !modelPreloader.allReady && (
          <div style={{
            position: 'absolute',
            bottom: 16,
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 35,
            pointerEvents: 'none',
          }}>
            <div style={{
              background: 'rgba(0,0,0,0.85)',
              color: '#fff',
              padding: '10px 20px',
              borderRadius: 10,
              display: 'flex',
              alignItems: 'center',
              gap: 12,
              fontSize: 13,
              backdropFilter: 'blur(8px)',
            }}>
              {/* Spinner */}
              <div style={{
                width: 18,
                height: 18,
                border: '2px solid rgba(255,255,255,0.2)',
                borderTopColor: '#10b981',
                borderRadius: '50%',
                animation: 'live-spin 0.8s linear infinite',
              }} />
              Loading 3D models... {Math.round(modelPreloader.readyFraction * 100)}%
              {/* Progress bar */}
              <div style={{
                width: 80,
                height: 4,
                background: 'rgba(255,255,255,0.15)',
                borderRadius: 2,
                overflow: 'hidden',
              }}>
                <div style={{
                  height: '100%',
                  width: `${modelPreloader.readyFraction * 100}%`,
                  background: '#10b981',
                  borderRadius: 2,
                  transition: 'width 0.3s ease',
                }} />
              </div>
            </div>
          </div>
        )}

        {/* Live mode — status badge when all loaded */}
        {editorMode === 'live' && modelPreloader.allReady && (
          <div style={{
            position: 'absolute',
            bottom: 16,
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 35,
            pointerEvents: 'none',
          }}>
            <div style={{
              background: 'rgba(5,150,105,0.9)',
              color: '#fff',
              padding: '6px 16px',
              borderRadius: 20,
              fontSize: 12,
              fontWeight: 600,
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              backdropFilter: 'blur(8px)',
            }}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M21 16V8a2 2 0 00-1-1.73l-7-4a2 2 0 00-2 0l-7 4A2 2 0 002 8v8a2 2 0 001 1.73l7 4a2 2 0 002 0l7-4A2 2 0 0022 16z" />
              </svg>
              Live Mode — {modelPreloader.models.size} model{modelPreloader.models.size !== 1 ? 's' : ''} loaded
              {modelPreloader.unavailable.size > 0 && (
                <span style={{ opacity: 0.7 }}>
                  ({modelPreloader.unavailable.size} unavailable)
                </span>
              )}
            </div>
          </div>
        )}

        <style>{`@keyframes live-spin { to { transform: rotate(360deg) } }`}</style>

      </div>
    );
  }),
);
