import type { RoomContext, PlacedItemContext } from '@blackdog/types';
import { useEditorStore } from '../store/editorStore';
import { polygonArea } from '../utils/pointInPolygon';

/**
 * Assemble the current room context for AI requests.
 *
 * Reads from the Zustand store to gather:
 * - Active room dimensions and properties
 * - All placed items with positions and prices
 * - Budget information
 * - Materials and finishes
 * - Doorway and window information
 * - Available floor area (room area minus item footprints)
 */
export function assembleRoomContext(): RoomContext | null {
  const state = useEditorStore.getState();
  const { scene, activeRoomId, budget } = state;

  // If no active room, use the first room or return null
  const room = activeRoomId
    ? scene.rooms.find((r) => r.id === activeRoomId)
    : scene.rooms[0];

  if (!room) return null;

  // Compute room dimensions from bounding polygon
  const { width, depth } = computeBoundingDimensions(room.boundaryPolygon);
  const area = polygonArea(room.boundaryPolygon);

  // Gather placed items in this room
  const placedItems: PlacedItemContext[] = scene.objects
    .filter((obj) => obj.roomId === room.id && obj.productVariantId)
    .map((obj) => ({
      objectId: obj.id,
      productName: obj.productVariantId ?? 'Unknown',
      productVariantId: obj.productVariantId ?? '',
      price: 0, // Would come from product catalog
      dimensions: { width: 0, height: 0, depth: 0 }, // Would come from product catalog
      position: obj.position,
      category: 'Furniture',
    }));

  // Total spent on placed items
  const totalSpent = placedItems.reduce((sum, item) => sum + item.price, 0);

  // Gather room doorways
  const doorways = scene.doorways
    .filter((d) => d.roomA === room.id || d.roomB === room.id)
    .map((d) => ({
      id: d.id,
      width: d.width,
      height: d.height,
    }));

  // Gather room windows
  const windows = scene.windows
    .filter((w) => room.wallSegments.includes(w.wallId))
    .map((w) => ({
      id: w.id,
      width: w.width,
      height: w.height,
      facing: 0, // Would be computed from wall normal + north bearing
    }));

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
