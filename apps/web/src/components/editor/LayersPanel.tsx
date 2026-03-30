"use client";

import { useMemo, useState } from "react";
import type { PlacedObject } from "@blackdog/editor-3d";

interface Room {
  id: string;
  name: string;
  boundaryPolygon: { x: number; z: number }[];
}

interface CollisionInfo {
  /** Set of object IDs that are colliding */
  collidingIds: Set<string>;
  /** Map from objectId to list of collision descriptions */
  descriptions: Map<string, string[]>;
}

interface LayersPanelProps {
  placedObjects: PlacedObject[];
  sceneState?: any;
  onSelectObject?: (id: string | null) => void;
  onRemoveObject?: (id: string) => void;
  onFocusObject?: (id: string) => void;
  collisions?: CollisionInfo;
  budget?: number;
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

/** Warning triangle with exclamation mark — 1px border collision indicator. */
function CollisionBadge({ descriptions, onClick }: { descriptions: string[]; onClick?: () => void }) {
  return (
    <button
      onClick={(e) => {
        e.stopPropagation();
        onClick?.();
      }}
      title={descriptions.join("; ")}
      className="flex-shrink-0 flex items-center justify-center"
      style={{
        width: 18,
        height: 18,
        padding: 0,
        background: "none",
        border: "none",
        cursor: "pointer",
        position: "relative",
      }}
    >
      <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
        <path
          d="M8 1.5L14.9 13.5H1.1L8 1.5Z"
          fill="#fef2f2"
          stroke="#dc2626"
          strokeWidth="1"
          strokeLinejoin="round"
        />
        <text
          x="8"
          y="12"
          textAnchor="middle"
          fill="#dc2626"
          fontSize="9"
          fontWeight="bold"
          fontFamily="sans-serif"
        >
          !
        </text>
      </svg>
    </button>
  );
}

/** Collision summary banner at the top of the layers panel. */
function CollisionSummary({
  count,
  onClick,
}: {
  count: number;
  onClick: () => void;
}) {
  if (count === 0) return null;

  return (
    <button
      onClick={onClick}
      className="flex w-full items-center gap-2 border-b px-3 py-2 text-left transition-colors hover:bg-red-50"
      style={{
        background: "#fef2f2",
        borderColor: "#fecaca",
      }}
    >
      <svg width="14" height="14" viewBox="0 0 16 16" fill="none" className="flex-shrink-0">
        <path
          d="M8 1.5L14.9 13.5H1.1L8 1.5Z"
          fill="#fef2f2"
          stroke="#dc2626"
          strokeWidth="1"
          strokeLinejoin="round"
        />
        <text
          x="8"
          y="12"
          textAnchor="middle"
          fill="#dc2626"
          fontSize="9"
          fontWeight="bold"
          fontFamily="sans-serif"
        >
          !
        </text>
      </svg>
      <span className="flex-1 text-xs font-medium" style={{ color: "#dc2626" }}>
        {count} collision{count !== 1 ? "s" : ""} detected
      </span>
      <span className="text-[10px]" style={{ color: "#f87171" }}>
        Click to review
      </span>
    </button>
  );
}

export function LayersPanel({ placedObjects, sceneState, onSelectObject, onRemoveObject, onFocusObject, collisions, budget }: LayersPanelProps) {
  const [collapsedRooms, setCollapsedRooms] = useState<Set<string>>(new Set());
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const collidingIds = collisions?.collidingIds ?? new Set<string>();
  const collisionDescriptions = collisions?.descriptions ?? new Map<string, string[]>();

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

  // Count collisions per room
  const roomCollisionCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const { room, objects } of groupedObjects) {
      const roomId = room?.id ?? "__unassigned";
      const count = objects.filter((obj) => collidingIds.has(obj.id)).length;
      if (count > 0) counts.set(roomId, count);
    }
    return counts;
  }, [groupedObjects, collidingIds]);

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

  const handleFocusCollision = (objectId: string) => {
    setSelectedId(objectId);
    onSelectObject?.(objectId);
    onFocusObject?.(objectId);
  };

  // Focus on the first colliding object when clicking the summary
  const handleSummaryClick = () => {
    const firstColliding = placedObjects.find((obj) => collidingIds.has(obj.id));
    if (firstColliding) {
      handleFocusCollision(firstColliding.id);
    }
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

      {/* Collision summary banner */}
      <CollisionSummary
        count={collidingIds.size}
        onClick={handleSummaryClick}
      />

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
            const roomCollisions = roomCollisionCounts.get(roomId) ?? 0;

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
                  {roomCollisions > 0 && (
                    <span
                      className="flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[10px] font-medium"
                      style={{ background: "#fef2f2", color: "#dc2626", border: "1px solid #fecaca" }}
                    >
                      <svg width="10" height="10" viewBox="0 0 16 16" fill="none">
                        <path d="M8 2L14 13H2L8 2Z" fill="none" stroke="#dc2626" strokeWidth="1.2" />
                        <text x="8" y="11.5" textAnchor="middle" fill="#dc2626" fontSize="8" fontWeight="bold" fontFamily="sans-serif">!</text>
                      </svg>
                      {roomCollisions}
                    </span>
                  )}
                  <span className="text-[10px] text-[#b0b0b0]">
                    {objects.length}
                  </span>
                </button>

                {/* Object list */}
                {!collapsed && objects.map((obj) => {
                  const isColliding = collidingIds.has(obj.id);
                  const descriptions = collisionDescriptions.get(obj.id) ?? [];

                  return (
                    <div
                      key={obj.id}
                      onClick={() => handleSelect(obj.id)}
                      className={`group flex items-center gap-2 px-3 py-1.5 pl-8 cursor-pointer transition-colors ${
                        selectedId === obj.id
                          ? "bg-primary/10"
                          : isColliding
                            ? "hover:bg-red-50"
                            : "hover:bg-[#f7f7f7]"
                      }`}
                      style={isColliding ? { background: selectedId === obj.id ? undefined : "#fff5f5" } : undefined}
                    >
                      {/* Color swatch — red border if colliding */}
                      <div
                        className="h-3 w-3 flex-shrink-0 rounded-sm"
                        style={{
                          backgroundColor: obj.color,
                          border: isColliding ? "2px solid #dc2626" : "1px solid #dddddd",
                        }}
                      />
                      {/* Name — red text if colliding */}
                      <span
                        className="flex-1 truncate text-xs"
                        style={{ color: isColliding ? "#dc2626" : "#717171", fontWeight: isColliding ? 500 : 400 }}
                      >
                        {obj.name}
                      </span>
                      {obj.price > 0 && (
                        <span className="flex-shrink-0 text-[10px] text-[#b0b0b0]">
                          ${obj.price.toFixed(0)}
                        </span>
                      )}
                      {/* Cart / vendor link — visible when selected */}
                      {selectedId === obj.id && obj.url && (
                        <a
                          href={obj.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          className="flex-shrink-0 rounded p-0.5 text-[#717171] transition-colors hover:text-primary"
                          title={`Buy from ${obj.vendor ?? "retailer"}`}
                        >
                          <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 3h1.386c.51 0 .955.343 1.087.835l.383 1.437M7.5 14.25a3 3 0 0 0-3 3h15.75m-12.75-3h11.218c1.121-2.3 2.1-4.684 2.924-7.138a60.114 60.114 0 0 0-16.536-1.84M7.5 14.25 5.106 5.272M6 20.25a.75.75 0 1 1-1.5 0 .75.75 0 0 1 1.5 0Zm12.75 0a.75.75 0 1 1-1.5 0 .75.75 0 0 1 1.5 0Z" />
                          </svg>
                        </a>
                      )}
                      {/* Collision warning badge — red triangle with ! */}
                      {isColliding && (
                        <CollisionBadge
                          descriptions={descriptions}
                          onClick={() => handleFocusCollision(obj.id)}
                        />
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
                  );
                })}
              </div>
            );
          })
        )}
      </div>

      {/* Total footer */}
      {placedObjects.length > 0 && (
        <div className="border-t border-border px-4 py-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#222]">Total</span>
            <span className="text-sm font-bold text-[#222]">
              ${placedObjects.reduce((sum, o) => sum + (o.price ?? 0), 0).toLocaleString("en-US", { maximumFractionDigits: 0 })}
            </span>
          </div>
          {budget != null && budget > 0 && (() => {
            const total = placedObjects.reduce((sum, o) => sum + (o.price ?? 0), 0);
            const pct = Math.min((total / budget) * 100, 100);
            const over = total > budget;
            return (
              <>
                <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[#e5e7eb]">
                  <div
                    className="h-full rounded-full transition-all"
                    style={{
                      width: `${pct}%`,
                      background: pct >= 90 ? "#ef4444" : pct >= 70 ? "#eab308" : "#22c55e",
                    }}
                  />
                </div>
                <div className="mt-1 text-[10px]" style={{ color: over ? "#dc2626" : "#16a34a" }}>
                  {over
                    ? `Over by $${(total - budget).toLocaleString("en-US", { maximumFractionDigits: 0 })}`
                    : `$${(budget - total).toLocaleString("en-US", { maximumFractionDigits: 0 })} remaining`}
                </div>
              </>
            );
          })()}
        </div>
      )}
    </div>
  );
}
