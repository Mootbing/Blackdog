import React, { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { useEditorStore } from '../store/editorStore';
import { getSunLightParams } from './sunCalc';

/**
 * Detect if we are on a mobile device (for shadow quality).
 */
function isMobile(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
}

export const SunLight: React.FC = React.memo(function SunLight() {
  const latitude = useEditorStore((s) => s.latitude);
  const longitude = useEditorStore((s) => s.longitude);
  const timeOfDay = useEditorStore((s) => s.timeOfDay);
  const date = useEditorStore((s) => s.date);
  const liveTime = useEditorStore((s) => s.liveTime);
  const setTimeOfDay = useEditorStore((s) => s.setTimeOfDay);

  const lightRef = useRef<THREE.DirectionalLight>(null);
  const shadowMapSize = isMobile() ? 1024 : 2048;

  // Update live time -- only when the minute changes to avoid flooding the store
  const lastLiveMinuteRef = useRef(-1);
  useFrame(() => {
    if (liveTime) {
      const now = new Date();
      const currentMinute = now.getHours() * 60 + now.getMinutes();
      if (currentMinute !== lastLiveMinuteRef.current) {
        lastLiveMinuteRef.current = currentMinute;
        const currentHour = now.getHours() + now.getMinutes() / 60;
        setTimeOfDay(currentHour);
      }
    }
  });

  // Build a Date object from date + timeOfDay
  const sunDate = useMemo(() => {
    const d = new Date(date);
    const hours = Math.floor(timeOfDay);
    const minutes = Math.round((timeOfDay - hours) * 60);
    d.setHours(hours, minutes, 0, 0);
    return d;
  }, [date, timeOfDay]);

  const params = useMemo(
    () => getSunLightParams(latitude, longitude, sunDate),
    [latitude, longitude, sunDate],
  );

  return (
    <directionalLight
      ref={lightRef}
      position={[params.position.x, params.position.y, params.position.z]}
      color={params.color}
      intensity={params.intensity}
      castShadow
      shadow-mapSize-width={shadowMapSize}
      shadow-mapSize-height={shadowMapSize}
      shadow-camera-near={0.5}
      shadow-camera-far={100}
      shadow-camera-left={-20}
      shadow-camera-right={20}
      shadow-camera-top={20}
      shadow-camera-bottom={-20}
      shadow-bias={-0.001}
    />
  );
});
