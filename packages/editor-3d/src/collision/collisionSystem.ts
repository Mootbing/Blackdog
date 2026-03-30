/**
 * Collision detection system for the 3D editor.
 *
 * Detects:
 *   - Object-to-object AABB overlap (furniture intersecting furniture)
 *   - Object-to-wall intersection (furniture clipping through walls)
 *   - Object out-of-bounds (furniture outside room boundary polygon)
 *
 * All coordinates use the scene convention: XZ = floor plane, Y = up.
 */

export interface AABB {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
}

export interface CollisionPair {
  objectA: string;
  objectB: string;
  overlapVolume: number;
}

export interface WallCollision {
  objectId: string;
  wallId: string;
  penetration: number;
}

export interface OutOfBoundsCollision {
  objectId: string;
  roomId: string;
}

export interface CollisionResult {
  objectCollisions: CollisionPair[];
  wallCollisions: WallCollision[];
  outOfBounds: OutOfBoundsCollision[];
  /** Set of all object IDs that are involved in any collision */
  collidingObjectIds: Set<string>;
  /** Map from objectId -> list of collision descriptions */
  collisionsByObject: Map<string, string[]>;
}

export interface ObjectBox {
  id: string;
  position: [number, number, number];
  dimensions: { width: number; height: number; depth: number };
  rotation?: [number, number, number];
}

interface WallSegment {
  id: string;
  start: { x: number; z: number };
  end: { x: number; z: number };
  thickness: number;
  height: number;
}

interface RoomBoundary {
  id: string;
  name: string;
  boundaryPolygon: { x: number; z: number }[];
}

// ---------------------------------------------------------------------------
// AABB helpers
// ---------------------------------------------------------------------------

/** Build an AABB for an object, accounting for Y-axis rotation. */
export function objectToAABB(obj: ObjectBox): AABB {
  const [px, py, pz] = obj.position;
  const { width, height, depth } = obj.dimensions;
  const hw = width / 2;
  const hd = depth / 2;

  // If there's a Y rotation, compute the rotated XZ footprint
  const rotY = obj.rotation?.[1] ?? 0;
  if (Math.abs(rotY) > 0.001) {
    const cos = Math.abs(Math.cos(rotY));
    const sin = Math.abs(Math.sin(rotY));
    const rotatedHW = hw * cos + hd * sin;
    const rotatedHD = hw * sin + hd * cos;
    return {
      minX: px - rotatedHW,
      maxX: px + rotatedHW,
      minY: py,
      maxY: py + height,
      minZ: pz - rotatedHD,
      maxZ: pz + rotatedHD,
    };
  }

  return {
    minX: px - hw,
    maxX: px + hw,
    minY: py,
    maxY: py + height,
    minZ: pz - hd,
    maxZ: pz + hd,
  };
}

/** Check if two AABBs overlap. */
function aabbOverlap(a: AABB, b: AABB): boolean {
  return (
    a.minX < b.maxX &&
    a.maxX > b.minX &&
    a.minY < b.maxY &&
    a.maxY > b.minY &&
    a.minZ < b.maxZ &&
    a.maxZ > b.minZ
  );
}

/** Compute the volume of overlap between two AABBs. */
function overlapVolume(a: AABB, b: AABB): number {
  const ox = Math.max(0, Math.min(a.maxX, b.maxX) - Math.max(a.minX, b.minX));
  const oy = Math.max(0, Math.min(a.maxY, b.maxY) - Math.max(a.minY, b.minY));
  const oz = Math.max(0, Math.min(a.maxZ, b.maxZ) - Math.max(a.minZ, b.minZ));
  return ox * oy * oz;
}

// ---------------------------------------------------------------------------
// Wall collision
// ---------------------------------------------------------------------------

/** Build an AABB for a wall segment. */
function wallToAABB(wall: WallSegment): AABB {
  const dx = wall.end.x - wall.start.x;
  const dz = wall.end.z - wall.start.z;
  const len = Math.sqrt(dx * dx + dz * dz);
  if (len < 0.001) {
    return { minX: wall.start.x, maxX: wall.start.x, minY: 0, maxY: wall.height, minZ: wall.start.z, maxZ: wall.start.z };
  }

  // Normal perpendicular to wall direction
  const nx = -dz / len;
  const nz = dx / len;
  const ht = wall.thickness / 2;

  // The four corners of the wall footprint
  const corners = [
    { x: wall.start.x + nx * ht, z: wall.start.z + nz * ht },
    { x: wall.start.x - nx * ht, z: wall.start.z - nz * ht },
    { x: wall.end.x + nx * ht, z: wall.end.z + nz * ht },
    { x: wall.end.x - nx * ht, z: wall.end.z - nz * ht },
  ];

  return {
    minX: Math.min(...corners.map((c) => c.x)),
    maxX: Math.max(...corners.map((c) => c.x)),
    minY: 0,
    maxY: wall.height,
    minZ: Math.min(...corners.map((c) => c.z)),
    maxZ: Math.max(...corners.map((c) => c.z)),
  };
}

