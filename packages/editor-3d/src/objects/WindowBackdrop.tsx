import React, { useMemo } from 'react';
import * as THREE from 'three';
import { useLoader } from '@react-three/fiber';
import type { Point3D } from '@blackdog/types';
import { wallNormalToHeading } from '../utils/compassBearing';

interface WindowBackdropProps {
  position: Point3D;
  wallNormal: { x: number; z: number };
  northBearing: number;
  width: number;
  height: number;
  apiKey?: string;
  latitude: number;
  longitude: number;
}

/** Build a Street View static image URL. */
function buildStreetViewUrl(
  lat: number,
  lng: number,
  heading: number,
  apiKey: string,
): string {
  const params = new URLSearchParams({
    size: '640x480',
    location: `${lat},${lng}`,
    heading: String(Math.round(heading)),
    pitch: '0',
    fov: '90',
    key: apiKey,
  });
  return `https://maps.googleapis.com/maps/api/streetview?${params.toString()}`;
}

/**
 * Renders a backdrop texture behind a window opening.
 * If an API key is available, shows a Google Street View panorama.
 * Otherwise, shows a simple sky gradient fallback.
 */
export const WindowBackdrop: React.FC<WindowBackdropProps> = React.memo(
  function WindowBackdrop({
    position,
    wallNormal,
    northBearing,
    width,
    height,
    apiKey,
    latitude,
    longitude,
  }) {
    const heading = useMemo(
      () => wallNormalToHeading(wallNormal, northBearing),
      [wallNormal, northBearing],
    );

    const textureUrl = useMemo(() => {
      if (!apiKey) return null;
      return buildStreetViewUrl(latitude, longitude, heading, apiKey);
    }, [apiKey, latitude, longitude, heading]);

    // Try loading the panorama texture
    let texture: THREE.Texture | null = null;
    try {
      if (textureUrl) {
        // eslint-disable-next-line react-hooks/rules-of-hooks
        texture = useLoader(THREE.TextureLoader, textureUrl);
      }
    } catch {
      texture = null;
    }

    // Position the backdrop slightly behind the window (on the exterior side)
    const offsetDistance = 0.05;
    const backdropPosition: [number, number, number] = [
      position.x + wallNormal.x * offsetDistance,
      position.y,
      position.z + wallNormal.z * offsetDistance,
    ];

    // Rotation to face inward (opposite of wall normal)
    const angle = Math.atan2(-wallNormal.x, -wallNormal.z);

    return (
      <mesh
        position={backdropPosition}
        rotation={[0, angle, 0]}
      >
        <planeGeometry args={[width, height]} />
        {texture ? (
          <meshBasicMaterial map={texture} side={THREE.FrontSide} />
        ) : (
          <meshBasicMaterial color="#87CEEB" side={THREE.FrontSide} />
        )}
      </mesh>
    );
  },
);
