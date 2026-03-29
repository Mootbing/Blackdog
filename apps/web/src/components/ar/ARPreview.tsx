"use client";

import { useEffect, useRef } from "react";
import { Button } from "@blackdog/ui";

interface ARPreviewProps {
  glbUrl: string;
  usdzUrl?: string;
  alt?: string;
  poster?: string;
  className?: string;
}

// Extend the JSX namespace to include model-viewer
declare global {
  namespace JSX {
    interface IntrinsicElements {
      "model-viewer": React.DetailedHTMLProps<
        React.HTMLAttributes<HTMLElement> & {
          src?: string;
          "ios-src"?: string;
          alt?: string;
          poster?: string;
          ar?: boolean;
          "ar-modes"?: string;
          "camera-controls"?: boolean;
          "auto-rotate"?: boolean;
          "shadow-intensity"?: string;
          "environment-image"?: string;
          exposure?: string;
        },
        HTMLElement
      >;
    }
  }
}

export function ARPreview({
  glbUrl,
  usdzUrl,
  alt = "3D Model",
  poster,
  className,
}: ARPreviewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const scriptLoaded = useRef(false);

  // Load model-viewer script dynamically
  useEffect(() => {
    if (scriptLoaded.current) return;

    const existingScript = document.querySelector(
      'script[src*="model-viewer"]',
    );
    if (!existingScript) {
      const script = document.createElement("script");
      script.type = "module";
      script.src =
        "https://ajax.googleapis.com/ajax/libs/model-viewer/3.5.0/model-viewer.min.js";
      document.head.appendChild(script);
    }

    scriptLoaded.current = true;
  }, []);

  return (
    <div className={`relative ${className ?? ""}`}>
      <model-viewer
        src={glbUrl}
        ios-src={usdzUrl}
        alt={alt}
        poster={poster}
        ar
        ar-modes="webxr scene-viewer quick-look"
        camera-controls
        auto-rotate
        shadow-intensity="1"
        exposure="0.75"
        style={{
          width: "100%",
          height: "100%",
          minHeight: "300px",
          backgroundColor: "#f9fafb",
          borderRadius: "0.75rem",
        }}
      />

      {/* Fallback AR button for browsers that don't support model-viewer AR */}
      <div className="absolute bottom-4 left-4 right-4">
        <Button
          variant="outline"
          className="w-full bg-white/90 dark:bg-gray-900/90 backdrop-blur-sm"
          onClick={() => {
            // model-viewer handles AR activation internally
            const mv = containerRef.current?.querySelector("model-viewer");
            if (mv) {
              (mv as any).activateAR?.();
            }
          }}
        >
          <svg className="mr-2 h-4 w-4" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" d="M7.5 3.75H6A2.25 2.25 0 0 0 3.75 6v1.5M16.5 3.75H18A2.25 2.25 0 0 1 20.25 6v1.5m0 9V18A2.25 2.25 0 0 1 18 20.25h-1.5m-9 0H6A2.25 2.25 0 0 1 3.75 18v-1.5M12 9v6m3-3H9" />
          </svg>
          View in AR
        </Button>
      </div>
    </div>
  );
}
