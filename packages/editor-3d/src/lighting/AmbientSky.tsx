import React, { useMemo } from 'react';
import { useEditorStore } from '../store/editorStore';
import { getSunPosition } from './sunCalc';

/**
 * Hemisphere light providing ambient sky/ground illumination.
 *
 * - Sky color adapts to sun position (blue overhead, orange at horizon)
 * - Ground color derives from the general floor tone
 * - Intensity inversely proportional to sun intensity
 */
export const AmbientSky: React.FC = React.memo(function AmbientSky() {
  const latitude = useEditorStore((s) => s.latitude);
  const longitude = useEditorStore((s) => s.longitude);
  const timeOfDay = useEditorStore((s) => s.timeOfDay);
  const date = useEditorStore((s) => s.date);

  const sunDate = useMemo(() => {
    const d = new Date(date);
    const hours = Math.floor(timeOfDay);
    const minutes = Math.round((timeOfDay - hours) * 60);
    d.setHours(hours, minutes, 0, 0);
    return d;
  }, [date, timeOfDay]);

  const sun = useMemo(
    () => getSunPosition(latitude, longitude, sunDate),
    [latitude, longitude, sunDate],
  );

  const skyColor = useMemo(() => {
    if (!sun.isAboveHorizon) return '#0a0a2e'; // Night sky
    const altDeg = (sun.altitude * 180) / Math.PI;
    if (altDeg < 10) return '#e87530'; // Sunrise/sunset orange
    if (altDeg < 25) return '#87aede'; // Low sky blue
    return '#6699cc'; // Daytime sky blue
  }, [sun]);

  const groundColor = useMemo(() => {
    return '#8b7355'; // Warm ground tone
  }, []);

  // Ambient intensity is higher when sun is low or below horizon
  const intensity = useMemo(() => {
    if (!sun.isAboveHorizon) return 0.15;
    const altDeg = (sun.altitude * 180) / Math.PI;
    // Inversely proportional: brighter ambient when sun is low
    return Math.max(0.2, 0.6 - altDeg / 120);
  }, [sun]);

  return (
    <hemisphereLight
      color={skyColor}
      groundColor={groundColor}
      intensity={intensity}
    />
  );
});
