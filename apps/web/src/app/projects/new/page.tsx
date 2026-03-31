"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { Button, Input, Card, CardContent, CardFooter, Spinner } from "@blackdog/ui";
import { trpc } from "@/lib/trpc";
import { AddressInput } from "@/components/project/AddressInput";
import type { Room, WallSegment } from "@blackdog/types";

interface FloorplanAIResponse {
  rooms: {
    name: string;
    polygon: [number, number][];
    ceilingHeight: number;
  }[];
  walls: {
    start: [number, number];
    end: [number, number];
    thickness: number;
  }[];
  doors: {
    position: [number, number];
    width: number;
    wallStart?: [number, number];
    wallEnd?: [number, number];
  }[];
  windows: {
    position: [number, number];
    width: number;
    wallStart?: [number, number];
    wallEnd?: [number, number];
  }[];
  overallWidth: number;
  overallDepth: number;
  scale: string;
}

function convertAIResponseToSceneState(aiData: FloorplanAIResponse) {
  // Convert AI rooms to Scene Room format
  const rooms: Room[] = aiData.rooms.map((aiRoom, idx) => ({
    id: `room-${idx}`,
    name: aiRoom.name,
    roomType: inferRoomType(aiRoom.name),
    boundaryPolygon: aiRoom.polygon.map(([x, z]) => ({ x, z })),
    wallSegments: [],
    floorMaterial: { type: "hardwood" },
    wallMaterials: {},
    ceilingHeight: aiRoom.ceilingHeight ?? 2.8,
  }));

  // Convert AI walls to WallSegment format
  const wallSegments: WallSegment[] = aiData.walls.map((aiWall, idx) => {
    const wallId = `wall-${idx}`;
    return {
      id: wallId,
      start: { x: aiWall.start[0], z: aiWall.start[1] },
      end: { x: aiWall.end[0], z: aiWall.end[1] },
      height: 2.8,
      thickness: aiWall.thickness ?? 0.15,
    };
  });

  // Assign wall IDs to rooms (associate walls that share edges with room polygons)
  rooms.forEach((room) => {
    room.wallSegments = wallSegments
      .filter((wall) => {
        // Check if this wall segment is along one of the room's edges
        return room.boundaryPolygon.some((p1, i) => {
          const p2 = room.boundaryPolygon[(i + 1) % room.boundaryPolygon.length]!;
          return isWallAlongEdge(wall, p1, p2);
        });
      })
      .map((w) => w.id);
  });

  return {
    rooms,
    wallSegments,
    doorways: aiData.doors.map((d, idx) => ({
      id: `door-${idx}`,
      roomA: "",
      roomB: "",
      position: { x: d.position[0], y: 0, z: d.position[1] },
      width: d.width,
      height: 2.1,
      wallId: findNearestWallId(d.position[0], d.position[1], wallSegments),
    })),
    objects: [],
    measurements: [],
    windows: aiData.windows.map((w, idx) => ({
      id: `window-${idx}`,
      wallId: findNearestWallId(w.position[0], w.position[1], wallSegments),
      position: { x: w.position[0], y: 1.2, z: w.position[1] },
      width: w.width,
      height: 1.2,
      sillHeight: 0.9,
    })),
    northBearing: 0,
  };
}

function inferRoomType(name: string): Room["roomType"] {
  const lower = name.toLowerCase();
  if (lower.includes("living")) return "living_room";
  if (lower.includes("bed")) return "bedroom";
  if (lower.includes("kitchen")) return "kitchen";
  if (lower.includes("bath") || lower.includes("wc") || lower.includes("toilet")) return "bathroom";
  if (lower.includes("dining")) return "dining_room";
  if (lower.includes("office") || lower.includes("study")) return "office";
  if (lower.includes("hall") || lower.includes("corridor") || lower.includes("entry")) return "hallway";
  if (lower.includes("closet") || lower.includes("storage") || lower.includes("wardrobe")) return "closet";
  if (lower.includes("laundry")) return "laundry";
  return "other";
}

function findNearestWallId(
  px: number,
  pz: number,
  walls: WallSegment[],
): string {
  let bestId = "";
  let bestDist = Infinity;
  for (const wall of walls) {
    const dx = wall.end.x - wall.start.x;
    const dz = wall.end.z - wall.start.z;
    const lenSq = dx * dx + dz * dz;
    const t =
      lenSq > 0
        ? Math.max(
            0,
            Math.min(
              1,
              ((px - wall.start.x) * dx + (pz - wall.start.z) * dz) / lenSq,
            ),
          )
        : 0;
    const projX = wall.start.x + t * dx;
    const projZ = wall.start.z + t * dz;
    const d = Math.sqrt((px - projX) ** 2 + (pz - projZ) ** 2);
    if (d < bestDist) {
      bestDist = d;
      bestId = wall.id;
    }
  }
  return bestId;
}

