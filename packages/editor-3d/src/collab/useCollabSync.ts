import { useEffect, useRef } from 'react';
import * as Y from 'yjs';
import type { SceneState } from '@blackdog/types';
import { useEditorStore } from '../store/editorStore';
import { useCollab } from './CollabProvider';

/**
 * Bidirectional sync between the Yjs shared document and the Zustand editor store.
 *
 * - Observes Yjs doc changes -> updates Zustand store
 * - Observes Zustand store changes -> updates Yjs doc
 * - Uses a flag to prevent circular updates
 */
export function useCollabSync(): void {
  const { doc } = useCollab();
  const isRemoteUpdate = useRef(false);
  const isLocalUpdate = useRef(false);

  useEffect(() => {
    const yScene = doc.getMap('scene');

    // Yjs -> Zustand: when the Yjs doc changes, update the store
    const yObserver = () => {
      if (isLocalUpdate.current) return;
      isRemoteUpdate.current = true;

      try {
        const sceneJson = yScene.get('state');
        if (typeof sceneJson === 'string') {
          const scene = JSON.parse(sceneJson) as SceneState;
          useEditorStore.getState().setScene(scene);
        }
      } catch (err) {
        console.error('Failed to parse Yjs scene update:', err);
      } finally {
        isRemoteUpdate.current = false;
      }
    };

    yScene.observe(yObserver);

    // Zustand -> Yjs: when the store changes, update the Yjs doc
    const unsubscribe = useEditorStore.subscribe(
      (state) => state.scene,
      (scene) => {
        if (isRemoteUpdate.current) return;
        isLocalUpdate.current = true;

        try {
          doc.transact(() => {
            yScene.set('state', JSON.stringify(scene));
          });
        } catch (err) {
          console.error('Failed to sync store to Yjs:', err);
        } finally {
          isLocalUpdate.current = false;
        }
      },
    );

    // Initial sync: if the Yjs doc already has data, load it
    const existingState = yScene.get('state');
    if (typeof existingState === 'string') {
      try {
        const scene = JSON.parse(existingState) as SceneState;
        useEditorStore.getState().setScene(scene);
      } catch {
        // Ignore parse errors on initial sync
      }
    }

    return () => {
      yScene.unobserve(yObserver);
      unsubscribe();
    };
  }, [doc]);
}
