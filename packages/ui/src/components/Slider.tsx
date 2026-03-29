"use client";
import * as React from "react";
import { cn } from "../utils";

export interface SliderProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, "type" | "size"> {
  label?: string;
  showValue?: boolean;
  formatValue?: (value: number) => string;
}

const Slider = React.forwardRef<HTMLInputElement, SliderProps>(
  (
    {
      className,
      label,
      showValue = false,
      formatValue,
      id,
      value,
      defaultValue,
      min = 0,
      max = 100,
      ...props
    },
    ref,
  ) => {
    const sliderId = id || React.useId();
    const [internalValue, setInternalValue] = React.useState<number>(
      Number(defaultValue ?? min),
    );

    const isControlled = value !== undefined;
    const currentValue = isControlled ? Number(value) : internalValue;
    const displayValue = formatValue
      ? formatValue(currentValue)
      : String(currentValue);

    return (
      <div className="flex flex-col gap-2">
        {(label || showValue) && (
          <div className="flex items-center justify-between">
            {label && (
              <label
                htmlFor={sliderId}
                className="text-sm font-medium text-gray-700 dark:text-gray-300"
              >
                {label}
              </label>
            )}
            {showValue && (
              <span className="text-sm tabular-nums text-gray-500">
                {displayValue}
              </span>
            )}
          </div>
        )}
        <input
          ref={ref}
          id={sliderId}
          type="range"
          min={min}
          max={max}
          value={currentValue}
          onChange={(e) => {
            if (!isControlled) {
              setInternalValue(Number(e.target.value));
            }
            props.onChange?.(e);
          }}
          className={cn(
            "h-2 w-full cursor-pointer appearance-none rounded-full bg-gray-200 dark:bg-gray-700 outline-none",
            "[&::-webkit-slider-thumb]:h-5 [&::-webkit-slider-thumb]:w-5 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-primary-600 [&::-webkit-slider-thumb]:shadow-md [&::-webkit-slider-thumb]:transition-transform [&::-webkit-slider-thumb]:hover:scale-110",
            "[&::-moz-range-thumb]:h-5 [&::-moz-range-thumb]:w-5 [&::-moz-range-thumb]:appearance-none [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-0 [&::-moz-range-thumb]:bg-primary-600 [&::-moz-range-thumb]:shadow-md [&::-moz-range-thumb]:transition-transform [&::-moz-range-thumb]:hover:scale-110",
            "focus-visible:ring-2 focus-visible:ring-primary-500/20",
            "disabled:cursor-not-allowed disabled:opacity-50",
            className,
          )}
          {...props}
        />
      </div>
    );
  },
);

Slider.displayName = "Slider";

export { Slider };
