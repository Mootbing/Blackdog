import type { SceneState, SceneObject } from '@blackdog/types';

interface ExportManifest {
  version: string;
  exportedAt: string;
  objects: ExportedObject[];
  rooms: {
    id: string;
    name: string;
    floorMaterial: string;
  }[];
  totalItems: number;
}

interface ExportedObject {
  id: string;
  productVariantId: string | undefined;
  modelId: string | undefined;
  position: { x: number; y: number; z: number };
  rotation: { x: number; y: number; z: number };
  scale: { x: number; y: number; z: number };
  roomId: string | undefined;
}

/**
 * Export the current scene state as a manifest.
 *
 * The manifest includes positions, SKUs, dimensions, and metadata for all
 * placed objects. In a full implementation, this would also generate a GLTF
 * bundle containing all 3D models merged into a single file.
 *
 * @param scene - The current scene state
 * @returns An object containing the manifest and a placeholder for the GLTF bundle
 */
export function exportScene(scene: SceneState): {
  gltfBundle: Blob;
  manifest: ExportManifest;
} {
  const manifest: ExportManifest = {
    version: '1.0.0',
    exportedAt: new Date().toISOString(),
    objects: scene.objects.map(objectToExport),
    rooms: scene.rooms.map((r) => ({
      id: r.id,
      name: r.name,
      floorMaterial: r.floorMaterial.type,
    })),
    totalItems: scene.objects.filter((o) => o.productVariantId).length,
  };

  // In a full implementation, we would:
  // 1. Load all GLB models for placed objects
  // 2. Merge them into a single GLTF scene
  // 3. Export using THREE.GLTFExporter
  // For now, create a JSON blob as placeholder
  const gltfBundle = new Blob(
    [JSON.stringify(manifest, null, 2)],
    { type: 'application/json' },
  );

  return { gltfBundle, manifest };
}

function objectToExport(obj: SceneObject): ExportedObject {
  return {
    id: obj.id,
    productVariantId: obj.productVariantId,
    modelId: obj.modelId,
    position: { ...obj.position },
    rotation: { ...obj.rotation },
    scale: { ...obj.scale },
    roomId: obj.roomId,
  };
}
