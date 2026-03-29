import React, { useState, useCallback } from 'react';
import { nanoid } from 'nanoid';
import { Button, Badge } from '@blackdog/ui';
import type { AIProposal, AIProductCard, SceneObject } from '@blackdog/types';
import { useUndoStore } from '../store/undoStore';
import { PlaceObjectCommand } from '../commands/PlaceObjectCommand';
import { BatchCommand } from '../commands/BatchCommand';

interface ProposalCardProps {
  proposal: AIProposal;
  roomId?: string;
}

/**
 * Multi-item proposal card.
 * Shows a list of products in a grouped card with a total price.
 * Individual items can be deselected before placing all.
 */
export const ProposalCard: React.FC<ProposalCardProps> = React.memo(
  function ProposalCard({ proposal, roomId }) {
    const execute = useUndoStore((s) => s.execute);
    const [selected, setSelected] = useState<Set<string>>(
      new Set(proposal.items.map((i) => i.variantId)),
    );

    const toggleItem = useCallback((variantId: string) => {
      setSelected((prev) => {
        const next = new Set(prev);
        if (next.has(variantId)) {
          next.delete(variantId);
        } else {
          next.add(variantId);
        }
        return next;
      });
    }, []);

    const handlePlaceAll = useCallback(() => {
      const commands = proposal.items
        .filter((item) => selected.has(item.variantId))
        .map((item) => {
          const obj: SceneObject = {
            id: nanoid(),
            productVariantId: item.variantId,
            modelId: undefined,
            position: { x: 0, y: 0, z: 0 },
            rotation: { x: 0, y: 0, z: 0 },
            scale: { x: 1, y: 1, z: 1 },
            roomId,
            visible: true,
            locked: false,
          };
          return new PlaceObjectCommand(obj, item.name);
        });

      if (commands.length > 0) {
        const batch = new BatchCommand(commands, `Place ${commands.length} items`);
        execute(batch);
      }
    }, [proposal.items, selected, roomId, execute]);

    const selectedTotal = proposal.items
      .filter((i) => selected.has(i.variantId))
      .reduce((sum, i) => sum + i.price, 0);

    return (
      <div
        style={{
          border: '1px solid #e5e7eb',
          borderRadius: 8,
          background: '#fff',
          marginTop: 8,
          overflow: 'hidden',
        }}
      >
        {/* Header */}
        <div
          style={{
            padding: '8px 12px',
            background: '#f9fafb',
            borderBottom: '1px solid #e5e7eb',
          }}
        >
          <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 2 }}>
            {proposal.description}
          </div>
          <div style={{ fontSize: 12, color: '#666' }}>
            {selected.size} of {proposal.items.length} items selected
          </div>
        </div>

        {/* Item list */}
        <div>
          {proposal.items.map((item) => {
            const isSelected = selected.has(item.variantId);

            return (
              <div
                key={item.variantId}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  padding: '6px 12px',
                  borderBottom: '1px solid #f0f0f0',
                  opacity: isSelected ? 1 : 0.5,
                  cursor: 'pointer',
                }}
                onClick={() => toggleItem(item.variantId)}
              >
                {/* Checkbox */}
                <input
                  type="checkbox"
                  checked={isSelected}
                  onChange={() => toggleItem(item.variantId)}
                  style={{ flexShrink: 0 }}
                />

                {/* Thumbnail */}
                <div
                  style={{
                    width: 36,
                    height: 36,
                    borderRadius: 4,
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

                {/* Name */}
                <div style={{ flex: 1, fontSize: 12 }}>{item.name}</div>

                {/* Price */}
                <span style={{ fontSize: 12, fontWeight: 600 }}>
                  ${item.price.toLocaleString()}
                </span>
              </div>
            );
          })}
        </div>

        {/* Footer */}
        <div
          style={{
            padding: '8px 12px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            background: '#f9fafb',
          }}
        >
          <span style={{ fontWeight: 700, fontSize: 14 }}>
            Total: ${selectedTotal.toLocaleString()}
          </span>

          <Button
            variant="default"
            size="sm"
            onClick={handlePlaceAll}
            disabled={selected.size === 0}
          >
            Place All ({selected.size})
          </Button>
        </div>
      </div>
    );
  },
);
