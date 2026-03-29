import React, { useCallback } from 'react';
import { Button } from '@blackdog/ui';
import { useEditorStore } from '../store/editorStore';
import { useUndoStore } from '../store/undoStore';
import { TimeOfDayScrubber } from './TimeOfDayScrubber';
import type { TransformMode, ActiveTool } from '../store/editorStore';

interface ToolbarProps {
  onSave?: () => void;
  onShare?: () => void;
}

const TRANSFORM_MODES: { mode: TransformMode; label: string; icon: string }[] = [
  { mode: 'translate', label: 'Move', icon: '\u2725' },
  { mode: 'rotate', label: 'Rotate', icon: '\u21BB' },
  { mode: 'scale', label: 'Scale', icon: '\u2922' },
];

export const Toolbar: React.FC<ToolbarProps> = React.memo(function Toolbar({
  onSave,
  onShare,
}) {
  const transformMode = useEditorStore((s) => s.transformMode);
  const activeTool = useEditorStore((s) => s.activeTool);
  const setTransformMode = useEditorStore((s) => s.setTransformMode);
  const setActiveTool = useEditorStore((s) => s.setActiveTool);

  const canUndo = useUndoStore((s) => s.undoStack.length > 0);
  const canRedo = useUndoStore((s) => s.redoStack.length > 0);
  const undo = useUndoStore((s) => s.undo);
  const redo = useUndoStore((s) => s.redo);

  const handleToolChange = useCallback(
    (tool: ActiveTool) => {
      setActiveTool(tool);
    },
    [setActiveTool],
  );

  return (
    <div
      style={{
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        height: 48,
        background: 'rgba(255,255,255,0.95)',
        borderBottom: '1px solid #e5e7eb',
        display: 'flex',
        alignItems: 'center',
        padding: '0 12px',
        gap: 8,
        zIndex: 50,
        backdropFilter: 'blur(8px)',
      }}
    >
      {/* Save */}
      {onSave && (
        <Button variant="outline" size="sm" onClick={onSave}>
          Save
        </Button>
      )}

      {/* Divider */}
      <div
        style={{
          width: 1,
          height: 24,
          background: '#e5e7eb',
          margin: '0 4px',
        }}
      />

      {/* Undo / Redo */}
      <Button
        variant="ghost"
        size="sm"
        onClick={undo}
        disabled={!canUndo}
        title="Undo (Ctrl+Z)"
      >
        Undo
      </Button>
      <Button
        variant="ghost"
        size="sm"
        onClick={redo}
        disabled={!canRedo}
        title="Redo (Ctrl+Shift+Z)"
      >
        Redo
      </Button>

      {/* Divider */}
      <div
        style={{
          width: 1,
          height: 24,
          background: '#e5e7eb',
          margin: '0 4px',
        }}
      />

      {/* Transform modes */}
      {TRANSFORM_MODES.map(({ mode, label, icon }) => (
        <button
          key={mode}
          onClick={() => setTransformMode(mode)}
          title={label}
          style={{
            background:
              transformMode === mode ? '#e3f2fd' : 'transparent',
            border:
              transformMode === mode
                ? '1px solid #2196f3'
                : '1px solid transparent',
            borderRadius: 6,
            padding: '4px 10px',
            cursor: 'pointer',
            fontSize: 14,
            display: 'flex',
            alignItems: 'center',
            gap: 4,
          }}
        >
          <span>{icon}</span>
          <span style={{ fontSize: 12 }}>{label}</span>
        </button>
      ))}

      {/* Divider */}
      <div
        style={{
          width: 1,
          height: 24,
          background: '#e5e7eb',
          margin: '0 4px',
        }}
      />

      {/* Tools */}
      <button
        onClick={() =>
          handleToolChange(activeTool === 'measure' ? 'select' : 'measure')
        }
        style={{
          background:
            activeTool === 'measure' ? '#e3f2fd' : 'transparent',
          border:
            activeTool === 'measure'
              ? '1px solid #2196f3'
              : '1px solid transparent',
          borderRadius: 6,
          padding: '4px 10px',
          cursor: 'pointer',
          fontSize: 12,
        }}
        title="Measurement tool"
      >
        Measure
      </button>

      <button
        onClick={() =>
          handleToolChange(activeTool === 'paint' ? 'select' : 'paint')
        }
        style={{
          background:
            activeTool === 'paint' ? '#e3f2fd' : 'transparent',
          border:
            activeTool === 'paint'
              ? '1px solid #2196f3'
              : '1px solid transparent',
          borderRadius: 6,
          padding: '4px 10px',
          cursor: 'pointer',
          fontSize: 12,
        }}
        title="Paint wall tool"
      >
        Paint
      </button>

      {/* Spacer */}
      <div style={{ flex: 1 }} />

      {/* Time of Day */}
      <TimeOfDayScrubber />

      {/* Divider */}
      <div
        style={{
          width: 1,
          height: 24,
          background: '#e5e7eb',
          margin: '0 4px',
        }}
      />

      {/* Share */}
      {onShare && (
        <Button variant="outline" size="sm" onClick={onShare}>
          Share
        </Button>
      )}
    </div>
  );
});
