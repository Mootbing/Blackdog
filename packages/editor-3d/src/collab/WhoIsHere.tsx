import React, { useState, useEffect } from 'react';
// Avatar and Tooltip available from @blackdog/ui for future enhancements
import type { AwarenessState } from '@blackdog/types';
import { useCollab } from './CollabProvider';

/**
 * Participant avatar pill in the top-right corner.
 * Shows colored dots for each connected user.
 */
export const WhoIsHere: React.FC = React.memo(function WhoIsHere() {
  const { awareness } = useCollab();
  const [participants, setParticipants] = useState<AwarenessState[]>([]);
  const [showList, setShowList] = useState(false);

  useEffect(() => {
    if (!awareness) return;

    const handleChange = () => {
      const users: AwarenessState[] = [];
      awareness.getStates().forEach((state) => {
        if (state && typeof state === 'object' && 'userId' in state) {
          users.push(state as AwarenessState);
        }
      });
      setParticipants(users);
    };

    awareness.on('change', handleChange);
    handleChange();

    return () => {
      awareness.off('change', handleChange);
    };
  }, [awareness]);

  if (participants.length <= 1) return null;

  return (
    <div
      style={{
        position: 'absolute',
        top: 56,
        right: 16,
        zIndex: 45,
      }}
    >
      <button
        onClick={() => setShowList((prev) => !prev)}
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: -4,
          padding: '4px 12px',
          background: 'rgba(255,255,255,0.95)',
          border: '1px solid #e5e7eb',
          borderRadius: 20,
          cursor: 'pointer',
          backdropFilter: 'blur(8px)',
        }}
      >
        {/* Avatar stack */}
        <div style={{ display: 'flex', marginRight: 4 }}>
          {participants.slice(0, 5).map((p, i) => (
            <div
              key={p.userId}
              style={{
                width: 24,
                height: 24,
                borderRadius: '50%',
                background: p.color,
                border: '2px solid #fff',
                marginLeft: i > 0 ? -8 : 0,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: 10,
                color: '#fff',
                fontWeight: 600,
              }}
            >
              {p.displayName.charAt(0).toUpperCase()}
            </div>
          ))}
        </div>

        <span style={{ fontSize: 12, color: '#333' }}>
          {participants.length}
        </span>
      </button>

      {/* Full participant list */}
      {showList && (
        <div
          style={{
            marginTop: 4,
            background: '#fff',
            borderRadius: 8,
            border: '1px solid #e5e7eb',
            boxShadow: '0 4px 16px rgba(0,0,0,0.1)',
            padding: 8,
            minWidth: 180,
          }}
        >
          <div
            style={{
              fontSize: 11,
              fontWeight: 600,
              color: '#999',
              padding: '4px 8px',
              marginBottom: 4,
            }}
          >
            {participants.length} participant(s)
          </div>

          {participants.map((p) => (
            <div
              key={p.userId}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                padding: '4px 8px',
                borderRadius: 4,
                fontSize: 12,
              }}
            >
              <div
                style={{
                  width: 8,
                  height: 8,
                  borderRadius: '50%',
                  background: p.color,
                  flexShrink: 0,
                }}
              />
              <span>{p.displayName}</span>
              {p.isEditing && (
                <span style={{ fontSize: 10, color: '#999', marginLeft: 'auto' }}>
                  editing
                </span>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
});
