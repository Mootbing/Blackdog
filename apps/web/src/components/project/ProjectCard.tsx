"use client";

import { useState, useRef, useEffect } from "react";
import Link from "next/link";
import Image from "next/image";
import { Card, Badge, ProgressBar } from "@blackdog/ui";
import { trpc } from "@/lib/trpc";

interface ProjectCardProps {
  project: {
    id: string;
    name: string;
    description?: string | null;
    thumbnail?: string | null;
    isPublic: boolean;
    budget?: number | null;
    currency?: string;
    updatedAt: Date | string;
  };
  onDeleted?: () => void;
}

export function ProjectCard({ project, onDeleted }: ProjectCardProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const utils = trpc.useUtils();

  const deleteMutation = trpc.project.delete.useMutation({
    onSuccess: () => {
      utils.project.list.invalidate();
      onDeleted?.();
    },
  });

  const duplicateMutation = trpc.project.duplicate.useMutation({
    onSuccess: () => {
      utils.project.list.invalidate();
    },
  });

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const updatedDate = new Date(project.updatedAt);
  const timeAgo = getTimeAgo(updatedDate);

  return (
    <Card className="group relative transition-all hover:shadow-md">
      <Link href={`/editor/${project.id}`}>
        <div className="relative aspect-video w-full overflow-hidden bg-gray-100 dark:bg-gray-800">
          {project.thumbnail ? (
            <Image
              src={project.thumbnail}
              alt={project.name}
              fill
              className="object-cover transition-transform group-hover:scale-105"
            />
          ) : (
            <div className="flex h-full items-center justify-center text-gray-400">
              <svg className="h-12 w-12" fill="none" viewBox="0 0 24 24" strokeWidth={1} stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" d="m21 7.5-9-5.25L3 7.5m18 0-9 5.25m9-5.25v9l-9 5.25M3 7.5l9 5.25M3 7.5v9l9 5.25m0-9v9" />
              </svg>
            </div>
          )}
        </div>
      </Link>

      <div className="p-4">
        <div className="flex items-start justify-between">
          <div className="min-w-0 flex-1">
            <Link href={`/editor/${project.id}`}>
              <h3 className="truncate text-sm font-semibold text-gray-900 dark:text-gray-100 hover:text-primary">
                {project.name}
              </h3>
            </Link>
            <div className="mt-1 flex items-center gap-2">
              <Badge variant="secondary" className="text-xs">
              </Badge>
              <span className="text-xs text-gray-500 dark:text-gray-400">{timeAgo}</span>
            </div>
          </div>

          {/* Dropdown menu */}
          <div className="relative" ref={menuRef}>
            <button
              onClick={(e) => {
                e.preventDefault();
                setMenuOpen(!menuOpen);
              }}
              className="rounded-md p-1 text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800 dark:bg-gray-800 hover:text-gray-600 dark:text-gray-400"
            >
              <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 6.75a.75.75 0 1 1 0-1.5.75.75 0 0 1 0 1.5ZM12 12.75a.75.75 0 1 1 0-1.5.75.75 0 0 1 0 1.5ZM12 18.75a.75.75 0 1 1 0-1.5.75.75 0 0 1 0 1.5Z" />
              </svg>
            </button>

            {menuOpen && (
              <div className="absolute right-0 top-full z-10 mt-1 w-36 rounded-lg border border-border dark:border-gray-700 bg-white dark:bg-gray-900 py-1 shadow-lg">
                <Link
                  href={`/editor/${project.id}`}
                  className="block px-3 py-1.5 text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800 dark:bg-gray-800/50"
                  onClick={() => setMenuOpen(false)}
                >
                  Edit
                </Link>
                <button
                  onClick={() => {
                    duplicateMutation.mutate({ id: project.id });
                    setMenuOpen(false);
                  }}
                  className="block w-full px-3 py-1.5 text-left text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800 dark:bg-gray-800/50"
                >
                  Duplicate
                </button>
                <button
                  onClick={() => {
                    setMenuOpen(false);
                    // Share would open dialog in parent
                  }}
                  className="block w-full px-3 py-1.5 text-left text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800 dark:bg-gray-800/50"
                >
                  Share
                </button>
                <button
                  onClick={() => {
                    if (confirm("Are you sure you want to delete this project?")) {
                      deleteMutation.mutate({ id: project.id });
                    }
                    setMenuOpen(false);
                  }}
                  className="block w-full px-3 py-1.5 text-left text-sm text-destructive hover:bg-gray-50 dark:hover:bg-gray-800 dark:bg-gray-800/50"
                >
                  Delete
                </button>
              </div>
            )}
          </div>
        </div>

        {project.budget != null && project.budget > 0 && (
          <div className="mt-3">
            <div className="flex items-center justify-between text-xs text-gray-500 dark:text-gray-400">
              <span>Budget</span>
              <span>
                {new Intl.NumberFormat("en-US", {
                  style: "currency",
                  currency: project.currency ?? "USD",
                  maximumFractionDigits: 0,
                }).format(project.budget)}
              </span>
            </div>
            <ProgressBar value={0} max={100} className="mt-1" />
          </div>
        )}
      </div>
    </Card>
  );
}

function getTimeAgo(date: Date): string {
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMs / 3600000);
  const diffDays = Math.floor(diffMs / 86400000);

  if (diffMins < 1) return "just now";
  if (diffMins < 60) return `${diffMins}m ago`;
  if (diffHours < 24) return `${diffHours}h ago`;
  if (diffDays < 7) return `${diffDays}d ago`;
  return date.toLocaleDateString();
}
