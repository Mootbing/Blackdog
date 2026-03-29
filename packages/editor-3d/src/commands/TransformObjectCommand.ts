import type { Command, Point3D } from '@blackdog/types';
import { useEditorStore } from '../store/editorStore';

export interface TransformSnapshot {
  position: Point3D;
  rotation: Point3D;
  scale: Point3D;
}

export class TransformObjectCommand implements Command {
  readonly id: string;
  readonly type = 'transform_object';
  readonly label: string;

  private objectId: string;
  private previousTransform: TransformSnapshot;
  private newTransform: TransformSnapshot;

  constructor(
    objectId: string,
    previousTransform: TransformSnapshot,
    newTransform: TransformSnapshot,
  ) {
    this.id = `transform_${objectId}_${Date.now()}`;
    this.objectId = objectId;
    this.previousTransform = previousTransform;
    this.newTransform = newTransform;
    this.label = 'Move object';
  }

  execute(): void {
    useEditorStore.getState().updateObjectTransform(
      this.objectId,
      this.newTransform.position,
      this.newTransform.rotation,
      this.newTransform.scale,
    );
  }

  undo(): void {
    useEditorStore.getState().updateObjectTransform(
      this.objectId,
      this.previousTransform.position,
      this.previousTransform.rotation,
      this.previousTransform.scale,
    );
  }
}
