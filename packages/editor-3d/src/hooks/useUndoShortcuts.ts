import { useEffect } from 'react';
import { useUndoStore } from '../store/undoStore';

/**
 * Registers keyboard shortcuts for undo/redo.
 *
 * - Ctrl+Z / Cmd+Z -> undo
 * - Ctrl+Shift+Z / Cmd+Shift+Z -> redo
 * - Ctrl+Y / Cmd+Y -> redo
 */
export function useUndoShortcuts(): void {
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      const isCtrlOrMeta = e.ctrlKey || e.metaKey;
      if (!isCtrlOrMeta) return;

      // Redo: Ctrl+Shift+Z or Ctrl+Y
      if (
        (e.key === 'z' || e.key === 'Z') &&
        e.shiftKey &&
        isCtrlOrMeta
      ) {
        e.preventDefault();
        useUndoStore.getState().redo();
        return;
      }

      // Undo: Ctrl+Z
      if ((e.key === 'z' || e.key === 'Z') && !e.shiftKey && isCtrlOrMeta) {
        e.preventDefault();
        useUndoStore.getState().undo();
        return;
      }

      // Redo: Ctrl+Y
      if ((e.key === 'y' || e.key === 'Y') && isCtrlOrMeta) {
        e.preventDefault();
        useUndoStore.getState().redo();
        return;
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);
}
