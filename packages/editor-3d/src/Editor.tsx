import React, { useEffect, useCallback } from 'react';
import { Canvas } from '@react-three/fiber';
import { OrbitControls, Grid } from '@react-three/drei';
import type { SceneState } from '@milkdog/types';
import { useEditorStore } from './store/editorStore';
import { SceneRenderer } from './scene/SceneRenderer';
import { SunLight } from './lighting/SunLight';
import { AmbientSky } from './lighting/AmbientSky';
import { MeasureTool } from './tools/MeasureTool';
import { WallPainter } from './materials/WallPainter';
import { Toolbar } from './ui/Toolbar';
import { RoomList } from './ui/RoomList';
import { BudgetBar } from './ui/BudgetBar';
import { MeasureToolbar } from './ui/MeasureToolbar';
import { AIChatPanel } from './ai/AIChatPanel';
import { AIChatFAB } from './ai/AIChatFAB';
import { useAutosave } from './hooks/useAutosave';
import { useUndoShortcuts } from './hooks/useUndoShortcuts';

export interface EditorProps {
  projectId: string;
  sceneState?: SceneState;
  onSave?: (state: SceneState) => void;
}

/**
 * Main 3D room editor component.
 *
 * Renders an R3F Canvas with the full scene (rooms, objects, measurements),
 * overlaid with HTML UI panels (toolbar, room list, budget bar, AI chat).
 *
 * The editor store is initialized from the sceneState prop and serves as
 * the single source of truth for all scene data.
 */
export const Editor: React.FC<EditorProps> = React.memo(function Editor({
  projectId,
  sceneState,
  onSave,
}) {
  const setScene = useEditorStore((s) => s.setScene);
  const setProjectId = useEditorStore((s) => s.setProjectId);
  const activeTool = useEditorStore((s) => s.activeTool);
  const scene = useEditorStore((s) => s.scene);

  // Initialize store from props
  useEffect(() => {
    setProjectId(projectId);
    if (sceneState) {
      setScene(sceneState);
    }
  }, [projectId, sceneState, setScene, setProjectId]);

  // Register undo/redo keyboard shortcuts
  useUndoShortcuts();

  // Autosave
  useAutosave(projectId, onSave);

  // Save handler
  const handleSave = useCallback(() => {
    onSave?.(scene);
  }, [onSave, scene]);

  return (
    <div
      style={{
        position: 'relative',
        width: '100%',
        height: '100%',
        overflow: 'hidden',
      }}
    >
      {/* R3F Canvas */}
      <Canvas
        shadows
        camera={{
          position: [5, 8, 5],
          fov: 50,
          near: 0.1,
          far: 500,
        }}
        style={{ background: '#e8e4df' }}
      >
        {/* Lighting */}
        <SunLight />
        <AmbientSky />
        <ambientLight intensity={0.15} />

        {/* Scene content */}
        <SceneRenderer />

        {/* Floor grid */}
        <Grid
          args={[40, 40]}
          position={[0, -0.005, 0]}
          cellSize={1}
          cellThickness={0.5}
          cellColor="#c0c0c0"
          sectionSize={5}
          sectionThickness={1}
          sectionColor="#999999"
          fadeDistance={30}
          fadeStrength={1}
          infiniteGrid
        />

        {/* Camera controls */}
        <OrbitControls
          makeDefault
          minPolarAngle={0.1}
          maxPolarAngle={Math.PI / 2 - 0.05}
          minDistance={1}
          maxDistance={50}
          enableDamping
          dampingFactor={0.1}
        />

        {/* Tools (rendered inside Canvas for raycasting) */}
        <MeasureTool active={activeTool === 'measure'} />
        <WallPainter active={activeTool === 'paint'} />
      </Canvas>

      {/* HTML UI overlays */}
      <Toolbar onSave={onSave ? handleSave : undefined} />
      <RoomList />
      <BudgetBar />

      {/* Measurement toolbar (shown when measure tool active) */}
      {activeTool === 'measure' && <MeasureToolbar />}

      {/* AI Chat */}
      <AIChatFAB />
      <AIChatPanel />
    </div>
  );
});
