"use client";

import { useState, useCallback, type RefObject } from "react";
import { Button, Tooltip, Spinner } from "@blackdog/ui";
import type { EditorHandle } from "@blackdog/editor-3d";

interface RenderCaptureProps {
  editorRef: RefObject<EditorHandle | null>;
}

interface RenderResult {
  description: string;
  style: string;
}

/**
 * Captures the current R3F canvas viewport and sends it to AI
 * for a photorealistic render description. Rendered as an overlay
 * button in the editor toolbar + a result modal.
 */
export function RenderCapture({ editorRef }: RenderCaptureProps) {
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<RenderResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const handleCapture = useCallback(async () => {
    setLoading(true);
    setError(null);
    setResult(null);

    try {
      // Find the R3F canvas element in the DOM
      const canvas = document.querySelector("canvas") as HTMLCanvasElement | null;
      if (!canvas) {
        throw new Error("No canvas element found. Make sure the 3D editor is loaded.");
      }

      // Get the WebGL context to force a render before capture
      const gl = canvas.getContext("webgl2") ?? canvas.getContext("webgl");

      let screenshot: string;

      if (gl) {
        // Read pixels directly from the WebGL context (works without preserveDrawingBuffer)
        const width = gl.drawingBufferWidth;
        const height = gl.drawingBufferHeight;
        const pixels = new Uint8Array(width * height * 4);
        gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);

        // Create an offscreen canvas to flip the image (WebGL reads bottom-to-top)
        const offscreen = document.createElement("canvas");
        offscreen.width = width;
        offscreen.height = height;
        const ctx = offscreen.getContext("2d")!;
        const imageData = ctx.createImageData(width, height);

        // Flip vertically
        for (let y = 0; y < height; y++) {
          for (let x = 0; x < width; x++) {
            const srcIdx = ((height - y - 1) * width + x) * 4;
            const dstIdx = (y * width + x) * 4;
            imageData.data[dstIdx] = pixels[srcIdx]!;
            imageData.data[dstIdx + 1] = pixels[srcIdx + 1]!;
            imageData.data[dstIdx + 2] = pixels[srcIdx + 2]!;
            imageData.data[dstIdx + 3] = pixels[srcIdx + 3]!;
          }
        }

        ctx.putImageData(imageData, 0, 0);
        screenshot = offscreen.toDataURL("image/png");
      } else {
        // Fallback: try toDataURL directly (works if preserveDrawingBuffer is true)
        screenshot = canvas.toDataURL("image/png");
      }

      // Get scene data from the editor handle
      const placedObjects = editorRef.current?.getPlacedObjects() ?? [];
      const roomDims = editorRef.current?.getRoomDimensions() ?? { width: 10, depth: 10 };

      // Camera defaults matching the Canvas camera prop: position [5, 8, 5], fov 50
      const camera = {
        position: [5, 8, 5] as [number, number, number],
        rotation: [0, 0, 0] as [number, number, number],
        fov: 50,
      };

      // Map placed objects to the API format
      const objects = placedObjects.map((obj) => ({
        name: obj.name,
        position: obj.position,
        dimensions: obj.dimensions,
      }));

      const response = await fetch("/api/ai/render", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          screenshot,
          camera,
          objects,
          roomDimensions: roomDims,
        }),
      });

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error ?? `Request failed (${response.status})`);
      }

      const data = (await response.json()) as RenderResult;
      setResult(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to generate render description");
    } finally {
      setLoading(false);
    }
  }, [editorRef]);

  const handleCopy = useCallback(async () => {
    if (!result) return;
    try {
      await navigator.clipboard.writeText(result.description);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback for older browsers
      const textarea = document.createElement("textarea");
      textarea.value = result.description;
      textarea.style.position = "fixed";
      textarea.style.opacity = "0";
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand("copy");
      document.body.removeChild(textarea);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  }, [result]);

  const handleClose = useCallback(() => {
    setResult(null);
    setError(null);
  }, []);

  return (
    <>
      {/* Camera/Render Button */}
      <Tooltip content="AI Render">
        <Button
          variant="ghost"
          size="sm"
          onClick={handleCapture}
          disabled={loading}
        >
          {loading ? (
            <Spinner size="sm" />
          ) : (
            <svg
              className="h-4 w-4"
              fill="none"
              viewBox="0 0 24 24"
              strokeWidth={1.5}
              stroke="currentColor"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M6.827 6.175A2.31 2.31 0 0 1 5.186 7.23c-.38.054-.757.112-1.134.175C2.999 7.58 2.25 8.507 2.25 9.574V18a2.25 2.25 0 0 0 2.25 2.25h15A2.25 2.25 0 0 0 21.75 18V9.574c0-1.067-.75-1.994-1.802-2.169a47.865 47.865 0 0 0-1.134-.175 2.31 2.31 0 0 1-1.64-1.055l-.822-1.316a2.192 2.192 0 0 0-1.736-1.039 48.774 48.774 0 0 0-5.232 0 2.192 2.192 0 0 0-1.736 1.039l-.821 1.316Z"
              />
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M16.5 12.75a4.5 4.5 0 1 1-9 0 4.5 4.5 0 0 1 9 0ZM18.75 10.5h.008v.008h-.008V10.5Z"
              />
            </svg>
          )}
        </Button>
      </Tooltip>

      {/* Result Modal Overlay */}
      {(result || error) && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm"
          onClick={handleClose}
        >
          <div
            className="mx-4 w-full max-w-lg rounded-xl border border-gray-200 bg-white p-6 shadow-2xl dark:border-gray-700 dark:bg-gray-900"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <svg
                  className="h-5 w-5 text-indigo-500"
                  fill="none"
                  viewBox="0 0 24 24"
                  strokeWidth={1.5}
                  stroke="currentColor"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M6.827 6.175A2.31 2.31 0 0 1 5.186 7.23c-.38.054-.757.112-1.134.175C2.999 7.58 2.25 8.507 2.25 9.574V18a2.25 2.25 0 0 0 2.25 2.25h15A2.25 2.25 0 0 0 21.75 18V9.574c0-1.067-.75-1.994-1.802-2.169a47.865 47.865 0 0 0-1.134-.175 2.31 2.31 0 0 1-1.64-1.055l-.822-1.316a2.192 2.192 0 0 0-1.736-1.039 48.774 48.774 0 0 0-5.232 0 2.192 2.192 0 0 0-1.736 1.039l-.821 1.316Z"
                  />
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M16.5 12.75a4.5 4.5 0 1 1-9 0 4.5 4.5 0 0 1 9 0ZM18.75 10.5h.008v.008h-.008V10.5Z"
                  />
                </svg>
                <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100">
                  AI Render Prompt
                </h3>
              </div>
              <button
                onClick={handleClose}
                className="rounded-md p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-600 dark:hover:bg-gray-800 dark:hover:text-gray-300"
              >
                <svg
                  className="h-5 w-5"
                  fill="none"
                  viewBox="0 0 24 24"
                  strokeWidth={1.5}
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

            {error ? (
              /* Error state */
              <div className="rounded-lg border border-red-200 bg-red-50 p-4 dark:border-red-800 dark:bg-red-900/20">
                <p className="text-sm text-red-700 dark:text-red-400">{error}</p>
              </div>
            ) : result ? (
              /* Success state */
              <>
                {/* Style badge */}
                <div className="mb-3">
                  <span className="inline-block rounded-full bg-indigo-100 px-3 py-1 text-xs font-medium text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-300">
                    {result.style}
                  </span>
                </div>

                {/* Description */}
                <div className="mb-4 rounded-lg border border-gray-200 bg-gray-50 p-4 dark:border-gray-700 dark:bg-gray-800">
                  <p className="text-sm leading-relaxed text-gray-800 dark:text-gray-200">
                    {result.description}
                  </p>
                </div>

                {/* Actions */}
                <div className="flex items-center gap-3">
                  <Button
                    variant="default"
                    size="sm"
                    onClick={handleCopy}
                    className="flex items-center gap-2"
                  >
                    {copied ? (
                      <>
                        <svg
                          className="h-4 w-4"
                          fill="none"
                          viewBox="0 0 24 24"
                          strokeWidth={1.5}
                          stroke="currentColor"
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            d="m4.5 12.75 6 6 9-13.5"
                          />
                        </svg>
                        Copied!
                      </>
                    ) : (
                      <>
                        <svg
                          className="h-4 w-4"
                          fill="none"
                          viewBox="0 0 24 24"
                          strokeWidth={1.5}
                          stroke="currentColor"
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            d="M15.666 3.888A2.25 2.25 0 0 0 13.5 2.25h-3c-1.03 0-1.9.693-2.166 1.638m7.332 0c.055.194.084.4.084.612v0a.75.75 0 0 1-.75.75H9.75a.75.75 0 0 1-.75-.75v0c0-.212.03-.418.084-.612m7.332 0c.646.049 1.288.11 1.927.184 1.1.128 1.907 1.077 1.907 2.185V19.5a2.25 2.25 0 0 1-2.25 2.25H6.75A2.25 2.25 0 0 1 4.5 19.5V6.257c0-1.108.806-2.057 1.907-2.185a48.208 48.208 0 0 1 1.927-.184"
                          />
                        </svg>
                        Copy prompt
                      </>
                    )}
                  </Button>
                  <span className="text-xs text-gray-500 dark:text-gray-400">
                    Paste into Midjourney, DALL-E, or Stable Diffusion
                  </span>
                </div>
              </>
            ) : null}
          </div>
        </div>
      )}
    </>
  );
}
