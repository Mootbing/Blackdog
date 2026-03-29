import type { Point2D, Point3D } from './room';

export interface ScanResult {
  format: 'usdz' | 'obj' | 'ply' | 'fbx' | 'gltf';
  isRoomPlan: boolean;
  rooms: DetectedRoom[];
  walls: DetectedWall[];
  openings: DetectedOpening[];
  quality: ScanQuality;
}

export interface DetectedRoom {
  id: string;
  label: string;
  boundaryPolygon: Point2D[];
  area: number;
  ceilingHeight: number;
}

export interface DetectedWall {
  id: string;
  start: Point3D;
  end: Point3D;
  height: number;
  thickness: number;
  roomIds: string[];
}

export interface DetectedOpening {
  id: string;
  type: 'door' | 'window';
  wallId: string;
  position: Point3D;
  width: number;
  height: number;
  sillHeight?: number;
}

export interface ScanQuality {
  wallCount: number;
  hasGaps: boolean;
  gapSize: number;
  meshSizeMB: number;
  isAcceptable: boolean;
  warnings: string[];
}
