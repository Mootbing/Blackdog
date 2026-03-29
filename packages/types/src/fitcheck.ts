import type { Point3D } from './room';

export interface BoxDimensions {
  width: number;
  height: number;
  depth: number;
}

export interface DoorwayOnPath {
  doorwayId: string;
  doorwayName: string;
  width: number;
  height: number;
}

export interface FitCheckResult {
  itemId: string;
  itemName: string;
  boxDimensions: BoxDimensions;
  fits: boolean;
  bottleneckDoorway?: DoorwayOnPath;
  triedOrientations: { dims: [number, number]; fits: boolean }[];
  path: DoorwayOnPath[];
}