function isWallAlongEdge(
  wall: WallSegment,
  p1: { x: number; z: number },
  p2: { x: number; z: number },
): boolean {
  const tolerance = 0.3;
  const wallDx = wall.end.x - wall.start.x;
  const wallDz = wall.end.z - wall.start.z;
  const edgeDx = p2.x - p1.x;
  const edgeDz = p2.z - p1.z;

  // Check if they are roughly parallel
  const cross = Math.abs(wallDx * edgeDz - wallDz * edgeDx);
  const wallLen = Math.sqrt(wallDx * wallDx + wallDz * wallDz);
  const edgeLen = Math.sqrt(edgeDx * edgeDx + edgeDz * edgeDz);
  if (wallLen < 0.01 || edgeLen < 0.01) return false;
  if (cross / (wallLen * edgeLen) > 0.1) return false;

  // Check if wall midpoint is close to the edge
  const midX = (wall.start.x + wall.end.x) / 2;
  const midZ = (wall.start.z + wall.end.z) / 2;
  const edgeMidX = (p1.x + p2.x) / 2;
  const edgeMidZ = (p1.z + p2.z) / 2;
  const dist = Math.sqrt((midX - edgeMidX) ** 2 + (midZ - edgeMidZ) ** 2);
  return dist < tolerance + Math.max(wallLen, edgeLen) / 2;
}

