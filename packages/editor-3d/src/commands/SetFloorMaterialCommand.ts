import type { Command, FloorMaterial } from '@blackdog/types';
import { useEditorStore } from '../store/editorStore';

export class SetFloorMaterialCommand implements Command {
  readonly id: string;
  readonly type = 'set_floor_material';
  readonly label: string;

  private roomId: string;
  private previousMaterial: FloorMaterial;
  private newMaterial: FloorMaterial;

  constructor(
    roomId: string,
    previousMaterial: FloorMaterial,
    newMaterial: FloorMaterial,
  ) {
    this.id = `floor_${roomId}_${Date.now()}`;
    this.roomId = roomId;
    this.previousMaterial = previousMaterial;
    this.newMaterial = newMaterial;
    this.label = `Set floor to ${newMaterial.type}`;
  }

  execute(): void {
    useEditorStore
      .getState()
      .updateFloorMaterial(this.roomId, this.newMaterial);
  }

  undo(): void {
    useEditorStore
      .getState()
      .updateFloorMaterial(this.roomId, this.previousMaterial);
  }
}
