import React, { useCallback } from 'react';
import { Button } from '@blackdog/ui';
import { useEditorStore } from '../store/editorStore';

export const MeasureToolbar: React.FC = React.memo(function MeasureToolbar() {
  const showMeasurements = useEditorStore((s) => s.showMeasurements);
  const measurementUnit = useEditorStore((s) => s.measurementUnit);
  const setShowMeasurements = useEditorStore((s) => s.setShowMeasurements);
  const setMeasurementUnit = useEditorStore((s) => s.setMeasurementUnit);
  const clearMeasurements = useEditorStore((s) => s.clearMeasurements);
  const measurementCount = useEditorStore(
    (s) => s.scene.measurements.length,
  );

  const toggleUnit = useCallback(() => {
    setMeasurementUnit(measurementUnit === 'metric' ? 'imperial' : 'metric');
  }, [measurementUnit, setMeasurementUnit]);

  return (
    <div
      style={{
        position: 'absolute',
        top: 56,
        left: '50%',
        transform: 'translateX(-50%)',
        background: 'rgba(255,255,255,0.95)',
        borderRadius: 8,
        padding: '6px 12px',
        display: 'flex',
        alignItems: 'center',
        gap: 8,
        boxShadow: '0 2px 12px rgba(0,0,0,0.1)',
        zIndex: 45,
        fontSize: 12,
        backdropFilter: 'blur(8px)',
      }}
    >
      <span style={{ fontWeight: 600, color: '#333' }}>
        Measurement Tool
      </span>

      <div
        style={{
          width: 1,
          height: 20,
          background: '#e5e7eb',
        }}
      />

      {/* Unit toggle */}
      <button
        onClick={toggleUnit}
        style={{
          background: '#f0f0f0',
          border: '1px solid #ddd',
          borderRadius: 4,
          padding: '3px 8px',
          cursor: 'pointer',
          fontSize: 11,
          fontWeight: 500,
        }}
      >
        {measurementUnit === 'metric' ? 'Metric (m)' : 'Imperial (ft)'}
      </button>

      {/* Show/hide */}
      <button
        onClick={() => setShowMeasurements(!showMeasurements)}
        style={{
          background: showMeasurements ? '#e3f2fd' : '#f0f0f0',
          border: '1px solid #ddd',
          borderRadius: 4,
          padding: '3px 8px',
          cursor: 'pointer',
          fontSize: 11,
        }}
      >
        {showMeasurements ? 'Hide' : 'Show'}
      </button>

      {/* Clear all */}
      <Button
        variant="ghost"
        size="sm"
        onClick={clearMeasurements}
        disabled={measurementCount === 0}
      >
        Clear All ({measurementCount})
      </Button>
    </div>
  );
});
