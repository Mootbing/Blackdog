"use client";

import { use, useEffect, useState, useCallback, useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import dynamic from "next/dynamic";
import Image from "next/image";
import { Button, Spinner, Badge, Input } from "@blackdog/ui";
import { trpc } from "@/lib/trpc";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface SharedItem {
  id: string;
  productVariantId: string;
  name: string;
  price: number;
  currency: string;
  thumbnail: string | null;
  colorHex: string | null;
  dimWidth: number | null;
  dimHeight: number | null;
  dimDepth: number | null;
  vendorName: string | null;
  vendorUrl: string | null;
  position: { x: number; y: number; z: number };
  rotation: { x: number; y: number; z: number };
  scale: { x: number; y: number; z: number };
}

// ---------------------------------------------------------------------------
// Dynamic 3D viewer (SSR disabled since R3F requires a DOM canvas)
// ---------------------------------------------------------------------------

const RoomCanvas = dynamic(() => import("./RoomCanvas"), { ssr: false });

// ---------------------------------------------------------------------------
// Price formatter
// ---------------------------------------------------------------------------

function formatPrice(amount: number, currency = "USD") {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
  }).format(amount);
}

// ---------------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------------

interface SharedRoomPageProps {
  params: Promise<{ token: string }>;
}

export default function SharedRoomPage({ params }: SharedRoomPageProps) {
  const { token } = use(params);
  const router = useRouter();

  const { data, isLoading, error } = trpc.share.getSharedRoom.useQuery({
    shareToken: token,
  });

  const trackEvent = trpc.share.trackEvent.useMutation();
  const verifyEditPassword = trpc.share.verifyEditPassword.useMutation();

  // Track VIEW event once on load
  const tracked = useRef(false);
  useEffect(() => {
    if (data?.project?.id && !tracked.current) {
      tracked.current = true;
      trackEvent.mutate({
        projectId: data.project.id,
        eventType: "VIEW",
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data?.project?.id]);

  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [editPassword, setEditPassword] = useState("");
  const [editError, setEditError] = useState("");

  const handleCopyLink = useCallback(() => {
    void navigator.clipboard.writeText(window.location.href);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }, []);

  const handleEditSubmit = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();
      if (!editPassword.trim()) return;
      setEditError("");
      verifyEditPassword.mutate(
        { shareToken: token, password: editPassword },
        {
          onSuccess: (result) => {
            router.push(`/editor/${result.projectId}?editToken=${result.editToken}`);
          },
          onError: (err) => {
            setEditError(err.message === "Incorrect password" ? "Incorrect password" : "Could not verify password");
          },
        },
      );
    },
    [editPassword, token, verifyEditPassword, router],
  );

  // ---- Loading state ----
  if (isLoading) {
    return (
      <div className="flex h-screen items-center justify-center bg-[#f7f7f7]">
        <div className="text-center">
          <Spinner size="lg" />
          <p className="mt-4 text-sm text-[#717171]">Loading room...</p>
        </div>
      </div>
    );
  }

  // ---- Error state ----
  if (error || !data) {
    return (
      <div className="flex h-screen flex-col items-center justify-center bg-[#f7f7f7]">
        <svg
          className="h-16 w-16 text-[#b0b0b0]"
          fill="none"
          viewBox="0 0 24 24"
          strokeWidth={1}
          stroke="currentColor"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M12 9v3.75m9-.75a9 9 0 1 1-18 0 9 9 0 0 1 18 0Zm-9 3.75h.008v.008H12v-.008Z"
          />
        </svg>
        <h1 className="mt-4 text-xl font-bold text-[#222222]">Room Not Found</h1>
        <p className="mt-2 text-sm text-[#717171]">
          This shared room link may have expired or been revoked.
        </p>
        <Link href="/" className="mt-6">
          <Button variant="outline">Go Home</Button>
        </Link>
      </div>
    );
  }

  const { project, items } = data;
  const totalPrice = items.reduce((sum, i) => sum + i.price, 0);
  const currency = project.currency ?? "USD";

  return (
    <div className="flex h-screen flex-col bg-[#f7f7f7] lg:flex-row">
      {/* ------------------------------------------------------------------ */}
      {/* 3D Viewer */}
      {/* ------------------------------------------------------------------ */}
      <div className="relative flex-1 bg-gray-900">
        <RoomCanvas items={items} hoveredId={hoveredId} onHover={setHoveredId} />

        {/* Project name overlay */}
        <div className="pointer-events-none absolute left-4 top-4 z-10">
          <h1 className="text-lg font-semibold text-white drop-shadow-md">
            {project.name}
          </h1>
          {project.description && (
            <p className="mt-0.5 text-sm text-gray-300 drop-shadow-md">
              {project.description}
            </p>
          )}
        </div>

        {/* Top-right buttons */}
        <div className="absolute right-4 top-4 z-10 flex gap-2">
          {project.hasEditPassword && (
            <Button
              variant="outline"
              size="sm"
              className="border-white/30 bg-white/10 text-white backdrop-blur hover:bg-white/20"
              onClick={() => setEditModalOpen(true)}
            >
              <svg className="mr-1.5 h-4 w-4" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" d="m16.862 4.487 1.687-1.688a1.875 1.875 0 1 1 2.652 2.652L6.832 19.82a4.5 4.5 0 0 1-1.897 1.13l-2.685.8.8-2.685a4.5 4.5 0 0 1 1.13-1.897L16.863 4.487Zm0 0L19.5 7.125" />
              </svg>
              Edit
            </Button>
          )}
          <Button
            variant="outline"
            size="sm"
            className="border-white/30 bg-white/10 text-white backdrop-blur hover:bg-white/20"
            onClick={handleCopyLink}
          >
            {copied ? (
              <>
                <svg className="mr-1.5 h-4 w-4" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" d="m4.5 12.75 6 6 9-13.5" />
                </svg>
                Copied!
              </>
            ) : (
              <>
                <svg className="mr-1.5 h-4 w-4" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M13.19 8.688a4.5 4.5 0 0 1 1.242 7.244l-4.5 4.5a4.5 4.5 0 0 1-6.364-6.364l1.757-1.757m13.35-.622 1.757-1.757a4.5 4.5 0 0 0-6.364-6.364l-4.5 4.5a4.5 4.5 0 0 0 1.242 7.244" />
                </svg>
                Copy Link
              </>
            )}
          </Button>
        </div>

        {/* Item count badge */}
        <div className="pointer-events-none absolute bottom-4 left-4 z-10">
          <span className="rounded-full bg-black/50 px-3 py-1 text-xs font-medium text-white backdrop-blur">
            {items.length} {items.length === 1 ? "item" : "items"}
          </span>
        </div>
      </div>

      {/* ------------------------------------------------------------------ */}
      {/* Sidebar: item list + total */}
      {/* ------------------------------------------------------------------ */}
      <aside className="flex w-full flex-col border-l border-[#dddddd] bg-white lg:w-96">
        {/* Header */}
        <div className="border-b border-[#dddddd] px-5 py-4">
          <h2 className="text-base font-semibold text-[#222222]">
            Items in this room
          </h2>
          <p className="mt-0.5 text-xs text-[#717171]">
            {items.length} {items.length === 1 ? "piece" : "pieces"} of furniture
          </p>
        </div>

        {/* Scrollable item list */}
        <div className="flex-1 overflow-y-auto">
          {items.length === 0 ? (
            <div className="flex h-full items-center justify-center p-6 text-center text-sm text-[#b0b0b0]">
              No furniture placed yet.
            </div>
          ) : (
            <ul className="divide-y divide-[#ebebeb]">
              {items.map((item) => (
                <li
                  key={item.id}
                  className={`flex items-center gap-3 px-5 py-3 transition-colors ${
                    hoveredId === item.id ? "bg-[#f7f7f7]" : "hover:bg-[#f7f7f7]"
                  }`}
                  onMouseEnter={() => setHoveredId(item.id)}
                  onMouseLeave={() => setHoveredId(null)}
                >
                  {/* Thumbnail */}
                  <div className="relative h-14 w-14 flex-shrink-0 overflow-hidden rounded-lg border border-[#dddddd] bg-[#f7f7f7]">
                    {item.thumbnail ? (
                      <Image
                        src={item.thumbnail}
                        alt={item.name}
                        fill
                        className="object-cover"
                        sizes="56px"
                      />
                    ) : (
                      <div
                        className="flex h-full w-full items-center justify-center"
                        style={{
                          backgroundColor: item.colorHex ?? "#94a3b8",
                        }}
                      >
                        <svg
                          className="h-6 w-6 text-white/70"
                          fill="none"
                          viewBox="0 0 24 24"
                          strokeWidth={1}
                          stroke="currentColor"
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            d="m21 7.5-9-5.25L3 7.5m18 0-9 5.25m9-5.25v9l-9 5.25M3 7.5l9 5.25M3 7.5v9l9 5.25m0-9v9"
                          />
                        </svg>
                      </div>
                    )}
                  </div>

                  {/* Info */}
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-[#222222]">
                      {item.name}
                    </p>
                    <p className="mt-0.5 text-sm font-semibold text-primary">
                      {formatPrice(item.price, currency)}
                    </p>
                    {item.vendorName && (
                      <Badge variant="secondary" className="mt-1 text-[10px]">
                        {item.vendorName}
                      </Badge>
                    )}
                  </div>

                  {/* Vendor link */}
                  {item.vendorUrl && (
                    <a
                      href={item.vendorUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex-shrink-0"
                      title={`View on ${item.vendorName ?? "retailer"}`}
                    >
                      <Button variant="outline" size="sm" className="text-xs">
                        View
                      </Button>
                    </a>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Footer: total + CTA */}
        <div className="border-t border-[#dddddd] bg-[#f7f7f7] px-5 py-4">
          <div className="flex items-center justify-between">
            <span className="text-sm text-[#717171]">Total</span>
            <span className="text-lg font-bold text-[#222222]">
              {formatPrice(totalPrice, currency)}
            </span>
          </div>

          <Button
            className="mt-3 w-full"
            onClick={() => {
              if (project.id) {
                trackEvent.mutate({
                  projectId: project.id,
                  eventType: "CHECKOUT",
                });
              }
              // Open all vendor links
              items.forEach((item) => {
                if (item.vendorUrl) {
                  window.open(item.vendorUrl, "_blank", "noopener,noreferrer");
                }
              });
            }}
          >
            Buy This Room - {formatPrice(totalPrice, currency)}
          </Button>

          <p className="mt-2 text-center text-[10px] text-[#b0b0b0]">
            You'll be redirected to the retailer for each item.
          </p>
        </div>
      </aside>

      {/* Edit Password Modal */}
      {editModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm">
          <div className="mx-4 w-full max-w-sm rounded-xl bg-white p-6 shadow-2xl">
            <h3 className="text-lg font-semibold text-[#222222]">Edit this room</h3>
            <p className="mt-1 text-sm text-[#717171]">
              Enter the edit password to open this project in the editor.
            </p>
            <form onSubmit={handleEditSubmit} className="mt-4 space-y-3">
              <Input
                type="password"
                placeholder="Enter password"
                value={editPassword}
                onChange={(e) => {
                  setEditPassword(e.target.value);
                  setEditError("");
                }}
                autoFocus
                className="w-full"
              />
              {editError && (
                <p className="text-sm text-red-500">{editError}</p>
              )}
              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="outline"
                  className="flex-1"
                  onClick={() => {
                    setEditModalOpen(false);
                    setEditPassword("");
                    setEditError("");
                  }}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  className="flex-1"
                  disabled={!editPassword.trim() || verifyEditPassword.isPending}
                >
                  {verifyEditPassword.isPending && <Spinner size="sm" className="mr-2" />}
                  Open Editor
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
