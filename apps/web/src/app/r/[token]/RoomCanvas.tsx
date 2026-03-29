"use client";

import { useRef, useState } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { OrbitControls, Html, Grid, Edges } from "@react-three/drei";
import type { Mesh } from "three";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface SharedItem {
  id: string;
  name: string;
  price: number;
  colorHex: string | null;
  dimWidth: number | null;
  dimHeight: number | null;
  dimDepth: number | null;
  position: { x: number; y: number; z: number };
  rotation: { x: number; y: number; z: number };
  scale: { x: number; y: number; z: number };
}

interface RoomCanvasProps {
  items: SharedItem[];
  hoveredId: string | null;
  onHover: (id: string | null) => void;
}

// ---------------------------------------------------------------------------
// Furniture box component
// ---------------------------------------------------------------------------

function FurnitureBox({
  item,
  isHovered,
  onHover,
}: {
  item: SharedItem;
  isHovered: boolean;
  onHover: (id: string | null) => void;
}) {
  const meshRef = useRef<Mesh>(null);
  const [localHover, setLocalHover] = useState(false);
  const showLabel = isHovered || localHover;

  // Use product dimensions if available, otherwise use scale
  const width = item.dimWidth ? item.dimWidth / 39.37 : item.scale.x; // inches to meters
  const height = item.dimHeight ? item.dimHeight / 39.37 : item.scale.y;
  const depth = item.dimDepth ? item.dimDepth / 39.37 : item.scale.z;

  // Subtle hover animation: slight vertical bob
  useFrame(() => {
    if (!meshRef.current) return;
    if (showLabel) {
      meshRef.current.position.y =
        item.position.y + height / 2 + Math.sin(Date.now() * 0.003) * 0.02;
    } else {
      meshRef.current.position.y = item.position.y + height / 2;
    }
  });

  const color = item.colorHex ?? "#6366f1";

  return (
    <mesh
      ref={meshRef}
      position={[item.position.x, item.position.y + height / 2, item.position.z]}
      rotation={[item.rotation.x, item.rotation.y, item.rotation.z]}
      onPointerEnter={(e) => {
        e.stopPropagation();
        setLocalHover(true);
        onHover(item.id);
        document.body.style.cursor = "pointer";
      }}
      onPointerLeave={(e) => {
        e.stopPropagation();
        setLocalHover(false);
        onHover(null);
        document.body.style.cursor = "auto";
      }}
    >
      <boxGeometry args={[width, height, depth]} />
      <meshStandardMaterial
        color={showLabel ? "#818cf8" : color}
        transparent
        opacity={showLabel ? 0.95 : 0.8}
        roughness={0.6}
        metalness={0.1}
      />

      {/* Wireframe overlay for definition */}
      <Edges color="#ffffff" threshold={15} opacity={0.25} transparent />

      {/* Hover label */}
      {showLabel && (
        <Html
          position={[0, height / 2 + 0.15, 0]}
          center
          distanceFactor={5}
          style={{ pointerEvents: "none" }}
        >
          <div className="whitespace-nowrap rounded-lg bg-gray-900/90 px-3 py-1.5 text-center shadow-xl backdrop-blur">
            <p className="text-xs font-semibold text-white">{item.name}</p>
            <p className="text-[10px] text-indigo-300">
              {new Intl.NumberFormat("en-US", {
                style: "currency",
                currency: "USD",
              }).format(item.price)}
            </p>
          </div>
        </Html>
      )}
    </mesh>
  );
}

// ---------------------------------------------------------------------------
// Floor plane
// ---------------------------------------------------------------------------

function Floor() {
  return (
    <>
      {/* Visible grid */}
      <Grid
        args={[20, 20]}
        position={[0, 0, 0]}
        cellSize={0.5}
        cellThickness={0.5}
        cellColor="#374151"
        sectionSize={2}
        sectionThickness={1}
        sectionColor="#4b5563"
        fadeDistance={25}
        fadeStrength={1}
        infiniteGrid
      />
      {/* Shadow receiver */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.001, 0]} receiveShadow>
        <planeGeometry args={[50, 50]} />
        <shadowMaterial transparent opacity={0.15} />
      </mesh>
    </>
  );
}

// ---------------------------------------------------------------------------
// Main canvas component (default export for dynamic import)
// ---------------------------------------------------------------------------

export default function RoomCanvas({ items, hoveredId, onHover }: RoomCanvasProps) {
  return (
    <Canvas
      shadows
      camera={{ position: [6, 5, 6], fov: 50, near: 0.1, far: 100 }}
      style={{ width: "100%", height: "100%" }}
    >
      {/* Lighting */}
      <ambientLight intensity={0.5} />
      <directionalLight
        position={[8, 12, 5]}
        intensity={1}
        castShadow
        shadow-mapSize-width={2048}
        shadow-mapSize-height={2048}
        shadow-camera-far={30}
        shadow-camera-left={-10}
        shadow-camera-right={10}
        shadow-camera-top={10}
        shadow-camera-bottom={-10}
      />
      <hemisphereLight
        args={["#b1e1ff", "#b97a20", 0.3]}
      />

      {/* Floor */}
      <Floor />

      {/* Furniture items */}
      {items.map((item) => (
        <FurnitureBox
          key={item.id}
          item={item}
          isHovered={hoveredId === item.id}
          onHover={onHover}
        />
      ))}

      {/* Orbit controls — read-only, no pan beyond bounds */}
      <OrbitControls
        enableDamping
        dampingFactor={0.1}
        maxPolarAngle={Math.PI / 2 - 0.05}
        minDistance={2}
        maxDistance={20}
        target={[0, 0, 0]}
      />
    </Canvas>
  );
}
