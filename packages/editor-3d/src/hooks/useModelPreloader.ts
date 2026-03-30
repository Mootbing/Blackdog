import { useState, useEffect, useCallback, useRef } from 'react';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';

export interface ModelEntry {
  objectId: string;
  vendorUrl?: string | null;
  modelUrl?: string | null;
  vendor?: string;
  /** Product name — used to pick a category-appropriate fallback GLB */
  name?: string;
}

export interface PreloadedModel {
  objectId: string;
  gltf: GLTF;
  modelUrl: string;
}

export interface ModelPreloadState {
  /** Map of objectId -> preloaded GLTF */
  models: Map<string, PreloadedModel>;
  /** Map of objectId -> loading progress (0-1) */
  progress: Map<string, number>;
  /** Overall readiness: fraction of items that have models loaded */
  readyFraction: number;
  /** Whether all resolvable models are loaded */
  allReady: boolean;
  /** Items that have no model available */
  unavailable: Set<string>;
  /** Trigger preloading for all items */
  preloadAll: () => void;
}

let _loader: GLTFLoader | null = null;

function getLoader(): GLTFLoader {
  if (!_loader) {
    const dracoLoader = new DRACOLoader();
    dracoLoader.setDecoderPath('https://www.gstatic.com/draco/versioned/decoders/1.5.6/');
    _loader = new GLTFLoader();
    _loader.setDRACOLoader(dracoLoader);
  }
  return _loader;
}

// Free CC0 / public-domain GLB models from KhronosGroup + Poly Haven
// grouped by furniture category for fallback when vendor models aren't available.
const FALLBACK_MODELS: Record<string, string> = {
  chair: 'https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Assets/main/Models/SheenChair/glTF-Binary/SheenChair.glb',
  lamp: 'https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Assets/main/Models/Lantern/glTF-Binary/Lantern.glb',
  light: 'https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Assets/main/Models/Lantern/glTF-Binary/Lantern.glb',
  box: 'https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Assets/main/Models/Box/glTF-Binary/Box.glb',
  table: 'https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Assets/main/Models/Box/glTF-Binary/Box.glb',
  desk: 'https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Assets/main/Models/Box/glTF-Binary/Box.glb',
  shelf: 'https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Assets/main/Models/Box/glTF-Binary/Box.glb',
  storage: 'https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Assets/main/Models/Box/glTF-Binary/Box.glb',
  dresser: 'https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Assets/main/Models/Box/glTF-Binary/Box.glb',
  cabinet: 'https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Assets/main/Models/Box/glTF-Binary/Box.glb',
  sofa: 'https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Assets/main/Models/SheenChair/glTF-Binary/SheenChair.glb',
  couch: 'https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Assets/main/Models/SheenChair/glTF-Binary/SheenChair.glb',
  bed: 'https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Assets/main/Models/Box/glTF-Binary/Box.glb',
  mirror: 'https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Assets/main/Models/Box/glTF-Binary/Box.glb',
  rug: 'https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Assets/main/Models/Box/glTF-Binary/Box.glb',
  plant: 'https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Assets/main/Models/Avocado/glTF-Binary/Avocado.glb',
  decor: 'https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Assets/main/Models/Avocado/glTF-Binary/Avocado.glb',
};

/**
 * Pick a fallback GLB URL based on the product name.
 */
function pickFallbackModel(name?: string): string {
  if (!name) return FALLBACK_MODELS.box!;
  const lower = name.toLowerCase();
  for (const [keyword, url] of Object.entries(FALLBACK_MODELS)) {
    if (lower.includes(keyword)) return url;
  }
  return FALLBACK_MODELS.box!;
}

/**
 * Resolves a product's 3D model URL.
 * Priority: direct modelUrl > vendor-specific extraction > extraction API > category fallback.
 */
