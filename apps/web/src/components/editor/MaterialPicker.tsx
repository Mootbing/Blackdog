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
      className="absolute top-[50px] left-[10px] z-50 w-72 rounded-lg border border-[#dddddd] bg-white shadow-xl"
      style={{ position: "absolute", top: 50, left: 10, zIndex: 50 }}
    >
      {/* Header */}
      <div className="flex items-center justify-between border-b border-[#dddddd] px-3 py-2">
        <h3 className="text-sm font-semibold text-[#222222]">Materials</h3>
        <button
          onClick={onClose}
          className="rounded p-1 text-[#b0b0b0] hover:bg-[#f7f7f7] hover:text-[#717171]"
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
      <div className="flex border-b border-[#dddddd]">
        <button
          onClick={() => setActiveTab("walls")}
          className={`flex-1 px-3 py-2 text-xs font-medium transition-colors ${
            activeTab === "walls"
              ? "border-b-2 border-[#222222] text-[#222222]"
              : "text-[#717171] hover:text-[#222222]"
          }`}
        >
          Walls
        </button>
        <button
          onClick={() => setActiveTab("floor")}
          className={`flex-1 px-3 py-2 text-xs font-medium transition-colors ${
            activeTab === "floor"
              ? "border-b-2 border-[#222222] text-[#222222]"
              : "text-[#717171] hover:text-[#222222]"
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
                      ? "ring-2 ring-[#222222] ring-offset-1"
                      : "border-[#dddddd]"
                  }`}
                  style={{ backgroundColor: color.hex }}
                  title={color.name}
                  aria-label={`Select ${color.name} wall color`}
                >
                  {/* Tooltip on hover */}
                  <span className="pointer-events-none absolute -top-7 left-1/2 z-10 hidden -translate-x-1/2 whitespace-nowrap rounded bg-[#222222] px-1.5 py-0.5 text-[10px] text-white group-hover:block">
                    {color.name}
                  </span>
                </button>
              ))}
            </div>

            {/* Custom hex input */}
            <div className="mt-3 flex items-center gap-2">
              <div className="relative flex-1">
                <span className="absolute left-2 top-1/2 -translate-y-1/2 text-xs text-[#b0b0b0]">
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
                  className="w-full rounded border border-[#dddddd] bg-white py-1 pl-5 pr-2 text-xs text-[#222222] placeholder:text-[#b0b0b0] focus:border-[#717171] focus:outline-none focus:ring-1 focus:ring-[#717171]"
                />
              </div>
              <button
                onClick={handleCustomHexSubmit}
                className="rounded bg-[#222222] px-2.5 py-1 text-xs font-medium text-white hover:bg-[#222222]/80"
              >
                Apply
              </button>
            </div>

            {/* Current selection preview */}
            <div className="mt-3 flex items-center gap-2 rounded border border-[#ebebeb] bg-[#f7f7f7] p-2">
              <div
                className="h-6 w-6 rounded border border-[#dddddd]"
                style={{ backgroundColor: selectedWallColor }}
              />
              <span className="text-xs text-[#717171]">
                {WALL_COLORS.find((c) => c.hex === selectedWallColor)?.name ??
                  selectedWallColor}
              </span>
              <span className="ml-auto text-[10px] font-mono text-[#b0b0b0]">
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
                className={`flex items-center gap-3 rounded-md border px-3 py-2 text-left transition-colors hover:bg-[#f7f7f7] ${
                  selectedFloorColor === material.color
                    ? "border-[#222222] ring-1 ring-[#222222]"
                    : "border-[#dddddd]"
                }`}
                aria-label={`Select ${material.name} floor material`}
              >
                <div
                  className="h-8 w-12 rounded border border-[#dddddd]"
                  style={{ backgroundColor: material.color }}
                />
                <span className="text-xs font-medium text-[#222222]">
                  {material.name}
                </span>
                <span className="ml-auto text-[10px] font-mono text-[#b0b0b0]">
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
