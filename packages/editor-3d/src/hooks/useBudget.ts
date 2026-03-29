import { useMemo } from 'react';
import { useEditorStore } from '../store/editorStore';

export interface BudgetInfo {
  /** Total cost of all placed items. */
  total: number;
  /** Budget limit (null if no budget set). */
  budget: number | null;
  /** Remaining budget (null if no budget set). */
  remaining: number | null;
  /** Percentage of budget used (0-100+). */
  percentage: number;
  /** Whether the total exceeds the budget. */
  isOverBudget: boolean;
}

/**
 * Computes budget information from placed items and the budget setting.
 *
 * In a full implementation, item prices would be resolved from the product catalog
 * via the product variant ID. For now, we compute based on what's available.
 */
export function useBudget(): BudgetInfo {
  const budget = useEditorStore((s) => s.budget);
  const objects = useEditorStore((s) => s.scene.objects);

  return useMemo(() => {
    // Sum up prices from placed items.
    // In production, each object's productVariantId would map to a price lookup.
    // For now, we track objects that have product variant IDs.
    const total = objects
      .filter((o) => o.productVariantId)
      .reduce((_sum, _obj) => {
        // Price would come from a product catalog lookup:
        // const price = productCatalog.getPrice(obj.productVariantId);
        return _sum + 0; // Placeholder until product catalog is integrated
      }, 0);

    const remaining = budget !== null ? budget - total : null;
    const percentage = budget !== null && budget > 0 ? (total / budget) * 100 : 0;
    const isOverBudget = budget !== null && total > budget;

    return {
      total,
      budget,
      remaining,
      percentage,
      isOverBudget,
    };
  }, [budget, objects]);
}
