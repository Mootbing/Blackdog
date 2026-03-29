import type { Command } from '@blackdog/types';

export class BatchCommand implements Command {
  readonly id: string;
  readonly type = 'batch';
  readonly label: string;

  private commands: Command[];

  constructor(commands: Command[], label?: string) {
    this.id = `batch_${Date.now()}`;
    this.commands = commands;
    this.label = label ?? `Batch (${commands.length} actions)`;
  }

  execute(): void {
    for (const cmd of this.commands) {
      cmd.execute();
    }
  }

  undo(): void {
    // Undo in reverse order
    for (let i = this.commands.length - 1; i >= 0; i--) {
      this.commands[i]!.undo();
    }
  }
}
