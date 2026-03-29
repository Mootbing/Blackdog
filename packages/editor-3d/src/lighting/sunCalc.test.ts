import { describe, it, expect } from 'vitest';
import {
  getSunPosition,
  getColorTemperature,
  kelvinToRGB,
  sunPositionToCartesian,
} from './sunCalc';

describe('sunCalc', () => {
  // New York City coordinates
  const NYC_LAT = 40.7128;
  const NYC_LNG = -74.006;

  describe('getSunPosition', () => {
    it('noon sun is high (altitude > 0)', () => {
      // June 21 at noon UTC (roughly morning in NYC, but sun is up)
      const noonDate = new Date('2025-06-21T17:00:00Z'); // ~1pm EDT
      const pos = getSunPosition(NYC_LAT, NYC_LNG, noonDate);

      expect(pos.altitude).toBeGreaterThan(0);
      expect(pos.isAboveHorizon).toBe(true);
    });

    it('midnight sun is below horizon', () => {
      // Midnight in NYC (4am UTC in summer)
      const midnightDate = new Date('2025-06-21T04:00:00Z'); // midnight EDT
      const pos = getSunPosition(NYC_LAT, NYC_LNG, midnightDate);

      expect(pos.altitude).toBeLessThan(0);
      expect(pos.isAboveHorizon).toBe(false);
    });
  });

  describe('getColorTemperature', () => {
    it('sunrise produces warm color temperature', () => {
      // Low altitude angle (~5 degrees = ~0.087 radians)
      const sunriseAltitude = 0.087; // ~5 degrees
      const temp = getColorTemperature(sunriseAltitude);

      // Should be warm (below 3500K)
      expect(temp).toBeLessThanOrEqual(3000);
      expect(temp).toBeGreaterThan(2000);
    });

    it('noon produces neutral color temperature', () => {
      // High altitude angle (~70 degrees = ~1.22 radians)
      const noonAltitude = 1.22;
      const temp = getColorTemperature(noonAltitude);

      // Should be neutral daylight (5000K+)
      expect(temp).toBeGreaterThanOrEqual(5200);
    });

    it('below horizon returns minimum temperature', () => {
      const belowHorizon = -0.1;
      const temp = getColorTemperature(belowHorizon);
      expect(temp).toBe(2000);
    });
  });

  describe('kelvinToRGB', () => {
    it('returns valid hex string', () => {
      const hex = kelvinToRGB(6500);
      expect(hex).toMatch(/^#[0-9a-f]{6}$/);
    });

    it('warm temperature produces reddish color', () => {
      const hex = kelvinToRGB(2200);
      // Parse the red component - warm light should have high red
      const r = parseInt(hex.slice(1, 3), 16);
      const b = parseInt(hex.slice(5, 7), 16);

      expect(r).toBeGreaterThan(200); // High red
      expect(b).toBeLessThan(r); // Blue less than red for warm light
    });

    it('neutral daylight produces balanced color', () => {
      const hex = kelvinToRGB(6500);
      const r = parseInt(hex.slice(1, 3), 16);
      const g = parseInt(hex.slice(3, 5), 16);
      const b = parseInt(hex.slice(5, 7), 16);

      // At 6500K, all channels should be relatively close
      expect(r).toBeGreaterThan(200);
      expect(g).toBeGreaterThan(200);
      expect(b).toBeGreaterThan(200);
    });
  });

  describe('sunPositionToCartesian', () => {
    it('sun at zenith (altitude = pi/2) is directly above', () => {
      const pos = sunPositionToCartesian(0, Math.PI / 2, 50);

      // Y should be approximately the distance (50)
      expect(pos.y).toBeCloseTo(50, 0);
      // Horizontal components should be near zero
      expect(Math.abs(pos.x)).toBeLessThan(1);
      expect(Math.abs(pos.z)).toBeLessThan(1);
    });

    it('sun at horizon (altitude = 0) has y near zero', () => {
      const pos = sunPositionToCartesian(0, 0, 50);

      expect(pos.y).toBeCloseTo(0, 0);
      // Horizontal distance should be approximately the full distance
      const horizontalDist = Math.sqrt(pos.x ** 2 + pos.z ** 2);
      expect(horizontalDist).toBeCloseTo(50, 0);
    });
  });
});
