import React, { useMemo } from 'react';
import { Button } from '@blackdog/ui';
import { useEditorStore } from '../store/editorStore';
import { useUndoStore } from '../store/undoStore';
import { RemoveObjectCommand } from '../commands/RemoveObjectCommand';

interface CostItem {
  objectId: string;
  name: string;
  variant: string;
  price: number;
  vendor: string;
  thumbnail?: string;
  category: string;
}

export const CostBreakdown: React.FC = React.memo(function CostBreakdown() {
  const objects = useEditorStore((s) => s.scene.objects);
  const execute = useUndoStore((s) => s.execute);

  // In a real implementation, we'd look up product details from a product catalog.
  // For now, we create placeholder cost items from scene objects.
  const items: CostItem[] = useMemo(() => {
    return objects
      .filter((o) => o.productVariantId)
      .map((o) => ({
        objectId: o.id,
        name: o.productVariantId ?? 'Unknown Item',
        variant: '',
        price: 0, // Would be resolved from product catalog
        vendor: 'Unknown',
        category: 'Furniture',
      }))
      .sort((a, b) => b.price - a.price);
  }, [objects]);

  // Category subtotals
  const categoryTotals = useMemo(() => {
    const totals = new Map<string, number>();
    for (const item of items) {
      totals.set(
        item.category,
        (totals.get(item.category) ?? 0) + item.price,
      );
    }
    return totals;
  }, [items]);

  const handleRemove = (objectId: string, name: string) => {
    const command = new RemoveObjectCommand(objectId, name);
    execute(command);
  };

  const formatCurrency = (amount: number) =>
    `$${amount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

  if (items.length === 0) {
    return (
      <div
        style={{
          padding: '16px',
          textAlign: 'center',
          color: '#999',
          fontSize: 13,
        }}
      >
        No items placed yet
      </div>
    );
  }

  return (
    <div
      style={{
        maxHeight: 300,
        overflow: 'auto',
        borderTop: '1px solid #f0f0f0',
      }}
    >
      {/* Category subtotals */}
      {Array.from(categoryTotals.entries()).map(([category, total]) => (
        <div
          key={category}
          style={{
            padding: '6px 16px',
            background: '#f9fafb',
            fontSize: 12,
            fontWeight: 600,
            color: '#666',
            display: 'flex',
            justifyContent: 'space-between',
          }}
        >
          <span>{category}</span>
          <span>{formatCurrency(total)}</span>
        </div>
      ))}

      {/* Item rows */}
      {items.map((item) => (
        <div
          key={item.objectId}
          style={{
            display: 'flex',
            alignItems: 'center',
            padding: '8px 16px',
            gap: 8,
            borderBottom: '1px solid #f0f0f0',
            fontSize: 12,
          }}
        >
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
                style={{ width: '100%', height: '100%', objectFit: 'cover' }}
              />
            )}
          </div>

          {/* Name + variant */}
          <div style={{ flex: 1, minWidth: 0 }}>
            <div
              style={{
                fontWeight: 500,
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
            >
              {item.name}
            </div>
            {item.variant && (
              <div style={{ color: '#999', fontSize: 11 }}>{item.variant}</div>
            )}
          </div>

          {/* Vendor */}
          <span style={{ color: '#999', fontSize: 11, flexShrink: 0 }}>
            {item.vendor}
          </span>

          {/* Price */}
          <span style={{ fontWeight: 600, minWidth: 60, textAlign: 'right' }}>
            {formatCurrency(item.price)}
          </span>

          {/* Remove button */}
          <Button
            variant="ghost"
            size="sm"
            onClick={() => handleRemove(item.objectId, item.name)}
            title="Remove item"
          >
            x
          </Button>
        </div>
      ))}
    </div>
  );
});
