"use client";
import * as React from "react";
import { cn } from "../utils";

export interface TooltipProps
  extends Omit<React.HTMLAttributes<HTMLDivElement>, "content"> {
  content: React.ReactNode;
  side?: "top" | "bottom" | "left" | "right";
  delayMs?: number;
}

const positionClasses = {
  top: "bottom-full left-1/2 -translate-x-1/2 mb-2",
  bottom: "top-full left-1/2 -translate-x-1/2 mt-2",
  left: "right-full top-1/2 -translate-y-1/2 mr-2",
  right: "left-full top-1/2 -translate-y-1/2 ml-2",
} as const;

const Tooltip = React.forwardRef<HTMLDivElement, TooltipProps>(
  (
    { className, content, side = "top", delayMs = 300, children, ...props },
    ref,
  ) => {
    const [visible, setVisible] = React.useState(false);
    const timeoutRef = React.useRef<ReturnType<typeof setTimeout>>(undefined);

    const show = React.useCallback(() => {
      timeoutRef.current = setTimeout(() => setVisible(true), delayMs);
    }, [delayMs]);

    const hide = React.useCallback(() => {
      clearTimeout(timeoutRef.current);
      setVisible(false);
    }, []);

    React.useEffect(() => {
      return () => clearTimeout(timeoutRef.current);
    }, []);

    return (
      <div
        ref={ref}
        className={cn("relative inline-flex", className)}
        onMouseEnter={show}
        onMouseLeave={hide}
        onFocus={show}
        onBlur={hide}
        {...props}
      >
        {children}
        {visible && (
          <div
            role="tooltip"
            className={cn(
              "pointer-events-none absolute z-50 max-w-xs animate-fade-in rounded-md bg-gray-900 px-3 py-1.5 text-xs text-white shadow-md",
              positionClasses[side],
            )}
          >
            {content}
          </div>
        )}
      </div>
    );
  },
);

Tooltip.displayName = "Tooltip";

export { Tooltip };
