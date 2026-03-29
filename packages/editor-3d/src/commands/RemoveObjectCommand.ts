import type { Command, SceneObject } from '@blackdog/types';
import { useEditorStore } from '../store/editorStore';

export class RemoveObjectCommand implements Command {
  readonly id: string;
  readonly type = 'remove_object';
  readonly label: string;

  private objectId: string;
  private removedObject: SceneObject | null = null;

  constructor(objectId: string, productName?: string) {
    this.id = `remove_${objectId}`;
    this.objectId = objectId;
    this.label = `Remove ${productName ?? 'object'}`;
  }

  execute(): void {
    const state = useEditorStore.getState();
    this.removedObject =
      state.scene.objects.find((o) => o.id === this.objectId) ?? null;
    state.removeObject(this.objectId);
  }

  undo(): void {
    if (this.removedObject) {
      useEditorStore.getState().addObject(this.removedObject);
    }
  }
}