async function resolveModelUrl(entry: ModelEntry): Promise<string | null> {
  // If we already have a direct GLB/GLTF URL, proxy it for CORS
  if (entry.modelUrl) {
    // If it's already a relative/proxy URL or a known-good public CDN, use directly
    if (entry.modelUrl.startsWith('/') || entry.modelUrl.startsWith('blob:') ||
        entry.modelUrl.includes('githubusercontent.com') || entry.modelUrl.includes('gstatic.com')) {
      return entry.modelUrl;
    }
    // Proxy vendor CDN URLs through our route
    return `/api/model?url=${encodeURIComponent(entry.modelUrl)}`;
  }

  // If there's a vendor URL, try to extract the model from the product page
  if (entry.vendorUrl) {
    const url = entry.vendorUrl;

    // For Amazon products, try the Amazon model API
    if (url.includes('amazon.com') || url.includes('amazon.co')) {
      const asinMatch = url.match(/\/(?:dp|gp\/product)\/([A-Z0-9]{10})/);
      if (asinMatch?.[1]) {
        try {
          const resp = await fetch(`/api/model/amazon?asin=${asinMatch[1]}`);
          if (resp.ok) {
            const blob = await resp.blob();
            return URL.createObjectURL(blob);
          }
        } catch { /* fall through */ }
      }
    }

    // Try the generic extraction API for all vendors
    try {
      const resp = await fetch(
        `/api/model/extract?url=${encodeURIComponent(url)}`,
      );
      if (resp.ok) {
        const data = await resp.json();
        const glbModel = data.models?.find(
          (m: { format: string }) => m.format === 'glb',
        );
        if (glbModel?.url) {
          return `/api/model?url=${encodeURIComponent(glbModel.url)}`;
        }
        if (data.models?.[0]?.url) {
          return `/api/model?url=${encodeURIComponent(data.models[0].url)}`;
        }
      }
    } catch { /* no model available */ }
  }

  // Fallback: use a free generic GLB model matched by product name/category
  return pickFallbackModel(entry.name);
}

export function useModelPreloader(items: ModelEntry[]): ModelPreloadState {
  const [models, setModels] = useState<Map<string, PreloadedModel>>(new Map());
  const [progress, setProgress] = useState<Map<string, number>>(new Map());
  const [unavailable, setUnavailable] = useState<Set<string>>(new Set());
  const abortRef = useRef<AbortController | null>(null);
  const loadingRef = useRef<Set<string>>(new Set());

  const preloadOne = useCallback(async (entry: ModelEntry) => {
    if (loadingRef.current.has(entry.objectId)) return;
    loadingRef.current.add(entry.objectId);

    try {
      const modelUrl = await resolveModelUrl(entry);

      if (!modelUrl) {
        setUnavailable((prev) => new Set(prev).add(entry.objectId));
        return;
      }

      const loader = getLoader();

      const gltf = await new Promise<GLTF>((resolve, reject) => {
        loader.load(
          modelUrl,
          resolve,
          (xhr) => {
            if (xhr.lengthComputable) {
              setProgress((prev) => {
                const next = new Map(prev);
                next.set(entry.objectId, xhr.loaded / xhr.total);
                return next;
              });
            }
          },
          reject,
        );
      });

      setModels((prev) => {
        const next = new Map(prev);
        next.set(entry.objectId, {
          objectId: entry.objectId,
          gltf,
          modelUrl,
        });
        return next;
      });
      setProgress((prev) => {
        const next = new Map(prev);
        next.set(entry.objectId, 1);
        return next;
      });
    } catch {
      setUnavailable((prev) => new Set(prev).add(entry.objectId));
    } finally {
      loadingRef.current.delete(entry.objectId);
    }
  }, []);

  const preloadAll = useCallback(() => {
    // Cancel any previous preloading
    abortRef.current?.abort();
    abortRef.current = new AbortController();

    // Load all items concurrently (max 3 at a time)
    const queue = [...items];
    let active = 0;
    const MAX_CONCURRENT = 3;

    function next() {
      while (active < MAX_CONCURRENT && queue.length > 0) {
        const entry = queue.shift()!;
        // Skip already loaded or already unavailable
        if (models.has(entry.objectId) || unavailable.has(entry.objectId)) {
          next();
          return;
        }
        active++;
        preloadOne(entry).finally(() => {
          active--;
          next();
        });
      }
    }

    next();
  }, [items, models, unavailable, preloadOne]);

  // Auto-preload when items change
  useEffect(() => {
    // Only preload items that aren't yet loaded
    const newItems = items.filter(
      (i) => !models.has(i.objectId) && !unavailable.has(i.objectId),
    );
    if (newItems.length > 0) {
      preloadAll();
    }
  }, [items]); // eslint-disable-line react-hooks/exhaustive-deps

  const totalItems = items.length;
  const loadedCount = models.size;
  const unavailableCount = unavailable.size;
  const readyFraction = totalItems > 0 ? (loadedCount + unavailableCount) / totalItems : 1;
  const allReady = totalItems > 0 ? loadedCount + unavailableCount >= totalItems : true;

  return {
    models,
    progress,
    readyFraction,
    allReady,
    unavailable,
    preloadAll,
  };
}
