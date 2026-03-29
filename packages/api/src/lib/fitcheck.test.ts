import { describe, it, expect } from 'vitest';
import { canFitThroughDoorway, findDoorwayPath, runFitCheck } from './fitcheck';
import type { BoxDimensions } from '@blackdog/types';

describe('fitcheck (API)', () => {
  describe('canFitThroughDoorway', () => {
    it('fitting dimensions return fits: true', () => {
      const box: BoxDimensions = { width: 0.6, height: 0.8, depth: 0.4 };
      const doorway = { width: 0.9, height: 2.1 };

      const result = canFitThroughDoorway(box, doorway);

      expect(result.fits).toBe(true);
      expect(result.triedOrientations.length).toBe(3);
      // At least one orientation should fit
      expect(result.triedOrientations.some((o) => o.fits)).toBe(true);
    });

    it('non-fitting dimensions return fits: false', () => {
      const box: BoxDimensions = { width: 2.0, height: 2.5, depth: 1.8 };
      const doorway = { width: 0.7, height: 0.7 };

      const result = canFitThroughDoorway(box, doorway);

      expect(result.fits).toBe(false);
      // No orientation should fit
      expect(result.triedOrientations.every((o) => !o.fits)).toBe(true);
    });

    it('orientation rotation allows fit', () => {
      // A tall, thin bookshelf: 0.8m wide x 2.0m tall x 0.3m deep
      // Through a 0.85m x 0.85m doorway (small):
      //   width x height = 0.8 x 2.0 -> doesn't fit (2.0 > 0.85)
      //   width x depth  = 0.8 x 0.3 -> FITS (both <= 0.85)
      //   height x depth = 2.0 x 0.3 -> doesn't fit (2.0 > 0.85)
      const box: BoxDimensions = { width: 0.8, height: 2.0, depth: 0.3 };
      const doorway = { width: 0.85, height: 0.85 };

      const result = canFitThroughDoorway(box, doorway);

      expect(result.fits).toBe(true);

      // Verify the specific orientation that fits
      const fittingOrientation = result.triedOrientations.find((o) => o.fits);
      expect(fittingOrientation).toBeDefined();
      // The width x depth orientation (0.8, 0.3) should be the one that fits
      expect(fittingOrientation!.dims).toEqual([0.8, 0.3]);
    });
  });

  describe('findDoorwayPath', () => {
    it('returns correct path through connected rooms', () => {
      const doorways = [
        { id: 'd1', name: 'Entry to Hallway', roomA: 'entry', roomB: 'hallway', width: 0.9, height: 2.1 },
        { id: 'd2', name: 'Hallway to Living', roomA: 'hallway', roomB: 'living', width: 0.85, height: 2.1 },
        { id: 'd3', name: 'Hallway to Bedroom', roomA: 'hallway', roomB: 'bedroom', width: 0.8, height: 2.0 },
      ];

      const path = findDoorwayPath('entry', 'living', doorways);

      expect(path).toHaveLength(2);
      expect(path[0]!.doorwayId).toBe('d1');
      expect(path[0]!.doorwayName).toBe('Entry to Hallway');
      expect(path[1]!.doorwayId).toBe('d2');
      expect(path[1]!.doorwayName).toBe('Hallway to Living');
    });

    it('returns empty path when source equals target', () => {
      const doorways = [
        { id: 'd1', roomA: 'a', roomB: 'b', width: 0.9, height: 2.1 },
      ];

      const path = findDoorwayPath('a', 'a', doorways);

      expect(path).toHaveLength(0);
    });

    it('empty room graph returns empty path', () => {
      const path = findDoorwayPath('entry', 'bedroom', []);

      expect(path).toHaveLength(0);
    });

    it('returns empty path when target is unreachable', () => {
      const doorways = [
        { id: 'd1', roomA: 'entry', roomB: 'hallway', width: 0.9, height: 2.1 },
        // 'bedroom' is disconnected - no doorway connects to it
      ];

      const path = findDoorwayPath('entry', 'bedroom', doorways);

      expect(path).toHaveLength(0);
    });

    it('finds shortest path via BFS', () => {
      // Graph:
      //   entry -- d1 --> roomA -- d2 --> target
      //   entry -- d3 --> target  (shorter)
      const doorways = [
        { id: 'd1', roomA: 'entry', roomB: 'roomA', width: 0.9, height: 2.1 },
        { id: 'd2', roomA: 'roomA', roomB: 'target', width: 0.85, height: 2.1 },
        { id: 'd3', roomA: 'entry', roomB: 'target', width: 0.8, height: 2.0 },
      ];

      const path = findDoorwayPath('entry', 'target', doorways);

      // BFS should find the direct path (1 doorway) instead of going through roomA (2 doorways)
      expect(path).toHaveLength(1);
      expect(path[0]!.doorwayId).toBe('d3');
    });
  });

  describe('runFitCheck', () => {
    it('item fits through all doorways on path', () => {
      const item = {
        id: 'item-1',
        name: 'Small Table',
        dimensions: { width: 0.6, height: 0.7, depth: 0.6 } as BoxDimensions,
      };

      const path = [
        { doorwayId: 'd1', doorwayName: 'Front Door', width: 0.9, height: 2.1 },
        { doorwayId: 'd2', doorwayName: 'Hallway Door', width: 0.85, height: 2.1 },
      ];

      const result = runFitCheck(item, path);

      expect(result.fits).toBe(true);
      expect(result.itemId).toBe('item-1');
      expect(result.itemName).toBe('Small Table');
      expect(result.bottleneckDoorway).toBeUndefined();
    });

    it('item blocked by bottleneck doorway', () => {
      const item = {
        id: 'item-2',
        name: 'Large Sofa',
        dimensions: { width: 2.2, height: 0.9, depth: 1.0 } as BoxDimensions,
      };

      const path = [
        { doorwayId: 'd1', doorwayName: 'Wide Front Door', width: 1.2, height: 2.1 },
        { doorwayId: 'd2', doorwayName: 'Narrow Bedroom Door', width: 0.7, height: 2.0 },
      ];

      const result = runFitCheck(item, path);

      expect(result.fits).toBe(false);
      expect(result.bottleneckDoorway).toBeDefined();
      expect(result.bottleneckDoorway!.doorwayId).toBe('d2');
    });

    it('includes building constraints in path', () => {
      const item = {
        id: 'item-3',
        name: 'Dresser',
        dimensions: { width: 1.2, height: 0.8, depth: 0.5 } as BoxDimensions,
      };

      const path = [
        { doorwayId: 'd1', doorwayName: 'Room Door', width: 0.9, height: 2.1 },
      ];

      const buildingConstraints = {
        frontDoor: { width: 0.9, height: 2.1 },
        elevator: { width: 0.8, depth: 1.2, height: 2.1 },
      };

      const result = runFitCheck(item, path, buildingConstraints);

      // Path should include front door + elevator + room door
      expect(result.path).toHaveLength(3);
      expect(result.path[0]!.doorwayId).toBe('front-door');
      expect(result.path[1]!.doorwayId).toBe('elevator');
      expect(result.path[2]!.doorwayId).toBe('d1');
    });
  });
});
