import SunCalc from 'suncalc';
import type { SunPosition, SunLightParams } from '@blackdog/types';

/**
 * Get the sun's position (azimuth and altitude) for a given location and time.
 */
export function getSunPosition(
  lat: number,
  lng: number,
  date: Date,
): SunPosition {
  const pos = SunCalc.getPosition(date, lat, lng);

  return {
    azimuth: pos.azimuth,
    altitude: pos.altitude,
    isAboveHorizon: pos.altitude > 0,
  };
}

/**
 * Convert sun azimuth/altitude to a 3D Cartesian position at a given distance.
 *
 * - Azimuth: measured from south, clockwise (suncalc convention)
 * - Altitude: angle above the horizon
 * - Returns position in Three.js coordinate system (Y-up)
 */
export function sunPositionToCartesian(
  azimuth: number,
  altitude: number,
  distance: number = 50,
): { x: number; y: number; z: number } {
  const y = Math.sin(altitude) * distance;
  const horizontalDist = Math.cos(altitude) * distance;

  // Azimuth: 0 = south, positive = west
  // In Three.js: +Z = towards camera (south in our convention)
  const x = -horizontalDist * Math.sin(azimuth);
  const z = -horizontalDist * Math.cos(azimuth);

  return { x, y, z };
}

/**
 * Get a rough color temperature (in Kelvin) based on sun altitude.
 *
 * - Low altitude (sunrise/sunset): ~2200K (warm golden)
 * - Mid altitude: ~4500K (warm white)
 * - High altitude (noon): ~6500K (neutral daylight)
 */
export function getColorTemperature(altitude: number): number {
  // Altitude is in radians, max ~1.57 (90 degrees) at zenith
  const altDeg = (altitude * 180) / Math.PI;

  if (altDeg <= 0) return 2000; // Below horizon
  if (altDeg < 5) return 2200; // Just above horizon, deep warm
  if (altDeg < 15) return 3000; // Golden hour
  if (altDeg < 30) return 4000; // Warm white
  if (altDeg < 50) return 5200; // Neutral
  return 6500; // Full daylight
}

/**
 * Convert color temperature in Kelvin to an RGB hex string.
 *
 * Uses Tanner Helland's algorithm (approximation of Planckian locus).
 */
export function kelvinToRGB(kelvin: number): string {
  const temp = kelvin / 100;

  let r: number;
  let g: number;
  let b: number;

  if (temp <= 66) {
    r = 255;
    g = 99.4708025861 * Math.log(temp) - 161.1195681661;
    if (temp <= 19) {
      b = 0;
    } else {
      b = 138.5177312231 * Math.log(temp - 10) - 305.0447927307;
    }
  } else {
    r = 329.698727446 * Math.pow(temp - 60, -0.1332047592);
    g = 288.1221695283 * Math.pow(temp - 60, -0.0755148492);
    b = 255;
  }

  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  const rr = clamp(r);
  const gg = clamp(g);
  const bb = clamp(b);

  return `#${rr.toString(16).padStart(2, '0')}${gg.toString(16).padStart(2, '0')}${bb.toString(16).padStart(2, '0')}`;
}

/**
 * Get complete sun light parameters for a given location and time.
 */
export function getSunLightParams(
  lat: number,
  lng: number,
  date: Date,
): SunLightParams {
  const sun = getSunPosition(lat, lng, date);
  const pos = sunPositionToCartesian(sun.azimuth, sun.altitude);
  const colorTemp = getColorTemperature(sun.altitude);
  const color = kelvinToRGB(colorTemp);

  // Intensity based on altitude (0 at horizon, max at zenith)
  const altDeg = (sun.altitude * 180) / Math.PI;
  const intensity = sun.isAboveHorizon
    ? Math.min(1, Math.max(0.1, altDeg / 60))
    : 0;

  return {
    position: pos,
    color,
    intensity,
    colorTemperature: colorTemp,
  };
}