// ---------------------------------------------------------------------------
// Point-in-polygon (ray casting, XZ plane)
// ---------------------------------------------------------------------------

function pointInPolygon(px: number, pz: number, polygon: { x: number; z: number }[]): boolean {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const xi = polygon[i]!.x, zi = polygon[i]!.z;
    const xj = polygon[j]!.x, zj = polygon[j]!.z;
    if ((zi > pz) !== (zj > pz) && px < ((xj - xi) * (pz - zi)) / (zj - zi) + xi) {
      inside = !inside;
    }
  }
  return inside;
}

// ---------------------------------------------------------------------------
// Main detection
// ---------------------------------------------------------------------------

/**
 * Minimum overlap volume to count as an object-to-object collision.
 * Set high enough to avoid false positives from objects that merely touch.
 * 0.005 m^3 = roughly a 17cm cube of overlap.
 */
const MIN_OBJECT_OVERLAP = 0.005;

/**
 * Minimum penetration volume to count as a wall collision.
 * Items placed near/against walls (the desired behaviour) should NOT be
 * flagged, so we require significant penetration into the wall body.
 * 0.01 m^3 = roughly a 21cm cube of overlap.
 */
const MIN_WALL_PENETRATION = 0.01;

/**
 * Shrink an AABB inward by `margin` on each side.
 * Used to add tolerance so items touching or barely overlapping
 * are not flagged.
 */
function shrinkAABB(aabb: AABB, margin: number): AABB {
  return {
    minX: aabb.minX + margin,
    maxX: aabb.maxX - margin,
    minY: aabb.minY,          // don't shrink vertically
    maxY: aabb.maxY,
    minZ: aabb.minZ + margin,
    maxZ: aabb.maxZ - margin,
  };
}

/**
 * Run collision detection on a set of objects and walls.
 *
 * Only detects real collisions:
 *   1. Object-to-object: significant AABB overlap (with tolerance margin)
 *   2. Object-to-wall: significant penetration through wall body
 *
 * Out-of-bounds is intentionally NOT treated as a collision.
 * Objects are free-placed and may not correspond to room polygons.
 */
export function detectCollisions(
  objects: ObjectBox[],
  walls: WallSegment[],
  _rooms: RoomBoundary[],
): CollisionResult {
  const objectCollisions: CollisionPair[] = [];
  const wallCollisions: WallCollision[] = [];
  const outOfBounds: OutOfBoundsCollision[] = [];
  const collidingObjectIds = new Set<string>();
  const collisionsByObject = new Map<string, string[]>();

  const addCollision = (objectId: string, description: string) => {
    collidingObjectIds.add(objectId);
    const existing = collisionsByObject.get(objectId) ?? [];
    existing.push(description);
    collisionsByObject.set(objectId, existing);
  };

  // Pre-compute AABBs, then shrink by a small tolerance so items that
  // merely touch (e.g. sofa flush against the wall) are not flagged.
  const TOUCH_TOLERANCE = 0.03; // 3cm grace margin on each side
  const aabbs = objects.map((obj) => ({
    obj,
    aabb: objectToAABB(obj),
    shrunk: shrinkAABB(objectToAABB(obj), TOUCH_TOLERANCE),
  }));

  // 1. Object-to-object collisions
  //    Use the shrunk AABBs so touching items are not flagged.
  for (let i = 0; i < aabbs.length; i++) {
    for (let j = i + 1; j < aabbs.length; j++) {
      const a = aabbs[i]!;
      const b = aabbs[j]!;
      if (aabbOverlap(a.shrunk, b.shrunk)) {
        const vol = overlapVolume(a.shrunk, b.shrunk);
        if (vol > MIN_OBJECT_OVERLAP) {
          objectCollisions.push({
            objectA: a.obj.id,
            objectB: b.obj.id,
            overlapVolume: vol,
          });
          addCollision(a.obj.id, `Overlaps with another object`);
          addCollision(b.obj.id, `Overlaps with another object`);
        }
      }
    }
  }

  // 2. Object-to-wall collisions
  //    Only flag when an object penetrates significantly INTO the wall.
  //    Items placed against (touching) walls are fine.
  if (walls.length > 0) {
    const wallAABBs = walls.map((w) => ({ wall: w, aabb: wallToAABB(w) }));
    for (const { obj, shrunk } of aabbs) {
      for (const { wall, aabb: wAabb } of wallAABBs) {
        if (aabbOverlap(shrunk, wAabb)) {
          const vol = overlapVolume(shrunk, wAabb);
          if (vol > MIN_WALL_PENETRATION) {
            wallCollisions.push({
              objectId: obj.id,
              wallId: wall.id,
              penetration: vol,
            });
            addCollision(obj.id, `Clips through wall`);
          }
        }
      }
    }
  }

  // NOTE: Out-of-bounds detection is intentionally disabled.
  // Objects are freely placed and aren't necessarily assigned to rooms.
  // Re-enable only when objects carry a roomId that binds them to a
  // specific boundary polygon.

  return {
    objectCollisions,
    wallCollisions,
    outOfBounds,
    collidingObjectIds,
    collisionsByObject,
  };
}

