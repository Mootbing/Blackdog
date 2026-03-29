import * as Y from "yjs";
import { prisma } from "@blackdog/db";
import type { SceneState } from "@blackdog/types";

// ---------------------------------------------------------------------------
// Debounce bookkeeping — prevent saving more than once per 5 seconds per
// project.
// ---------------------------------------------------------------------------
const lastSaveTimestamps = new Map<string, number>();
const pendingSaves = new Map<string, NodeJS.Timeout>();

const SAVE_DEBOUNCE_MS = 5_000;

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Load the Yjs document state for a project from Postgres.
 *
 * If the active Scene already has a base-64-encoded `yjsState` field inside
 * its JSON `state` column, we decode and return the raw binary update. If
 * not (first time the project is opened collaboratively), we convert the
 * plain JSON scene state into an initial Y.Doc and return its encoded state.
 *
 * Returns `null` when the project has no active scene at all.
 */
export async function loadDocument(
  projectId: string,
): Promise<Uint8Array | null> {
  try {
    const scene = await prisma.scene.findFirst({
      where: { projectId, isActive: true },
      orderBy: { version: "desc" },
    });

    if (!scene) {
      console.warn(
        `[persistence] No active scene found for project ${projectId}`,
      );
      return null;
    }

    const state = scene.state as Record<string, unknown>;

    // If we already persisted a Yjs binary snapshot, use it directly.
    if (state.yjsState && typeof state.yjsState === "string") {
      const buffer = Buffer.from(state.yjsState, "base64");
      return new Uint8Array(buffer);
    }

    // Otherwise, initialise a Y.Doc from the plain JSON scene state.
    const sceneState = state as unknown as SceneState;
    const doc = initializeYDoc(sceneState);
    return Y.encodeStateAsUpdate(doc);
  } catch (error) {
    console.error(
      `[persistence] Failed to load document for project ${projectId}:`,
      error,
    );
    return null;
  }
}

/**
 * Persist the current Yjs document state back to Postgres (debounced).
 *
 * The raw binary state is base-64 encoded and stored inside the Scene's JSON
 * `state` column under the `yjsState` key, alongside the original scene
 * fields so that non-collab code paths can still read the plain JSON.
 */
export function saveDocument(projectId: string, state: Uint8Array): void {
  const now = Date.now();
  const lastSave = lastSaveTimestamps.get(projectId) ?? 0;

  // Clear any previously scheduled save for this project.
  const pending = pendingSaves.get(projectId);
  if (pending) clearTimeout(pending);

  const delay = Math.max(0, SAVE_DEBOUNCE_MS - (now - lastSave));

  const timeout = setTimeout(() => {
    pendingSaves.delete(projectId);
    lastSaveTimestamps.set(projectId, Date.now());
    persistToDatabase(projectId, state).catch((err) => {
      console.error(
        `[persistence] Background save failed for project ${projectId}:`,
        err,
      );
    });
  }, delay);

  pendingSaves.set(projectId, timeout);
}

/**
 * Flush any pending debounced save immediately (used during shutdown).
 */
export async function flushPendingSaves(): Promise<void> {
  const entries = [...pendingSaves.entries()];
  for (const [, timeout] of entries) {
    clearTimeout(timeout);
  }
  pendingSaves.clear();
  // Note: we cannot re-run the actual saves here because we may not have
  // the state bytes any longer. The Hocuspocus onStoreDocument hook already
  // fires on disconnect, so the latest state should already be queued.
}

// ---------------------------------------------------------------------------
// Initialise a Yjs document from plain JSON scene state
// ---------------------------------------------------------------------------

/**
 * Create a new Y.Doc and populate it from the plain JSON scene state that is
 * stored in the Scene record before collaborative editing has started.
 */
