import React, { useMemo } from 'react';
import type { WindowOpening } from '@blackdog/types';
import { useEditorStore } from '../store/editorStore';
import { getSunPosition, sunPositionToCartesian } from './sunCalc';

interface WindowLightPortalProps {
  window: WindowOpening;
  wallNormal: { x: number; z: number };
}

/**
 * Determines if a window is facing the sun and adds interior light accordingly.
 *
 * Windows facing the sun get an extra SpotLight to simulate light streaming in.
 * Windows facing away get no additional light (ambient only).
 */
export const WindowLightPortal: React.FC<WindowLightPortalProps> = React.memo(
  function WindowLightPortal({ window: win, wallNormal }) {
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

    const sunPos = useMemo(
      () => sunPositionToCartesian(sun.azimuth, sun.altitude, 1),
      [sun],
    );

    // Check if the window faces the sun:
    // Dot product of wall outward normal with sun direction
    const isFacingSun = useMemo(() => {
      if (!sun.isAboveHorizon) return false;

      const sunDir2D = { x: sunPos.x, z: sunPos.z };
      const len = Math.sqrt(sunDir2D.x ** 2 + sunDir2D.z ** 2);
      if (len < 0.001) return false;

      const normalizedSun = { x: sunDir2D.x / len, z: sunDir2D.z / len };
      const dot =
        wallNormal.x * normalizedSun.x + wallNormal.z * normalizedSun.z;

      return dot > 0.2; // Facing sun if dot product is positive enough
    }, [sun, sunPos, wallNormal]);

    if (!isFacingSun) return null;

    // Place a SpotLight inside the room, at the window position,
    // pointing inward (opposite of wall normal)
    const lightPos: [number, number, number] = [
      win.position.x,
      win.position.y + win.height / 2,
      win.position.z,
    ];

    const targetPos: [number, number, number] = [
      win.position.x - wallNormal.x * 3,
      win.position.y,
      win.position.z - wallNormal.z * 3,
    ];

    // Intensity based on sun altitude
    const altDeg = (sun.altitude * 180) / Math.PI;
    const intensity = Math.min(2, Math.max(0.3, altDeg / 30));

    return (
      <spotLight
        position={lightPos}
        target-position={targetPos}
        color="#fff8e7"
        intensity={intensity}
        angle={Math.PI / 4}
        penumbra={0.5}
        distance={8}
        castShadow={false}
      />
    );
  },
);
