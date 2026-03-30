import { useState, useEffect, useCallback, useRef } from 'react';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';

export interface ModelEntry {
  objectId: string;
  vendorUrl?: string | null;
  modelUrl?: string | null;
  vendor?: string;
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

/**
 * Resolves a product's 3D model URL.
 * Priority: direct modelUrl > vendor-specific extraction > extraction API.
 */
async function resolveModelUrl(entry: ModelEntry): Promise<string | null> {
  // If we already have a direct GLB/GLTF URL, use it
  if (entry.modelUrl) return entry.modelUrl;

  // If there's no vendor URL, we can't resolve
  if (!entry.vendorUrl) return null;

  // For Amazon products, try the Amazon model API
  const url = entry.vendorUrl;
  if (url.includes('amazon.com') || url.includes('amazon.co')) {
    const asinMatch = url.match(/\/(?:dp|gp\/product)\/([A-Z0-9]{10})/);
    if (asinMatch?.[1]) {
      try {
        const resp = await fetch(`/api/model/amazon?asin=${asinMatch[1]}`);
        if (resp.ok) {
          // The API returns the GLB binary directly — we need a blob URL
          const blob = await resp.blob();
          return URL.createObjectURL(blob);
        }
      } catch { /* fall through */ }
    }
  }

  // Try the generic extraction API for all other vendors
  try {
    const resp = await fetch(
      `/api/model/extract?url=${encodeURIComponent(url)}`,
    );
    if (resp.ok) {
      const data = await resp.json();
      // Pick the first GLB model
      const glbModel = data.models?.find(
        (m: { format: string }) => m.format === 'glb',
      );
      if (glbModel?.url) {
        // Proxy through our model route for CORS
        return `/api/model?url=${encodeURIComponent(glbModel.url)}`;
      }
      // Fall back to first available model
      if (data.models?.[0]?.url) {
        return `/api/model?url=${encodeURIComponent(data.models[0].url)}`;
      }
    }
  } catch { /* no model available */ }

  return null;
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
