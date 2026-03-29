import React, { useState, useCallback } from 'react';
import { Html } from '@react-three/drei';
import type { ThreeEvent } from '@react-three/fiber';
import type { FloorMaterial } from '@blackdog/types';
import { useEditorStore } from '../store/editorStore';
import { useUndoStore } from '../store/undoStore';
import { SetFloorMaterialCommand } from '../commands/SetFloorMaterialCommand';
import { FLOOR_PRESETS } from './presets';

interface FloorPickerProps {
  active: boolean;
}

export const FloorPicker: React.FC<FloorPickerProps> = React.memo(
  function FloorPicker({ active }) {
    const scene = useEditorStore((s) => s.scene);
    const execute = useUndoStore((s) => s.execute);

    const [selectedFloor, setSelectedFloor] = useState<{
      roomId: string;
      position: [number, number, number];
    } | null>(null);

    const handleFloorClick = useCallback(
      (e: ThreeEvent<MouseEvent>) => {
        if (!active) return;
        e.stopPropagation();

        // Check if clicked on a floor mesh
        const { type, roomId } = e.object.userData as {
          type?: string;
          roomId?: string;
        };

        if (type !== 'floor' || !roomId) return;

        setSelectedFloor({
          roomId,
          position: [e.point.x, 0.01, e.point.z],
        });
      },
      [active],
    );

    const handleSelectPreset = useCallback(
      (presetId: string) => {
        if (!selectedFloor) return;

        const preset = FLOOR_PRESETS.find((p) => p.id === presetId);
        if (!preset) return;

        const room = scene.rooms.find((r) => r.id === selectedFloor.roomId);
        if (!room) return;

        const previousMaterial: FloorMaterial = room.floorMaterial;
        const newMaterial: FloorMaterial = {
          type: preset.type,
          textureSetId: preset.textureSetId,
          tileScale: preset.realWorldScale,
        };

        const command = new SetFloorMaterialCommand(
          selectedFloor.roomId,
          previousMaterial,
          newMaterial,
        );
        execute(command);
        setSelectedFloor(null);
      },
      [selectedFloor, scene.rooms, execute],
    );

    const handleCancel = useCallback(() => {
      setSelectedFloor(null);
    }, []);

    if (!active) return null;

    return (
      <group onClick={handleFloorClick}>
        {selectedFloor && (
          <Html position={selectedFloor.position} center>
            <div
              style={{
                background: '#fff',
                borderRadius: 12,
                padding: 16,
                boxShadow: '0 4px 24px rgba(0,0,0,0.15)',
                width: 320,
                maxHeight: 400,
                overflow: 'auto',
              }}
            >
              <h3 style={{ margin: '0 0 12px', fontSize: 14, fontWeight: 600 }}>
                Floor Material
              </h3>

              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(3, 1fr)',
                  gap: 8,
                }}
              >
                {FLOOR_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    onClick={() => handleSelectPreset(preset.id)}
                    style={{
                      padding: 0,
                      border: '2px solid transparent',
                      borderRadius: 8,
                      cursor: 'pointer',
                      background: '#f5f5f5',
                      overflow: 'hidden',
                    }}
                  >
                    <div
                      style={{
                        width: '100%',
                        height: 60,
                        background: '#ddd',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: 10,
                        color: '#666',
                      }}
                    >
                      {preset.thumbnail ? (
                        <img
                          src={preset.thumbnail}
                          alt={preset.name}
                          style={{
                            width: '100%',
                            height: '100%',
                            objectFit: 'cover',
                          }}
                        />
                      ) : (
                        preset.subtype
                      )}
                    </div>
                    <div
                      style={{
                        padding: '4px 6px',
                        fontSize: 10,
                        fontWeight: 500,
                        textAlign: 'center',
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                      }}
                    >
                      {preset.name}
                    </div>
                  </button>
                ))}
              </div>

              <div style={{ textAlign: 'right', marginTop: 12 }}>
                <button
                  onClick={handleCancel}
                  style={{
                    padding: '6px 12px',
                    borderRadius: 6,
                    border: '1px solid #ddd',
                    background: '#fff',
                    cursor: 'pointer',
                    fontSize: 12,
                  }}
                >
                  Cancel
                </button>
              </div>
            </div>
          </Html>
        )}
      </group>
    );
  },
);
