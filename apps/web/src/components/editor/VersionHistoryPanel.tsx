"use client";

import { useState } from "react";
import { Button, Spinner } from "@blackdog/ui";
import { trpc } from "@/lib/trpc";

interface VersionHistoryPanelProps {
  projectId: string;
  onRestore: (version: number) => void;
  onClose: () => void;
}

function timeAgo(date: Date): string {
  const now = new Date();
  const seconds = Math.floor((now.getTime() - date.getTime()) / 1000);

  if (seconds < 60) return "just now";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return date.toLocaleDateString();
}

function labelDisplay(label: string): { text: string; color: string } {
  if (label === "autosave") return { text: "Auto", color: "#9ca3af" };
  if (label === "manual" || label === "manual save") return { text: "Saved", color: "#10b981" };
  if (label === "initial") return { text: "Initial", color: "#6366f1" };
  if (label.startsWith("rollback")) return { text: "Restored", color: "#f59e0b" };
  return { text: label, color: "#6b7280" };
}

export function VersionHistoryPanel({ projectId, onRestore, onClose }: VersionHistoryPanelProps) {
  const [restoringVersion, setRestoringVersion] = useState<number | null>(null);

  const { data, isLoading, fetchNextPage, hasNextPage, isFetchingNextPage } =
    trpc.scene.versionHistory.useInfiniteQuery(
      { projectId, limit: 30 },
      {
        getNextPageParam: (lastPage) => lastPage.nextCursor,
      },
    );

  const rollbackMutation = trpc.scene.rollback.useMutation({
    onSuccess: (_data, variables) => {
      onRestore(variables.version);
      setRestoringVersion(null);
    },
    onError: () => {
      setRestoringVersion(null);
    },
  });

  const handleRestore = (version: number) => {
    setRestoringVersion(version);
    rollbackMutation.mutate({ projectId, version });
  };

  const allVersions = data?.pages.flatMap((p) => p.items) ?? [];

  return (
    <div className="flex h-full flex-col">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-border px-4 py-3">
        <div className="flex items-center gap-2">
          <svg className="h-4 w-4 text-[#717171]" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 6v6h4.5m4.5 0a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z" />
          </svg>
          <span className="text-[13px] font-semibold text-[#222222]">Version History</span>
        </div>
        <button
          onClick={onClose}
          className="rounded-md p-1 text-[#717171] hover:bg-[#f7f7f7] hover:text-[#222222]"
        >
          <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" d="M6 18 18 6M6 6l12 12" />
          </svg>
        </button>
      </div>

      {/* Version List */}
      <div className="flex-1 overflow-y-auto">
        {isLoading ? (
          <div className="flex items-center justify-center py-12">
            <Spinner size="sm" />
          </div>
        ) : allVersions.length === 0 ? (
          <div className="px-4 py-12 text-center text-[13px] text-[#999]">
            No version history yet.
          </div>
        ) : (
          <div className="relative">
            {/* Timeline line */}
            <div className="absolute left-[23px] top-0 bottom-0 w-px bg-[#e5e7eb]" />

            {allVersions.map((v, i) => {
              const { text: labelText, color: labelColor } = labelDisplay(v.label);
              const isActive = v.isActive;
              const isRestoring = restoringVersion === v.version;

              return (
                <div
                  key={v.id}
                  className={`group relative flex items-start gap-3 px-4 py-3 transition-colors ${
                    isActive ? "bg-[#f0fdf4]" : "hover:bg-[#fafafa]"
                  }`}
                >
                  {/* Timeline dot */}
                  <div className="relative z-10 mt-0.5 flex-shrink-0">
                    <div
                      className="h-3 w-3 rounded-full border-2"
                      style={{
                        borderColor: isActive ? "#10b981" : labelColor,
                        backgroundColor: isActive ? "#10b981" : "#fff",
                      }}
                    />
                  </div>

                  {/* Content */}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span
                        className="rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase"
                        style={{
                          color: labelColor,
                          backgroundColor: `${labelColor}15`,
                        }}
                      >
                        {labelText}
                      </span>
                      <span className="text-[11px] text-[#999]">v{v.version}</span>
                      {isActive && (
                        <span className="rounded-full bg-emerald-100 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700">
                          Current
                        </span>
                      )}
                    </div>
                    <div className="mt-0.5 text-[11px] text-[#999]">
                      {timeAgo(new Date(v.createdAt))}
                      <span className="ml-1 text-[#ccc]">
                        {new Date(v.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                      </span>
                    </div>
                  </div>

                  {/* Restore button */}
                  {!isActive && (
                    <button
                      onClick={() => handleRestore(v.version)}
                      disabled={isRestoring || rollbackMutation.isPending}
                      className="flex-shrink-0 rounded-md border border-[#e5e7eb] bg-white px-2.5 py-1 text-[11px] font-medium text-[#222222] opacity-0 transition-opacity hover:bg-[#f7f7f7] disabled:cursor-not-allowed disabled:opacity-50 group-hover:opacity-100"
                    >
                      {isRestoring ? (
                        <span className="flex items-center gap-1">
                          <Spinner size="sm" />
                          Restoring...
                        </span>
                      ) : (
                        "Restore"
                      )}
                    </button>
                  )}
                </div>
              );
            })}

            {/* Load more */}
            {hasNextPage && (
              <div className="px-4 py-3">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => fetchNextPage()}
                  disabled={isFetchingNextPage}
                  className="w-full text-[12px]"
                >
                  {isFetchingNextPage ? "Loading..." : "Load older versions"}
                </Button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