export default function NewProjectPage() {
  const router = useRouter();
  const { status } = useSession();

  const [name, setName] = useState("");
  const [address, setAddress] = useState("");
  const [latitude, setLatitude] = useState<number | undefined>();
  const [longitude, setLongitude] = useState<number | undefined>();
  const [budget, setBudget] = useState("");
  const [floorplan, setFloorplan] = useState<File | null>(null);
  const [isParsingFloorplan, setIsParsingFloorplan] = useState(false);
  const [floorplanError, setFloorplanError] = useState<string | null>(null);

  const createProject = trpc.project.create.useMutation();
  const saveScene = trpc.scene.save.useMutation();

  if (status === "loading") {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <Spinner size="lg" />
      </div>
    );
  }

  if (status === "unauthenticated") {
    return (
      <div className="mx-auto max-w-7xl px-4 py-16 text-center sm:px-6 lg:px-8">
        <h1 className="text-2xl font-bold text-[#222222]">Sign in required</h1>
        <p className="mt-2 text-[#717171]">Please sign in to create a project.</p>
      </div>
    );
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFloorplanError(null);

    let parsedSceneState = null;

    // If a floorplan is uploaded, parse it with AI first
    if (floorplan) {
      setIsParsingFloorplan(true);
      try {
        const formData = new FormData();
        formData.append("image", floorplan);

        const response = await fetch("/api/ai/floorplan", {
          method: "POST",
          body: formData,
        });

        if (response.ok) {
          const aiData: FloorplanAIResponse = await response.json();
          parsedSceneState = convertAIResponseToSceneState(aiData);
        } else {
          const errorData = await response.json().catch(() => ({}));
          setFloorplanError(
            errorData.error || "Floorplan analysis failed. Creating project with empty room.",
          );
        }
      } catch {
        setFloorplanError("Floorplan analysis failed. Creating project with empty room.");
      } finally {
        setIsParsingFloorplan(false);
      }
    }

    // Create the project
    try {
      const project = await createProject.mutateAsync({
        name: name || "Untitled Project",
        address: address || undefined,
        latitude,
        longitude,
        budget: budget ? parseFloat(budget) : undefined,
      });

      // If we have parsed scene state, save it as the initial scene
      if (parsedSceneState) {
        try {
          await saveScene.mutateAsync({
            projectId: project.id,
            label: "ai-floorplan",
            state: parsedSceneState,
          });
        } catch {
          // Scene save failed, but project was created -- proceed anyway
          console.error("Failed to save AI-parsed scene state");
        }
      }

      router.push(`/editor/${project.id}`);
    } catch {
      // createProject error is handled by tRPC/react-query
    }
  };

  return (
    <div className="mx-auto max-w-2xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-[#222222]">New Project</h1>
        <p className="mt-1 text-sm text-[#717171]">
          Set up your room design project
        </p>
      </div>

      <form onSubmit={handleSubmit}>
        <Card>
          <CardContent className="space-y-6 pt-6">
            {/* Project Name */}
            <div>
              <label htmlFor="name" className="block text-sm font-medium text-[#222222]">
                Project Name
              </label>
              <Input
                id="name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., Apartment Redesign"
                className="mt-1"
              />
            </div>

            {/* Address */}
            <div>
              <label htmlFor="address" className="block text-sm font-medium text-[#222222]">
                Address
              </label>
              <div className="mt-1">
                <AddressInput
                  value={address}
                  onChange={(value, geo) => {
                    setAddress(value);
                    if (geo) {
                      setLatitude(geo.latitude);
                      setLongitude(geo.longitude);
                    }
                  }}
                  placeholder="Enter the property address..."
                />
              </div>
              <p className="mt-1 text-xs text-[#717171]">
                Used for sunlight simulation and delivery estimates.
              </p>
            </div>

            {/* Budget */}
            <div>
              <label htmlFor="budget" className="block text-sm font-medium text-[#222222]">
                Budget{" "}
                <span className="font-normal text-[#b0b0b0]">(optional)</span>
              </label>
              <div className="relative mt-1">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-[#b0b0b0]">
                  $
                </span>
                <Input
                  id="budget"
                  type="number"
                  value={budget}
                  onChange={(e) => setBudget(e.target.value)}
                  placeholder="5,000"
                  className="pl-7"
                  min={0}
                  step={100}
                />
              </div>
            </div>

            {/* Floor Plan Upload */}
            <div>
              <label className="block text-sm font-medium text-[#222222]">
                Upload Floor Plan{" "}
                <span className="font-normal text-[#b0b0b0]">(optional)</span>
              </label>
              <div className="mt-1">
                <label
                  htmlFor="floorplan"
                  className="flex cursor-pointer items-center justify-center rounded-lg border-2 border-dashed border-[#dddddd] px-6 py-8 transition-colors hover:border-[#222222] hover:bg-[#f7f7f7]"
                >
                  <div className="text-center">
                    <svg
                      className="mx-auto h-10 w-10 text-[#b0b0b0]"
                      fill="none"
                      viewBox="0 0 24 24"
                      strokeWidth={1.5}
                      stroke="currentColor"
                    >
                      <path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 0 0 5.25 21h13.5A2.25 2.25 0 0 0 21 18.75V16.5m-13.5-9L12 3m0 0 4.5 4.5M12 3v13.5" />
                    </svg>
                    <p className="mt-2 text-sm text-[#717171]">
                      {floorplan ? floorplan.name : "Click to upload a floorplan image"}
                    </p>
                    <p className="mt-1 text-xs text-[#b0b0b0]">
                      SVG, PNG, JPEG, WebP up to 10MB
                    </p>
                  </div>
                  <input
                    id="floorplan"
                    type="file"
                    accept=".svg,.png,.jpg,.jpeg,.webp"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) setFloorplan(file);
                    }}
                  />
                </label>
              </div>
            </div>

            {/* LiDAR Section */}
            <div className="rounded-lg bg-[#f7f7f7] p-4">
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#f7f7f7] text-[#222222]">
                  <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M10.5 1.5H8.25A2.25 2.25 0 0 0 6 3.75v16.5a2.25 2.25 0 0 0 2.25 2.25h7.5A2.25 2.25 0 0 0 18 20.25V3.75a2.25 2.25 0 0 0-2.25-2.25H13.5m-3 0V3h3V1.5m-3 0h3m-3 18.75h3" />
                  </svg>
                </div>
                <div>
                  <h4 className="text-sm font-semibold text-[#222222]">
                    Scan with LiDAR
                  </h4>
                  <p className="mt-1 text-xs text-[#717171]">
                    Use your iPhone or iPad Pro&apos;s LiDAR sensor for an accurate
                    3D scan of your room. Open the BlackDog app on your device
                    after creating the project.
                  </p>
                </div>
              </div>
            </div>
          </CardContent>

          {/* AI Parsing Status */}
          {isParsingFloorplan && (
            <CardContent className="border-t border-border">
              <div className="flex items-center gap-3 rounded-lg bg-blue-50 p-4">
                <Spinner size="sm" />
                <div>
                  <p className="text-sm font-medium text-blue-900">
                    Analyzing your floorplan...
                  </p>
                  <p className="text-xs text-blue-700">
                    Detecting walls, rooms, and doors with computer vision
                  </p>
                </div>
              </div>
            </CardContent>
          )}

          {/* Floorplan Error */}
          {floorplanError && !isParsingFloorplan && (
            <CardContent className="border-t border-border">
              <div className="rounded-lg bg-amber-50 p-4">
                <p className="text-sm text-amber-800">{floorplanError}</p>
              </div>
            </CardContent>
          )}

          <CardFooter className="flex justify-end gap-3 border-t border-border pt-6">
            <Button
              type="button"
              variant="outline"
              onClick={() => router.back()}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={createProject.isPending || isParsingFloorplan}
            >
              {(createProject.isPending || isParsingFloorplan) && (
                <Spinner size="sm" className="mr-2" />
              )}
              {isParsingFloorplan ? "Analyzing Floorplan..." : "Create Project"}
            </Button>
          </CardFooter>
        </Card>
      </form>
    </div>
  );
}
