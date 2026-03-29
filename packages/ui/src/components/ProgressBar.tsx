"use client";
import * as React from "react";
import { cn } from "../utils";

export interface ProgressBarProps extends React.HTMLAttributes<HTMLDivElement> {
  value: number;
  max?: number;
  label?: string;
  showPercentage?: boolean;
  /** Override automatic color zones */
  color?: string;
}

function getZoneColor(percent: number): string {
  if (percent >= 90) return "bg-red-500";
  if (percent >= 70) return "bg-yellow-500";
  return "bg-green-500";
}

function getZoneTextColor(percent: number): string {
  if (percent >= 90) return "text-red-600";
  if (percent >= 70) return "text-yellow-600";
  return "text-green-600";
}

const ProgressBar = React.forwardRef<HTMLDivElement, ProgressBarProps>(
  (
    {
      className,
      value,
      max = 100,
      label,
      showPercentage = false,
      color,
      ...props
    },
    ref,
  ) => {
    const percent = Math.min(100, Math.max(0, (value / max) * 100));
    const barColor = color || getZoneColor(percent);
    const textColor = color ? "text-gray-700 dark:text-gray-300" : getZoneTextColor(percent);

    return (
      <div ref={ref} className={cn("flex flex-col gap-1.5", className)} {...props}>
        {(label || showPercentage) && (
          <div className="flex items-center justify-between">
            {label && (
              <span className="text-sm font-medium text-gray-700 dark:text-gray-300">{label}</span>
            )}
            {showPercentage && (
              <span className={cn("text-sm font-medium tabular-nums", textColor)}>
                {Math.round(percent)}%
              </span>
            )}
          </div>
        )}
        <div
          className="h-2.5 w-full overflow-hidden rounded-full bg-gray-200 dark:bg-gray-700"
          role="progressbar"
          aria-valuenow={value}
          aria-valuemin={0}
          aria-valuemax={max}
          aria-label={label}
        >
          <div
            className={cn(
              "h-full rounded-full transition-all duration-300 ease-out",
              barColor,
            )}
            style={{ width: `${percent}%` }}
          />
        </div>
      </div>
    );
  },
);

ProgressBar.displayName = "ProgressBar";

export { ProgressBar };
