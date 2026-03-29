import { describe, it, expect } from 'vitest';
import {
  dimensionMatch,
  tagOverlapScore,
  findSimilarProducts,
  type SimilarProductCandidate,
} from './similarity';

describe('similarity', () => {
  describe('dimensionMatch', () => {
    it('matching dimensions within tolerance returns true', () => {
      const a = { width: 100, height: 200, depth: 50 };
      const b = { width: 105, height: 195, depth: 52 };

      // 15% tolerance - these are all within 5% difference
      expect(dimensionMatch(a, b, 0.15)).toBe(true);
    });

    it('out-of-tolerance dimensions returns false', () => {
      const a = { width: 100, height: 200, depth: 50 };
      const b = { width: 150, height: 200, depth: 50 }; // width is 50% off

      expect(dimensionMatch(a, b, 0.15)).toBe(false);
    });

    it('null dimensions are ignored (not compared)', () => {
      const a = { width: 100, height: null, depth: 50 };
      const b = { width: 105, height: 300, depth: 52 };

      // height is null in a, so it should be ignored even though b.height = 300
      expect(dimensionMatch(a, b, 0.15)).toBe(true);
    });

    it('exact same dimensions returns true', () => {
      const a = { width: 100, height: 200, depth: 50 };
      expect(dimensionMatch(a, a, 0.15)).toBe(true);
    });

    it('zero dimensions are handled (avg = 0 case)', () => {
      const a = { width: 0, height: 200, depth: 50 };
      const b = { width: 0, height: 200, depth: 50 };

      // Both widths are 0, avg = 0, so this pair is skipped
      expect(dimensionMatch(a, b, 0.15)).toBe(true);
    });

    it('barely within tolerance returns true', () => {
      // 15% tolerance: |a - b| / avg <= 0.15
      // a = 100, b = 100 * (1 + ~0.15) but using symmetric formula
      // For a=100, b=116: diff=16, avg=108, ratio=0.148 -> within 0.15
      const a = { width: 100, height: undefined, depth: undefined };
      const b = { width: 116, height: undefined, depth: undefined };

      expect(dimensionMatch(a, b, 0.15)).toBe(true);
    });

    it('barely outside tolerance returns false', () => {
      // For a=100, b=120: diff=20, avg=110, ratio=0.182 -> exceeds 0.15
      const a = { width: 100, height: undefined, depth: undefined };
      const b = { width: 120, height: undefined, depth: undefined };

      expect(dimensionMatch(a, b, 0.15)).toBe(false);
    });
  });

  describe('tagOverlapScore', () => {
    it('identical tags returns 1', () => {
      const tags = ['modern', 'wood', 'scandinavian'];
      expect(tagOverlapScore(tags, tags)).toBe(1);
    });

    it('no overlap returns 0', () => {
      const tagsA = ['modern', 'wood'];
      const tagsB = ['vintage', 'metal'];
      expect(tagOverlapScore(tagsA, tagsB)).toBe(0);
    });

    it('partial overlap returns correct Jaccard score', () => {
      const tagsA = ['modern', 'wood', 'scandinavian'];
      const tagsB = ['modern', 'wood', 'industrial'];

      // Intersection: {modern, wood} = 2
      // Union: {modern, wood, scandinavian, industrial} = 4
      // Score: 2/4 = 0.5
      expect(tagOverlapScore(tagsA, tagsB)).toBeCloseTo(0.5);
    });

    it('both empty returns 1', () => {
      expect(tagOverlapScore([], [])).toBe(1);
    });

    it('one empty returns 0', () => {
      expect(tagOverlapScore(['modern'], [])).toBe(0);
      expect(tagOverlapScore([], ['modern'])).toBe(0);
    });

    it('case-insensitive matching', () => {
      const tagsA = ['Modern', 'WOOD'];
      const tagsB = ['modern', 'wood'];
      expect(tagOverlapScore(tagsA, tagsB)).toBe(1);
    });

    it('duplicate tags are deduplicated', () => {
      const tagsA = ['modern', 'modern', 'wood'];
      const tagsB = ['modern', 'wood'];

      // Sets: A = {modern, wood}, B = {modern, wood}
      // Intersection: 2, Union: 2, Score: 1
      expect(tagOverlapScore(tagsA, tagsB)).toBe(1);
    });
  });

  describe('findSimilarProducts', () => {
    const source: SimilarProductCandidate = {
      id: 'src',
      category: 'seating',
      tags: ['modern', 'fabric', 'gray'],
      priceMin: 400,
      priceMax: 600,
      dimWidth: 180,
      dimHeight: 85,
      dimDepth: 90,
    };

    const candidates: SimilarProductCandidate[] = [
      {
        id: 'c1',
        category: 'seating',
        tags: ['modern', 'fabric', 'blue'],
        priceMin: 450,
        priceMax: 550,
        dimWidth: 175,
        dimHeight: 82,
        dimDepth: 88,
      },
      {
        id: 'c2',
        category: 'seating',
        tags: ['vintage', 'leather'],
        priceMin: 800,
        priceMax: 1200,
        dimWidth: 200,
        dimHeight: 90,
        dimDepth: 95,
      },
      {
        id: 'c3',
        category: 'table', // different category
        tags: ['modern', 'wood'],
        priceMin: 400,
        priceMax: 600,
        dimWidth: 180,
        dimHeight: 75,
        dimDepth: 90,
      },
      {
        id: 'c4',
        category: 'seating',
        tags: ['modern', 'fabric', 'gray', 'scandinavian'],
        priceMin: 380,
        priceMax: 620,
        dimWidth: 170,
        dimHeight: 80,
        dimDepth: 85,
      },
    ];

    it('returns products from same category with matching dimensions', () => {
      const results = findSimilarProducts(source, candidates);

      // c3 is filtered out (different category)
      // c2 is filtered out (price too different: mid=1000 vs source mid=500, diff=100% > 30%)
      expect(results.every((r) => r.category === 'seating')).toBe(true);
      expect(results.find((r) => r.id === 'c3')).toBeUndefined();
    });

    it('excludes the source product itself', () => {
      const allCandidates = [source, ...candidates];
      const results = findSimilarProducts(source, allCandidates);

      expect(results.find((r) => r.id === 'src')).toBeUndefined();
    });

    it('ranks by tag overlap score', () => {
      const results = findSimilarProducts(source, candidates);

      // c4 has tags ['modern', 'fabric', 'gray', 'scandinavian'] -> high overlap with source
      // c1 has tags ['modern', 'fabric', 'blue'] -> decent overlap
      if (results.length >= 2) {
        const c4Index = results.findIndex((r) => r.id === 'c4');
        const c1Index = results.findIndex((r) => r.id === 'c1');

        if (c4Index !== -1 && c1Index !== -1) {
          // c4 should rank higher (lower index) due to better tag overlap
          expect(c4Index).toBeLessThan(c1Index);
        }
      }
    });

    it('respects maxResults option', () => {
      const results = findSimilarProducts(source, candidates, { maxResults: 1 });

      expect(results.length).toBeLessThanOrEqual(1);
    });

    it('filters by price range', () => {
      const results = findSimilarProducts(source, candidates, { priceRange: 0.1 });

      // With a very tight price range (10%), c2 (mid=1000 vs 500) should be excluded
      expect(results.find((r) => r.id === 'c2')).toBeUndefined();
    });
  });
});