// ---------------------------------------------------------------------------
// Spatial helpers for AI placement
// ---------------------------------------------------------------------------

/** Get available positions along walls for furniture placement. */
export function getWallAlignedPositions(
  room: RoomBoundary,
  ceilingHeight: number,
  itemWidth: number,
  itemDepth: number,
  existingObjects: ObjectBox[],
  wallOffset: number = 0.05,
): { position: [number, number, number]; rotationY: number; wallId: string }[] {
  const positions: { position: [number, number, number]; rotationY: number; wallId: string }[] = [];
  const polygon = room.boundaryPolygon;
  if (polygon.length < 3) return positions;

  for (let i = 0; i < polygon.length; i++) {
    const start = polygon[i]!;
    const end = polygon[(i + 1) % polygon.length]!;
    const dx = end.x - start.x;
    const dz = end.z - start.z;
    const wallLen = Math.sqrt(dx * dx + dz * dz);
    if (wallLen < itemWidth + 0.1) continue;

    // Wall direction and inward normal
    const dirX = dx / wallLen;
    const dirZ = dz / wallLen;
    // Inward normal — we assume CW winding, so inward is the left-hand normal
    const nx = dz / wallLen;
    const nz = -dx / wallLen;

    // Rotation to face away from wall
    const rotY = Math.atan2(dx, dz);

    // Place items at regular intervals along this wall
    const usableLen = wallLen - itemWidth;
    const step = Math.max(itemWidth + 0.3, 1.0);
    for (let t = itemWidth / 2; t <= usableLen + itemWidth / 2; t += step) {
      const px = start.x + dirX * t + nx * (itemDepth / 2 + wallOffset);
      const pz = start.z + dirZ * t + nz * (itemDepth / 2 + wallOffset);

      // Check this position doesn't collide with existing objects
      const candidate: ObjectBox = {
        id: '__candidate',
        position: [px, 0, pz],
        dimensions: { width: itemWidth, height: ceilingHeight, depth: itemDepth },
        rotation: [0, rotY, 0],
      };
      const candidateAABB = objectToAABB(candidate);
      const collides = existingObjects.some((obj) => {
        const objAABB = objectToAABB(obj);
        return aabbOverlap(candidateAABB, objAABB) && overlapVolume(candidateAABB, objAABB) > MIN_OBJECT_OVERLAP;
      });

      if (!collides) {
        positions.push({
          position: [px, 0, pz],
          rotationY: rotY,
          wallId: `wall-${i}`,
        });
      }
    }
  }

  return positions;
}

/** Find the center of a room. */
export function roomCenter(room: RoomBoundary): { x: number; z: number } {
  const poly = room.boundaryPolygon;
  if (poly.length === 0) return { x: 0, z: 0 };
  const cx = poly.reduce((s, p) => s + p.x, 0) / poly.length;
  const cz = poly.reduce((s, p) => s + p.z, 0) / poly.length;
  return { x: cx, z: cz };
}

/** Get open floor area positions (away from walls, for center-room items like coffee tables). */
export function getCenterPositions(
  room: RoomBoundary,
  itemWidth: number,
  itemDepth: number,
  existingObjects: ObjectBox[],
  inset: number = 1.0,
): { position: [number, number, number]; rotationY: number }[] {
  const positions: { position: [number, number, number]; rotationY: number }[] = [];
  const center = roomCenter(room);

  // Try the center first
  const candidate: ObjectBox = {
    id: '__candidate',
    position: [center.x, 0, center.z],
    dimensions: { width: itemWidth, height: 1, depth: itemDepth },
  };
  const candidateAABB = objectToAABB(candidate);
  const centerCollides = existingObjects.some((obj) => {
    const objAABB = objectToAABB(obj);
    return aabbOverlap(candidateAABB, objAABB);
  });

  if (!centerCollides && pointInPolygon(center.x, center.z, room.boundaryPolygon)) {
    positions.push({ position: [center.x, 0, center.z], rotationY: 0 });
  }

  // Try offsets from center
  const offsets = [
    [0.5, 0], [-0.5, 0], [0, 0.5], [0, -0.5],
    [1.0, 0], [-1.0, 0], [0, 1.0], [0, -1.0],
    [1.0, 1.0], [-1.0, 1.0], [1.0, -1.0], [-1.0, -1.0],
  ];

  for (const [ox, oz] of offsets) {
    const px = center.x + ox!;
    const pz = center.z + oz!;
    if (!pointInPolygon(px, pz, room.boundaryPolygon)) continue;

    const off: ObjectBox = {
      id: '__candidate',
      position: [px, 0, pz],
      dimensions: { width: itemWidth, height: 1, depth: itemDepth },
    };
    const offAABB = objectToAABB(off);
    const collides = existingObjects.some((obj) => {
      const objAABB = objectToAABB(obj);
      return aabbOverlap(offAABB, objAABB);
    });

    if (!collides) {
      positions.push({ position: [px, 0, pz], rotationY: 0 });
    }
  }

  return positions;
}
