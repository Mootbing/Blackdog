import React, { useState, useCallback } from 'react';
import { Html } from '@react-three/drei';
import type { ThreeEvent } from '@react-three/fiber';
import { ColorPicker } from '@blackdog/ui';
import type { WallMaterial } from '@blackdog/types';
import { useEditorStore } from '../store/editorStore';
import { useUndoStore } from '../store/undoStore';
import { PaintWallCommand } from '../commands/PaintWallCommand';

interface WallPainterProps {
  active: boolean;
}

const FINISH_OPTIONS: { label: string; value: WallMaterial['finish']; roughness: number }[] = [
  { label: 'Matte', value: 'matte', roughness: 0.9 },
  { label: 'Satin', value: 'satin', roughness: 0.7 },
  { label: 'Gloss', value: 'gloss', roughness: 0.3 },
];

export const WallPainter: React.FC<WallPainterProps> = React.memo(
  function WallPainter({ active }) {
    const scene = useEditorStore((s) => s.scene);
    const execute = useUndoStore((s) => s.execute);

    const [selectedWall, setSelectedWall] = useState<{
      roomId: string;
      wallId: string;
      position: [number, number, number];
    } | null>(null);

    const [color, setColor] = useState('#ffffff');
    const [finish, setFinish] = useState<WallMaterial['finish']>('matte');

    const handleWallClick = useCallback(
      (e: ThreeEvent<MouseEvent>) => {
        if (!active) return;
        e.stopPropagation();

        const { roomId, wallId, type } = e.object.userData as {
          type?: string;
          roomId?: string;
          wallId?: string;
        };

        if (type !== 'wall' || !roomId || !wallId) return;

        setSelectedWall({
          roomId,
          wallId,
          position: [e.point.x, e.point.y, e.point.z],
        });

        // Pre-fill with current wall color
        const room = scene.rooms.find((r) => r.id === roomId);
        if (room) {
          const existing = room.wallMaterials[wallId];
          if (existing) {
            setColor(existing.color);
            setFinish(existing.finish);
          }
        }
      },
      [active, scene.rooms],
    );

    const handleApply = useCallback(() => {
      if (!selectedWall) return;

      const room = scene.rooms.find((r) => r.id === selectedWall.roomId);
      const previousMaterial: WallMaterial = room?.wallMaterials[selectedWall.wallId] ?? {
        color: '#f5f5f5',
        finish: 'matte',
      };

      const newMaterial: WallMaterial = { color, finish };

      const command = new PaintWallCommand(
        selectedWall.roomId,
        selectedWall.wallId,
        previousMaterial,
        newMaterial,
      );
      execute(command);

      setSelectedWall(null);
    }, [selectedWall, color, finish, scene.rooms, execute]);

    const handleCancel = useCallback(() => {
      setSelectedWall(null);
    }, []);

    if (!active) return null;

    return (
      <group onClick={handleWallClick}>
        {selectedWall && (
          <Html position={selectedWall.position} center>
            <div
              style={{
                background: '#fff',
                borderRadius: 12,
                padding: 16,
                boxShadow: '0 4px 24px rgba(0,0,0,0.15)',
                width: 240,
              }}
            >
              <h3 style={{ margin: '0 0 12px', fontSize: 14, fontWeight: 600 }}>
                Paint Wall
              </h3>

              <ColorPicker value={color} onChange={setColor} />

              <div style={{ marginTop: 12 }}>
                <label
                  style={{
                    display: 'block',
                    fontSize: 12,
                    fontWeight: 500,
                    marginBottom: 6,
                    color: '#666',
                  }}
                >
                  Finish
                </label>
                <div style={{ display: 'flex', gap: 4 }}>
                  {FINISH_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      onClick={() => setFinish(opt.value)}
                      style={{
                        flex: 1,
                        padding: '6px 8px',
                        borderRadius: 6,
                        border:
                          finish === opt.value
                            ? '2px solid #2196f3'
                            : '1px solid #ddd',
                        background: finish === opt.value ? '#e3f2fd' : '#fff',
                        cursor: 'pointer',
                        fontSize: 12,
                      }}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Preview swatch */}
              <div
                style={{
                  marginTop: 12,
                  height: 40,
                  borderRadius: 8,
                  background: color,
                  border: '1px solid #e5e7eb',
                }}
              />

              <div
                style={{
                  display: 'flex',
                  gap: 8,
                  marginTop: 12,
                  justifyContent: 'flex-end',
                }}
              >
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
                <button
                  onClick={handleApply}
                  style={{
                    padding: '6px 12px',
                    borderRadius: 6,
                    border: 'none',
                    background: '#2196f3',
                    color: '#fff',
                    cursor: 'pointer',
                    fontSize: 12,
                  }}
                >
                  Apply
                </button>
              </div>
            </div>
          </Html>
        )}
      </group>
    );
  },
);
