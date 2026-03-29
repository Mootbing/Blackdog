"use client";

import { useState } from "react";
import { WALL_COLORS, FLOOR_MATERIALS } from "./paintPresets";

type Tab = "walls" | "floor";

export interface MaterialPickerProps {
  onWallColorChange: (color: string) => void;
  onFloorColorChange: (color: string) => void;
  onClose: () => void;
}

export function MaterialPicker({
  onWallColorChange,
  onFloorColorChange,
  onClose,
}: MaterialPickerProps) {
  const [activeTab, setActiveTab] = useState<Tab>("walls");
  const [selectedWallColor, setSelectedWallColor] = useState<string>(WALL_COLORS[0].hex);
  const [selectedFloorColor, setSelectedFloorColor] = useState<string>(FLOOR_MATERIALS[0].color);
  const [customHex, setCustomHex] = useState("");

  const handleWallColorClick = (hex: string) => {
    setSelectedWallColor(hex);
    onWallColorChange(hex);
  };

  const handleFloorClick = (color: string) => {
    setSelectedFloorColor(color);
    onFloorColorChange(color);
  };

  const handleCustomHexSubmit = () => {
    const hex = customHex.startsWith("#") ? customHex : `#${customHex}`;
    if (/^#[0-9A-Fa-f]{6}$/.test(hex)) {
      setSelectedWallColor(hex);
      onWallColorChange(hex);
      setCustomHex("");
    }
  };

  return (
    <div
      className="absolute top-[50px] left-[10px] z-50 w-72 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 shadow-xl"
      style={{ position: "absolute", top: 50, left: 10, zIndex: 50 }}
    >
      {/* Header */}
      <div className="flex items-center justify-between border-b border-gray-200 dark:border-gray-700 px-3 py-2">
        <h3 className="text-sm font-semibold text-gray-900 dark:text-gray-100">Materials</h3>
        <button
          onClick={onClose}
          className="rounded p-1 text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800 hover:text-gray-600 dark:hover:text-gray-300"
          aria-label="Close material picker"
        >
          <svg
            className="h-4 w-4"
            fill="none"
            viewBox="0 0 24 24"
            strokeWidth={2}
            stroke="currentColor"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M6 18 18 6M6 6l12 12"
            />
          </svg>
        </button>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-gray-200 dark:border-gray-700">
        <button
          onClick={() => setActiveTab("walls")}
          className={`flex-1 px-3 py-2 text-xs font-medium transition-colors ${
            activeTab === "walls"
              ? "border-b-2 border-gray-900 dark:border-gray-100 text-gray-900 dark:text-gray-100"
              : "text-gray-500 hover:text-gray-700 dark:hover:text-gray-300"
          }`}
        >
          Walls
        </button>
        <button
          onClick={() => setActiveTab("floor")}
          className={`flex-1 px-3 py-2 text-xs font-medium transition-colors ${
            activeTab === "floor"
              ? "border-b-2 border-gray-900 dark:border-gray-100 text-gray-900 dark:text-gray-100"
              : "text-gray-500 hover:text-gray-700 dark:hover:text-gray-300"
          }`}
        >
          Floor
        </button>
      </div>

      {/* Content */}
      <div className="max-h-80 overflow-y-auto p-3">
        {activeTab === "walls" && (
          <div>
            {/* Color swatch grid */}
            <div className="grid grid-cols-6 gap-1.5">
              {WALL_COLORS.map((color) => (
                <button
                  key={color.hex}
                  onClick={() => handleWallColorClick(color.hex)}
                  className={`group relative h-8 w-full rounded border transition-transform hover:scale-110 ${
                    selectedWallColor === color.hex
                      ? "ring-2 ring-gray-900 dark:ring-gray-100 ring-offset-1"
                      : "border-gray-200 dark:border-gray-700"
                  }`}
                  style={{ backgroundColor: color.hex }}
                  title={color.name}
                  aria-label={`Select ${color.name} wall color`}
                >
                  {/* Tooltip on hover */}
                  <span className="pointer-events-none absolute -top-7 left-1/2 z-10 hidden -translate-x-1/2 whitespace-nowrap rounded bg-gray-900 px-1.5 py-0.5 text-[10px] text-white group-hover:block">
                    {color.name}
                  </span>
                </button>
              ))}
            </div>

            {/* Custom hex input */}
            <div className="mt-3 flex items-center gap-2">
              <div className="relative flex-1">
                <span className="absolute left-2 top-1/2 -translate-y-1/2 text-xs text-gray-400">
                  #
                </span>
                <input
                  type="text"
                  value={customHex.replace(/^#/, "")}
                  onChange={(e) => setCustomHex(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") handleCustomHexSubmit();
                  }}
                  placeholder="Custom hex"
                  maxLength={7}
                  className="w-full rounded border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 py-1 pl-5 pr-2 text-xs text-gray-700 dark:text-gray-300 placeholder:text-gray-400 focus:border-gray-500 focus:outline-none focus:ring-1 focus:ring-gray-500"
                />
              </div>
              <button
                onClick={handleCustomHexSubmit}
                className="rounded bg-gray-900 px-2.5 py-1 text-xs font-medium text-white hover:bg-gray-800"
              >
                Apply
              </button>
            </div>

            {/* Current selection preview */}
            <div className="mt-3 flex items-center gap-2 rounded border border-gray-100 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 p-2">
              <div
                className="h-6 w-6 rounded border border-gray-200 dark:border-gray-700"
                style={{ backgroundColor: selectedWallColor }}
              />
              <span className="text-xs text-gray-600 dark:text-gray-400">
                {WALL_COLORS.find((c) => c.hex === selectedWallColor)?.name ??
                  selectedWallColor}
              </span>
              <span className="ml-auto text-[10px] font-mono text-gray-400">
                {selectedWallColor}
              </span>
            </div>
          </div>
        )}

        {activeTab === "floor" && (
          <div className="flex flex-col gap-1.5">
            {FLOOR_MATERIALS.map((material) => (
              <button
                key={material.name}
                onClick={() => handleFloorClick(material.color)}
                className={`flex items-center gap-3 rounded-md border px-3 py-2 text-left transition-colors hover:bg-gray-50 dark:hover:bg-gray-800 ${
                  selectedFloorColor === material.color
                    ? "border-gray-900 dark:border-gray-100 ring-1 ring-gray-900 dark:ring-gray-100"
                    : "border-gray-200 dark:border-gray-700"
                }`}
                aria-label={`Select ${material.name} floor material`}
              >
                <div
                  className="h-8 w-12 rounded border border-gray-200 dark:border-gray-700"
                  style={{ backgroundColor: material.color }}
                />
                <span className="text-xs font-medium text-gray-700 dark:text-gray-300">
                  {material.name}
                </span>
                <span className="ml-auto text-[10px] font-mono text-gray-400">
                  {material.color}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
