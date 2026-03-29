import { create } from 'zustand';
import type { Command } from '@blackdog/types';

export interface UndoState {
  undoStack: Command[];
  redoStack: Command[];
  maxDepth: number;

  /** Timestamps of last command push, keyed by type+target for merge detection */
  _lastPushTime: Map<string, number>;

  execute: (command: Command) => void;
  undo: () => void;
  redo: () => void;
  canUndo: () => boolean;
  canRedo: () => boolean;
  clear: () => void;
}

const MERGE_THRESHOLD_MS = 500;

function getMergeKey(command: Command): string {
  return command.type;
}

export const useUndoStore = create<UndoState>()((set, get) => ({
  undoStack: [],
  redoStack: [],
  maxDepth: 100,
  _lastPushTime: new Map(),

  execute: (command: Command) => {
    command.execute();

    const state = get();
    const mergeKey = getMergeKey(command);
    const now = Date.now();
    const lastTime = state._lastPushTime.get(mergeKey);

    const newTimestamps = new Map(state._lastPushTime);
    newTimestamps.set(mergeKey, now);

    // Merge if same type within threshold
    if (
      lastTime &&
      now - lastTime < MERGE_THRESHOLD_MS &&
      state.undoStack.length > 0
    ) {
      const lastCommand = state.undoStack[state.undoStack.length - 1]!;
      if (getMergeKey(lastCommand) === mergeKey) {
        // Replace the last command with the new one (keeps the old undo, new execute)
        const mergedStack = [...state.undoStack.slice(0, -1), command];
        set({
          undoStack: mergedStack.slice(-state.maxDepth),
          redoStack: [],
          _lastPushTime: newTimestamps,
        });
        return;
      }
    }

    set({
      undoStack: [...state.undoStack, command].slice(-state.maxDepth),
      redoStack: [],
      _lastPushTime: newTimestamps,
    });
  },

  undo: () => {
    const state = get();
    if (state.undoStack.length === 0) return;

    const command = state.undoStack[state.undoStack.length - 1]!;
    command.undo();

    set({
      undoStack: state.undoStack.slice(0, -1),
      redoStack: [...state.redoStack, command],
    });
  },

  redo: () => {
    const state = get();
    if (state.redoStack.length === 0) return;

    const command = state.redoStack[state.redoStack.length - 1]!;
    command.execute();

    set({
      redoStack: state.redoStack.slice(0, -1),
      undoStack: [...state.undoStack, command],
    });
  },

  canUndo: () => get().undoStack.length > 0,
  canRedo: () => get().redoStack.length > 0,

  clear: () =>
    set({
      undoStack: [],
      redoStack: [],
      _lastPushTime: new Map(),
    }),
}));
