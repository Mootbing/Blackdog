import React, { useCallback } from 'react';
import { nanoid } from 'nanoid';
import { Button, Badge } from '@blackdog/ui';
import type { AIProductCard as AIProductCardData, SceneObject } from '@blackdog/types';
import { useUndoStore } from '../store/undoStore';
import { PlaceObjectCommand } from '../commands/PlaceObjectCommand';

interface ProductCardProps {
  product: AIProductCardData;
  /** Room ID to place the object in. */
  roomId?: string;
}

/**
 * Renders a product recommendation card with thumbnail, price, dimensions,
 * fit check status, and a "Place" button.
 */
export const ProductCard: React.FC<ProductCardProps> = React.memo(
  function ProductCard({ product, roomId }) {
    const execute = useUndoStore((s) => s.execute);

    const handlePlace = useCallback(() => {
      const obj: SceneObject = {
        id: nanoid(),
        productVariantId: product.variantId,
        modelId: undefined, // Would be resolved from product catalog
        position: { x: 0, y: 0, z: 0 },
        rotation: { x: 0, y: 0, z: 0 },
        scale: { x: 1, y: 1, z: 1 },
        roomId,
        visible: true,
        locked: false,
      };

      const command = new PlaceObjectCommand(obj, product.name);
      execute(command);
    }, [product, roomId, execute]);

    return (
      <div
        style={{
          border: '1px solid #e5e7eb',
          borderRadius: 8,
          overflow: 'hidden',
          background: '#fff',
          marginTop: 8,
        }}
      >
        {/* Thumbnail */}
        <div
          style={{
            height: 120,
            background: '#f5f5f5',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            overflow: 'hidden',
          }}
        >
          {product.thumbnail ? (
            <img
              src={product.thumbnail}
              alt={product.name}
              style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain' }}
            />
          ) : (
            <span style={{ color: '#999', fontSize: 12 }}>No image</span>
          )}
        </div>

        {/* Details */}
        <div style={{ padding: '8px 12px' }}>
          <div
            style={{
              fontWeight: 500,
              fontSize: 13,
              marginBottom: 4,
              lineHeight: 1.3,
            }}
          >
            {product.name}
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              marginBottom: 4,
            }}
          >
            <span style={{ fontWeight: 700, fontSize: 15 }}>
              ${product.price.toLocaleString()}
            </span>
            <Badge variant="outline">{product.vendor}</Badge>
          </div>

          <div style={{ fontSize: 11, color: '#666', marginBottom: 6 }}>
            {product.dimensions.width}" W x {product.dimensions.height}" H x{' '}
            {product.dimensions.depth}" D
          </div>

          {/* Fit check status */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 4,
              marginBottom: 8,
              fontSize: 11,
            }}
          >
            {product.fitsThrough ? (
              <span style={{ color: '#16a34a' }}>Fits through doorways</span>
            ) : (
              <span style={{ color: '#dc2626' }}>
                Won't fit: {product.bottleneckDoorway}
              </span>
            )}
          </div>

          <div style={{ display: 'flex', gap: 6 }}>
            <Button variant="default" size="sm" onClick={handlePlace}>
              Place
            </Button>
            <Button variant="ghost" size="sm">
              More like this
            </Button>
          </div>
        </div>
      </div>
    );
  },
);
