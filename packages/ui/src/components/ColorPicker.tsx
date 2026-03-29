"use client";
import * as React from "react";
import { cn } from "../utils";

const DEFAULT_SWATCHES = [
  "#FFFFFF", "#F3F4F6", "#D1D5DB", "#6B7280", "#374151", "#111827",
  "#FEE2E2", "#FECACA", "#FCA5A5", "#EF4444", "#DC2626", "#991B1B",
  "#FEF3C7", "#FDE68A", "#FCD34D", "#F59E0B", "#D97706", "#92400E",
  "#DCFCE7", "#BBF7D0", "#86EFAC", "#22C55E", "#16A34A", "#166534",
  "#DBEAFE", "#BFDBFE", "#93C5FD", "#3B82F6", "#2563EB", "#1E40AF",
  "#E0E7FF", "#C7D2FE", "#A5B4FC", "#6366F1", "#4F46E5", "#3730A3",
  "#F3E8FF", "#E9D5FF", "#D8B4FE", "#A855F7", "#9333EA", "#6B21A8",
  "#FCE7F3", "#FBCFE8", "#F9A8D4", "#EC4899", "#DB2777", "#9D174D",
];

export interface ColorPickerProps
  extends Omit<React.HTMLAttributes<HTMLDivElement>, "onChange"> {
  value?: string;
  onChange?: (color: string) => void;
  defaultValue?: string;
  swatches?: string[];
  label?: string;
}

const HEX_REGEX = /^#([0-9A-Fa-f]{3}|[0-9A-Fa-f]{6})$/;

function normalizeHex(hex: string): string {
  const cleaned = hex.startsWith("#") ? hex : `#${hex}`;
  return cleaned.toUpperCase();
}

const ColorPicker = React.forwardRef<HTMLDivElement, ColorPickerProps>(
  (
    {
      className,
      value: controlledValue,
      onChange,
      defaultValue = "#4F46E5",
      swatches = DEFAULT_SWATCHES,
      label,
      ...props
    },
    ref,
  ) => {
    const [internalValue, setInternalValue] = React.useState(defaultValue);
    const [hexInput, setHexInput] = React.useState(defaultValue);

    const isControlled = controlledValue !== undefined;
    const currentValue = normalizeHex(
      isControlled ? controlledValue : internalValue,
    );

    const selectColor = React.useCallback(
      (color: string) => {
        const normalized = normalizeHex(color);
        if (!isControlled) {
          setInternalValue(normalized);
        }
        setHexInput(normalized);
        onChange?.(normalized);
      },
      [isControlled, onChange],
    );

    // Sync hex input when controlled value changes
    React.useEffect(() => {
      if (isControlled && controlledValue) {
        setHexInput(normalizeHex(controlledValue));
      }
    }, [isControlled, controlledValue]);

    const handleHexSubmit = React.useCallback(() => {
      const normalized = normalizeHex(hexInput);
      if (HEX_REGEX.test(normalized)) {
        selectColor(normalized);
      } else {
        // Reset to current value if invalid
        setHexInput(currentValue);
      }
    }, [hexInput, selectColor, currentValue]);

    return (
      <div ref={ref} className={cn("flex flex-col gap-3", className)} {...props}>
        {label && (
          <label className="text-sm font-medium text-gray-700 dark:text-gray-300">{label}</label>
        )}

        {/* Color preview */}
        <div className="flex items-center gap-3">
          <div
            className="h-10 w-10 shrink-0 rounded-lg border border-border shadow-sm"
            style={{ backgroundColor: currentValue }}
          />
          <div className="flex items-center gap-1">
            <span className="text-sm text-gray-400">#</span>
            <input
              type="text"
              value={hexInput.replace("#", "")}
              onChange={(e) => {
                const raw = e.target.value.replace(/[^0-9A-Fa-f]/g, "").slice(0, 6);
                setHexInput(`#${raw}`);
              }}
              onBlur={handleHexSubmit}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  handleHexSubmit();
                }
              }}
              className="h-8 w-20 rounded border border-border bg-white dark:bg-gray-800 px-2 text-sm font-mono uppercase text-gray-900 dark:text-gray-100 focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/20"
              maxLength={6}
              aria-label="Hex color code"
            />
          </div>
        </div>

        {/* Swatch grid */}
        <div className="grid grid-cols-6 gap-1.5">
          {swatches.map((swatch) => {
            const normalized = normalizeHex(swatch);
            const isSelected = normalized === currentValue;

            return (
              <button
                key={swatch}
                type="button"
                className={cn(
                  "h-7 w-7 rounded-md border transition-transform hover:scale-110 focus:outline-none focus:ring-2 focus:ring-primary-500 focus:ring-offset-1",
                  isSelected
                    ? "border-primary-600 ring-2 ring-primary-500"
                    : "border-gray-200 dark:border-gray-700",
                )}
                style={{ backgroundColor: swatch }}
                onClick={() => selectColor(swatch)}
                aria-label={`Select color ${swatch}`}
                aria-pressed={isSelected}
              />
            );
          })}
        </div>
      </div>
    );
  },
);

ColorPicker.displayName = "ColorPicker";

export { ColorPicker, DEFAULT_SWATCHES };
