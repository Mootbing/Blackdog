"use client";

import { useState } from "react";
import { SearchInput, Button, Spinner } from "@blackdog/ui";
import { trpc } from "@/lib/trpc";
import { ProductCard } from "./ProductCard";

const VENDORS = [
  { key: "ikea", label: "IKEA" },
  { key: "walmart", label: "Walmart" },
  { key: "target", label: "Target" },
  { key: "wayfair", label: "Wayfair" },
  { key: "amazon", label: "Amazon" },
] as const;

interface SearchPanelProps {
  onPlaceProduct?: (product: any) => void;
  onDragStartProduct?: (product: any) => void;
  className?: string;
}

export function SearchPanel({ onPlaceProduct, onDragStartProduct, className }: SearchPanelProps) {
  const [query, setQuery] = useState("sofa");
  const [selectedVendors, setSelectedVendors] = useState<string[]>([]);

  const { data, isLoading } = trpc.search.products.useQuery(
    {
      query: query || "furniture",
      perPage: 20,
      vendors: selectedVendors.length > 0 ? selectedVendors : undefined,
    },
    {
      enabled: query.length > 0,
    },
  );

  function toggleVendor(vendor: string) {
    setSelectedVendors((prev) =>
      prev.includes(vendor)
        ? prev.filter((v) => v !== vendor)
        : [...prev, vendor],
    );
  }

  return (
    <div className={`flex h-full flex-col ${className ?? ""}`}>
      {/* Search Input */}
      <div className="p-4 pb-2">
        <SearchInput
          value={query}
          onChange={setQuery}
          placeholder="Search furniture..."
        />
      </div>

      {/* Vendor Filter Chips */}
      <div className="flex flex-wrap gap-1.5 px-4 pb-3">
        {VENDORS.map(({ key, label }) => (
          <button
            key={key}
            onClick={() => toggleVendor(key)}
            className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition-colors ${
              selectedVendors.includes(key)
                ? "border-black bg-black text-white"
                : "border-[#e0e0e0] bg-white text-[#484848] hover:border-[#717171]"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Results */}
      <div className="flex-1 overflow-y-auto p-4 pt-0">
        {isLoading ? (
          <div className="flex items-center justify-center py-12">
            <Spinner size="md" />
          </div>
        ) : data && data.products.length > 0 ? (
          <>
            <p className="mb-3 text-xs text-[#717171]">
              {data.total} result{data.total !== 1 ? "s" : ""}
              {selectedVendors.length > 0 && selectedVendors.length < VENDORS.length
                ? ` from ${selectedVendors.map((v) => VENDORS.find((vv) => vv.key === v)?.label).join(", ")}`
                : ""}
            </p>
            <div className="grid grid-cols-2 gap-3">
              {data.products.map((product: any) => (
                <ProductCard
                  key={product.id}
                  product={product}
                  onPlace={onPlaceProduct}
                  onDragStart={onDragStartProduct}
                />
              ))}
            </div>
          </>
        ) : (
          <div className="py-12 text-center text-sm text-[#717171]">
            {query
              ? "No products found. Try a different search."
              : "Search for furniture to get started."}
          </div>
        )}
      </div>
    </div>
  );
}
