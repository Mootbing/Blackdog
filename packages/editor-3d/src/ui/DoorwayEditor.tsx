import React, { useState, useCallback } from 'react';
import { Button, Input } from '@blackdog/ui';
import type { Doorway } from '@blackdog/types';

interface DoorwayEditorProps {
  doorway: Doorway;
  onSave: (doorway: Doorway) => void;
  onCancel: () => void;
}

export const DoorwayEditor: React.FC<DoorwayEditorProps> = React.memo(
  function DoorwayEditor({ doorway, onSave, onCancel }) {
    const [width, setWidth] = useState(String(doorway.width));
    const [height, setHeight] = useState(String(doorway.height));

    const handleSave = useCallback(() => {
      const w = parseFloat(width);
      const h = parseFloat(height);
      if (isNaN(w) || isNaN(h) || w <= 0 || h <= 0) return;

      onSave({
        ...doorway,
        width: w,
        height: h,
      });
    }, [doorway, width, height, onSave]);

    return (
      <div
        style={{
          position: 'absolute',
          top: '50%',
          left: '50%',
          transform: 'translate(-50%, -50%)',
          background: '#fff',
          borderRadius: 12,
          padding: 24,
          boxShadow: '0 8px 32px rgba(0,0,0,0.2)',
          zIndex: 100,
          width: 280,
        }}
      >
        <h3 style={{ margin: '0 0 16px', fontSize: 16, fontWeight: 600 }}>
          Edit Doorway
        </h3>

        <div style={{ marginBottom: 12 }}>
          <label
            style={{
              display: 'block',
              fontSize: 12,
              fontWeight: 500,
              marginBottom: 4,
              color: '#666',
            }}
          >
            Width (meters)
          </label>
          <Input
            value={width}
            onChange={(e) => setWidth(e.target.value)}
            type="number"
            step="0.01"
            min="0"
          />
        </div>

        <div style={{ marginBottom: 16 }}>
          <label
            style={{
              display: 'block',
              fontSize: 12,
              fontWeight: 500,
              marginBottom: 4,
              color: '#666',
            }}
          >
            Height (meters)
          </label>
          <Input
            value={height}
            onChange={(e) => setHeight(e.target.value)}
            type="number"
            step="0.01"
            min="0"
          />
        </div>

        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
          <Button variant="outline" onClick={onCancel}>
            Cancel
          </Button>
          <Button onClick={handleSave}>Save</Button>
        </div>
      </div>
    );
  },
);
