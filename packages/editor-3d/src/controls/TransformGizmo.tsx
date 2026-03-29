import React, { useRef, useCallback } from 'react';
import * as THREE from 'three';
import { TransformControls } from '@react-three/drei';
import { useEditorStore } from '../store/editorStore';
import { useUndoStore } from '../store/undoStore';
import {
  TransformObjectCommand,
  type TransformSnapshot,
} from '../commands/TransformObjectCommand';

interface TransformGizmoProps {
  targetRef: React.RefObject<THREE.Object3D>;
  objectId: string;
}

export const TransformGizmo: React.FC<TransformGizmoProps> = React.memo(
  function TransformGizmo({ targetRef, objectId }) {
    const transformMode = useEditorStore((s) => s.transformMode);
    const execute = useUndoStore((s) => s.execute);

    const initialTransform = useRef<TransformSnapshot | null>(null);

    const handleDragStart = useCallback(() => {
      const target = targetRef.current;
      if (!target) return;

      initialTransform.current = {
        position: {
          x: target.position.x,
          y: target.position.y,
          z: target.position.z,
        },
        rotation: {
          x: target.rotation.x,
          y: target.rotation.y,
          z: target.rotation.z,
        },
        scale: {
          x: target.scale.x,
          y: target.scale.y,
          z: target.scale.z,
        },
      };
    }, [targetRef]);

    const handleDragEnd = useCallback(() => {
      const target = targetRef.current;
      if (!target || !initialTransform.current) return;

      const newTransform: TransformSnapshot = {
        position: {
          x: target.position.x,
          y: target.position.y,
          z: target.position.z,
        },
        rotation: {
          x: target.rotation.x,
          y: target.rotation.y,
          z: target.rotation.z,
        },
        scale: {
          x: target.scale.x,
          y: target.scale.y,
          z: target.scale.z,
        },
      };

      const command = new TransformObjectCommand(
        objectId,
        initialTransform.current,
        newTransform,
      );
      execute(command);

      initialTransform.current = null;
    }, [objectId, execute, targetRef]);

    if (!targetRef.current) return null;

    return (
      <TransformControls
        object={targetRef.current}
        mode={transformMode}
        onMouseDown={handleDragStart}
        onMouseUp={handleDragEnd}
      />
    );
  },
);
