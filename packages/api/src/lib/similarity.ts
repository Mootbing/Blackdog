/**
 * Similarity matching helpers for product dimensions and tags.
 */

export interface Dimensions {
  width?: number | null;
  height?: number | null;
  depth?: number | null;
}

/**
 * Check whether two sets of dimensions are within a given relative tolerance.
 * Returns true if all present dimensions match within the tolerance percentage.
 *
 * @param a - First set of dimensions
 * @param b - Second set of dimensions
 * @param tolerance - Relative tolerance (0.15 = 15%)
 */
export function dimensionMatch(
  a: Dimensions,
  b: Dimensions,
  tolerance: number,
): boolean {
  const pairs: [number | null | undefined, number | null | undefined][] = [
    [a.width, b.width],
    [a.height, b.height],
    [a.depth, b.depth],
  ];

  for (const [va, vb] of pairs) {
    if (va != null && vb != null) {
      const avg = (va + vb) / 2;
      if (avg === 0) continue;
      if (Math.abs(va - vb) / avg > tolerance) {
        return false;
      }
    }
  }

  return true;
}

/**
 * Compute the Jaccard-like overlap score between two tag arrays.
 * Returns a value between 0 and 1.
 */
export function tagOverlapScore(tagsA: string[], tagsB: string[]): number {
  if (tagsA.length === 0 && tagsB.length === 0) return 1;
  if (tagsA.length === 0 || tagsB.length === 0) return 0;

  const setA = new Set(tagsA.map((t) => t.toLowerCase()));
  const setB = new Set(tagsB.map((t) => t.toLowerCase()));

  let intersection = 0;
  for (const tag of setA) {
    if (setB.has(tag)) intersection++;
  }

  const union = new Set([...setA, ...setB]).size;
  return union === 0 ? 0 : intersection / union;
}

export interface SimilarProductCandidate {
  id: string;
  category: string;
  tags: string[];
  priceMin: number;
  priceMax: number;
  dimWidth: number | null;
  dimHeight: number | null;
  dimDepth: number | null;
}

/**
 * Find similar products from a list of candidates, ranked by combined
 * dimension match and tag overlap.
 */
export function findSimilarProducts(
  source: SimilarProductCandidate,
  candidates: SimilarProductCandidate[],
  options: {
    dimTolerance?: number;
    priceRange?: number;
    maxResults?: number;
  } = {},
): SimilarProductCandidate[] {
  const { dimTolerance = 0.15, priceRange = 0.3, maxResults = 10 } = options;

  const sourceMidPrice = (source.priceMin + source.priceMax) / 2;

  return candidates
    .filter((c) => c.id !== source.id)
    .filter((c) => c.category === source.category)
    .filter((c) => {
      // Price within range
      const candidateMidPrice = (c.priceMin + c.priceMax) / 2;
      if (sourceMidPrice === 0) return true;
      return (
        Math.abs(candidateMidPrice - sourceMidPrice) / sourceMidPrice <=
        priceRange
      );
    })
    .filter((c) =>
      dimensionMatch(
        { width: source.dimWidth, height: source.dimHeight, depth: source.dimDepth },
        { width: c.dimWidth, height: c.dimHeight, depth: c.dimDepth },
        dimTolerance,
      ),
    )
    .map((c) => ({
      product: c,
      score: tagOverlapScore(source.tags, c.tags),
    }))
    .sort((a, b) => b.score - a.score)
    .slice(0, maxResults)
    .map((r) => r.product);
}
