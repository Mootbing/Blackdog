import { describe, it, expect } from 'vitest';
import { canFitThroughDoorway, getOrientations, detailedFitCheck } from './fitCheck';
import type { BoxDimensions } from '@blackdog/types';

describe('fitCheck', () => {
  describe('canFitThroughDoorway', () => {
    it('small box fits through large doorway', () => {
      const box: BoxDimensions = { width: 0.5, height: 0.8, depth: 0.5 };
      const doorway = { width: 0.9, height: 2.1 };

      expect(canFitThroughDoorway(box, doorway)).toBe(true);
    });

    it('large box does not fit through small doorway', () => {
      // A box where all orientation cross-sections exceed the doorway
      const box: BoxDimensions = { width: 2.0, height: 2.5, depth: 1.8 };
      const doorway = { width: 0.7, height: 0.7 };

      expect(canFitThroughDoorway(box, doorway)).toBe(false);
    });

    it('box fits when rotated (tries orientations)', () => {
      // Box standing upright (width x height) is too wide for doorway,
      // but tilted on its side (width x depth) fits
      const box: BoxDimensions = { width: 0.6, height: 2.5, depth: 0.3 };
      const doorway = { width: 0.7, height: 0.8 };

      // width x height = 0.6 x 2.5 -> doesn't fit (2.5 > 0.8)
      // width x depth  = 0.6 x 0.3 -> fits (both < 0.7 and 0.8)
      // height x depth = 2.5 x 0.3 -> doesn't fit (2.5 > 0.8 and > 0.7)
      expect(canFitThroughDoorway(box, doorway)).toBe(true);
    });

    it('exact fit (equal dimensions) passes', () => {
      const box: BoxDimensions = { width: 0.9, height: 2.1, depth: 1.5 };
      const doorway = { width: 0.9, height: 2.1 };

      // width x height = 0.9 x 2.1 -> exact fit
      expect(canFitThroughDoorway(box, doorway)).toBe(true);
    });

    it('box slightly too large fails', () => {
      // All orientations produce cross-sections that are just too large
      const box: BoxDimensions = { width: 1.0, height: 2.2, depth: 0.95 };
      const doorway = { width: 0.9, height: 2.1 };

      // width x height = 1.0 x 2.2 -> 1.0 > 0.9 and 2.2 > 2.1
      // width x depth  = 1.0 x 0.95 -> 1.0 > 0.9
      // height x depth = 2.2 x 0.95 -> 2.2 > 2.1, and swapped: 0.95 > 0.9
      expect(canFitThroughDoorway(box, doorway)).toBe(false);
    });
  });

  describe('getOrientations', () => {
    it('returns 3 orientations for a box', () => {
      const box: BoxDimensions = { width: 1, height: 2, depth: 3 };
      const orientations = getOrientations(box);

      expect(orientations).toHaveLength(3);
      expect(orientations).toEqual([
        [1, 2], // width x height
        [1, 3], // width x depth
        [2, 3], // height x depth
      ]);
    });
  });

  describe('detailedFitCheck', () => {
    it('returns per-orientation results', () => {
      const box: BoxDimensions = { width: 0.6, height: 2.5, depth: 0.3 };
      const doorway = { width: 0.7, height: 0.8 };

      const result = detailedFitCheck(box, doorway);

      expect(result.fits).toBe(true);
      expect(result.orientations).toHaveLength(3);

      // width x depth orientation should fit
      const widthDepthOrientation = result.orientations.find(
        (o) => o.dims[0] === 0.6 && o.dims[1] === 0.3,
      );
      expect(widthDepthOrientation?.fits).toBe(true);

      // width x height orientation should not fit
      const widthHeightOrientation = result.orientations.find(
        (o) => o.dims[0] === 0.6 && o.dims[1] === 2.5,
      );
      expect(widthHeightOrientation?.fits).toBe(false);
    });
  });
});
