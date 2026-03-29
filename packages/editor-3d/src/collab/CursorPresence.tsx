import React, { useState, useEffect } from 'react';
import { Html } from '@react-three/drei';
import type { AwarenessState } from '@blackdog/types';
import { useCollab } from './CollabProvider';

/**
 * Renders colored sphere + name label for each remote collaborator's cursor.
 * Position comes from awareness state synced via the Yjs provider.
 */
export const CursorPresence: React.FC = React.memo(function CursorPresence() {
  const { awareness } = useCollab();
  const [remoteCursors, setRemoteCursors] = useState<
    Map<number, AwarenessState>
  >(new Map());

  useEffect(() => {
    if (!awareness) return;

    const handleChange = () => {
      const states = new Map<number, AwarenessState>();
      awareness.getStates().forEach((state, clientId) => {
        // Skip local client
        if (clientId === awareness.clientID) return;
        if (state && typeof state === 'object' && 'userId' in state) {
          states.set(clientId, state as AwarenessState);
        }
      });
      setRemoteCursors(states);
    };

    awareness.on('change', handleChange);
    handleChange(); // Initial state

    return () => {
      awareness.off('change', handleChange);
    };
  }, [awareness]);

  return (
    <group>
      {Array.from(remoteCursors.entries()).map(([clientId, state]) => {
        if (!state.cursorPosition) return null;

        return (
          <group
            key={clientId}
            position={[
              state.cursorPosition.x,
              state.cursorPosition.y + 0.3,
              state.cursorPosition.z,
            ]}
          >
            {/* Cursor sphere */}
            <mesh>
              <sphereGeometry args={[0.08, 16, 16]} />
              <meshBasicMaterial
                color={state.color}
                transparent
                opacity={0.8}
              />
            </mesh>

            {/* Name label */}
            <Html center style={{ pointerEvents: 'none' }}>
              <div
                style={{
                  background: state.color,
                  color: '#fff',
                  padding: '2px 8px',
                  borderRadius: 10,
                  fontSize: 10,
                  fontWeight: 600,
                  whiteSpace: 'nowrap',
                  transform: 'translateY(-20px)',
                }}
              >
                {state.displayName}
              </div>
            </Html>
          </group>
        );
      })}
    </group>
  );
});
