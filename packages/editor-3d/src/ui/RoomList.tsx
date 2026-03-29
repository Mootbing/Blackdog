import React, { useState, useCallback } from 'react';
import type { Room } from '@blackdog/types';
import { useEditorStore } from '../store/editorStore';

export const RoomList: React.FC = React.memo(function RoomList() {
  const rooms = useEditorStore((s) => s.scene.rooms);
  const activeRoomId = useEditorStore((s) => s.activeRoomId);
  const setActiveRoom = useEditorStore((s) => s.setActiveRoom);
  const objects = useEditorStore((s) => s.scene.objects);

  const [editingRoomId, setEditingRoomId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');

  const handleRoomClick = useCallback(
    (roomId: string | null) => {
      setActiveRoom(roomId);
    },
    [setActiveRoom],
  );

  const handleStartRename = useCallback(
    (room: Room, e: React.MouseEvent) => {
      e.stopPropagation();
      setEditingRoomId(room.id);
      setEditName(room.name);
    },
    [],
  );

  const handleFinishRename = useCallback(() => {
    // In a full implementation, we'd dispatch a command to rename the room
    setEditingRoomId(null);
  }, []);

  const getItemCount = useCallback(
    (roomId: string) => {
      return objects.filter((o) => o.roomId === roomId).length;
    },
    [objects],
  );

  return (
    <div
      style={{
        position: 'absolute',
        top: 56,
        left: 0,
        width: 220,
        bottom: 60,
        background: 'rgba(255,255,255,0.95)',
        borderRight: '1px solid #e5e7eb',
        zIndex: 40,
        overflow: 'auto',
        backdropFilter: 'blur(8px)',
      }}
    >
      <div style={{ padding: '12px 12px 8px', fontSize: 13, fontWeight: 600, color: '#333' }}>
        Rooms
      </div>

      {/* All Rooms option */}
      <button
        onClick={() => handleRoomClick(null)}
        style={{
          display: 'flex',
          alignItems: 'center',
          width: '100%',
          padding: '8px 12px',
          border: 'none',
          background: activeRoomId === null ? '#e3f2fd' : 'transparent',
          cursor: 'pointer',
          fontSize: 13,
          textAlign: 'left',
          fontWeight: activeRoomId === null ? 600 : 400,
          color: '#333',
        }}
      >
        All Rooms
        <span
          style={{
            marginLeft: 'auto',
            fontSize: 11,
            color: '#999',
          }}
        >
          {objects.length}
        </span>
      </button>

      {/* Individual rooms */}
      {rooms.map((room) => {
        const isActive = activeRoomId === room.id;
        const itemCount = getItemCount(room.id);

        return (
          <button
            key={room.id}
            onClick={() => handleRoomClick(room.id)}
            style={{
              display: 'flex',
              alignItems: 'center',
              width: '100%',
              padding: '8px 12px',
              border: 'none',
              background: isActive ? '#e3f2fd' : 'transparent',
              cursor: 'pointer',
              fontSize: 13,
              textAlign: 'left',
              fontWeight: isActive ? 600 : 400,
              color: '#333',
              gap: 4,
            }}
          >
            {editingRoomId === room.id ? (
              <input
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                onBlur={handleFinishRename}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleFinishRename();
                  if (e.key === 'Escape') setEditingRoomId(null);
                }}
                autoFocus
                style={{
                  flex: 1,
                  border: '1px solid #2196f3',
                  borderRadius: 4,
                  padding: '2px 4px',
                  fontSize: 13,
                  outline: 'none',
                }}
                onClick={(e) => e.stopPropagation()}
              />
            ) : (
              <span
                style={{ flex: 1 }}
                onDoubleClick={(e) => handleStartRename(room, e)}
              >
                {room.name}
              </span>
            )}

            <span
              style={{
                fontSize: 11,
                color: '#999',
                flexShrink: 0,
              }}
            >
              {itemCount} {itemCount === 1 ? 'item' : 'items'}
            </span>
          </button>
        );
      })}
    </div>
  );
});
