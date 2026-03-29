export interface Command {
  id: string;
  type: string;
  label: string;
  execute(): void;
  undo(): void;
}

export interface CommandHistory {
  undoStack: Command[];
  redoStack: Command[];
  maxDepth: number;
}
