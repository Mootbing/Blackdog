"use client";

import { useState } from "react";
import { Spinner } from "@blackdog/ui";
import { ItemInfoCard } from "./ItemInfoCard";

interface SceneObject {
  id: string;
  name: string;
  thumbnail?: string | null;
  price?: number;
  currency?: string;
  dimWidth?: number | null;
  dimHeight?: number | null;
  dimDepth?: number | null;
  vendorName?: string;
  vendorUrl?: string;
  productVariantId?: string;
  position: { x: number; y: number; z: number };
  rotation: { x: number; y: number; z: number };
}

interface RoomViewerProps {
  sceneState: {
    rooms: unknown[];
    objects: SceneObject[];
    doorways: unknown[];
    windows: unknown[];
  };
  onItemClick?: (item: SceneObject) => void;
  onAddToCart?: (productVariantId: string) => void;
}

export function RoomViewer({ sceneState, onItemClick, onAddToCart }: RoomViewerProps) {
  const [selectedItem, setSelectedItem] = useState<SceneObject | null>(null);

  const handleItemClick = (item: SceneObject) => {
    setSelectedItem(item);
    onItemClick?.(item);
  };

  return (
    <div className="relative h-full w-full">
      {/* R3F Canvas placeholder - in production this would use @react-three/fiber */}
      <div className="flex h-full items-center justify-center bg-gradient-to-b from-gray-800 to-gray-900 text-gray-400">
        <div className="text-center">
          <svg className="mx-auto h-20 w-20 opacity-50" fill="none" viewBox="0 0 24 24" strokeWidth={0.5} stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" d="m21 7.5-9-5.25L3 7.5m18 0-9 5.25m9-5.25v9l-9 5.25M3 7.5l9 5.25M3 7.5v9l9 5.25m0-9v9" />
          </svg>
          <p className="mt-4 text-sm">3D Room Viewer</p>
          <p className="mt-1 text-xs text-gray-500">
            {sceneState.objects.length} objects in scene
          </p>
          <p className="mt-1 text-xs text-gray-500">
            Orbit controls enabled - click items for details
          </p>

          {/* Clickable object list for demo */}
          {sceneState.objects.length > 0 && (
            <div className="mx-auto mt-6 max-w-sm space-y-1">
              {sceneState.objects.slice(0, 5).map((obj) => (
                <button
                  key={obj.id}
                  onClick={() => handleItemClick(obj)}
                  className="block w-full rounded-md px-3 py-2 text-left text-xs text-gray-300 hover:bg-gray-700"
                >
                  {obj.name}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Item Info Card */}
      {selectedItem && (
        <ItemInfoCard
          item={{
            id: selectedItem.id,
            name: selectedItem.name,
            thumbnail: selectedItem.thumbnail,
            price: selectedItem.price ?? 0,
            currency: selectedItem.currency,
            dimWidth: selectedItem.dimWidth,
            dimHeight: selectedItem.dimHeight,
            dimDepth: selectedItem.dimDepth,
            vendorName: selectedItem.vendorName,
            vendorUrl: selectedItem.vendorUrl,
            productVariantId: selectedItem.productVariantId,
          }}
          onClose={() => setSelectedItem(null)}
          onAddToCart={onAddToCart}
        />
      )}
    </div>
  );
}
