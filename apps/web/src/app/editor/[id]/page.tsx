"use client";

import { useState, useRef, useCallback, use } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import dynamic from "next/dynamic";
import { Button, Spinner, Tooltip } from "@blackdog/ui";
import type { EditorHandle } from "@blackdog/editor-3d";
import { trpc } from "@/lib/trpc";
import { SearchPanel } from "@/components/catalog/SearchPanel";
import { ShareDialog } from "@/components/share/ShareDialog";
import { RenderCapture } from "@/components/editor/RenderCapture";

const Editor = dynamic(
  () => import("@blackdog/editor-3d").then((m) => m.Editor),
  { ssr: false, loading: () => <div className="flex h-full items-center justify-center bg-gray-900 text-gray-400"><Spinner size="lg" /></div> },
);

const PASTEL_COLORS = [
  "#a7c7e7", "#b5ead7", "#ffd6a5", "#ffadad", "#caffbf",
  "#bdb2ff", "#ffc6ff", "#fdffb6", "#9bf6ff", "#e4c1f9",
];

function randomPastel(): string {
  return PASTEL_COLORS[Math.floor(Math.random() * PASTEL_COLORS.length)];
}

interface EditorPageProps {
  params: Promise<{ id: string }>;
}

export default function EditorPage({ params }: EditorPageProps) {
  const { id: projectId } = use(params);
  const router = useRouter();
  const { status } = useSession();

  const editorRef = useRef<EditorHandle>(null);

  const [catalogOpen, setCatalogOpen] = useState(true);
  const [shareDialogOpen, setShareDialogOpen] = useState(false);
  const [measureMode, setMeasureMode] = useState(false);
  const [timeOfDay, setTimeOfDay] = useState(12);

  const { data: project, isLoading } = trpc.project.getById.useQuery(
    { id: projectId },
    { enabled: status === "authenticated" },
  );

  const saveMutation = trpc.scene.save.useMutation();

  const handlePlaceProduct = useCallback((product: any) => {
    const dims = product.dimensions ?? { width: 1, height: 1, depth: 1 };
    const x = (Math.random() - 0.5) * 6;
    const z = (Math.random() - 0.5) * 6;

    // Use IKEA images directly, proxy Amazon images
    let thumb = product.thumbnail ?? undefined;
    if (thumb && thumb.includes('amazon.com')) {
      thumb = `/api/img?url=${encodeURIComponent(thumb)}`;
    }

    editorRef.current?.placeProduct({
      id: `placed-${product.id}-${Date.now()}`,
      name: product.name,
      position: [x, 0, z],
      dimensions: dims,
      color: randomPastel(),
      modelUrl: product.modelUrl ?? null,
      thumbnail: thumb,
      price: product.price ?? 0,
    });
  }, []);

  if (status === "loading" || isLoading) {
    return (
      <div className="flex h-[calc(100vh-4rem)] items-center justify-center">
        <Spinner size="lg" />
      </div>
    );
  }

  if (status === "unauthenticated") {
    return (
      <div className="flex h-[calc(100vh-4rem)] items-center justify-center">
        <p className="text-gray-600 dark:text-gray-400">Please sign in to access the editor.</p>
      </div>
    );
  }

  if (!project) {
    return (
      <div className="flex h-[calc(100vh-4rem)] items-center justify-center">
        <p className="text-gray-600 dark:text-gray-400">Project not found.</p>
      </div>
    );
  }

  const handleSave = () => {
    saveMutation.mutate({
      projectId,
      label: "manual save",
      state: project.scenes[0]?.state ?? {
        rooms: [],
        doorways: [],
        objects: [],
        measurements: [],
        windows: [],
        northBearing: 0,
      },
    });
  };

  return (
    <div className="flex h-[calc(100vh-4rem)] flex-col">
      {/* Toolbar */}
      <div className="flex items-center justify-between border-b border-border dark:border-gray-700 bg-white dark:bg-gray-900 px-4 py-2">
        <div className="flex items-center gap-2">
          <button
            onClick={() => router.push("/projects")}
            className="rounded-md p-1.5 text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800 dark:bg-gray-800 hover:text-gray-700 dark:text-gray-300"
          >
            <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" d="M10.5 19.5 3 12m0 0 7.5-7.5M3 12h18" />
            </svg>
          </button>
          <h2 className="text-sm font-semibold text-gray-900 dark:text-gray-100">{project.name}</h2>
        </div>

        <div className="flex items-center gap-1">
          {/* Save */}
          <Tooltip content="Save">
            <Button
              variant="ghost"
              size="sm"
              onClick={handleSave}
              disabled={saveMutation.isPending}
            >
              <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 0 0 5.25 21h13.5A2.25 2.25 0 0 0 21 18.75V16.5M16.5 12 12 16.5m0 0L7.5 12m4.5 4.5V3" />
              </svg>
            </Button>
          </Tooltip>

          {/* Undo */}
          <Tooltip content="Undo">
            <Button variant="ghost" size="sm">
              <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" d="M9 15 3 9m0 0 6-6M3 9h12a6 6 0 0 1 0 12h-3" />
              </svg>
            </Button>
          </Tooltip>

          {/* Redo */}
          <Tooltip content="Redo">
            <Button variant="ghost" size="sm">
              <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" d="m15 15 6-6m0 0-6-6m6 6H9a6 6 0 0 0 0 12h3" />
              </svg>
            </Button>
          </Tooltip>

          <div className="mx-2 h-6 w-px bg-border" />

          {/* Measurement Tool */}
          <Tooltip content="Measurement Tool">
            <Button
              variant={measureMode ? "default" : "ghost"}
              size="sm"
              onClick={() => setMeasureMode(!measureMode)}
            >
              <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" d="M7.5 3.75H6A2.25 2.25 0 0 0 3.75 6v1.5M16.5 3.75H18A2.25 2.25 0 0 1 20.25 6v1.5m0 9V18A2.25 2.25 0 0 1 18 20.25h-1.5m-9 0H6A2.25 2.25 0 0 1 3.75 18v-1.5" />
              </svg>
            </Button>
          </Tooltip>

          {/* Time of Day */}
          <div className="flex items-center gap-2 px-2">
            <Tooltip content="Time of Day">
              <svg className="h-4 w-4 text-gray-500 dark:text-gray-400" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 3v2.25m6.364.386-1.591 1.591M21 12h-2.25m-.386 6.364-1.591-1.591M12 18.75V21m-4.773-4.227-1.591 1.591M5.25 12H3m4.227-4.773L5.636 5.636M15.75 12a3.75 3.75 0 1 1-7.5 0 3.75 3.75 0 0 1 7.5 0Z" />
              </svg>
            </Tooltip>
            <input
              type="range"
              min={0}
              max={24}
              step={0.5}
              value={timeOfDay}
              onChange={(e) => setTimeOfDay(parseFloat(e.target.value))}
              className="h-1 w-24 cursor-pointer accent-primary"
            />
            <span className="text-xs text-gray-500 dark:text-gray-400 tabular-nums">
              {Math.floor(timeOfDay)}:{timeOfDay % 1 === 0 ? "00" : "30"}
            </span>
          </div>

          <div className="mx-2 h-6 w-px bg-border" />

          {/* AI Render */}
          <RenderCapture editorRef={editorRef} />

          {/* Share */}
          <Tooltip content="Share">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setShareDialogOpen(true)}
            >
              <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" d="M7.217 10.907a2.25 2.25 0 1 0 0 2.186m0-2.186c.18.324.283.696.283 1.093s-.103.77-.283 1.093m0-2.186 9.566-5.314m-9.566 7.5 9.566 5.314m0 0a2.25 2.25 0 1 0 3.935 2.186 2.25 2.25 0 0 0-3.935-2.186Zm0-12.814a2.25 2.25 0 1 0 3.933-2.185 2.25 2.25 0 0 0-3.933 2.185Z" />
              </svg>
            </Button>
          </Tooltip>

          {/* Catalog Toggle */}
          <Tooltip content="Toggle Catalog">
            <Button
              variant={catalogOpen ? "default" : "ghost"}
              size="sm"
              onClick={() => setCatalogOpen(!catalogOpen)}
            >
              <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 10.5V6a3.75 3.75 0 1 0-7.5 0v4.5m11.356-1.993 1.263 12c.07.665-.45 1.243-1.119 1.243H4.25a1.125 1.125 0 0 1-1.12-1.243l1.264-12A1.125 1.125 0 0 1 5.513 7.5h12.974c.576 0 1.059.435 1.119 1.007ZM8.625 10.5a.375.375 0 1 1-.75 0 .375.375 0 0 1 .75 0Zm7.5 0a.375.375 0 1 1-.75 0 .375.375 0 0 1 .75 0Z" />
              </svg>
            </Button>
          </Tooltip>
        </div>
      </div>

      {/* Editor Content */}
      <div className="flex flex-1 overflow-hidden">
        {/* 3D Editor Canvas — accepts drag-and-drop from catalog */}
        <div
          className="flex-1"
          onDragOver={(e) => {
            e.preventDefault();
            e.dataTransfer.dropEffect = "copy";
          }}
          onDrop={(e) => {
            e.preventDefault();
            try {
              const data = e.dataTransfer.getData("application/json");
              if (data) {
                const product = JSON.parse(data);
                handlePlaceProduct(product);
              }
            } catch {}
          }}
        >
          <Editor
            ref={editorRef}
            projectId={projectId}
            sceneState={project.scenes?.[0]?.state as any}
            budget={project.budget ? Number(project.budget) : undefined}
            onSave={(state) => {
              saveMutation.mutate({
                projectId,
                label: "manual save",
                state,
              });
            }}
          />
        </div>

        {/* Right Sidebar - Catalog */}
        {catalogOpen && (
          <div className="w-80 border-l border-border dark:border-gray-700 bg-white dark:bg-gray-900">
            <SearchPanel onPlaceProduct={handlePlaceProduct} />
          </div>
        )}
      </div>

      {/* Share Dialog */}
      <ShareDialog
        projectId={projectId}
        open={shareDialogOpen}
        onOpenChange={setShareDialogOpen}
      />
    </div>
  );
}
