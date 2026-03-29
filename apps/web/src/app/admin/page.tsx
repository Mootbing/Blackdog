"use client";

import { useState } from "react";
import { useSession } from "next-auth/react";
import {
  Button,
  Input,
  Select,
  Badge,
  Spinner,
  Card,
  CardHeader,
  CardTitle,
  CardContent,
  Tabs,
  TabsList,
  TabsTrigger,
  TabsContent,
} from "@blackdog/ui";
import { trpc } from "@/lib/trpc";

export default function AdminPage() {
  const { data: session, status } = useSession();
  const [activeTab, setActiveTab] = useState("products");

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
        <h1 className="text-2xl font-bold text-gray-900 dark:text-gray-100">Access Denied</h1>
        <p className="mt-2 text-gray-600 dark:text-gray-400">You must be signed in to access the admin dashboard.</p>
      </div>
    );
  }

  const userRole = (session?.user as any)?.role;
  if (userRole !== "ADMIN") {
    return (
      <div className="mx-auto max-w-7xl px-4 py-16 text-center sm:px-6 lg:px-8">
        <h1 className="text-2xl font-bold text-gray-900 dark:text-gray-100">Access Denied</h1>
        <p className="mt-2 text-gray-600 dark:text-gray-400">Admin access is required to view this page.</p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <h1 className="text-2xl font-bold text-gray-900 dark:text-gray-100">Admin Dashboard</h1>
      <p className="mt-1 text-sm text-gray-600 dark:text-gray-400">
        Manage products, assets, and system settings.
      </p>

      <div className="mt-8">
        <Tabs value={activeTab} onValueChange={setActiveTab}>
          <TabsList>
            <TabsTrigger value="products">Products</TabsTrigger>
            <TabsTrigger value="assets">Asset Pipeline</TabsTrigger>
            <TabsTrigger value="upload">Upload Model</TabsTrigger>
          </TabsList>

          <TabsContent value="products" className="mt-6">
            <ProductManagement />
          </TabsContent>

          <TabsContent value="assets" className="mt-6">
            <AssetPipeline />
          </TabsContent>

          <TabsContent value="upload" className="mt-6">
            <ModelUpload />
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}

function ProductManagement() {
  const [searchQuery, setSearchQuery] = useState("");

  // Products would be fetched from tRPC product.list
  // Using a placeholder since the admin product listing router may differ
  return (
    <Card>
      <CardHeader>
        <CardTitle>Product Management</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="flex items-center gap-4">
          <Input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search products..."
            className="max-w-sm"
          />
          <Button variant="outline">Export</Button>
        </div>

        {/* Product Table */}
        <div className="mt-4 overflow-hidden rounded-lg border border-border dark:border-gray-700">
          <table className="min-w-full divide-y divide-border">
            <thead className="bg-gray-50 dark:bg-gray-800/50">
              <tr>
                <th className="px-4 py-3 text-left text-xs font-medium uppercase text-gray-500 dark:text-gray-400">
                  Name
                </th>
                <th className="px-4 py-3 text-left text-xs font-medium uppercase text-gray-500 dark:text-gray-400">
                  Category
                </th>
                <th className="px-4 py-3 text-left text-xs font-medium uppercase text-gray-500 dark:text-gray-400">
                  Price Range
                </th>
                <th className="px-4 py-3 text-left text-xs font-medium uppercase text-gray-500 dark:text-gray-400">
                  Status
                </th>
                <th className="px-4 py-3 text-left text-xs font-medium uppercase text-gray-500 dark:text-gray-400">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border bg-white dark:bg-gray-900">
              <tr>
                <td
                  colSpan={5}
                  className="px-4 py-8 text-center text-sm text-gray-500 dark:text-gray-400"
                >
                  No products found. Add products via the API or upload models below.
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </CardContent>
    </Card>
  );
}

function AssetPipeline() {
  const { data, isLoading } = trpc.asset.listJobs.useQuery({
    limit: 20,
  });

  const STATUS_BADGE_VARIANT: Record<string, "default" | "secondary"> = {
    QUEUED: "secondary",
    PROCESSING: "default",
    COMPLETED: "default",
    FAILED: "secondary",
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Asset Pipeline Jobs</CardTitle>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <div className="flex items-center justify-center py-8">
            <Spinner size="md" />
          </div>
        ) : !data || data.items.length === 0 ? (
          <p className="py-8 text-center text-sm text-gray-500 dark:text-gray-400">
            No asset pipeline jobs found.
          </p>
        ) : (
          <div className="overflow-hidden rounded-lg border border-border dark:border-gray-700">
            <table className="min-w-full divide-y divide-border">
              <thead className="bg-gray-50 dark:bg-gray-800/50">
                <tr>
                  <th className="px-4 py-3 text-left text-xs font-medium uppercase text-gray-500 dark:text-gray-400">
                    Job ID
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-medium uppercase text-gray-500 dark:text-gray-400">
                    Type
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-medium uppercase text-gray-500 dark:text-gray-400">
                    Model
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-medium uppercase text-gray-500 dark:text-gray-400">
                    Status
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-medium uppercase text-gray-500 dark:text-gray-400">
                    Created
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-medium uppercase text-gray-500 dark:text-gray-400">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border bg-white dark:bg-gray-900">
                {data.items.map((job: any) => (
                  <tr key={job.id}>
                    <td className="px-4 py-3 text-sm font-mono text-gray-900 dark:text-gray-100">
                      {job.id.slice(0, 8)}
                    </td>
                    <td className="px-4 py-3 text-sm text-gray-600 dark:text-gray-400">
                      {job.type}
                    </td>
                    <td className="px-4 py-3 text-sm text-gray-600 dark:text-gray-400">
                      {job.model3D?.productVariant?.name ?? "N/A"}
                    </td>
                    <td className="px-4 py-3">
                      <Badge variant={STATUS_BADGE_VARIANT[job.status] ?? "secondary"}>
                        {job.status}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-sm text-gray-500 dark:text-gray-400">
                      {new Date(job.createdAt).toLocaleDateString()}
                    </td>
                    <td className="px-4 py-3">
                      <Button variant="ghost" size="sm">
                        View
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function ModelUpload() {
  const [file, setFile] = useState<File | null>(null);
  const [productVariantId, setProductVariantId] = useState("");

  const handleUpload = () => {
    if (!file || !productVariantId) return;
    // In production, this would upload the file to S3/R2
    // and then create a model3D record + enqueue asset pipeline jobs
    console.log("Upload model:", file.name, "for variant:", productVariantId);
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Upload 3D Model</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div>
          <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">
            Product Variant ID
          </label>
          <Input
            value={productVariantId}
            onChange={(e) => setProductVariantId(e.target.value)}
            placeholder="Enter product variant ID..."
            className="mt-1"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">
            3D Model File
          </label>
          <label
            htmlFor="model-upload"
            className="mt-1 flex cursor-pointer items-center justify-center rounded-lg border-2 border-dashed border-gray-300 dark:border-gray-600 px-6 py-8 transition-colors hover:border-primary-300 hover:bg-primary-50/50"
          >
            <div className="text-center">
              <svg className="mx-auto h-10 w-10 text-gray-400" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 0 0 5.25 21h13.5A2.25 2.25 0 0 0 21 18.75V16.5m-13.5-9L12 3m0 0 4.5 4.5M12 3v13.5" />
              </svg>
              <p className="mt-2 text-sm text-gray-600 dark:text-gray-400">
                {file ? file.name : "Click to upload GLB, GLTF, FBX, or OBJ"}
              </p>
              <p className="mt-1 text-xs text-gray-400">
                Up to 100MB
              </p>
            </div>
            <input
              id="model-upload"
              type="file"
              accept=".glb,.gltf,.fbx,.obj"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) setFile(f);
              }}
            />
          </label>
        </div>

        <Button
          onClick={handleUpload}
          disabled={!file || !productVariantId}
        >
          Upload & Process
        </Button>
      </CardContent>
    </Card>
  );
}
