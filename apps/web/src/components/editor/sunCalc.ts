/**
 * Self-contained sun position calculator.
 *
 * Ported from the suncalc algorithm by Vladimir Agafonkin
 * (https://github.com/mourner/suncalc) so we have zero runtime
 * dependencies in the web app.
 */

// ---- constants ----

const RAD = Math.PI / 180;
const DAY_MS = 1000 * 60 * 60 * 24;
const J1970 = 2440588;
const J2000 = 2451545;
const E = RAD * 23.4397; // obliquity of the Earth

// ---- helpers ----

function toJulian(date: Date): number {
  return date.valueOf() / DAY_MS - 0.5 + J1970;
}

function toDays(date: Date): number {
  return toJulian(date) - J2000;
}

function rightAscension(l: number, b: number): number {
  return Math.atan2(
    Math.sin(l) * Math.cos(E) - Math.tan(b) * Math.sin(E),
    Math.cos(l),
  );
}

function declination(l: number, b: number): number {
  return Math.asin(
    Math.sin(b) * Math.cos(E) + Math.cos(b) * Math.sin(E) * Math.sin(l),
  );
}

function azimuth(H: number, phi: number, dec: number): number {
  return Math.atan2(
    Math.sin(H),
    Math.cos(H) * Math.sin(phi) - Math.tan(dec) * Math.cos(phi),
  );
}

function altitude(H: number, phi: number, dec: number): number {
  return Math.asin(
    Math.sin(phi) * Math.sin(dec) +
      Math.cos(phi) * Math.cos(dec) * Math.cos(H),
  );
}

function siderealTime(d: number, lw: number): number {
  return RAD * (280.16 + 360.9856235 * d) - lw;
}

function solarMeanAnomaly(d: number): number {
  return RAD * (357.5291 + 0.98560028 * d);
}

function eclipticLongitude(M: number): number {
  // equation of center
  const C =
    RAD * (1.9148 * Math.sin(M) + 0.02 * Math.sin(2 * M) + 0.0003 * Math.sin(3 * M));
  // perihelion of the Earth
  const P = RAD * 102.9372;
  return M + C + P + Math.PI;
}

function sunCoords(d: number): { dec: number; ra: number } {
  const M = solarMeanAnomaly(d);
  const L = eclipticLongitude(M);
  return {
    dec: declination(L, 0),
    ra: rightAscension(L, 0),
  };
}

// ---- public API ----

export interface SunPositionResult {
  /** Azimuth in radians (measured from south, clockwise). */
  azimuth: number;
  /** Altitude in radians (angle above the horizon; negative = below). */
  altitude: number;
}

/**
 * Calculate the sun's position for a given geographic location and time.
 *
 * @param lat  Latitude in decimal degrees (north positive).
 * @param lng  Longitude in decimal degrees (east positive).
 * @param date A reference `Date` whose year/month/day are used.
 * @param hour Fractional hour of the day (0 - 24). Overrides the time in `date`.
 */
export function getSunPosition(
  lat: number,
  lng: number,
  date: Date,
  hour: number,
): SunPositionResult {
  // Build a Date from the calendar day of `date` plus the fractional `hour`.
  const d = new Date(date);
  const h = Math.floor(hour);
  const m = Math.round((hour - h) * 60);
  d.setHours(h, m, 0, 0);

  const lw = RAD * -lng;
  const phi = RAD * lat;
  const days = toDays(d);
  const c = sunCoords(days);
  const H = siderealTime(days, lw) - c.ra;

  return {
    azimuth: azimuth(H, phi, c.dec),
    altitude: altitude(H, phi, c.dec),
  };
}

/**
 * Map a sun altitude angle to a representative hex color.
 *
 * The colors are chosen for visual communication rather than
 * physical accuracy -- they indicate the "mood" of the light at
 * a given sun elevation.
 *
 * @param altitudeRad  Altitude in radians.
 */
export function getColorTemperature(altitudeRad: number): string {
  const deg = (altitudeRad * 180) / Math.PI;

  if (deg <= 0) return '#1a1a2e'; // below horizon -- deep dark blue
  if (deg <= 15) return '#ff6b35'; // warm orange sunrise / sunset
  if (deg <= 45) return '#ffa500'; // orange / warm daylight
  return '#fffacd'; // neutral warm white -- high sun
}

/**
 * Map a sun altitude angle to a normalised intensity value (0 to 1).
 *
 * - Below the horizon: 0
 * - At the horizon: ramps up from 0
 * - At 60 degrees and above: 1
 *
 * @param altitudeRad  Altitude in radians.
 */
export function getSunIntensity(altitudeRad: number): number {
  const deg = (altitudeRad * 180) / Math.PI;
  if (deg <= 0) return 0;
  if (deg >= 60) return 1;
  return deg / 60;
}
