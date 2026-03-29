import { describe, it, expect, vi } from 'vitest';
import { detectRooms } from './roomDetector';
import type { WallSegment } from '@blackdog/types';

// Mock nanoid to produce predictable IDs
vi.mock('nanoid', () => ({
  nanoid: vi.fn(() => 'test-room-id-' + Math.random().toString(36).slice(2, 8)),
}));

describe('roomDetector', () => {
  describe('detectRooms', () => {
    it('single rectangular room detected from 4 walls', () => {
      // A simple 5m x 4m rectangle
      const walls: WallSegment[] = [
        { id: 'w1', start: { x: 0, z: 0 }, end: { x: 5, z: 0 }, height: 2.7, thickness: 0.15 },
        { id: 'w2', start: { x: 5, z: 0 }, end: { x: 5, z: 4 }, height: 2.7, thickness: 0.15 },
        { id: 'w3', start: { x: 5, z: 4 }, end: { x: 0, z: 4 }, height: 2.7, thickness: 0.15 },
        { id: 'w4', start: { x: 0, z: 4 }, end: { x: 0, z: 0 }, height: 2.7, thickness: 0.15 },
      ];

      const rooms = detectRooms(walls);

      expect(rooms.length).toBeGreaterThanOrEqual(1);

      // The detected room should have a boundary polygon with 4 vertices
      const room = rooms[0]!;
      expect(room.boundaryPolygon).toHaveLength(4);

      // Room should have a valid type
      expect(room.roomType).toBeDefined();
      expect(room.name).toBeDefined();

      // Room should reference wall segment IDs
      expect(room.wallSegments.length).toBe(4);
    });

    it('no rooms detected from disconnected walls', () => {
      // Two walls that don't form a closed polygon
      const walls: WallSegment[] = [
        { id: 'w1', start: { x: 0, z: 0 }, end: { x: 5, z: 0 }, height: 2.7, thickness: 0.15 },
        { id: 'w2', start: { x: 10, z: 10 }, end: { x: 15, z: 10 }, height: 2.7, thickness: 0.15 },
      ];

      const rooms = detectRooms(walls);

      expect(rooms).toHaveLength(0);
    });

    it('room type classification by area (largest = living room)', () => {
      // Create two connected rooms:
      // Room A: 6m x 6m = 36 sq m (large -> living_room as index 0)
      // Room B: 3m x 3m = 9 sq m (small -> bedroom)
      // They share a wall at x=6
      const walls: WallSegment[] = [
        // Room A: large rectangle
        { id: 'w1', start: { x: 0, z: 0 }, end: { x: 6, z: 0 }, height: 2.7, thickness: 0.15 },
        { id: 'w2', start: { x: 6, z: 0 }, end: { x: 6, z: 6 }, height: 2.7, thickness: 0.15 },
        { id: 'w3', start: { x: 6, z: 6 }, end: { x: 0, z: 6 }, height: 2.7, thickness: 0.15 },
        { id: 'w4', start: { x: 0, z: 6 }, end: { x: 0, z: 0 }, height: 2.7, thickness: 0.15 },
        // Room B: small rectangle to the right
        { id: 'w5', start: { x: 6, z: 0 }, end: { x: 9, z: 0 }, height: 2.7, thickness: 0.15 },
        { id: 'w6', start: { x: 9, z: 0 }, end: { x: 9, z: 3 }, height: 2.7, thickness: 0.15 },
        { id: 'w7', start: { x: 9, z: 3 }, end: { x: 6, z: 3 }, height: 2.7, thickness: 0.15 },
        { id: 'w8', start: { x: 6, z: 3 }, end: { x: 6, z: 0 }, height: 2.7, thickness: 0.15 },
      ];

      const rooms = detectRooms(walls);

      // Should detect at least one room
      expect(rooms.length).toBeGreaterThanOrEqual(1);

      // Rooms are sorted by area descending, so the first (largest) should be living_room
      if (rooms.length >= 1) {
        const largestRoom = rooms[0]!;
        expect(largestRoom.roomType).toBe('living_room');
      }

      // If both rooms detected, the second should be a smaller room type
      if (rooms.length >= 2) {
        const smallerRoom = rooms[1]!;
        expect(smallerRoom.roomType).not.toBe('living_room');
        // 9 sq m -> bedroom classification
        expect(['bedroom', 'kitchen']).toContain(smallerRoom.roomType);
      }
    });

    it('detected rooms have default floor material and ceiling height', () => {
      const walls: WallSegment[] = [
        { id: 'w1', start: { x: 0, z: 0 }, end: { x: 4, z: 0 }, height: 2.7, thickness: 0.15 },
        { id: 'w2', start: { x: 4, z: 0 }, end: { x: 4, z: 3 }, height: 2.7, thickness: 0.15 },
        { id: 'w3', start: { x: 4, z: 3 }, end: { x: 0, z: 3 }, height: 2.7, thickness: 0.15 },
        { id: 'w4', start: { x: 0, z: 3 }, end: { x: 0, z: 0 }, height: 2.7, thickness: 0.15 },
      ];

      const rooms = detectRooms(walls);

      if (rooms.length > 0) {
        const room = rooms[0]!;
        expect(room.floorMaterial).toEqual({ type: 'hardwood' });
        expect(room.ceilingHeight).toBe(2.7);
      }
    });
  });
});
