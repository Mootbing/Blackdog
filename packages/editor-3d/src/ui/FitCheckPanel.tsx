import React from 'react';
import { Badge, Button } from '@blackdog/ui';
import type { FitCheckResult } from '@blackdog/types';

interface FitCheckPanelProps {
  results: FitCheckResult[];
  onDismiss: (itemId: string) => void;
  onClose: () => void;
}

export const FitCheckPanel: React.FC<FitCheckPanelProps> = React.memo(
  function FitCheckPanel({ results, onDismiss, onClose }) {
    const failingItems = results.filter((r) => !r.fits);

    if (failingItems.length === 0) return null;

    return (
      <div
        style={{
          position: 'absolute',
          top: 60,
          right: 16,
          width: 340,
          background: '#fff',
          borderRadius: 12,
          boxShadow: '0 4px 24px rgba(0,0,0,0.15)',
          zIndex: 60,
          overflow: 'hidden',
        }}
      >
        <div
          style={{
            padding: '12px 16px',
            background: '#fef2f2',
            borderBottom: '1px solid #fecaca',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <div>
            <h3
              style={{
                margin: 0,
                fontSize: 14,
                fontWeight: 600,
                color: '#dc2626',
              }}
            >
              Fit Check Warnings
            </h3>
            <p style={{ margin: '2px 0 0', fontSize: 12, color: '#9a3412' }}>
              {failingItems.length} item(s) may not fit through doorways
            </p>
          </div>
          <button
            onClick={onClose}
            style={{
              background: 'none',
              border: 'none',
              fontSize: 16,
              cursor: 'pointer',
              color: '#999',
            }}
          >
            x
          </button>
        </div>

        <div style={{ maxHeight: 300, overflow: 'auto' }}>
          {failingItems.map((result) => (
            <div
              key={result.itemId}
              style={{
                padding: '12px 16px',
                borderBottom: '1px solid #f0f0f0',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  marginBottom: 6,
                }}
              >
                <span style={{ fontWeight: 500, fontSize: 13 }}>
                  {result.itemName}
                </span>
                <Badge variant="destructive">Won't fit</Badge>
              </div>

              <div style={{ fontSize: 12, color: '#666', marginBottom: 4 }}>
                Dimensions: {result.boxDimensions.width}" W x{' '}
                {result.boxDimensions.height}" H x{' '}
                {result.boxDimensions.depth}" D
              </div>

              {result.bottleneckDoorway && (
                <div style={{ fontSize: 12, color: '#dc2626', marginBottom: 4 }}>
                  Bottleneck: {result.bottleneckDoorway.doorwayName} (
                  {result.bottleneckDoorway.width}" x{' '}
                  {result.bottleneckDoorway.height}")
                </div>
              )}

              <div style={{ fontSize: 11, color: '#999', marginBottom: 6 }}>
                Orientations tried:{' '}
                {result.triedOrientations.map((o, i) => (
                  <span key={i}>
                    {o.dims[0]}"x{o.dims[1]}"{' '}
                    {o.fits ? '(fits)' : '(no)'}
                    {i < result.triedOrientations.length - 1 ? ', ' : ''}
                  </span>
                ))}
              </div>

              <Button
                variant="ghost"
                size="sm"
                onClick={() => onDismiss(result.itemId)}
              >
                Dismiss (might still work)
              </Button>
            </div>
          ))}
        </div>
      </div>
    );
  },
);
