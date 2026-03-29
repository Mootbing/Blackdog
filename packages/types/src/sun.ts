export interface SunPosition {
  azimuth: number;   // radians, compass direction
  altitude: number;  // radians, angle above horizon
  isAboveHorizon: boolean;
}

export interface SunLightParams {
  position: { x: number; y: number; z: number };
  color: string;       // hex color
  intensity: number;   // 0-1
  colorTemperature: number; // Kelvin
}
