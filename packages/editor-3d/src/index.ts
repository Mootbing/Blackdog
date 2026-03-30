// Main editor component
export { Editor } from './Editor';
export type { EditorProps, EditorHandle, PlacedObject, CollisionInfo, EditorMode } from './Editor';

// Store (for external access if needed)
export { useEditorStore } from './store/editorStore';
export { useUndoStore } from './store/undoStore';

// Collision detection
export { detectCollisions, objectToAABB, getWallAlignedPositions, getCenterPositions, roomCenter } from './collision/collisionSystem';
export type { CollisionResult, CollisionPair, WallCollision, OutOfBoundsCollision, ObjectBox, AABB } from './collision/collisionSystem';
export { useCollisionDetection } from './collision/useCollisionDetection';

// Live mode (3D model preloading)
export { useModelPreloader } from './hooks/useModelPreloader';
export type { ModelEntry, PreloadedModel, ModelPreloadState } from './hooks/useModelPreloader';
export { LiveModel } from './objects/LiveModel';

// Utilities (pure functions, no React)
export { canFitThroughDoorway } from './fitcheck/fitCheck';
export { findPath } from './fitcheck/pathFinder';
export { isPointInPolygon } from './utils/pointInPolygon';
export { getSunPosition, sunPositionToCartesian, getColorTemperature, kelvinToRGB } from './lighting/sunCalc';
export { detectRooms } from './floorplan/roomDetector';
export { wallSegmentToGeometry } from './floorplan/wallExtruder';
export { exportScene } from './export/sceneExporter';
export { PAINT_PRESETS, FLOOR_PRESETS } from './materials/presets';
export { wallNormalToHeading, headingToStreetViewParams } from './utils/compassBearing';
