import { describe, it, expect, vi, beforeEach } from 'vitest';
import { useUndoStore } from './undoStore';
import type { Command } from '@blackdog/types';

/**
 * Helper to create a mock Command.
 */
function createMockCommand(overrides: Partial<Command> = {}): Command {
  return {
    id: overrides.id ?? `cmd-${Math.random().toString(36).slice(2, 8)}`,
    type: overrides.type ?? 'test-command',
    label: overrides.label ?? 'Test Command',
    execute: overrides.execute ?? vi.fn(),
    undo: overrides.undo ?? vi.fn(),
  };
}

describe('undoStore', () => {
  beforeEach(() => {
    // Reset the store state before each test
    useUndoStore.getState().clear();

    // Mock Date.now to control merge behavior
    // Set initial time far enough apart to avoid merge threshold
    let currentTime = 10000;
    vi.spyOn(Date, 'now').mockImplementation(() => {
      currentTime += 1000; // Each call is 1 second apart (> 500ms merge threshold)
      return currentTime;
    });
  });

  describe('execute', () => {
    it('pushes to undo stack', () => {
      const cmd = createMockCommand();
      useUndoStore.getState().execute(cmd);

      expect(cmd.execute).toHaveBeenCalledOnce();
      expect(useUndoStore.getState().undoStack).toHaveLength(1);
      expect(useUndoStore.getState().undoStack[0]).toBe(cmd);
    });

    it('clears redo stack when new command is executed', () => {
      const cmd1 = createMockCommand({ type: 'type-a' });
      const cmd2 = createMockCommand({ type: 'type-b' });
      const cmd3 = createMockCommand({ type: 'type-c' });

      // Execute two commands
      useUndoStore.getState().execute(cmd1);
      useUndoStore.getState().execute(cmd2);

      // Undo one to populate redo stack
      useUndoStore.getState().undo();
      expect(useUndoStore.getState().redoStack).toHaveLength(1);

      // Execute a new command - redo should be cleared
      useUndoStore.getState().execute(cmd3);
      expect(useUndoStore.getState().redoStack).toHaveLength(0);
    });
  });

  describe('undo', () => {
    it('pops from undo, pushes to redo', () => {
      const cmd = createMockCommand();
      useUndoStore.getState().execute(cmd);

      expect(useUndoStore.getState().undoStack).toHaveLength(1);
      expect(useUndoStore.getState().redoStack).toHaveLength(0);

      useUndoStore.getState().undo();

      expect(cmd.undo).toHaveBeenCalledOnce();
      expect(useUndoStore.getState().undoStack).toHaveLength(0);
      expect(useUndoStore.getState().redoStack).toHaveLength(1);
      expect(useUndoStore.getState().redoStack[0]).toBe(cmd);
    });

    it('does nothing when undo stack is empty', () => {
      expect(useUndoStore.getState().undoStack).toHaveLength(0);

      useUndoStore.getState().undo();

      expect(useUndoStore.getState().undoStack).toHaveLength(0);
      expect(useUndoStore.getState().redoStack).toHaveLength(0);
    });
  });

  describe('redo', () => {
    it('pops from redo, pushes to undo', () => {
      const cmd = createMockCommand();
      useUndoStore.getState().execute(cmd);
      useUndoStore.getState().undo();

      expect(useUndoStore.getState().undoStack).toHaveLength(0);
      expect(useUndoStore.getState().redoStack).toHaveLength(1);

      useUndoStore.getState().redo();

      // execute is called again on redo
      expect(cmd.execute).toHaveBeenCalledTimes(2);
      expect(useUndoStore.getState().undoStack).toHaveLength(1);
      expect(useUndoStore.getState().redoStack).toHaveLength(0);
    });

    it('does nothing when redo stack is empty', () => {
      const cmd = createMockCommand();
      useUndoStore.getState().execute(cmd);

      expect(useUndoStore.getState().redoStack).toHaveLength(0);

      useUndoStore.getState().redo();

      // Stack state unchanged
      expect(useUndoStore.getState().undoStack).toHaveLength(1);
      expect(useUndoStore.getState().redoStack).toHaveLength(0);
    });
  });

  describe('max depth', () => {
    it('limits undo stack size', () => {
      const store = useUndoStore.getState();
      // The default maxDepth is 100 - override it for testing
      useUndoStore.setState({ maxDepth: 5 });

      // Execute 7 commands (all different types to avoid merge)
      for (let i = 0; i < 7; i++) {
        useUndoStore.getState().execute(
          createMockCommand({ type: `type-${i}` }),
        );
      }

      // Stack should be capped at maxDepth (5)
      expect(useUndoStore.getState().undoStack).toHaveLength(5);
    });
  });

  describe('canUndo / canRedo', () => {
    it('canUndo is false when stack is empty', () => {
      expect(useUndoStore.getState().canUndo()).toBe(false);
    });

    it('canUndo is true after execute', () => {
      useUndoStore.getState().execute(createMockCommand());
      expect(useUndoStore.getState().canUndo()).toBe(true);
    });

    it('canRedo is false when stack is empty', () => {
      expect(useUndoStore.getState().canRedo()).toBe(false);
    });

    it('canRedo is true after undo', () => {
      useUndoStore.getState().execute(createMockCommand());
      useUndoStore.getState().undo();
      expect(useUndoStore.getState().canRedo()).toBe(true);
    });
  });
});
