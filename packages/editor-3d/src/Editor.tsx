import React, { Suspense, useEffect, useRef, useState, useCallback, useMemo, useImperativeHandle, forwardRef } from 'react';
import * as THREE from 'three';
import { Canvas } from '@react-three/fiber';
import { OrbitControls, Grid, Edges, useGLTF, Html } from '@react-three/drei';
import type { SceneState } from '@blackdog/types';
import { useEditorStore } from './store/editorStore';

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
  dimensions: { width: number; height: number; depth: number };
  color: string;
  modelUrl?: string | null;
  price: number;
}

export interface EditorHandle {
  placeProduct: (obj: PlacedObject) => void;
}

export interface EditorProps {
  projectId: string;
  sceneState?: SceneState;
  onSave?: (state: SceneState) => void;
  budget?: number;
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
function PlacedItem({ obj, selected, onSelect, meshRefCallback }: {
  obj: PlacedObject;
  selected: boolean;
  onSelect: (id: string | null) => void;
  meshRefCallback?: (id: string, node: THREE.Group | null) => void;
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

  const fallback = (
    <FallbackBox
      dimensions={obj.dimensions}
      color={obj.color}
      onClick={handleClick}
      selected={selected}
    />
  );

  return (
    <group ref={setRef} position={[obj.position[0], obj.position[1], obj.position[2]]}>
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

// ─── Measurement Components ──────────────────────────────────────────────────

// Renders a single measurement: dashed line + endpoint spheres + distance label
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
      {/* Start endpoint */}
      <mesh position={start}>
        <sphereGeometry args={[0.06, 16, 16]} />
        <meshBasicMaterial color="#ff4444" />
      </mesh>
      {/* End endpoint */}
      <mesh position={end}>
        <sphereGeometry args={[0.06, 16, 16]} />
        <meshBasicMaterial color="#ff4444" />
      </mesh>
      {/* Distance label — click to delete */}
      <Html position={midpoint} center>
        <div
          onClick={(e) => {
            e.stopPropagation();
            onDelete(id);
          }}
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

// Renders a preview sphere at the pending start point
function MeasurePendingPoint({ point }: { point: [number, number, number] }) {
  return (
    <mesh position={point}>
      <sphereGeometry args={[0.08, 16, 16]} />
      <meshBasicMaterial color="#ff0000" />
    </mesh>
  );
}

// Invisible overlay that captures clicks for measurement mode
function MeasureClickPlane({ onMeasureClick }: {
  onMeasureClick: (point: [number, number, number]) => void;
}) {
  const handleClick = useCallback((e: any) => {
    e.stopPropagation();
    const point = e.point;
    onMeasureClick([point.x, point.y, point.z]);
  }, [onMeasureClick]);

  return (
    <mesh
      rotation={[-Math.PI / 2, 0, 0]}
      position={[0, 0.001, 0]}
      onClick={handleClick}
    >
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
    const first = pts[0]!;
    s.moveTo(first.x, first.z);
    for (let i = 1; i < pts.length; i++) {
      const pt = pts[i]!;
      s.lineTo(pt.x, pt.z);
    }
    s.closePath();
    return s;
  }, [room.boundaryPolygon]);

  const centroid = useMemo(() => {
    if (!room.boundaryPolygon || room.boundaryPolygon.length === 0) return { x: 0, z: 0 };
    const cx = room.boundaryPolygon.reduce((sum, p) => sum + p.x, 0) / room.boundaryPolygon.length;
    const cz = room.boundaryPolygon.reduce((sum, p) => sum + p.z, 0) / room.boundaryPolygon.length;
    return { x: cx, z: cz };
  }, [room.boundaryPolygon]);

  if (!shape) return null;

  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.001, 0]} receiveShadow>
        <extrudeGeometry args={[shape, { depth: 0.02, bevelEnabled: false }]} />
        <meshStandardMaterial color="#f5e6d3" side={THREE.DoubleSide} />
      </mesh>
      <Html position={[centroid.x, 0.05, centroid.z]} center>
        <div style={{
          background: 'rgba(0,0,0,0.6)',
          color: 'white',
          padding: '2px 8px',
          borderRadius: '4px',
          fontSize: '11px',
          whiteSpace: 'nowrap',
          pointerEvents: 'none',
        }}>
          {room.name}
        </div>
      </Html>
    </group>
  );
}

