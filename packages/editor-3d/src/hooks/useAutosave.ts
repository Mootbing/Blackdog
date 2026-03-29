import { useEffect, useRef, useCallback } from 'react';
import { set as idbSet } from 'idb-keyval';
import { useEditorStore } from '../store/editorStore';
import type { SceneState } from '@blackdog/types';

const LOCAL_SAVE_INTERVAL = 10_000; // 10 seconds
const REMOTE_SAVE_INTERVAL = 30_000; // 30 seconds
const DEBOUNCE_MS = 2_000; // 2 seconds

/**
 * Autosave hook: persists scene state to IndexedDB and optionally to server.
 *
 * - Saves to IndexedDB every 10 seconds (if changed)
 * - Saves to server (via onSave callback) every 30 seconds (if changed)
 * - Debounced to avoid saving during rapid edits
 */
export function useAutosave(
  projectId: string,
  onSave?: (state: SceneState) => void,
) {
  const lastLocalSave = useRef<number>(0);
  const lastRemoteSave = useRef<number>(0);
  const debounceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastSceneRef = useRef<string>('');

  const saveToLocal = useCallback(
    async (scene: SceneState) => {
      try {
        await idbSet(`blackdog-scene-${projectId}`, JSON.stringify(scene));
        lastLocalSave.current = Date.now();
      } catch (err) {
        console.error('Failed to save to IndexedDB:', err);
      }
    },
    [projectId],
  );

  const saveToRemote = useCallback(
    (scene: SceneState) => {
      if (!onSave) return;
      try {
        onSave(scene);
        lastRemoteSave.current = Date.now();
      } catch (err) {
        console.error('Failed to save to server:', err);
      }
    },
    [onSave],
  );

  useEffect(() => {
    const interval = setInterval(() => {
      const scene = useEditorStore.getState().scene;
      const sceneStr = JSON.stringify(scene);

      // Skip if nothing changed
      if (sceneStr === lastSceneRef.current) return;
      lastSceneRef.current = sceneStr;

      if (debounceTimer.current) {
        clearTimeout(debounceTimer.current);
      }

      debounceTimer.current = setTimeout(() => {
        const now = Date.now();

        // Local save
        if (now - lastLocalSave.current >= LOCAL_SAVE_INTERVAL) {
          void saveToLocal(scene);
        }

        // Remote save
        if (now - lastRemoteSave.current >= REMOTE_SAVE_INTERVAL) {
          saveToRemote(scene);
        }
      }, DEBOUNCE_MS);
    }, 5_000); // Check every 5 seconds

    return () => {
      clearInterval(interval);
      if (debounceTimer.current) {
        clearTimeout(debounceTimer.current);
      }
    };
  }, [saveToLocal, saveToRemote]);

  // Save on unmount
  useEffect(() => {
    return () => {
      const scene = useEditorStore.getState().scene;
      void saveToLocal(scene);
      saveToRemote(scene);
    };
  }, [saveToLocal, saveToRemote]);
}
