"use client";

import { useMemo, useState } from "react";
import type { PlacedObject } from "@blackdog/editor-3d";

interface Room {
  id: string;
  name: string;
  boundaryPolygon: { x: number; z: number }[];
}

interface LayersPanelProps {
  placedObjects: PlacedObject[];
  sceneState?: any;
  onSelectObject?: (id: string | null) => void;
  onRemoveObject?: (id: string) => void;
}

function pointInPolygon(px: number, pz: number, polygon: { x: number; z: number }[]): boolean {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const xi = polygon[i]!.x, zi = polygon[i]!.z;
    const xj = polygon[j]!.x, zj = polygon[j]!.z;
    if ((zi > pz) !== (zj > pz) && px < ((xj - xi) * (pz - zi)) / (zj - zi) + xi) {
      inside = !inside;
    }
  }
  return inside;
}

export function LayersPanel({ placedObjects, sceneState, onSelectObject, onRemoveObject }: LayersPanelProps) {
  const [collapsedRooms, setCollapsedRooms] = useState<Set<string>>(new Set());
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const rooms: Room[] = useMemo(() => {
    if (!sceneState?.rooms) return [];
    return (sceneState.rooms as any[])
      .filter((r: any) => r.boundaryPolygon?.length >= 3)
      .map((r: any, i: number) => ({
        id: r.id ?? `room-${i}`,
        name: r.name ?? "Room",
        boundaryPolygon: r.boundaryPolygon,
      }));
  }, [sceneState]);

  // Group objects by room
  const groupedObjects = useMemo(() => {
    const groups: { room: Room | null; objects: PlacedObject[] }[] = [];
    const assigned = new Set<string>();

    for (const room of rooms) {
      const roomObjects = placedObjects.filter((obj) => {
        if (assigned.has(obj.id)) return false;
        const inRoom = pointInPolygon(obj.position[0], obj.position[2], room.boundaryPolygon);
        if (inRoom) assigned.add(obj.id);
        return inRoom;
      });
      groups.push({ room, objects: roomObjects });
    }

    // Unassigned objects
    const unassigned = placedObjects.filter((obj) => !assigned.has(obj.id));
    if (unassigned.length > 0 || rooms.length === 0) {
      groups.push({ room: null, objects: unassigned });
    }

    return groups;
  }, [rooms, placedObjects]);

  const toggleRoom = (roomId: string) => {
    setCollapsedRooms((prev) => {
      const next = new Set(prev);
      if (next.has(roomId)) next.delete(roomId);
      else next.add(roomId);
      return next;
    });
  };

  const handleSelect = (id: string) => {
    const newId = selectedId === id ? null : id;
    setSelectedId(newId);
    onSelectObject?.(newId);
  };

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between border-b border-border px-4 py-3">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-[#717171]">
          Layers
        </h3>
        <span className="text-[10px] text-[#b0b0b0]">
          {placedObjects.length} item{placedObjects.length !== 1 ? "s" : ""}
        </span>
      </div>

      <div className="flex-1 overflow-y-auto">
        {placedObjects.length === 0 ? (
          <div className="px-4 py-8 text-center text-xs text-[#b0b0b0]">
            Drag items from the catalog to place them
          </div>
        ) : (
          groupedObjects.map(({ room, objects }) => {
            const roomId = room?.id ?? "__unassigned";
            const roomName = room?.name ?? (rooms.length > 0 ? "Unassigned" : "Scene");
            const collapsed = collapsedRooms.has(roomId);

            return (
              <div key={roomId}>
                {/* Room header */}
                <button
                  onClick={() => toggleRoom(roomId)}
                  className="flex w-full items-center gap-2 px-3 py-2 text-left hover:bg-[#f7f7f7] border-b border-border/50"
                >
                  <svg
                    className={`h-3 w-3 text-[#b0b0b0] transition-transform ${collapsed ? "" : "rotate-90"}`}
                    fill="none"
                    viewBox="0 0 24 24"
                    strokeWidth={2}
                    stroke="currentColor"
                  >
                    <path strokeLinecap="round" strokeLinejoin="round" d="M8.25 4.5l7.5 7.5-7.5 7.5" />
                  </svg>
                  <span className="flex-1 text-xs font-medium text-[#222222]">
                    {roomName}
                  </span>
                  <span className="text-[10px] text-[#b0b0b0]">
                    {objects.length}
                  </span>
                </button>

                {/* Object list */}
                {!collapsed && objects.map((obj) => (
                  <div
                    key={obj.id}
                    onClick={() => handleSelect(obj.id)}
                    className={`group flex items-center gap-2 px-3 py-1.5 pl-8 cursor-pointer transition-colors ${
                      selectedId === obj.id
                        ? "bg-primary/10"
                        : "hover:bg-[#f7f7f7]"
                    }`}
                  >
                    {/* Color swatch */}
                    <div
                      className="h-3 w-3 flex-shrink-0 rounded-sm border border-[#dddddd]"
                      style={{ backgroundColor: obj.color }}
                    />
                    <span className="flex-1 truncate text-xs text-[#717171]">
                      {obj.name}
                    </span>
                    {obj.price > 0 && (
                      <span className="flex-shrink-0 text-[10px] text-[#b0b0b0]">
                        ${obj.price.toFixed(0)}
                      </span>
                    )}
                    {/* Delete button */}
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onRemoveObject?.(obj.id);
                      }}
                      className="hidden flex-shrink-0 rounded p-0.5 text-[#b0b0b0] hover:text-red-500 group-hover:block"
                      title="Remove"
                    >
                      <svg className="h-3 w-3" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                      </svg>
                    </button>
                  </div>
                ))}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
