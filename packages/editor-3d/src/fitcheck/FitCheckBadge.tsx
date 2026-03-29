import React, { useState } from 'react';
import { Html } from '@react-three/drei';
import type { FitCheckResult } from '@blackdog/types';

interface FitCheckBadgeProps {
  /** Position in 3D space (above the item). */
  position: [number, number, number];
  /** Fit check result for this item. */
  result: FitCheckResult;
}

/**
 * Red warning badge floating above items that won't fit through doorways.
 * Shows details on hover.
 */
export const FitCheckBadge: React.FC<FitCheckBadgeProps> = React.memo(
  function FitCheckBadge({ position, result }) {
    const [hovered, setHovered] = useState(false);

    if (result.fits) return null;

    return (
      <group position={position}>
        {/* Red warning sphere */}
        <mesh>
          <sphereGeometry args={[0.06, 16, 16]} />
          <meshBasicMaterial color="#dc2626" />
        </mesh>

        <Html center>
          <div
            onMouseEnter={() => setHovered(true)}
            onMouseLeave={() => setHovered(false)}
            style={{
              cursor: 'default',
              background: '#fef2f2',
              border: '1px solid #dc2626',
              color: '#7f1d1d',
              padding: '3px 8px',
              borderRadius: 4,
              fontSize: 11,
              fontWeight: 600,
              whiteSpace: 'nowrap',
              boxShadow: '0 2px 6px rgba(0,0,0,0.15)',
            }}
          >
            Won't fit
          </div>

          {hovered && result.bottleneckDoorway && (
            <div
              style={{
                position: 'absolute',
                top: '100%',
                left: '50%',
                transform: 'translateX(-50%)',
                marginTop: 4,
                background: '#fff',
                border: '1px solid #e5e7eb',
                borderRadius: 6,
                padding: '8px 12px',
                fontSize: 11,
                color: '#333',
                boxShadow: '0 4px 12px rgba(0,0,0,0.15)',
                whiteSpace: 'nowrap',
                zIndex: 10,
              }}
            >
              <div style={{ fontWeight: 600, marginBottom: 4 }}>
                {result.bottleneckDoorway.doorwayName}
              </div>
              <div>
                Doorway: {result.bottleneckDoorway.width}" x{' '}
                {result.bottleneckDoorway.height}"
              </div>
              <div>
                Item: {result.boxDimensions.width}" x{' '}
                {result.boxDimensions.height}" x{' '}
                {result.boxDimensions.depth}"
              </div>
            </div>
          )}
        </Html>
      </group>
    );
  },
);
