import { create } from 'zustand';
import { subscribeWithSelector } from 'zustand/middleware';
import type {
  SceneState,
  SceneObject,
  Measurement,
  Room,
  WallMaterial,
  FloorMaterial,
  Point3D,
} from '@blackdog/types';

export type TransformMode = 'translate' | 'rotate' | 'scale';
export type ActiveTool = 'select' | 'measure' | 'paint';

export interface CameraSettings {
  position: Point3D;
  target: Point3D;
  fov: number;
}

export interface EditorState {
  // Scene state
  scene: SceneState;
  projectId: string;

  // Selection
  selectedObjectId: string | null;
  transformMode: TransformMode;
  activeTool: ActiveTool;
  activeRoomId: string | null;

  // Camera
  camera: CameraSettings;

  // Lighting
  timeOfDay: number; // 0-24
  date: Date;
  latitude: number;
  longitude: number;
  liveTime: boolean;

  // UI state
  isLoading: boolean;
  showCeiling: boolean;
  showMeasurements: boolean;
  measurementUnit: 'metric' | 'imperial';
  budget: number | null;
  isChatOpen: boolean;

  // Computed getters
  selectedObject: () => SceneObject | undefined;
  activeRoom: () => Room | undefined;
  placedItemsWithPrices: () => SceneObject[];

  // Scene actions
  setScene: (scene: SceneState) => void;
  addObject: (obj: SceneObject) => void;
  removeObject: (id: string) => void;
  updateObjectTransform: (
    id: string,
    position: Point3D,
    rotation: Point3D,
    scale: Point3D,
  ) => void;

  // Selection actions
  selectObject: (id: string | null) => void;
  deselectAll: () => void;
  setTransformMode: (mode: TransformMode) => void;
  setActiveTool: (tool: ActiveTool) => void;
  setActiveRoom: (roomId: string | null) => void;

  // Material actions
  updateWallMaterial: (roomId: string, wallId: string, material: WallMaterial) => void;
  updateFloorMaterial: (roomId: string, material: FloorMaterial) => void;

  // Measurement actions
  addMeasurement: (measurement: Measurement) => void;
  removeMeasurement: (id: string) => void;
  clearMeasurements: () => void;

  // Camera
  setCamera: (settings: Partial<CameraSettings>) => void;

  // Lighting
  setTimeOfDay: (time: number) => void;
  setDate: (date: Date) => void;
  setLatLng: (lat: number, lng: number) => void;
  setLiveTime: (live: boolean) => void;

  // UI
  setLoading: (loading: boolean) => void;
  setShowCeiling: (show: boolean) => void;
  setShowMeasurements: (show: boolean) => void;
  setMeasurementUnit: (unit: 'metric' | 'imperial') => void;
  setBudget: (budget: number | null) => void;
  setProjectId: (id: string) => void;
  setChatOpen: (open: boolean) => void;
}

const emptyScene: SceneState = {
  rooms: [],
  doorways: [],
  objects: [],
  measurements: [],
  windows: [],
  northBearing: 0,
};

export const useEditorStore = create<EditorState>()(
  subscribeWithSelector((set, get) => ({
    // Initial state
    scene: emptyScene,
    projectId: '',
    selectedObjectId: null,
    transformMode: 'translate',
    activeTool: 'select',
    activeRoomId: null,
    camera: {
      position: { x: 5, y: 8, z: 5 },
      target: { x: 0, y: 0, z: 0 },
      fov: 50,
    },
    timeOfDay: 14,
    date: new Date(),
    latitude: 40.7128,
    longitude: -74.006,
    liveTime: false,
    isLoading: false,
    showCeiling: false,
    showMeasurements: true,
    measurementUnit: 'metric',
    budget: null,
    isChatOpen: false,

    // Computed
    selectedObject: () => {
      const state = get();
      return state.scene.objects.find((o) => o.id === state.selectedObjectId);
    },

    activeRoom: () => {
      const state = get();
      return state.scene.rooms.find((r) => r.id === state.activeRoomId);
    },

    placedItemsWithPrices: () => {
      const state = get();
      return state.scene.objects.filter((o) => o.productVariantId);
    },

    // Scene actions
    setScene: (scene) => {
      const current = get().scene;
      // Shallow-compare top-level keys to avoid unnecessary state updates
      if (
        current === scene ||
        (current.rooms === scene.rooms &&
          current.doorways === scene.doorways &&
          current.objects === scene.objects &&
          current.measurements === scene.measurements &&
          current.windows === scene.windows &&
          current.northBearing === scene.northBearing)
      ) {
        return;
      }
      set({ scene });
    },

    addObject: (obj) =>
      set((state) => ({
        scene: {
          ...state.scene,
          objects: [...state.scene.objects, obj],
        },
      })),

    removeObject: (id) =>
      set((state) => ({
        scene: {
          ...state.scene,
          objects: state.scene.objects.filter((o) => o.id !== id),
        },
        selectedObjectId: state.selectedObjectId === id ? null : state.selectedObjectId,
      })),

    updateObjectTransform: (id, position, rotation, scale) =>
      set((state) => ({
        scene: {
          ...state.scene,
          objects: state.scene.objects.map((o) =>
            o.id === id ? { ...o, position, rotation, scale } : o,
          ),
        },
      })),

    // Selection
    selectObject: (id) => set({ selectedObjectId: id }),
    deselectAll: () => set({ selectedObjectId: null }),
    setTransformMode: (mode) => set({ transformMode: mode }),
    setActiveTool: (tool) => set({ activeTool: tool }),
    setActiveRoom: (roomId) => set({ activeRoomId: roomId }),

    // Materials
    updateWallMaterial: (roomId, wallId, material) =>
      set((state) => ({
        scene: {
          ...state.scene,
          rooms: state.scene.rooms.map((r) =>
            r.id === roomId
              ? { ...r, wallMaterials: { ...r.wallMaterials, [wallId]: material } }
              : r,
          ),
        },
      })),

    updateFloorMaterial: (roomId, material) =>
      set((state) => ({
        scene: {
          ...state.scene,
          rooms: state.scene.rooms.map((r) =>
            r.id === roomId ? { ...r, floorMaterial: material } : r,
          ),
        },
      })),

    // Measurements
    addMeasurement: (measurement) =>
      set((state) => ({
        scene: {
          ...state.scene,
          measurements: [...state.scene.measurements, measurement],
        },
      })),

    removeMeasurement: (id) =>
      set((state) => ({
        scene: {
          ...state.scene,
          measurements: state.scene.measurements.filter((m) => m.id !== id),
        },
      })),

    clearMeasurements: () =>
      set((state) => ({
        scene: {
          ...state.scene,
          measurements: [],
        },
      })),

    // Camera
    setCamera: (settings) =>
      set((state) => ({
        camera: { ...state.camera, ...settings },
      })),

    // Lighting
    setTimeOfDay: (time) => set({ timeOfDay: time }),
    setDate: (date) => set({ date }),
    setLatLng: (lat, lng) => set({ latitude: lat, longitude: lng }),
    setLiveTime: (live) => set({ liveTime: live }),

    // UI
    setLoading: (loading) => set({ isLoading: loading }),
    setShowCeiling: (show) => set({ showCeiling: show }),
    setShowMeasurements: (show) => set({ showMeasurements: show }),
    setMeasurementUnit: (unit) => set({ measurementUnit: unit }),
    setBudget: (budget) => set({ budget }),
    setProjectId: (id) => set({ projectId: id }),
    setChatOpen: (open) => set({ isChatOpen: open }),
  })),
);
