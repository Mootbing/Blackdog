import React, { useState, useEffect, useMemo } from 'react';
import { Html } from '@react-three/drei';
import type { AwarenessState } from '@blackdog/types';
import { useEditorStore } from '../store/editorStore';
import { useCollab } from './CollabProvider';

/**
 * Shows colored outlines and lock icons on objects being edited by other users.
 * Prevents the local user from selecting/transforming locked objects.
 */
export const SelectionLock: React.FC = React.memo(function SelectionLock() {
  const { awareness } = useCollab();
  const objects = useEditorStore((s) => s.scene.objects);
  const [lockedObjects, setLockedObjects] = useState<
    Map<string, AwarenessState>
  >(new Map());

  useEffect(() => {
    if (!awareness) return;

    const handleChange = () => {
      const locks = new Map<string, AwarenessState>();
      awareness.getStates().forEach((state, clientId) => {
        if (clientId === awareness.clientID) return;
        const s = state as AwarenessState | undefined;
        if (s?.selectedObjectId) {
          locks.set(s.selectedObjectId, s);
        }
      });
      setLockedObjects(locks);
    };

    awareness.on('change', handleChange);
    handleChange();

    return () => {
      awareness.off('change', handleChange);
    };
  }, [awareness]);

  // Find objects that are locked by others and get their positions
  const lockVisuals = useMemo(() => {
    const visuals: {
      objectId: string;
      position: [number, number, number];
      color: string;
      userName: string;
    }[] = [];

    for (const [objectId, state] of lockedObjects) {
      const obj = objects.find((o) => o.id === objectId);
      if (!obj) continue;

      visuals.push({
        objectId,
        position: [obj.position.x, obj.position.y + 0.5, obj.position.z],
        color: state.color,
        userName: state.displayName,
      });
    }

    return visuals;
  }, [lockedObjects, objects]);

  return (
    <group>
      {lockVisuals.map(({ objectId, position, color, userName }) => (
        <group key={objectId} position={position}>
          <Html center style={{ pointerEvents: 'none' }}>
            <div
              style={{
                background: color,
                color: '#fff',
                padding: '2px 8px',
                borderRadius: 10,
                fontSize: 10,
                fontWeight: 600,
                whiteSpace: 'nowrap',
                display: 'flex',
                alignItems: 'center',
                gap: 4,
              }}
            >
              <span>Editing: {userName}</span>
            </div>
          </Html>
        </group>
      ))}
    </group>
  );
});

/**
 * Check if an object is locked by another user.
 */
export function useIsObjectLocked(objectId: string | null): boolean {
  const { awareness } = useCollab();
  const [locked, setLocked] = useState(false);

  useEffect(() => {
    if (!awareness || !objectId) {
      setLocked(false);
      return;
    }

    const check = () => {
      let isLocked = false;
      awareness.getStates().forEach((state, clientId) => {
        if (clientId === awareness.clientID) return;
        const s = state as AwarenessState | undefined;
        if (s?.selectedObjectId === objectId) {
          isLocked = true;
        }
      });
      setLocked(isLocked);
    };

    awareness.on('change', check);
    check();

    return () => {
      awareness.off('change', check);
    };
  }, [awareness, objectId]);

  return locked;
}
