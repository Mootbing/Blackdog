import React from 'react';
import type { Room, Doorway, WindowOpening } from '@blackdog/types';
import { useEditorStore } from '../store/editorStore';
import { RoomRenderer } from './RoomRenderer';

interface ApartmentRendererProps {
  rooms: Room[];
  doorways: Doorway[];
  windows: WindowOpening[];
}

export const ApartmentRenderer: React.FC<ApartmentRendererProps> = React.memo(
  function ApartmentRenderer({ rooms, doorways, windows }) {
    const activeRoomId = useEditorStore((s) => s.activeRoomId);
    const showCeiling = useEditorStore((s) => s.showCeiling);

    return (
      <group>
        {rooms.map((room) => {
          const isActive = activeRoomId === null || activeRoomId === room.id;
          const roomWindows = windows.filter((w) =>
            room.wallSegments.includes(w.wallId),
          );
          const roomDoorways = doorways.filter(
            (d) => d.roomA === room.id || d.roomB === room.id,
          );

          return (
            <group key={room.id}>
              <RoomRenderer
                room={room}
                doorways={roomDoorways}
                windows={roomWindows}
                isActive={isActive}
                showCeiling={showCeiling}
              />
              {/* Dim inactive rooms */}
              {!isActive && (
                <mesh position={[0, room.ceilingHeight / 2, 0]}>
                  <boxGeometry args={[0, 0, 0]} />
                  <meshBasicMaterial
                    transparent
                    opacity={0.3}
                    color="#000000"
                    depthWrite={false}
                  />
                </mesh>
              )}
            </group>
          );
        })}
      </group>
    );
  },
);
