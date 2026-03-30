import type { RoomContext, PlacedItemContext } from '@blackdog/types';
import { useEditorStore } from '../store/editorStore';
import { polygonArea } from '../utils/pointInPolygon';
import { detectCollisions, type ObjectBox } from '../collision/collisionSystem';

/**
 * Assemble the current room context for AI requests.
 *
 * This is layer-conscious and coordinate-conscious:
 * - Includes exact wall segment positions (start/end coordinates)
 * - Includes room boundary polygon vertices
 * - Includes collision detection results
 * - Includes object rotations for accurate spatial reasoning
 */
export function assembleRoomContext(): RoomContext | null {
  const state = useEditorStore.getState();
  const { scene, activeRoomId, budget } = state;

  const room = activeRoomId
    ? scene.rooms.find((r) => r.id === activeRoomId)
    : scene.rooms[0];

  if (!room) return null;

  // Compute room dimensions from bounding polygon
  const { width, depth } = computeBoundingDimensions(room.boundaryPolygon);
  const area = polygonArea(room.boundaryPolygon);

  // Extract wall segments for this room from the scene
  const sceneState = scene as any;
  const allWalls = (sceneState.wallSegments ?? []) as any[];
  const roomWalls = allWalls.filter((w: any) =>
    room.wallSegments.includes(w.id),
  );

  // Build wall info with exact positions and lengths
  const walls = roomWalls.map((w: any) => {
    const dx = (w.end?.x ?? 0) - (w.start?.x ?? 0);
    const dz = (w.end?.z ?? 0) - (w.start?.z ?? 0);
    const length = Math.sqrt(dx * dx + dz * dz);
    return {
      id: w.id as string,
      start: { x: w.start?.x ?? 0, z: w.start?.z ?? 0 },
      end: { x: w.end?.x ?? 0, z: w.end?.z ?? 0 },
      length,
      thickness: (w.thickness ?? 0.15) as number,
      height: (w.height ?? room.ceilingHeight) as number,
    };
  });

  // Gather placed items in this room with full spatial info
  const placedItems: PlacedItemContext[] = scene.objects
    .filter((obj) => obj.roomId === room.id && obj.productVariantId)
    .map((obj) => ({
      objectId: obj.id,
      productName: obj.productVariantId ?? 'Unknown',
      productVariantId: obj.productVariantId ?? '',
      price: 0,
      dimensions: { width: 0, height: 0, depth: 0 },
      position: obj.position,
      rotation: (obj.rotation?.y ?? 0) * (180 / Math.PI), // Convert radians to degrees
      category: 'Furniture',
    }));

  const totalSpent = placedItems.reduce((sum, item) => sum + item.price, 0);

  // Gather room doorways with positions
  const doorways = scene.doorways
    .filter((d) => d.roomA === room.id || d.roomB === room.id)
    .map((d) => ({
      id: d.id,
      width: d.width,
      height: d.height,
      position: d.position,
    }));

  // Gather room windows
  const windows = scene.windows
    .filter((w) => room.wallSegments.includes(w.wallId))
    .map((w) => ({
      id: w.id,
      width: w.width,
      height: w.height,
      facing: 0,
    }));

  // Run collision detection on current state
  const objectBoxes: ObjectBox[] = scene.objects
    .filter((obj) => obj.roomId === room.id)
    .map((obj) => ({
      id: obj.id,
      position: [obj.position.x, obj.position.y, obj.position.z] as [number, number, number],
      dimensions: { width: obj.scale?.x ?? 1, height: obj.scale?.y ?? 1, depth: obj.scale?.z ?? 1 },
      rotation: obj.rotation ? [obj.rotation.x, obj.rotation.y, obj.rotation.z] as [number, number, number] : undefined,
    }));

  const collisionResult = detectCollisions(
    objectBoxes,
    roomWalls.map((w: any) => ({
      id: w.id as string,
      start: w.start ?? { x: 0, z: 0 },
      end: w.end ?? { x: 0, z: 0 },
      thickness: w.thickness ?? 0.15,
      height: w.height ?? room.ceilingHeight,
    })),
    [{ id: room.id, name: room.name, boundaryPolygon: room.boundaryPolygon }],
  );

  // Build collision descriptions for the AI
  const collisions: string[] = [];
  for (const [objectId, descriptions] of collisionResult.collisionsByObject) {
    const item = placedItems.find((i) => i.objectId === objectId);
    const name = item?.productName ?? objectId;
    collisions.push(`${name}: ${descriptions.join(', ')}`);
  }

  return {
    roomId: room.id,
    roomName: room.name,
    roomType: room.roomType,
    dimensions: {
      width,
      depth,
      ceilingHeight: room.ceilingHeight,
    },
    area,
    placedItems,
    budget: budget,
    remainingBudget: budget !== null ? budget - totalSpent : null,
    totalSpent,
    floorMaterial: room.floorMaterial,
    wallColors: room.wallMaterials,
    doorways,
    windows,
    walls,
    boundary: room.boundaryPolygon,
    collisions,
  };
}

/**
 * Compute bounding box dimensions from a polygon.
 */
function computeBoundingDimensions(
  polygon: { x: number; z: number }[],
): { width: number; depth: number } {
  if (polygon.length === 0) return { width: 0, depth: 0 };

  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;

  for (const p of polygon) {
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.z < minZ) minZ = p.z;
    if (p.z > maxZ) maxZ = p.z;
  }

  return {
    width: maxX - minX,
    depth: maxZ - minZ,
  };
}
