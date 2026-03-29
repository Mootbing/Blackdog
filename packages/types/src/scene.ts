import type { Room, Doorway, WindowOpening, Point3D } from './room';

export interface SceneObject {
  id: string;
  productVariantId?: string;
  modelId?: string;
  position: Point3D;
  rotation: Point3D;
  scale: Point3D;
  roomId?: string;
  visible: boolean;
  locked: boolean;
}

export interface Measurement {
  id: string;
  points: Point3D[];
  unit: 'metric' | 'imperial';
}

export interface SceneState {
  rooms: Room[];
  doorways: Doorway[];
  objects: SceneObject[];
  measurements: Measurement[];
  windows: WindowOpening[];
  northBearing: number;
}