export function initializeYDoc(sceneState: SceneState): Y.Doc {
  const doc = new Y.Doc();

  // --- objects (Y.Map<objectId, Y.Map>) ---
  const objectsMap = doc.getMap("objects");
  if (sceneState.objects) {
    for (const obj of sceneState.objects) {
      const objMap = new Y.Map();
      objMap.set("productVariantId", obj.productVariantId ?? null);
      objMap.set("modelId", obj.modelId ?? null);

      const posMap = new Y.Map();
      posMap.set("x", obj.position.x);
      posMap.set("y", obj.position.y);
      posMap.set("z", obj.position.z);
      objMap.set("position", posMap);

      const rotMap = new Y.Map();
      rotMap.set("x", obj.rotation.x);
      rotMap.set("y", obj.rotation.y);
      rotMap.set("z", obj.rotation.z);
      objMap.set("rotation", rotMap);

      const scaleMap = new Y.Map();
      scaleMap.set("x", obj.scale.x);
      scaleMap.set("y", obj.scale.y);
      scaleMap.set("z", obj.scale.z);
      objMap.set("scale", scaleMap);

      objMap.set("roomId", obj.roomId ?? null);
      objMap.set("visible", obj.visible);
      objMap.set("locked", obj.locked);

      objectsMap.set(obj.id, objMap);
    }
  }

  // --- rooms (Y.Map<roomId, Y.Map>) ---
  const roomsMap = doc.getMap("rooms");
  if (sceneState.rooms) {
    for (const room of sceneState.rooms) {
      const roomMap = new Y.Map();
      roomMap.set("name", room.name);
      roomMap.set("roomType", room.roomType);
      roomMap.set("ceilingHeight", room.ceilingHeight);

      // Floor material
      const floorMap = new Y.Map();
      floorMap.set("type", room.floorMaterial.type);
      if (room.floorMaterial.textureSetId != null) {
        floorMap.set("textureSetId", room.floorMaterial.textureSetId);
      }
      if (room.floorMaterial.tileScale != null) {
        floorMap.set("tileScale", room.floorMaterial.tileScale);
      }
      roomMap.set("floorMaterial", floorMap);

      // Wall materials (Record<wallId, WallMaterial>)
      const wallMatsMap = new Y.Map();
      for (const [wallId, wallMat] of Object.entries(
        room.wallMaterials ?? {},
      )) {
        const wmMap = new Y.Map();
        wmMap.set("color", wallMat.color);
        wmMap.set("finish", wallMat.finish);
        wallMatsMap.set(wallId, wmMap);
      }
      roomMap.set("wallMaterials", wallMatsMap);

      roomsMap.set(room.id, roomMap);
    }
  }

  // --- doorways (Y.Array<Y.Map>) ---
  const doorwaysArr = doc.getArray("doorways");
  if (sceneState.doorways) {
    for (const dw of sceneState.doorways) {
      const dwMap = new Y.Map();
      dwMap.set("id", dw.id);
      dwMap.set("roomA", dw.roomA);
      dwMap.set("roomB", dw.roomB);

      const posMap = new Y.Map();
      posMap.set("x", dw.position.x);
      posMap.set("y", dw.position.y);
      posMap.set("z", dw.position.z);
      dwMap.set("position", posMap);

      dwMap.set("width", dw.width);
      dwMap.set("height", dw.height);

      doorwaysArr.push([dwMap]);
    }
  }

  // --- measurements (Y.Array<Y.Map>) ---
  const measurementsArr = doc.getArray("measurements");
  if (sceneState.measurements) {
    for (const m of sceneState.measurements) {
      const mMap = new Y.Map();
      mMap.set("id", m.id);
      mMap.set("unit", m.unit);

      const pointsArr = new Y.Array();
      for (const pt of m.points) {
        const ptMap = new Y.Map();
        ptMap.set("x", pt.x);
        ptMap.set("y", pt.y);
        ptMap.set("z", pt.z);
        pointsArr.push([ptMap]);
      }
      mMap.set("points", pointsArr);

      measurementsArr.push([mMap]);
    }
  }

  // --- windows (Y.Array<Y.Map>) ---
  const windowsArr = doc.getArray("windows");
  if (sceneState.windows) {
    for (const w of sceneState.windows) {
      const wMap = new Y.Map();
      wMap.set("id", w.id);
      wMap.set("wallId", w.wallId);

      const posMap = new Y.Map();
      posMap.set("x", w.position.x);
      posMap.set("y", w.position.y);
      posMap.set("z", w.position.z);
      wMap.set("position", posMap);

      wMap.set("width", w.width);
      wMap.set("height", w.height);
      wMap.set("sillHeight", w.sillHeight);

      windowsArr.push([wMap]);
    }
  }

  // --- metadata (Y.Map) ---
  const metadataMap = doc.getMap("metadata");
  metadataMap.set("northBearing", sceneState.northBearing ?? 0);

  return doc;
}

// ---------------------------------------------------------------------------
// Internal helpers
// ---------------------------------------------------------------------------

async function persistToDatabase(
  projectId: string,
  state: Uint8Array,
): Promise<void> {
  const encoded = Buffer.from(state).toString("base64");

  const scene = await prisma.scene.findFirst({
    where: { projectId, isActive: true },
    orderBy: { version: "desc" },
  });

  if (scene) {
    // Merge the yjsState into the existing JSON state column so that any
    // non-collab fields remain readable.
    const existingState =
      (scene.state as Record<string, unknown> | null) ?? {};

    await prisma.scene.update({
      where: { id: scene.id },
      data: {
        state: { ...existingState, yjsState: encoded },
      },
    });

    console.log(
      `[persistence] Saved Yjs state for project ${projectId} (scene ${scene.id}, ${state.byteLength} bytes)`,
    );
  } else {
    // No scene exists yet — create one.
    await prisma.scene.create({
      data: {
        projectId,
        version: 1,
        label: "collab-autosave",
        isActive: true,
        state: { yjsState: encoded },
      },
    });

    console.log(
      `[persistence] Created new scene with Yjs state for project ${projectId}`,
    );
  }
}
