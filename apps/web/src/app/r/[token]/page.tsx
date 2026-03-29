"use client";

import { use, useEffect } from "react";
import Link from "next/link";
import { Button, Spinner } from "@milkdog/ui";
import { trpc } from "@/lib/trpc";
import { RoomViewer } from "@/components/viewer/RoomViewer";

interface SharedRoomPageProps {
  params: Promise<{ token: string }>;
}

export default function SharedRoomPage({ params }: SharedRoomPageProps) {
  const { token } = use(params);

  const { data, isLoading, error } = trpc.share.getSharedRoom.useQuery(
    { shareToken: token },
  );

  const trackEvent = trpc.share.trackEvent.useMutation();

  // Track view event on load
  useEffect(() => {
    if (data?.project?.id) {
      trackEvent.mutate({
        projectId: data.project.id,
        eventType: "VIEW",
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data?.project?.id]);

  const handleAddToCart = (productVariantId: string) => {
    if (data?.project?.id) {
      trackEvent.mutate({
        projectId: data.project.id,
        eventType: "ADD_TO_CART",
        productVariantId,
      });
    }
    // Would add to cart via tRPC for authenticated users
  };

  const handleItemClick = () => {
    if (data?.project?.id) {
      trackEvent.mutate({
        projectId: data.project.id,
        eventType: "ITEM_CLICK",
      });
    }
  };

  if (isLoading) {
    return (
      <div className="flex h-[calc(100vh-4rem)] items-center justify-center">
        <Spinner size="lg" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="flex h-[calc(100vh-4rem)] flex-col items-center justify-center">
        <h1 className="text-xl font-bold text-gray-900">Room Not Found</h1>
        <p className="mt-2 text-sm text-gray-600">
          This shared room link may have expired or been revoked.
        </p>
        <Link href="/" className="mt-6">
          <Button variant="outline">Go Home</Button>
        </Link>
      </div>
    );
  }

  const { project, scene } = data;
  const sceneState = (scene?.state as any) ?? {
    rooms: [],
    objects: [],
    doorways: [],
    windows: [],
  };

  return (
    <div className="flex h-[calc(100vh-4rem)] flex-col">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-border bg-white px-4 py-3">
        <div>
          <h1 className="text-lg font-semibold text-gray-900">{project.name}</h1>
          {project.description && (
            <p className="text-sm text-gray-500">{project.description}</p>
          )}
        </div>
        <div className="flex items-center gap-2">
          {project.roomType && (
            <span className="rounded-full bg-primary-50 px-3 py-1 text-xs font-medium text-primary">
              {project.roomType}
            </span>
          )}
        </div>
      </div>

      {/* 3D Viewer */}
      <div className="flex-1 overflow-hidden">
        <RoomViewer
          sceneState={sceneState}
          onItemClick={handleItemClick}
          onAddToCart={handleAddToCart}
        />
      </div>

      {/* Bottom CTA */}
      <div className="border-t border-border bg-white px-4 py-3">
        <div className="mx-auto flex max-w-3xl items-center justify-between">
          <div>
            <p className="text-sm font-medium text-gray-900">
              Love this room design?
            </p>
            <p className="text-xs text-gray-500">
              Add all items to your cart and make it yours.
            </p>
          </div>
          <Button
            onClick={() => {
              if (project.id) {
                trackEvent.mutate({
                  projectId: project.id,
                  eventType: "CHECKOUT",
                });
              }
            }}
          >
            Buy This Room
          </Button>
        </div>
      </div>
    </div>
  );
}