function FloorplanWall({ wall }: { wall: FloorplanWallData }) {
  const wallGeom = useMemo(() => {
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

  if (wallGeom.length < 0.01) return null;

  return (
    <mesh position={wallGeom.position} rotation={wallGeom.rotation} castShadow receiveShadow>
      <boxGeometry args={[wallGeom.length, wall.height, wall.thickness]} />
      <meshStandardMaterial color="#e8e8e8" />
    </mesh>
  );
}

function useFloorplanData(sceneState?: SceneState) {
  return useMemo(() => {
    if (!sceneState) return { rooms: [] as FloorplanRoomData[], walls: [] as FloorplanWallData[], hasFloorplan: false };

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

// ─── Scene Content ───────────────────────────────────────────────────────────

function SceneContent({ placedObjects, selectedId, onSelect, measureMode, pendingStart, measurements, onMeasureClick, onDeleteMeasurement, sceneState }: {
  placedObjects: PlacedObject[];
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  measureMode: boolean;
  pendingStart: [number, number, number] | null;
  measurements: Measurement[];
  onMeasureClick: (point: [number, number, number]) => void;
  onDeleteMeasurement: (id: string) => void;
  sceneState?: SceneState;
}) {
  const handleBackgroundClick = useCallback(() => {
    onSelect(null);
  }, [onSelect]);

  const { rooms, walls, hasFloorplan } = useFloorplanData(sceneState);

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

      {hasFloorplan ? (
        <>
          {rooms.map((room) => (
            <FloorplanRoom key={room.id} room={room} />
          ))}
          {walls.map((wall) => (
            <FloorplanWall key={wall.id} wall={wall} />
          ))}
          <mesh
            rotation={[-Math.PI / 2, 0, 0]}
            position={[0, -0.01, 0]}
            receiveShadow
            onClick={handleBackgroundClick}
          >
            <planeGeometry args={[100, 100]} />
            <meshStandardMaterial color="#f5f5f0" transparent opacity={0} />
          </mesh>
        </>
      ) : (
        <mesh
          rotation={[-Math.PI / 2, 0, 0]}
          receiveShadow
          onClick={handleBackgroundClick}
        >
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
        />
      ))}
      {measureMode && (
        <MeasureClickPlane onMeasureClick={onMeasureClick} />
      )}
      {pendingStart && <MeasurePendingPoint point={pendingStart} />}
      {measurements.map((m) => (
        <MeasurementDisplay key={m.id} measurement={m} onDelete={onDeleteMeasurement} />
      ))}
    </>
  );
}

// ─── Budget helpers ──────────────────────────────────────────────────────────

function formatCurrency(amount: number): string {
  return `$${amount.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`;
}

function budgetBarColor(percentage: number): string {
  if (percentage >= 90) return '#ef4444'; // red
  if (percentage >= 70) return '#eab308'; // yellow
  return '#22c55e'; // green
}

// ─── Budget Bar Component ────────────────────────────────────────────────────

function BudgetBarOverlay({ placedObjects, budget, onRemove }: {
  placedObjects: PlacedObject[];
  budget?: number;
  onRemove: (id: string) => void;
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
    <div
      style={{
        position: 'absolute',
        bottom: 0,
        left: 0,
        right: 0,
        zIndex: 40,
        pointerEvents: 'auto',
      }}
    >
      {/* Cost Breakdown Panel */}
      {expanded && (
        <div
          style={{
            background: 'rgba(255, 255, 255, 0.97)',
            borderTop: '1px solid #e5e7eb',
            maxHeight: 280,
            overflowY: 'auto',
            backdropFilter: 'blur(8px)',
          }}
        >
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              padding: '8px 16px',
              borderBottom: '1px solid #f0f0f0',
            }}
          >
            <span style={{ fontSize: 13, fontWeight: 600, color: '#333' }}>
              Cost Breakdown
            </span>
            <button
              onClick={() => setExpanded(false)}
              style={{
                background: 'none',
                border: 'none',
                cursor: 'pointer',
                fontSize: 16,
                color: '#999',
                padding: '2px 6px',
                lineHeight: 1,
              }}
            >
              {'\u2715'}
            </button>
          </div>

          {sortedItems.length === 0 ? (
            <div style={{ padding: 16, textAlign: 'center', color: '#999', fontSize: 13 }}>
              No items placed yet
            </div>
          ) : (
            <>
              {sortedItems.map((item) => (
                <div
                  key={item.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    padding: '8px 16px',
                    borderBottom: '1px solid #f0f0f0',
                    fontSize: 13,
                    gap: 8,
                  }}
                >
                  <span
                    style={{
                      flex: 1,
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                      color: '#333',
                    }}
                  >
                    {item.name}
                  </span>
                  <span style={{ fontWeight: 600, color: '#333', minWidth: 60, textAlign: 'right' }}>
                    {formatCurrency(item.price ?? 0)}
                  </span>
                  <button
                    onClick={() => onRemove(item.id)}
                    style={{
                      background: 'none',
                      border: '1px solid #e5e7eb',
                      borderRadius: 4,
                      cursor: 'pointer',
                      fontSize: 11,
                      color: '#dc2626',
                      padding: '2px 8px',
                      lineHeight: 1.4,
                    }}
                    title={`Remove ${item.name}`}
                  >
                    Remove
                  </button>
                </div>
              ))}
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  padding: '10px 16px',
                  fontWeight: 700,
                  fontSize: 13,
                  color: '#333',
                  borderTop: '2px solid #e5e7eb',
                }}
              >
                <span>Total</span>
                <span>{formatCurrency(total)}</span>
              </div>
            </>
          )}
        </div>
      )}

      {/* Budget Bar */}
      <div
        style={{
          background: 'rgba(255, 255, 255, 0.95)',
          borderTop: '1px solid #e5e7eb',
          backdropFilter: 'blur(8px)',
          cursor: 'pointer',
          userSelect: 'none',
        }}
        onClick={() => setExpanded((prev) => !prev)}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            padding: '8px 16px',
            gap: 12,
          }}
        >
          <span style={{ fontSize: 13, fontWeight: 600, color: '#333', flexShrink: 0 }}>
            Total: {formatCurrency(total)}
            {budget != null && (
              <span style={{ color: '#666', fontWeight: 400 }}>
                {' / '}{formatCurrency(budget)}
              </span>
            )}
          </span>

          {budget != null && budget > 0 && (
            <div
              style={{
                flex: 1,
                maxWidth: 300,
                height: 8,
                background: '#e5e7eb',
                borderRadius: 4,
                overflow: 'hidden',
              }}
            >
              <div
                style={{
                  height: '100%',
                  width: `${Math.min(percentage, 100)}%`,
                  background: barColor,
                  borderRadius: 4,
                  transition: 'width 0.3s ease, background 0.3s ease',
                }}
              />
            </div>
          )}

          {budget != null && (
            <span
              style={{
                fontSize: 12,
                fontWeight: 500,
                color: total > budget ? '#dc2626' : '#16a34a',
                flexShrink: 0,
              }}
            >
              {total > budget
                ? `Over by ${formatCurrency(total - budget)}`
                : `${formatCurrency(budget - total)} remaining`}
            </span>
          )}

          <span
            style={{
              fontSize: 14,
              color: '#666',
              transform: expanded ? 'rotate(180deg)' : 'rotate(0deg)',
              transition: 'transform 0.2s',
              flexShrink: 0,
            }}
          >
            {'\u25B2'}
          </span>
        </div>
      </div>
    </div>
  );
}

