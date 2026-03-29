import { z } from "zod";
import SunCalc from "suncalc";
import { router, publicProcedure } from "../trpc.js";
import type { SunPosition, SunLightParams } from "@milkdog/types";

/**
 * Convert Kelvin color temperature to hex color.
 * Uses Tanner Helland's algorithm.
 */
function kelvinToHex(kelvin: number): string {
  const temp = kelvin / 100;
  let r: number;
  let g: number;
  let b: number;

  if (temp <= 66) {
    r = 255;
    g = Math.min(255, Math.max(0, 99.4708025861 * Math.log(temp) - 161.1195681661));
    b =
      temp <= 19
        ? 0
        : Math.min(
            255,
            Math.max(0, 138.5177312231 * Math.log(temp - 10) - 305.0447927307),
          );
  } else {
    r = Math.min(255, Math.max(0, 329.698727446 * Math.pow(temp - 60, -0.1332047592)));
    g = Math.min(255, Math.max(0, 288.1221695283 * Math.pow(temp - 60, -0.0755148492)));
    b = 255;
  }

  const toHex = (n: number) =>
    Math.round(n).toString(16).padStart(2, "0");

  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

/**
 * Estimate color temperature from solar altitude.
 * Low sun = warm (2000K), high sun = neutral (6500K).
 */
function altitudeToColorTemp(altitude: number): number {
  // altitude is in radians; convert to degrees
  const degrees = (altitude * 180) / Math.PI;

  if (degrees <= 0) return 2000; // Below horizon
  if (degrees < 10) return 2000 + ((degrees / 10) * 2500); // Sunrise/sunset: 2000-4500K
  if (degrees < 30) return 4500 + (((degrees - 10) / 20) * 1000); // Morning/evening: 4500-5500K
  return 5500 + (((Math.min(degrees, 90) - 30) / 60) * 1000); // Midday: 5500-6500K
}

/**
 * Compute light intensity from altitude.
 */
function altitudeToIntensity(altitude: number): number {
  const degrees = (altitude * 180) / Math.PI;
  if (degrees <= 0) return 0;
  if (degrees < 5) return degrees / 5 * 0.3;
  return Math.min(1, 0.3 + (degrees / 90) * 0.7);
}

export const lightingRouter = router({
  /**
   * Get the sun position and derived lighting parameters.
   */
  getSunPosition: publicProcedure
    .input(
      z.object({
        lat: z.number().min(-90).max(90),
        lng: z.number().min(-180).max(180),
        date: z.string(), // ISO date string, e.g. "2025-06-15"
        time: z.string(), // ISO time string, e.g. "14:30"
      }),
    )
    .query(({ input }): { position: SunPosition; light: SunLightParams } => {
      // Combine date and time into a Date object
      const dateTime = new Date(`${input.date}T${input.time}:00`);

      const sunPos = SunCalc.getPosition(dateTime, input.lat, input.lng);

      // SunCalc azimuth: 0 = south, positive = west. Convert to compass bearing.
      const compassAzimuth = ((sunPos.azimuth * 180) / Math.PI + 180) % 360;

      const position: SunPosition = {
        azimuth: sunPos.azimuth,
        altitude: sunPos.altitude,
        isAboveHorizon: sunPos.altitude > 0,
      };

      // Compute light direction vector (unit vector from sun to origin)
      const cosAlt = Math.cos(sunPos.altitude);
      const lightX = -Math.sin(sunPos.azimuth) * cosAlt;
      const lightY = -Math.sin(sunPos.altitude);
      const lightZ = -Math.cos(sunPos.azimuth) * cosAlt;

      const colorTemp = altitudeToColorTemp(sunPos.altitude);
      const intensity = altitudeToIntensity(sunPos.altitude);

      const light: SunLightParams = {
        position: { x: lightX * 100, y: lightY * 100, z: lightZ * 100 },
        color: kelvinToHex(colorTemp),
        intensity,
        colorTemperature: colorTemp,
      };

      return { position, light };
    }),
});
