"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { Button, Input, Select, Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter, Spinner } from "@milkdog/ui";
import { trpc } from "@/lib/trpc";
import { AddressInput } from "@/components/project/AddressInput";

const ROOM_TYPES = [
  { value: "LIVING_ROOM", label: "Living Room" },
  { value: "BEDROOM", label: "Bedroom" },
  { value: "DINING_ROOM", label: "Dining Room" },
  { value: "KITCHEN", label: "Kitchen" },
  { value: "OFFICE", label: "Home Office" },
  { value: "STUDIO", label: "Studio Apartment" },
  { value: "BATHROOM", label: "Bathroom" },
  { value: "OTHER", label: "Other" },
];

export default function NewProjectPage() {
  const router = useRouter();
  const { status } = useSession();

  const [name, setName] = useState("");
  const [address, setAddress] = useState("");
  const [roomType, setRoomType] = useState("LIVING_ROOM");
  const [budget, setBudget] = useState("");
  const [floorplan, setFloorplan] = useState<File | null>(null);

  const createProject = trpc.project.create.useMutation({
    onSuccess: (project) => {
      router.push(`/editor/${project.id}`);
    },
  });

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
        <h1 className="text-2xl font-bold text-gray-900">Sign in required</h1>
        <p className="mt-2 text-gray-600">Please sign in to create a project.</p>
      </div>
    );
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    createProject.mutate({
      name: name || "Untitled Project",
      address: address || undefined,
      roomType,
      budget: budget ? parseFloat(budget) : undefined,
    });
  };

  return (
    <div className="mx-auto max-w-2xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-gray-900">New Project</h1>
        <p className="mt-1 text-sm text-gray-600">
          Set up your room design project
        </p>
      </div>

      <form onSubmit={handleSubmit}>
        <Card>
          <CardContent className="space-y-6 pt-6">
            {/* Project Name */}
            <div>
              <label htmlFor="name" className="block text-sm font-medium text-gray-700">
                Project Name
              </label>
              <Input
                id="name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., Living Room Makeover"
                className="mt-1"
              />
            </div>

            {/* Address */}
            <div>
              <label htmlFor="address" className="block text-sm font-medium text-gray-700">
                Address
              </label>
              <div className="mt-1">
                <AddressInput
                  value={address}
                  onChange={setAddress}
                  placeholder="Enter the property address..."
                />
              </div>
              <p className="mt-1 text-xs text-gray-500">
                Used for sunlight simulation and delivery estimates.
              </p>
            </div>

            {/* Room Type */}
            <div>
              <label htmlFor="roomType" className="block text-sm font-medium text-gray-700">
                Room Type
              </label>
              <Select
                id="roomType"
                value={roomType}
                onChange={(value) => setRoomType(value)}
                options={ROOM_TYPES}
                className="mt-1"
              />
            </div>

            {/* Budget */}
            <div>
              <label htmlFor="budget" className="block text-sm font-medium text-gray-700">
                Budget{" "}
                <span className="font-normal text-gray-400">(optional)</span>
              </label>
              <div className="relative mt-1">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400">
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
              <label className="block text-sm font-medium text-gray-700">
                Upload Floor Plan{" "}
                <span className="font-normal text-gray-400">(optional)</span>
              </label>
              <div className="mt-1">
                <label
                  htmlFor="floorplan"
                  className="flex cursor-pointer items-center justify-center rounded-lg border-2 border-dashed border-gray-300 px-6 py-8 transition-colors hover:border-primary-300 hover:bg-primary-50/50"
                >
                  <div className="text-center">
                    <svg
                      className="mx-auto h-10 w-10 text-gray-400"
                      fill="none"
                      viewBox="0 0 24 24"
                      strokeWidth={1.5}
                      stroke="currentColor"
                    >
                      <path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 0 0 5.25 21h13.5A2.25 2.25 0 0 0 21 18.75V16.5m-13.5-9L12 3m0 0 4.5 4.5M12 3v13.5" />
                    </svg>
                    <p className="mt-2 text-sm text-gray-600">
                      {floorplan ? floorplan.name : "Click to upload SVG or PNG"}
                    </p>
                    <p className="mt-1 text-xs text-gray-400">
                      SVG, PNG up to 10MB
                    </p>
                  </div>
                  <input
                    id="floorplan"
                    type="file"
                    accept=".svg,.png"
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
            <div className="rounded-lg bg-gray-50 p-4">
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary-100 text-primary">
                  <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M10.5 1.5H8.25A2.25 2.25 0 0 0 6 3.75v16.5a2.25 2.25 0 0 0 2.25 2.25h7.5A2.25 2.25 0 0 0 18 20.25V3.75a2.25 2.25 0 0 0-2.25-2.25H13.5m-3 0V3h3V1.5m-3 0h3m-3 18.75h3" />
                  </svg>
                </div>
                <div>
                  <h4 className="text-sm font-semibold text-gray-900">
                    Scan with LiDAR
                  </h4>
                  <p className="mt-1 text-xs text-gray-600">
                    Use your iPhone or iPad Pro&apos;s LiDAR sensor for an accurate
                    3D scan of your room. Open the Milkdog app on your device
                    after creating the project.
                  </p>
                </div>
              </div>
            </div>
          </CardContent>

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
              disabled={createProject.isPending}
            >
              {createProject.isPending && <Spinner size="sm" className="mr-2" />}
              Create Project
            </Button>
          </CardFooter>
        </Card>
      </form>
    </div>
  );
}