// ─── Editor ──────────────────────────────────────────────────────────────────

export const Editor = React.memo(
  forwardRef<EditorHandle, EditorProps>(function Editor(
    { projectId, sceneState, onSave, budget },
    ref,
  ) {
    const initializedRef = useRef(false);
    const [placedObjects, setPlacedObjects] = useState<PlacedObject[]>([]);
    const [selectedId, setSelectedId] = useState<string | null>(null);
    const [measurements, setMeasurements] = useState<Measurement[]>([]);
    const [measureMode, setMeasureMode] = useState(false);
    const [pendingStart, setPendingStart] = useState<[number, number, number] | null>(null);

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

    // ─── Measurement handlers ──────────────────────────────────────────

    const handleMeasureClick = useCallback((point: [number, number, number]) => {
      if (!pendingStart) {
        // First click: set start point
        setPendingStart(point);
      } else {
        // Second click: compute distance and add measurement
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
        if (prev) setPendingStart(null); // clear pending when exiting
        return !prev;
      });
    }, []);

    const handleRemoveObject = useCallback((id: string) => {
      setPlacedObjects((prev) => prev.filter((o) => o.id !== id));
      setSelectedId((prev) => (prev === id ? null : prev));
    }, []);

    // Delete key removes selected object
    useEffect(() => {
      const handleKeyDown = (e: KeyboardEvent) => {
        if ((e.key === 'Delete' || e.key === 'Backspace') && selectedId) {
          handleRemoveObject(selectedId);
        }
      };
      window.addEventListener('keydown', handleKeyDown);
      return () => window.removeEventListener('keydown', handleKeyDown);
    }, [selectedId, handleRemoveObject]);

    return (
      <div style={{ position: 'relative', width: '100%', height: '100%', minHeight: '400px' }}>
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
            measureMode={measureMode}
            pendingStart={pendingStart}
            measurements={measurements}
            onMeasureClick={handleMeasureClick}
            onDeleteMeasurement={handleDeleteMeasurement}
            sceneState={sceneState}
          />
        </Canvas>
        {/* ─── Measurement Toolbar Overlay ─────────────────────────────── */}
        <div style={{
          position: 'absolute',
          top: 12,
          left: 12,
          display: 'flex',
          gap: '6px',
          zIndex: 10,
        }}>
          <button
            onClick={toggleMeasureMode}
            title={measureMode ? 'Exit measure mode' : 'Measure distance'}
            style={{
              width: 36,
              height: 36,
              border: measureMode ? '2px solid #ff4444' : '1px solid rgba(255,255,255,0.3)',
              borderRadius: 6,
              background: measureMode ? 'rgba(200, 30, 30, 0.85)' : 'rgba(0,0,0,0.6)',
              color: 'white',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: 18,
              padding: 0,
            }}
          >
            {/* Ruler icon */}
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M21.3 15.3a2.4 2.4 0 0 1 0 3.4l-2.6 2.6a2.4 2.4 0 0 1-3.4 0L2.7 8.7a2.41 2.41 0 0 1 0-3.4l2.6-2.6a2.41 2.41 0 0 1 3.4 0Z" />
              <path d="m14.5 12.5 2-2" />
              <path d="m11.5 9.5 2-2" />
              <path d="m8.5 6.5 2-2" />
              <path d="m17.5 15.5 2-2" />
            </svg>
          </button>
          {measurements.length > 0 && (
            <button
              onClick={handleClearMeasurements}
              title="Clear all measurements"
              style={{
                height: 36,
                border: '1px solid rgba(255,255,255,0.3)',
                borderRadius: 6,
                background: 'rgba(0,0,0,0.6)',
                color: 'white',
                cursor: 'pointer',
                padding: '0 10px',
                fontSize: 12,
                whiteSpace: 'nowrap',
              }}
            >
              Clear All
            </button>
          )}
          {measureMode && (
            <div style={{
              height: 36,
              display: 'flex',
              alignItems: 'center',
              padding: '0 10px',
              background: 'rgba(200, 30, 30, 0.75)',
              borderRadius: 6,
              color: 'white',
              fontSize: 12,
              whiteSpace: 'nowrap',
            }}>
              {pendingStart ? 'Click end point' : 'Click start point'}
            </div>
          )}
        </div>
        <BudgetBarOverlay
          placedObjects={placedObjects}
          budget={budget}
          onRemove={handleRemoveObject}
        />
      </div>
    );
  }),
);
