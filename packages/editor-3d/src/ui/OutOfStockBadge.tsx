import React, { useCallback, useState } from 'react';
import { Html } from '@react-three/drei';

interface OutOfStockBadgeProps {
  /** Position in 3D space (above the item). */
  position: [number, number, number];
  /** Called when user clicks to see alternatives. */
  onShowSuggestions: () => void;
}

/**
 * Yellow warning icon floating above an out-of-stock item in 3D space.
 * Clicking opens the SuggestionsPanel for alternatives.
 */
export const OutOfStockBadge: React.FC<OutOfStockBadgeProps> = React.memo(
  function OutOfStockBadge({ position, onShowSuggestions }) {
    const [hovered, setHovered] = useState(false);

    return (
      <group position={position}>
        {/* Yellow warning sphere */}
        <mesh>
          <sphereGeometry args={[0.06, 16, 16]} />
          <meshBasicMaterial color="#f59e0b" />
        </mesh>

        <Html center>
          <div
            onClick={onShowSuggestions}
            onMouseEnter={() => setHovered(true)}
            onMouseLeave={() => setHovered(false)}
            style={{
              cursor: 'pointer',
              background: '#fef3c7',
              border: '1px solid #f59e0b',
              color: '#92400e',
              padding: '3px 8px',
              borderRadius: 4,
              fontSize: 11,
              fontWeight: 600,
              whiteSpace: 'nowrap',
              boxShadow: '0 2px 6px rgba(0,0,0,0.15)',
              opacity: hovered ? 1 : 0.9,
              transform: hovered ? 'scale(1.05)' : 'scale(1)',
              transition: 'all 0.15s',
            }}
          >
            Out of Stock
          </div>
        </Html>
      </group>
    );
  },
);
