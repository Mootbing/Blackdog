import React, { useMemo } from 'react';
import { Badge } from '@blackdog/ui';
import type { DeliveryTimeline as DeliveryTimelineType } from '@blackdog/types';

interface DeliveryTimelineProps {
  timeline: DeliveryTimelineType;
}

function formatDate(date: Date | null): string {
  if (!date) return 'Unknown';
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  });
}

function daysBetween(a: Date, b: Date): number {
  return Math.ceil(
    (b.getTime() - a.getTime()) / (1000 * 60 * 60 * 24),
  );
}

export const DeliveryTimeline: React.FC<DeliveryTimelineProps> = React.memo(
  function DeliveryTimeline({ timeline }) {
    const today = useMemo(() => new Date(), []);

    const totalDays = useMemo(() => {
      if (!timeline.lastArrival) return 0;
      return daysBetween(today, timeline.lastArrival);
    }, [today, timeline.lastArrival]);

    if (timeline.items.length === 0) {
      return (
        <div style={{ padding: 16, color: '#999', fontSize: 13 }}>
          No delivery estimates available
        </div>
      );
    }

    return (
      <div
        style={{
          padding: 16,
          background: '#fff',
          borderRadius: 8,
          border: '1px solid #e5e7eb',
        }}
      >
        <h4 style={{ margin: '0 0 12px', fontSize: 14, fontWeight: 600 }}>
          Delivery Timeline
        </h4>

        {/* Summary */}
        <div style={{ fontSize: 12, color: '#666', marginBottom: 12 }}>
          {timeline.allEstimated ? (
            <span>
              All items arrive by{' '}
              <strong>{formatDate(timeline.lastArrival)}</strong> (
              {totalDays} days)
            </span>
          ) : (
            <span>
              Some items have unknown delivery dates
            </span>
          )}
        </div>

        {/* Timeline bar */}
        <div
          style={{
            position: 'relative',
            height: 32,
            background: '#f0f0f0',
            borderRadius: 4,
            marginBottom: 12,
            overflow: 'hidden',
          }}
        >
          {/* Today marker */}
          <div
            style={{
              position: 'absolute',
              left: 0,
              top: 0,
              bottom: 0,
              width: 2,
              background: '#2196f3',
            }}
          />

          {/* Item dots */}
          {timeline.items.map((item) => {
            if (!item.estimatedArrival) return null;
            const itemDays = daysBetween(today, item.estimatedArrival);
            const position =
              totalDays > 0
                ? Math.min(95, Math.max(5, (itemDays / totalDays) * 100))
                : 50;

            const isBottleneck =
              timeline.bottleneckItem?.productVariantId ===
              item.productVariantId;

            return (
              <div
                key={item.productVariantId}
                style={{
                  position: 'absolute',
                  left: `${position}%`,
                  top: '50%',
                  transform: 'translate(-50%, -50%)',
                  width: 10,
                  height: 10,
                  borderRadius: '50%',
                  background: isBottleneck ? '#f59e0b' : '#2196f3',
                  border: '2px solid #fff',
                  boxShadow: '0 1px 3px rgba(0,0,0,0.2)',
                }}
                title={`${item.vendorName}: ${formatDate(item.estimatedArrival)}`}
              />
            );
          })}
        </div>

        {/* Bottleneck item */}
        {timeline.bottleneckItem && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              padding: '8px 12px',
              background: '#fffbeb',
              borderRadius: 6,
              border: '1px solid #fde68a',
              fontSize: 12,
            }}
          >
            <Badge variant="outline">Bottleneck</Badge>
            <span>
              {timeline.bottleneckItem.vendorName} item arrives{' '}
              {formatDate(timeline.bottleneckItem.estimatedArrival)}
            </span>
          </div>
        )}
      </div>
    );
  },
);
