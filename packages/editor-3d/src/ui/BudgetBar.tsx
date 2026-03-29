import React, { useState } from 'react';
import { ProgressBar } from '@blackdog/ui';
import { useBudget } from '../hooks/useBudget';
import { CostBreakdown } from './CostBreakdown';

export const BudgetBar: React.FC = React.memo(function BudgetBar() {
  const { total, budget, remaining, percentage, isOverBudget } = useBudget();
  const [expanded, setExpanded] = useState(false);

  const formatCurrency = (amount: number) =>
    `$${amount.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`;

  return (
    <div
      style={{
        position: 'absolute',
        bottom: 0,
        left: 220,
        right: 0,
        background: 'rgba(255,255,255,0.95)',
        borderTop: '1px solid #e5e7eb',
        zIndex: 40,
        backdropFilter: 'blur(8px)',
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          padding: '8px 16px',
          gap: 12,
          cursor: 'pointer',
        }}
        onClick={() => setExpanded((prev) => !prev)}
      >
        <span style={{ fontSize: 13, fontWeight: 600, color: '#333' }}>
          Total: {formatCurrency(total)}
          {budget !== null && (
            <span style={{ color: '#666', fontWeight: 400 }}>
              {' '}
              / {formatCurrency(budget)} budget
            </span>
          )}
        </span>

        {budget !== null && (
          <div style={{ flex: 1, maxWidth: 300 }}>
            <ProgressBar
              value={Math.min(percentage, 100)}
              max={100}
            />
          </div>
        )}

        {budget !== null && remaining !== null && (
          <span
            style={{
              fontSize: 12,
              color: isOverBudget ? '#dc2626' : '#16a34a',
              fontWeight: 500,
            }}
          >
            {isOverBudget
              ? `Over by ${formatCurrency(Math.abs(remaining))}`
              : `${formatCurrency(remaining)} remaining`}
          </span>
        )}

        <button
          style={{
            background: 'none',
            border: 'none',
            cursor: 'pointer',
            fontSize: 14,
            color: '#666',
            padding: '2px 4px',
            transform: expanded ? 'rotate(180deg)' : 'rotate(0deg)',
            transition: 'transform 0.2s',
          }}
        >
          {'\u25B2'}
        </button>
      </div>

      {expanded && <CostBreakdown />}
    </div>
  );
});
