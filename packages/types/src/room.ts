export type RoomType = 'living_room' | 'bedroom' | 'kitchen' | 'bathroom' | 'dining_room' | 'office' | 'hallway' | 'closet' | 'laundry' | 'other';

export interface Point2D { x: number; z: number; }
export interface Point3D { x: number; y: number; z: number; }

export interface WallSegment {
  id: string;
  start: Point2D;
  end: Point2D;
  height: number;
  thickness: number;
}

export interface Doorway {
  id: string;
  roomA: string;
  roomB: string;
  position: Point3D;
  width: number;
  height: number;
  wallId?: string;
}

export interface WindowOpening {
  id: string;
  wallId: string;
  position: Point3D;
  width: number;
  height: number;
  sillHeight: number;
}

export interface Room {
  id: string;
  name: string;
  roomType: RoomType;
  boundaryPolygon: Point2D[];
  wallSegments: string[];
  floorMaterial: FloorMaterial;
  wallMaterials: Record<string, WallMaterial>;
  ceilingHeight: number;
}

export interface WallMaterial {
  color: string;
  finish: 'matte' | 'satin' | 'gloss';
}

export interface FloorMaterial {
  type: string;
  textureSetId?: string;
  tileScale?: number;
}
