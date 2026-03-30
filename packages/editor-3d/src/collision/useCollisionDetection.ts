import { useMemo } from 'react';
import { detectCollisions, type CollisionResult, type ObjectBox } from './collisionSystem';

interface RoomData {
  id: string;
  name: string;
  boundaryPolygon: { x: number; z: number }[];
}

interface WallData {
  id: string;
  start: { x: number; z: number };
  end: { x: number; z: number };
  thickness: number;
  height: number;
}

interface PlacedObject {
  id: string;
  position: [number, number, number];
  dimensions: { width: number; height: number; depth: number };
  rotation?: [number, number, number];
}

/**
 * React hook that runs collision detection whenever objects, walls, or rooms change.
 * Returns the full CollisionResult with all collision types.
 */
export function useCollisionDetection(
  placedObjects: PlacedObject[],
  sceneState?: any,
): CollisionResult {
  const rooms: RoomData[] = useMemo(() => {
    if (!sceneState?.rooms) return [];
    return (sceneState.rooms as any[])
      .filter((r: any) => r.boundaryPolygon?.length >= 3)
      .map((r: any, i: number) => ({
        id: r.id ?? `room-${i}`,
        name: r.name ?? 'Room',
        boundaryPolygon: r.boundaryPolygon,
      }));
  }, [sceneState]);

  const walls: WallData[] = useMemo(() => {
    if (!sceneState?.wallSegments) return [];
    return (sceneState.wallSegments as any[])
      .filter((w: any) => w.start && w.end)
      .map((w: any, i: number) => ({
        id: w.id ?? `wall-${i}`,
        start: w.start,
        end: w.end,
        thickness: w.thickness ?? 0.15,
        height: w.height ?? 2.8,
      }));
  }, [sceneState]);

  const objectBoxes: ObjectBox[] = useMemo(
    () =>
      placedObjects.map((obj) => ({
        id: obj.id,
        position: obj.position,
        dimensions: obj.dimensions,
        rotation: obj.rotation,
      })),
    [placedObjects],
  );

  const collisions = useMemo(
    () => detectCollisions(objectBoxes, walls, rooms),
    [objectBoxes, walls, rooms],
  );

  return collisions;
}
