import React from 'react';
import { Html } from '@react-three/drei';
import { useBudget } from '../hooks/useBudget';

interface BudgetWarningProps {
  /** Position in 3D space (above the item being placed). */
  position: [number, number, number];
  /** Price of the item about to be placed. */
  itemPrice: number;
}

/**
 * Over-budget overlay that appears as a red tint / warning tooltip
 * when placing an item would exceed the set budget.
 */
export const BudgetWarning: React.FC<BudgetWarningProps> = React.memo(
  function BudgetWarning({ position, itemPrice }) {
    const { total, budget, isOverBudget } = useBudget();

    if (budget === null) return null;

    const wouldExceed = total + itemPrice > budget;
    const overBy = total + itemPrice - budget;

    if (!wouldExceed && !isOverBudget) return null;

    const formatCurrency = (amount: number) =>
      `$${Math.abs(amount).toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`;

    return (
      <group position={position}>
        {/* Red tint sphere around item */}
        <mesh>
          <sphereGeometry args={[0.5, 16, 16]} />
          <meshBasicMaterial
            color="#ff0000"
            transparent
            opacity={0.15}
            depthWrite={false}
          />
        </mesh>

        {/* Warning tooltip */}
        <Html center style={{ pointerEvents: 'none' }}>
          <div
            style={{
              background: '#dc2626',
              color: '#fff',
              padding: '4px 10px',
              borderRadius: 6,
              fontSize: 12,
              fontWeight: 600,
              whiteSpace: 'nowrap',
              boxShadow: '0 2px 8px rgba(0,0,0,0.3)',
            }}
          >
            Over budget by {formatCurrency(overBy)}
          </div>
        </Html>
      </group>
    );
  },
);
