import type { BoxDimensions, DoorwayOnPath, FitCheckResult } from "@blackdog/types";

/**
 * Check if a box can fit through a doorway by trying all 3 orientations.
 * We consider the box can be tilted/rotated so each pair of dimensions
 * is tried against the doorway width x height.
 */
export function canFitThroughDoorway(
  box: BoxDimensions,
  doorway: { width: number; height: number },
): { fits: boolean; triedOrientations: { dims: [number, number]; fits: boolean }[] } {
  const { width: w, height: h, depth: d } = box;

  // Try all 3 orientations: which face goes through the doorway
  // For each orientation, the two smaller cross-section dims must fit
  const orientations: [number, number][] = [
    [w, h], // depth-first: width x height cross-section
    [w, d], // height-first: width x depth cross-section
    [h, d], // width-first: height x depth cross-section
  ];

  const triedOrientations: { dims: [number, number]; fits: boolean }[] = [];
  let fits = false;

  for (const [dim1, dim2] of orientations) {
    // The cross-section dim1 x dim2 must fit through doorway width x height
    // Try both placements of the cross-section
    const fitsNormal = dim1 <= doorway.width && dim2 <= doorway.height;
    const fitsRotated = dim2 <= doorway.width && dim1 <= doorway.height;
    const orientationFits = fitsNormal || fitsRotated;

    triedOrientations.push({ dims: [dim1, dim2], fits: orientationFits });

    if (orientationFits) {
      fits = true;
    }
  }

  return { fits, triedOrientations };
}

/**
 * Find the path of doorways from the building entry to the target room
 * using BFS through the room connectivity graph.
 */
export function findDoorwayPath(
  entryRoomId: string,
  targetRoomId: string,
  doorways: Array<{
    id: string;
    name?: string;
    roomA: string;
    roomB: string;
    width: number;
    height: number;
  }>,
): DoorwayOnPath[] {
  if (entryRoomId === targetRoomId) return [];

  // Build adjacency list
  const adjacency = new Map<string, Array<{ roomId: string; doorway: typeof doorways[number] }>>();

  for (const d of doorways) {
    if (!adjacency.has(d.roomA)) adjacency.set(d.roomA, []);
    if (!adjacency.has(d.roomB)) adjacency.set(d.roomB, []);
    adjacency.get(d.roomA)!.push({ roomId: d.roomB, doorway: d });
    adjacency.get(d.roomB)!.push({ roomId: d.roomA, doorway: d });
  }

  // BFS
  const visited = new Set<string>();
  const queue: Array<{ roomId: string; path: DoorwayOnPath[] }> = [
    { roomId: entryRoomId, path: [] },
  ];
  visited.add(entryRoomId);

  while (queue.length > 0) {
    const current = queue.shift()!;

    const neighbors = adjacency.get(current.roomId) ?? [];
    for (const neighbor of neighbors) {
      if (visited.has(neighbor.roomId)) continue;
      visited.add(neighbor.roomId);

      const doorwayOnPath: DoorwayOnPath = {
        doorwayId: neighbor.doorway.id,
        doorwayName: neighbor.doorway.name ?? neighbor.doorway.id,
        width: neighbor.doorway.width,
        height: neighbor.doorway.height,
      };

      const newPath = [...current.path, doorwayOnPath];

      if (neighbor.roomId === targetRoomId) {
        return newPath;
      }

      queue.push({ roomId: neighbor.roomId, path: newPath });
    }
  }

  // No path found
  return [];
}

/**
 * Run a full fit check for an item against all doorways on the path
 * from the building entry to the target room.
 *
 * Also checks building-level constraints (elevator, front door) if provided.
 */
export function runFitCheck(
  item: {
    id: string;
    name: string;
    dimensions: BoxDimensions;
  },
  path: DoorwayOnPath[],
  buildingConstraints?: {
    frontDoor?: { width: number; height: number };
    elevator?: { width: number; depth: number; height: number };
  },
): FitCheckResult {
  const allDoorways: DoorwayOnPath[] = [];

  // Add building-level constraints as doorways on the path
  if (buildingConstraints?.frontDoor) {
    allDoorways.push({
      doorwayId: "front-door",
      doorwayName: "Front Door",
      width: buildingConstraints.frontDoor.width,
      height: buildingConstraints.frontDoor.height,
    });
  }

  if (buildingConstraints?.elevator) {
    // Elevator: the item must fit through the elevator door (width x height)
    // and within the elevator cabin (width x depth x height)
    allDoorways.push({
      doorwayId: "elevator",
      doorwayName: "Elevator",
      width: Math.min(
        buildingConstraints.elevator.width,
        buildingConstraints.elevator.depth,
      ),
      height: buildingConstraints.elevator.height,
    });
  }

  // Add room doorways
  allDoorways.push(...path);

  const allTriedOrientations: { dims: [number, number]; fits: boolean }[] = [];
  let bottleneckDoorway: DoorwayOnPath | undefined;
  let overallFits = true;

  for (const doorway of allDoorways) {
    const result = canFitThroughDoorway(item.dimensions, doorway);
    allTriedOrientations.push(...result.triedOrientations);

    if (!result.fits) {
      overallFits = false;
      if (!bottleneckDoorway) {
        bottleneckDoorway = doorway;
      }
    }
  }

  return {
    itemId: item.id,
    itemName: item.name,
    boxDimensions: item.dimensions,
    fits: overallFits,
    bottleneckDoorway,
    triedOrientations: allTriedOrientations,
    path: allDoorways,
  };
}
