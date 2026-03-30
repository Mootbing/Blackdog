"use client";

import { useState, useRef, useCallback, useEffect, use } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useSession } from "next-auth/react";
import dynamic from "next/dynamic";
import { Button, Spinner, Tooltip } from "@blackdog/ui";
import type { EditorHandle, PlacedObject } from "@blackdog/editor-3d";
import { trpc } from "@/lib/trpc";
import { SearchPanel } from "@/components/catalog/SearchPanel";
import { LayersPanel } from "@/components/editor/LayersPanel";
import { ShareDialog } from "@/components/share/ShareDialog";
import { RenderCapture } from "@/components/editor/RenderCapture";
import { VersionHistoryPanel } from "@/components/editor/VersionHistoryPanel";

// ─── AI Chat Types ──────────────────────────────────────────────────────────────

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  suggestions?: AISuggestion[];
}

interface AISuggestion {
  name: string;
  id: string;
  reason: string;
  dimensions?: { width: number; height: number; depth: number };
  color?: string;
  price?: number;
}

const SUGGESTED_PROMPTS = [
  "Furnish this room",
  "Find a sofa under $500",
  "What's missing?",
];

const Editor = dynamic(
  () => import("@blackdog/editor-3d").then((m) => m.Editor),
  { ssr: false, loading: () => <div className="flex h-full items-center justify-center bg-[#e8eaed] text-[#717171]"><Spinner size="lg" /></div> },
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
  const searchParams = useSearchParams();
  const editToken = searchParams.get("editToken");
  const isEditTokenMode = !!editToken;
  const { status } = useSession();

  const editorRef = useRef<EditorHandle>(null);

  const [sidebarTab, setSidebarTab] = useState<"search" | "ai">("search");
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [layersOpen, setLayersOpen] = useState(true);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [shareDialogOpen, setShareDialogOpen] = useState(false);
  const [measureMode, setMeasureMode] = useState(false);
  const [timeOfDay, setTimeOfDay] = useState(12);
  const [placedObjects, setPlacedObjects] = useState<PlacedObject[]>([]);
  const [canUndo, setCanUndo] = useState(false);
  const [canRedo, setCanRedo] = useState(false);
  const [editorKey, setEditorKey] = useState(0); // used to force re-mount after restore

  // Autosave status: "idle" | "saving" | "saved"
  const [saveStatus, setSaveStatus] = useState<"idle" | "saving" | "saved">("idle");
  const saveStatusTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // AI Chat state
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [chatInput, setChatInput] = useState("");
  const [chatLoading, setChatLoading] = useState(false);
  const chatMessagesEndRef = useRef<HTMLDivElement>(null);
  const chatInputRef = useRef<HTMLInputElement>(null);

  // Track the product being dragged from the catalog
  const draggingProductRef = useRef<any>(null);

  // --- Owner-mode queries (authenticated) ---
  const { data: ownedProject, isLoading: isLoadingOwned } = trpc.project.getById.useQuery(
    { id: projectId },
    { enabled: status === "authenticated" && !isEditTokenMode },
  );

  // --- Edit-token-mode queries (public, no auth needed) ---
  const { data: sharedProject, isLoading: isLoadingShared } = trpc.project.getByEditToken.useQuery(
    { id: projectId, editToken: editToken ?? "" },
    { enabled: isEditTokenMode },
  );

  const project = ownedProject ?? sharedProject;
  const isLoading = isEditTokenMode ? isLoadingShared : isLoadingOwned;

  const onSaveSuccess = useCallback(() => {
    setSaveStatus("saved");
    if (saveStatusTimerRef.current) clearTimeout(saveStatusTimerRef.current);
    saveStatusTimerRef.current = setTimeout(() => setSaveStatus("idle"), 2000);
  }, []);

  // Owner-mode mutations
  const saveMutation = trpc.scene.save.useMutation({ onSuccess: onSaveSuccess });
  const autosaveMutation = trpc.scene.autosave.useMutation({ onSuccess: onSaveSuccess });
  const updateProjectMutation = trpc.project.update.useMutation();

  // Edit-token-mode mutations
  const saveByTokenMutation = trpc.scene.saveByEditToken.useMutation({ onSuccess: onSaveSuccess });
  const autosaveByTokenMutation = trpc.scene.autosaveByEditToken.useMutation({ onSuccess: onSaveSuccess });
  const updateProjectByTokenMutation = trpc.project.updateByEditToken.useMutation();

  // Debounced autosave: fires 3s after placedObjects change
  const autosaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const initialLoadRef = useRef(true);

  useEffect(() => {
    // Skip autosave on initial load (objects haven't been user-modified yet)
    if (initialLoadRef.current) {
      initialLoadRef.current = false;
      return;
    }

    if (autosaveTimerRef.current) clearTimeout(autosaveTimerRef.current);

    autosaveTimerRef.current = setTimeout(() => {
      const state = editorRef.current?.getSceneState();
      if (!state) return;

      setSaveStatus("saving");
      if (isEditTokenMode) {
        autosaveByTokenMutation.mutate({ projectId, editToken: editToken!, state });
      } else {
        autosaveMutation.mutate({ projectId, state });
      }

      // Also capture thumbnail
      const screenshot = editorRef.current?.getScreenshot();
      if (screenshot) {
        if (isEditTokenMode) {
          updateProjectByTokenMutation.mutate({ id: projectId, editToken: editToken!, thumbnail: screenshot });
        } else {
          updateProjectMutation.mutate({ id: projectId, thumbnail: screenshot });
        }
      }
    }, 3000);

    return () => {
      if (autosaveTimerRef.current) clearTimeout(autosaveTimerRef.current);
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [placedObjects]);

  const buildPlacedObject = useCallback((product: any) => {
    const dims = product.dimensions ?? { width: 1, height: 1, depth: 1 };
    let thumb = product.thumbnail ?? undefined;
    if (thumb && thumb.includes('amazon.com')) {
      thumb = `/api/img?url=${encodeURIComponent(thumb)}`;
    }
    return {
      id: `placed-${product.id}-${Date.now()}`,
      name: product.name,
      position: [0, 0, 0] as [number, number, number],
      rotation: [0, 0, 0] as [number, number, number],
      dimensions: dims,
      color: randomPastel(),
      modelUrl: product.modelUrl ?? null,
      thumbnail: thumb,
      price: product.price ?? 0,
      url: product.url ?? undefined,
      vendor: product.vendor ?? undefined,
    };
  }, []);

  const handlePlaceProduct = useCallback((product: any) => {
    editorRef.current?.startPlacing(buildPlacedObject(product));
  }, [buildPlacedObject]);

  // Drag-to-place: remember which product is being dragged
  const handleDragStartProduct = useCallback((product: any) => {
    draggingProductRef.current = product;
  }, []);

  // When drag enters the canvas, start ghost placement
  const handleCanvasDragEnter = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    if (draggingProductRef.current) {
      editorRef.current?.startPlacing(buildPlacedObject(draggingProductRef.current));
      draggingProductRef.current = null;
    }
  }, [buildPlacedObject]);

  const handleCanvasDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
  }, []);

  const handleCanvasDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    draggingProductRef.current = null;
  }, []);

  const handleCanvasDragLeave = useCallback((e: React.DragEvent) => {
    // Only cancel if leaving the canvas entirely (not entering a child)
    if (!e.currentTarget.contains(e.relatedTarget as Node)) {
      editorRef.current?.cancelPlacing();
      draggingProductRef.current = null;
    }
  }, []);

  const handleObjectsChange = useCallback((objects: PlacedObject[]) => {
    setPlacedObjects(objects);
  }, []);

  const handleUndoRedoChange = useCallback((undoable: boolean, redoable: boolean) => {
    setCanUndo(undoable);
    setCanRedo(redoable);
  }, []);

  const utils = trpc.useUtils();
  const handleVersionRestore = useCallback((version: number) => {
    // Invalidate project query to get the new active scene, then re-mount editor
    const invalidate = isEditTokenMode
      ? utils.project.getByEditToken.invalidate({ id: projectId, editToken: editToken! })
      : utils.project.getById.invalidate({ id: projectId });
    invalidate.then(() => {
      setEditorKey((k) => k + 1);
      setHistoryOpen(false);
    });
  }, [projectId, utils, isEditTokenMode, editToken]);

  const handleSelectObject = useCallback((id: string | null) => {
    editorRef.current?.selectObject(id);
  }, []);

  // Auto-scroll chat messages
  useEffect(() => {
    chatMessagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [chatMessages]);

  // Focus chat input when switching to AI tab
  useEffect(() => {
    if (sidebarTab === "ai") setTimeout(() => chatInputRef.current?.focus(), 100);
  }, [sidebarTab]);

  const sendChatMessage = useCallback(
    async (text: string) => {
      if (!text.trim() || chatLoading) return;

      const userMsg: ChatMessage = { id: `msg-${Date.now()}`, role: "user", content: text.trim() };
      setChatMessages((prev) => [...prev, userMsg]);
      setChatInput("");
      setChatLoading(true);

      try {
        const dims = editorRef.current?.getRoomDimensions() ?? { width: 10, depth: 10 };
        const objects = editorRef.current?.getPlacedObjects() ?? placedObjects;
        const sceneState = project?.scenes?.[0]?.state as any;
        const rooms = sceneState?.rooms as any[] | undefined;
        const roomNamesList = rooms?.map((r: any) => r.name).filter(Boolean) ?? [];

        const history = chatMessages.map((m) => ({ role: m.role, content: m.content }));
        const res = await fetch("/api/ai/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            message: text.trim(),
            context: {
              placedObjects: objects.map((o) => ({
                id: o.id, name: o.name, position: o.position, dimensions: o.dimensions, color: o.color, price: o.price,
              })),
              roomWidth: dims.width,
              roomDepth: dims.depth,
              roomNames: roomNamesList,
              totalSpent: objects.reduce((t, o) => t + (o.price ?? 0), 0),
            },
            history,
          }),
        });
        if (!res.ok) throw new Error(`API error: ${res.status}`);
        const data = await res.json();
        setChatMessages((prev) => [
          ...prev,
          {
            id: `msg-${Date.now()}-ai`,
            role: "assistant",
            content: data.reply || "Sorry, I could not generate a response.",
            suggestions: data.suggestions,
          },
        ]);
      } catch (err) {
        const errMsg = err instanceof Error ? err.message : "Unknown error";
        setChatMessages((prev) => [
          ...prev,
          { id: `msg-${Date.now()}-err`, role: "assistant", content: `Sorry, something went wrong: ${errMsg}` },
        ]);
      } finally {
        setChatLoading(false);
      }
    },
    [chatMessages, chatLoading, placedObjects, project],
  );

  const handleChatSubmit = useCallback(
    (e: React.FormEvent) => { e.preventDefault(); sendChatMessage(chatInput); },
    [chatInput, sendChatMessage],
  );

  const handlePlaceSuggestion = useCallback(
    (s: AISuggestion) => {
      const dims = s.dimensions ?? { width: 1, height: 1, depth: 1 };
      const roomDims = editorRef.current?.getRoomDimensions() ?? { width: 10, depth: 10 };
      const maxX = (roomDims.width > 1 ? roomDims.width : 10) / 2 - dims.width / 2;
      const maxZ = (roomDims.depth > 1 ? roomDims.depth : 10) / 2 - dims.depth / 2;
      const x = (Math.random() - 0.5) * maxX * 1.5;
      const z = (Math.random() - 0.5) * maxZ * 1.5;
      editorRef.current?.placeProduct({
        id: `ai-${s.id}-${Date.now()}`,
        name: s.name,
        position: [x, 0, z],
        rotation: [0, 0, 0],
        dimensions: dims,
        color: s.color ?? "#808080",
        price: s.price ?? 0,
      });
    },
    [],
  );

  if (isEditTokenMode ? isLoading : (status === "loading" || isLoading)) {
    return (
      <div className="flex h-screen items-center justify-center">
        <Spinner size="lg" />
      </div>
    );
  }

  if (!isEditTokenMode && status === "unauthenticated") {
    return (
      <div className="flex h-screen items-center justify-center">
        <p className="text-[#717171]">Please sign in to access the editor.</p>
      </div>
    );
  }

  if (!project) {
    return (
      <div className="flex h-screen items-center justify-center">
        <p className="text-[#717171]">Project not found.</p>
      </div>
    );
  }

  const handleSave = () => {
    const state = editorRef.current?.getSceneState();
    if (!state) return;

    setSaveStatus("saving");
    if (isEditTokenMode) {
      saveByTokenMutation.mutate({ projectId, editToken: editToken!, label: "manual save", state });
    } else {
      saveMutation.mutate({ projectId, label: "manual save", state });
    }

    // Capture thumbnail
    const screenshot = editorRef.current?.getScreenshot();
    if (screenshot) {
      if (isEditTokenMode) {
        updateProjectByTokenMutation.mutate({ id: projectId, editToken: editToken!, thumbnail: screenshot });
      } else {
        updateProjectMutation.mutate({ id: projectId, thumbnail: screenshot });
      }
    }
  };

  return (
    <div className="flex h-screen flex-col">
      {/* Toolbar */}
      <div className="flex items-center justify-between border-b border-border bg-white px-4 py-2">
        <div className="flex items-center gap-2">
          <button
            onClick={() => router.push(isEditTokenMode ? "/" : "/projects")}
            className="rounded-md p-1.5 text-[#717171] hover:bg-[#f7f7f7] hover:text-[#222222]"
          >
            <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" d="M10.5 19.5 3 12m0 0 7.5-7.5M3 12h18" />
            </svg>
          </button>
          <h2 className="text-sm font-semibold text-[#222222]">
            {project.name}
            {isEditTokenMode && (
              <span className="ml-2 rounded-full bg-blue-100 px-2 py-0.5 text-[10px] font-medium text-blue-700">
                Shared Edit
              </span>
            )}
          </h2>

          {/* Autosave indicator */}
          <div className="flex items-center gap-1.5 text-xs text-[#999]">
            {saveStatus === "saving" && (
              <>
                <svg className="h-3 w-3 animate-spin" viewBox="0 0 16 16" fill="none">
                  <circle cx="8" cy="8" r="6" stroke="currentColor" strokeWidth="2" strokeDasharray="28" strokeDashoffset="8" strokeLinecap="round" />
                </svg>
                <span>Saving...</span>
              </>
            )}
            {saveStatus === "saved" && (
              <>
                <svg className="h-3 w-3 text-emerald-500" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M3 8.5l3.5 3.5 6.5-7" />
                </svg>
                <span className="text-emerald-600">Saved</span>
              </>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1">
          {/* Save */}
          <Tooltip content="Save">
            <Button
              variant="ghost"
              size="sm"
              onClick={handleSave}
              disabled={saveMutation.isPending || saveByTokenMutation.isPending}
            >
              <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" d="M17.593 3.322c1.1.128 1.907 1.077 1.907 2.185V21L12 17.25 4.5 21V5.507c0-1.108.806-2.057 1.907-2.185a48.507 48.507 0 0 1 11.186 0Z" />
              </svg>
            </Button>
          </Tooltip>

          {/* Download GLB */}
          <Tooltip content="Download 3D Scene (.glb)">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => editorRef.current?.exportGLTF()}
            >
              <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 0 0 5.25 21h13.5A2.25 2.25 0 0 0 21 18.75V16.5M16.5 12 12 16.5m0 0L7.5 12m4.5 4.5V3" />
              </svg>
            </Button>
          </Tooltip>

          {/* Undo */}
          <Tooltip content="Undo (Ctrl+Z)">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => editorRef.current?.undo()}
              disabled={!canUndo}
              className={canUndo ? "" : "opacity-40"}
            >
              <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" d="M9 15 3 9m0 0 6-6M3 9h12a6 6 0 0 1 0 12h-3" />
              </svg>
            </Button>
          </Tooltip>

          {/* Redo */}
          <Tooltip content="Redo (Ctrl+Shift+Z)">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => editorRef.current?.redo()}
              disabled={!canRedo}
              className={canRedo ? "" : "opacity-40"}
            >
              <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" d="m15 15 6-6m0 0-6-6m6 6H9a6 6 0 0 0 0 12h3" />
              </svg>
            </Button>
          </Tooltip>

          {/* Version History */}
          <Tooltip content="Version History">
            <Button
              variant={historyOpen ? "default" : "ghost"}
              size="sm"
              onClick={() => setHistoryOpen(!historyOpen)}
            >
              <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 6v6h4.5m4.5 0a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z" />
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
              <svg className="h-4 w-4 text-[#717171]" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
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
            <span className="text-xs text-[#717171] tabular-nums">
              {Math.floor(timeOfDay)}:{timeOfDay % 1 === 0 ? "00" : "30"}
            </span>
          </div>

          <div className="mx-2 h-6 w-px bg-border" />

          {/* AI Render */}
          <RenderCapture editorRef={editorRef} />

          {/* Share (owner only) */}
          {!isEditTokenMode && (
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
          )}

          {/* Layers Toggle */}
          <Tooltip content="Toggle Layers">
            <Button
              variant={layersOpen ? "default" : "ghost"}
              size="sm"
              onClick={() => setLayersOpen(!layersOpen)}
            >
              <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" d="M6.429 9.75 2.25 12l4.179 2.25m0-4.5 5.571 3 5.571-3m-11.142 0L2.25 7.5 12 2.25l9.75 5.25-4.179 2.25m0 0L12 12.75 6.429 9.75m11.142 0 4.179 2.25L12 17.25 2.25 12l4.179-2.25m11.142 0 4.179 2.25L12 22.5l-9.75-5.25 4.179-2.25" />
              </svg>
            </Button>
          </Tooltip>

          {/* Sidebar Toggle */}
          <Tooltip content="Toggle Sidebar">
            <Button
              variant={sidebarOpen ? "default" : "ghost"}
              size="sm"
              onClick={() => setSidebarOpen(!sidebarOpen)}
            >
              <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 6.75h16.5M3.75 12h16.5m-16.5 5.25H12" />
              </svg>
            </Button>
          </Tooltip>
        </div>
      </div>

      {/* Editor Content */}
      <div className="flex flex-1 overflow-hidden">
        {/* Left Sidebar - Layers */}
        {layersOpen && (
          <div className="w-64 shrink-0 border-r border-border bg-white">
            <LayersPanel
              placedObjects={placedObjects}
              sceneState={project.scenes?.[0]?.state as any}
              onSelectObject={handleSelectObject}
              onRemoveObject={(id) => editorRef.current?.removeObject(id)}
              budget={project.budget ? Number(project.budget) : undefined}
            />
          </div>
        )}

        {/* 3D Editor Canvas */}
        <div
          className="min-w-0 flex-1"
          onDragEnter={handleCanvasDragEnter}
          onDragOver={handleCanvasDragOver}
          onDrop={handleCanvasDrop}
          onDragLeave={handleCanvasDragLeave}
        >
          <Editor
            key={editorKey}
            ref={editorRef}
            projectId={projectId}
            sceneState={project.scenes?.[0]?.state as any}
            budget={project.budget ? Number(project.budget) : undefined}
            onObjectsChange={handleObjectsChange}
            onUndoRedoChange={handleUndoRedoChange}
            timeOfDay={timeOfDay}
            onSave={(state) => {
              setSaveStatus("saving");
              if (isEditTokenMode) {
                saveByTokenMutation.mutate({ projectId, editToken: editToken!, label: "manual save", state });
              } else {
                saveMutation.mutate({ projectId, label: "manual save", state });
              }
            }}
          />
        </div>

        {/* Version History Panel */}
        {historyOpen && (
          <div className="w-72 shrink-0 border-l border-border bg-white">
            <VersionHistoryPanel
              projectId={projectId}
              onRestore={handleVersionRestore}
              onClose={() => setHistoryOpen(false)}
            />
          </div>
        )}

        {/* Right Sidebar - Search / AI Tabs */}
        {sidebarOpen && (
          <div className="flex w-80 shrink-0 flex-col border-l border-border bg-white">
            {/* Tab Bar */}
            <div className="flex border-b border-border">
              <button
                onClick={() => setSidebarTab("search")}
                className={`flex-1 px-4 py-2.5 text-[13px] font-medium transition-colors ${
                  sidebarTab === "search"
                    ? "border-b-2 border-[#222222] text-[#222222]"
                    : "text-[#717171] hover:text-[#222222]"
                }`}
              >
                <span className="flex items-center justify-center gap-1.5">
                  <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" d="m21 21-5.197-5.197m0 0A7.5 7.5 0 1 0 5.196 5.196a7.5 7.5 0 0 0 10.607 10.607Z" />
                  </svg>
                  Search
                </span>
              </button>
              <button
                onClick={() => setSidebarTab("ai")}
                className={`flex-1 px-4 py-2.5 text-[13px] font-medium transition-colors ${
                  sidebarTab === "ai"
                    ? "border-b-2 border-[#222222] text-[#222222]"
                    : "text-[#717171] hover:text-[#222222]"
                }`}
              >
                <span className="flex items-center justify-center gap-1.5">
                  <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round">
                    <path d="M12 3l1.912 5.813a2 2 0 001.275 1.275L21 12l-5.813 1.912a2 2 0 00-1.275 1.275L12 21l-1.912-5.813a2 2 0 00-1.275-1.275L3 12l5.813-1.912a2 2 0 001.275-1.275L12 3z" />
                  </svg>
                  AI
                </span>
              </button>
            </div>

            {/* Tab Content */}
            {sidebarTab === "search" ? (
              <SearchPanel onPlaceProduct={handlePlaceProduct} onDragStartProduct={handleDragStartProduct} />
            ) : (
              <div className="flex flex-1 flex-col overflow-hidden">
                {/* Chat Messages */}
                <div className="flex flex-1 flex-col gap-2.5 overflow-y-auto p-4">
                  {chatMessages.length === 0 && !chatLoading && (
                    <div className="mt-10 text-center text-[13px] text-[#999]">
                      <svg className="mx-auto mb-3" width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="#c0c0c0" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M12 3l1.912 5.813a2 2 0 001.275 1.275L21 12l-5.813 1.912a2 2 0 00-1.275 1.275L12 21l-1.912-5.813a2 2 0 00-1.275-1.275L3 12l5.813-1.912a2 2 0 001.275-1.275L12 3z" />
                      </svg>
                      <div>Ask me about room design, furniture, or layout advice.</div>
                    </div>
                  )}

                  {chatMessages.map((msg) => (
                    <div key={msg.id} className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}>
                      <div
                        className="max-w-[85%] break-words text-[13px] leading-relaxed"
                        style={{
                          padding: "10px 14px",
                          borderRadius: msg.role === "user" ? "14px 14px 4px 14px" : "14px 14px 14px 4px",
                          background: msg.role === "user" ? "#222222" : "#f3f4f6",
                          color: msg.role === "user" ? "#fff" : "#1f2937",
                        }}
                      >
                        {msg.content}
                        {msg.suggestions && msg.suggestions.length > 0 && (
                          <div className="mt-2.5 flex flex-col gap-2">
                            {msg.suggestions.length > 1 && (
                              <button
                                onClick={() => msg.suggestions!.forEach((s) => handlePlaceSuggestion(s))}
                                className="flex items-center justify-center gap-1.5 rounded-md bg-emerald-600 px-3 py-1.5 text-[12px] font-bold text-white hover:bg-emerald-700"
                              >
                                Place All ({msg.suggestions.length} items &middot; ${msg.suggestions.reduce((t, s) => t + (s.price ?? 0), 0).toFixed(0)})
                              </button>
                            )}
                            {msg.suggestions.map((s, i) => (
                              <div key={`${s.id}-${i}`} className="rounded-lg border border-gray-200 bg-white p-2.5 text-[#1f2937]">
                                <div className="mb-1 text-[12px] font-semibold">
                                  {s.name}
                                  {s.price != null && <span className="ml-1.5 font-normal text-[#6b7280]">${s.price}</span>}
                                </div>
                                <div className="mb-2 text-[11px] text-[#6b7280]">{s.reason}</div>
                                <button
                                  onClick={() => handlePlaceSuggestion(s)}
                                  className="rounded-md bg-[#222222] px-3 py-1 text-[11px] font-semibold text-white hover:bg-[#333333]"
                                >
                                  Place in Room
                                </button>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  ))}

                  {chatLoading && (
                    <div className="flex justify-start">
                      <div className="flex items-center gap-2 rounded-2xl bg-[#f3f4f6] px-3.5 py-2.5">
                        <span className="inline-block h-2 w-2 animate-pulse rounded-full bg-[#9ca3af]" />
                        <span className="inline-block h-2 w-2 animate-pulse rounded-full bg-[#9ca3af] [animation-delay:0.2s]" />
                        <span className="inline-block h-2 w-2 animate-pulse rounded-full bg-[#9ca3af] [animation-delay:0.4s]" />
                      </div>
                    </div>
                  )}
                  <div ref={chatMessagesEndRef} />
                </div>

                {/* Suggested Prompts */}
                {chatMessages.length === 0 && !chatLoading && (
                  <div className="flex flex-wrap gap-1.5 px-4 pb-3">
                    {SUGGESTED_PROMPTS.map((prompt) => (
                      <button
                        key={prompt}
                        onClick={() => sendChatMessage(prompt)}
                        className="rounded-full border border-gray-200 bg-[#f3f4f6] px-3 py-1.5 text-[12px] font-medium text-[#222222] hover:bg-[#e5e7eb]"
                      >
                        {prompt}
                      </button>
                    ))}
                  </div>
                )}

                {/* Chat Input */}
                <form onSubmit={handleChatSubmit} className="flex gap-2 border-t border-border bg-[#fafafa] px-4 py-3">
                  <input
                    ref={chatInputRef}
                    value={chatInput}
                    onChange={(e) => setChatInput(e.target.value)}
                    placeholder="Ask about your room..."
                    disabled={chatLoading}
                    className="flex-1 rounded-lg border border-gray-300 bg-white px-3 py-2 text-[13px] outline-none focus:border-[#222222] disabled:bg-[#f3f4f6]"
                  />
                  <button
                    type="submit"
                    disabled={chatLoading || !chatInput.trim()}
                    className="rounded-lg bg-[#222222] px-3.5 py-2 text-[13px] font-semibold text-white hover:bg-[#333333] disabled:cursor-not-allowed disabled:bg-[#d1d5db]"
                  >
                    Send
                  </button>
                </form>
              </div>
            )}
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
