// Main editor component
export { Editor } from './Editor';
export type { EditorProps } from './Editor';

// Stores
export { useEditorStore } from './store/editorStore';
export type { EditorState } from './store/editorStore';
export { useUndoStore } from './store/undoStore';
export type { UndoState } from './store/undoStore';

// Commands
export { PlaceObjectCommand } from './commands/PlaceObjectCommand';
export { RemoveObjectCommand } from './commands/RemoveObjectCommand';
export { TransformObjectCommand } from './commands/TransformObjectCommand';
export { PaintWallCommand } from './commands/PaintWallCommand';
export { SetFloorMaterialCommand } from './commands/SetFloorMaterialCommand';
export { BatchCommand } from './commands/BatchCommand';

// Hooks
export { useAutosave } from './hooks/useAutosave';
export { useUndoShortcuts } from './hooks/useUndoShortcuts';
export { useBudget } from './hooks/useBudget';

// Utilities
export { canFitThroughDoorway } from './fitcheck/fitCheck';
export { findPath } from './fitcheck/pathFinder';
export { wallNormalToHeading, headingToStreetViewParams } from './utils/compassBearing';
export { isPointInPolygon } from './utils/pointInPolygon';

// Materials
export { PAINT_PRESETS, FLOOR_PRESETS } from './materials/presets';

// Lighting utilities
export { getSunPosition, sunPositionToCartesian, getColorTemperature, kelvinToRGB } from './lighting/sunCalc';

// Floorplan utilities
export { detectRooms } from './floorplan/roomDetector';
export { wallSegmentToGeometry } from './floorplan/wallExtruder';

// Export
export { exportScene } from './export/sceneExporter';

// Collab
export { CollabProvider } from './collab/CollabProvider';

// AI
export { useAIChat } from './ai/useAIChat';
export { assembleRoomContext } from './ai/contextAssembler';
