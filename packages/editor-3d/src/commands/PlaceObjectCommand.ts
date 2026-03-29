import type { Command, SceneObject } from '@blackdog/types';
import { useEditorStore } from '../store/editorStore';

export class PlaceObjectCommand implements Command {
  readonly id: string;
  readonly type = 'place_object';
  readonly label: string;

  private object: SceneObject;

  constructor(object: SceneObject, productName?: string) {
    this.id = `place_${object.id}`;
    this.object = object;
    this.label = `Place ${productName ?? 'object'}`;
  }

  execute(): void {
    useEditorStore.getState().addObject(this.object);
  }

  undo(): void {
    useEditorStore.getState().removeObject(this.object.id);
  }
}
