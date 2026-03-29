import type { Command, WallMaterial } from '@blackdog/types';
import { useEditorStore } from '../store/editorStore';

export class PaintWallCommand implements Command {
  readonly id: string;
  readonly type = 'paint_wall';
  readonly label: string;

  private roomId: string;
  private wallId: string;
  private previousMaterial: WallMaterial;
  private newMaterial: WallMaterial;

  constructor(
    roomId: string,
    wallId: string,
    previousMaterial: WallMaterial,
    newMaterial: WallMaterial,
  ) {
    this.id = `paint_${roomId}_${wallId}_${Date.now()}`;
    this.roomId = roomId;
    this.wallId = wallId;
    this.previousMaterial = previousMaterial;
    this.newMaterial = newMaterial;
    this.label = `Paint wall ${newMaterial.color}`;
  }

  execute(): void {
    useEditorStore
      .getState()
      .updateWallMaterial(this.roomId, this.wallId, this.newMaterial);
  }

  undo(): void {
    useEditorStore
      .getState()
      .updateWallMaterial(this.roomId, this.wallId, this.previousMaterial);
  }
}
