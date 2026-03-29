import React, { useCallback } from 'react';
import { Button, Badge } from '@blackdog/ui';

interface SuggestionItem {
  productId: string;
  variantId: string;
  name: string;
  price: number;
  thumbnail?: string;
  dimensions: { width: number; height: number; depth: number };
  vendor: string;
}

interface SuggestionsPanelProps {
  /** Original item name for context. */
  originalItemName: string;
  /** List of alternative suggestions. */
  suggestions: SuggestionItem[];
  /** Called when user chooses to swap to an alternative. */
  onSwap: (item: SuggestionItem) => void;
  /** Close the panel. */
  onClose: () => void;
}

function formatDimensions(dims: {
  width: number;
  height: number;
  depth: number;
}): string {
  return `${dims.width}" W x ${dims.height}" H x ${dims.depth}" D`;
}

export const SuggestionsPanel: React.FC<SuggestionsPanelProps> = React.memo(
  function SuggestionsPanel({ originalItemName, suggestions, onSwap, onClose }) {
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
          width: 400,
          maxHeight: '70vh',
          overflow: 'auto',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: 16,
          }}
        >
          <div>
            <h3 style={{ margin: 0, fontSize: 16, fontWeight: 600 }}>
              Alternatives
            </h3>
            <p style={{ margin: '4px 0 0', fontSize: 12, color: '#666' }}>
              Replacements for {originalItemName}
            </p>
          </div>
          <button
            onClick={onClose}
            style={{
              background: 'none',
              border: 'none',
              fontSize: 18,
              cursor: 'pointer',
              color: '#999',
              padding: 4,
            }}
          >
            x
          </button>
        </div>

        {suggestions.length === 0 ? (
          <p style={{ color: '#999', textAlign: 'center', padding: 24 }}>
            No alternatives found
          </p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {suggestions.map((item) => (
              <div
                key={item.variantId}
                style={{
                  display: 'flex',
                  gap: 12,
                  padding: 12,
                  border: '1px solid #e5e7eb',
                  borderRadius: 8,
                  alignItems: 'center',
                }}
              >
                {/* Thumbnail */}
                <div
                  style={{
                    width: 64,
                    height: 64,
                    borderRadius: 6,
                    background: '#f0f0f0',
                    flexShrink: 0,
                    overflow: 'hidden',
                  }}
                >
                  {item.thumbnail && (
                    <img
                      src={item.thumbnail}
                      alt=""
                      style={{
                        width: '100%',
                        height: '100%',
                        objectFit: 'cover',
                      }}
                    />
                  )}
                </div>

                {/* Details */}
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div
                    style={{
                      fontWeight: 500,
                      fontSize: 13,
                      marginBottom: 4,
                    }}
                  >
                    {item.name}
                  </div>
                  <div style={{ fontSize: 11, color: '#666', marginBottom: 4 }}>
                    {formatDimensions(item.dimensions)}
                  </div>
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 6,
                    }}
                  >
                    <span style={{ fontWeight: 600, fontSize: 14 }}>
                      ${item.price.toLocaleString()}
                    </span>
                    <Badge variant="outline">{item.vendor}</Badge>
                  </div>
                </div>

                {/* Swap button */}
                <Button
                  variant="default"
                  size="sm"
                  onClick={() => onSwap(item)}
                >
                  Swap
                </Button>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  },
);
