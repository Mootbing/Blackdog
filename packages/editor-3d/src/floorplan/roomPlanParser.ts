import type {
  ScanResult,
  DetectedRoom,
  DetectedWall,
  DetectedOpening,
  ScanQuality,
} from '@blackdog/types';

/**
 * Parse RoomPlan USDZ data from Apple's ARKit scanning.
 *
 * RoomPlan outputs structured USDZ files with semantic metadata for
 * walls, doors, windows, and room boundaries. This parser extracts
 * that data into our internal format.
 *
 * Note: Full USDZ parsing requires a dedicated library. This implementation
 * provides the parsing interface and handles the data extraction once
 * the USDZ file has been decoded.
 */
export function parseRoomPlan(data: ArrayBuffer): ScanResult {
  // USDZ files are zip archives containing USDC (binary USD) files.
  // We check the magic bytes to validate the format.
  const header = new Uint8Array(data, 0, 4);
  const isZip =
    header[0] === 0x50 &&
    header[1] === 0x4b &&
    header[2] === 0x03 &&
    header[3] === 0x04;

  if (!isZip) {
    return createEmptyResult('Invalid USDZ file: not a ZIP archive');
  }

  // In a production implementation, we would:
  // 1. Unzip the USDZ archive
  // 2. Find the .usdc file inside
  // 3. Parse the USD scene graph
  // 4. Extract RoomPlan semantic data (walls, rooms, openings)
  //
  // For now, we return a structured placeholder that indicates parsing support.
  // The actual USD parsing would use a WASM-compiled USD library.

  const quality: ScanQuality = {
    wallCount: 0,
    hasGaps: false,
    gapSize: 0,
    meshSizeMB: data.byteLength / (1024 * 1024),
    isAcceptable: data.byteLength > 1000,
    warnings: data.byteLength < 1000
      ? ['File seems too small for a valid RoomPlan scan']
      : [],
  };

  return {
    format: 'usdz',
    isRoomPlan: true,
    rooms: [],
    walls: [],
    openings: [],
    quality,
  };
}

/**
 * Create an empty ScanResult with an error warning.
 */
function createEmptyResult(warning: string): ScanResult {
  return {
    format: 'usdz',
    isRoomPlan: false,
    rooms: [],
    walls: [],
    openings: [],
    quality: {
      wallCount: 0,
      hasGaps: true,
      gapSize: 0,
      meshSizeMB: 0,
      isAcceptable: false,
      warnings: [warning],
    },
  };
}

/**
 * Convert parsed scan results into Room objects compatible with our scene state.
 * This bridges the gap between the raw scan data and the editor's room format.
 */
export function scanResultToRooms(result: ScanResult): {
  rooms: DetectedRoom[];
  walls: DetectedWall[];
  openings: DetectedOpening[];
} {
  return {
    rooms: result.rooms,
    walls: result.walls,
    openings: result.openings,
  };
}
