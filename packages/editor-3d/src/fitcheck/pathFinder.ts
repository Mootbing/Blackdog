import type { Room, Doorway, DoorwayOnPath } from '@blackdog/types';

/**
 * Find the shortest path of doorways from the entry doorway to the target room.
 *
 * Uses BFS through the room connectivity graph (rooms connected by doorways).
 *
 * @param rooms - All rooms in the scene
 * @param doorways - All doorways connecting rooms
 * @param entryDoorwayId - The doorway ID where items enter the apartment
 * @param targetRoomId - The room ID we want to reach
 * @returns Ordered list of doorways from entry to target room, or empty if no path
 */
export function findPath(
  rooms: Room[],
  doorways: Doorway[],
  entryDoorwayId: string,
  targetRoomId: string,
): DoorwayOnPath[] {
  const entryDoorway = doorways.find((d) => d.id === entryDoorwayId);
  if (!entryDoorway) return [];

  // Build adjacency: roomId -> list of { neighborRoomId, doorway }
  const adjacency = new Map<
    string,
    { neighborRoomId: string; doorway: Doorway }[]
  >();

  for (const room of rooms) {
    adjacency.set(room.id, []);
  }

  for (const doorway of doorways) {
    const listA = adjacency.get(doorway.roomA);
    if (listA) {
      listA.push({ neighborRoomId: doorway.roomB, doorway });
    }
    const listB = adjacency.get(doorway.roomB);
    if (listB) {
      listB.push({ neighborRoomId: doorway.roomA, doorway });
    }
  }

  // The entry doorway connects two rooms. Start BFS from both sides.
  const startRooms = [entryDoorway.roomA, entryDoorway.roomB];

  // If target is one of the entry rooms, just return the entry doorway
  if (startRooms.includes(targetRoomId)) {
    return [doorwayToPathItem(entryDoorway)];
  }

  // BFS
  interface BFSNode {
    roomId: string;
    path: DoorwayOnPath[];
  }

  const visited = new Set<string>();
  const queue: BFSNode[] = [];

  for (const startRoom of startRooms) {
    visited.add(startRoom);
    queue.push({
      roomId: startRoom,
      path: [doorwayToPathItem(entryDoorway)],
    });
  }

  while (queue.length > 0) {
    const current = queue.shift()!;

    const neighbors = adjacency.get(current.roomId) ?? [];
    for (const { neighborRoomId, doorway } of neighbors) {
      if (visited.has(neighborRoomId)) continue;
      visited.add(neighborRoomId);

      const newPath = [...current.path, doorwayToPathItem(doorway)];

      if (neighborRoomId === targetRoomId) {
        return newPath;
      }

      queue.push({ roomId: neighborRoomId, path: newPath });
    }
  }

  // No path found
  return [];
}

function doorwayToPathItem(doorway: Doorway): DoorwayOnPath {
  return {
    doorwayId: doorway.id,
    doorwayName: `Doorway (${doorway.width.toFixed(1)}m x ${doorway.height.toFixed(1)}m)`,
    width: doorway.width,
    height: doorway.height,
  };
}
