"use client";

import { useState, useCallback } from "react";
import { SearchInput, Slider, Button, Spinner } from "@milkdog/ui";
import { trpc } from "@/lib/trpc";
import { ProductCard } from "./ProductCard";

const CATEGORIES = [
  "Sofa",
  "Chair",
  "Table",
  "Desk",
  "Bed",
  "Storage",
  "Lighting",
  "Rug",
  "Decor",
];

interface SearchPanelProps {
  onPlaceProduct?: (productId: string) => void;
  className?: string;
}

export function SearchPanel({ onPlaceProduct, className }: SearchPanelProps) {
  const [query, setQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string | undefined>();
  const [priceRange, setPriceRange] = useState<[number, number]>([0, 10000]);
  const [widthRange, setWidthRange] = useState<[number, number]>([0, 120]);
  const [heightRange, setHeightRange] = useState<[number, number]>([0, 120]);
  const [depthRange, setDepthRange] = useState<[number, number]>([0, 120]);
  const [showFilters, setShowFilters] = useState(false);

  const { data, isLoading } = trpc.search.products.useQuery(
    {
      query: query || undefined,
      category: selectedCategory,
      minPrice: priceRange[0] > 0 ? priceRange[0] : undefined,
      maxPrice: priceRange[1] < 10000 ? priceRange[1] : undefined,
      minWidth: widthRange[0] > 0 ? widthRange[0] : undefined,
      maxWidth: widthRange[1] < 120 ? widthRange[1] : undefined,
      minHeight: heightRange[0] > 0 ? heightRange[0] : undefined,
      maxHeight: heightRange[1] < 120 ? heightRange[1] : undefined,
      minDepth: depthRange[0] > 0 ? depthRange[0] : undefined,
      maxDepth: depthRange[1] < 120 ? depthRange[1] : undefined,
      perPage: 20,
    },
    {
      keepPreviousData: true,
    },
  );

  return (
    <div className={`flex h-full flex-col ${className ?? ""}`}>
      {/* Search Input */}
      <div className="p-4">
        <SearchInput
          value={query}
          onChange={setQuery}
          placeholder="Search furniture..."
        />
      </div>

      {/* Category Chips */}
      <div className="flex flex-wrap gap-2 px-4 pb-3">
        {CATEGORIES.map((cat) => (
          <button
            key={cat}
            onClick={() =>
              setSelectedCategory(selectedCategory === cat ? undefined : cat)
            }
            className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
              selectedCategory === cat
                ? "bg-primary text-white"
                : "bg-gray-100 text-gray-600 hover:bg-gray-200"
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* Filter Toggle */}
      <div className="border-b border-border px-4 pb-3">
        <button
          onClick={() => setShowFilters(!showFilters)}
          className="flex items-center gap-1 text-xs font-medium text-gray-500 hover:text-gray-700"
        >
          <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" d="M10.5 6h9.75M10.5 6a1.5 1.5 0 1 1-3 0m3 0a1.5 1.5 0 1 0-3 0M3.75 6H7.5m3 12h9.75m-9.75 0a1.5 1.5 0 0 1-3 0m3 0a1.5 1.5 0 0 0-3 0m-3.75 0H7.5m9-6h3.75m-3.75 0a1.5 1.5 0 0 1-3 0m3 0a1.5 1.5 0 0 0-3 0m-9.75 0h9.75" />
          </svg>
          {showFilters ? "Hide Filters" : "Show Filters"}
        </button>

        {showFilters && (
          <div className="mt-3 space-y-4">
            {/* Price Range */}
            <div>
              <label className="text-xs font-medium text-gray-600">
                Price: ${priceRange[0]} - ${priceRange[1]}
              </label>
              <div className="mt-1 flex gap-2">
                <Slider
                  min={0}
                  max={10000}
                  step={100}
                  value={priceRange[0]}
                  onChange={(val) => setPriceRange([val, priceRange[1]])}
                />
                <Slider
                  min={0}
                  max={10000}
                  step={100}
                  value={priceRange[1]}
                  onChange={(val) => setPriceRange([priceRange[0], val])}
                />
              </div>
            </div>

            {/* Width Range */}
            <div>
              <label className="text-xs font-medium text-gray-600">
                Width: {widthRange[0]}&quot; - {widthRange[1]}&quot;
              </label>
              <div className="mt-1 flex gap-2">
                <Slider
                  min={0}
                  max={120}
                  step={1}
                  value={widthRange[0]}
                  onChange={(val) => setWidthRange([val, widthRange[1]])}
                />
                <Slider
                  min={0}
                  max={120}
                  step={1}
                  value={widthRange[1]}
                  onChange={(val) => setWidthRange([widthRange[0], val])}
                />
              </div>
            </div>

            {/* Height Range */}
            <div>
              <label className="text-xs font-medium text-gray-600">
                Height: {heightRange[0]}&quot; - {heightRange[1]}&quot;
              </label>
              <div className="mt-1 flex gap-2">
                <Slider
                  min={0}
                  max={120}
                  step={1}
                  value={heightRange[0]}
                  onChange={(val) => setHeightRange([val, heightRange[1]])}
                />
                <Slider
                  min={0}
                  max={120}
                  step={1}
                  value={heightRange[1]}
                  onChange={(val) => setHeightRange([heightRange[0], val])}
                />
              </div>
            </div>

            {/* Depth Range */}
            <div>
              <label className="text-xs font-medium text-gray-600">
                Depth: {depthRange[0]}&quot; - {depthRange[1]}&quot;
              </label>
              <div className="mt-1 flex gap-2">
                <Slider
                  min={0}
                  max={120}
                  step={1}
                  value={depthRange[0]}
                  onChange={(val) => setDepthRange([val, depthRange[1]])}
                />
                <Slider
                  min={0}
                  max={120}
                  step={1}
                  value={depthRange[1]}
                  onChange={(val) => setDepthRange([depthRange[0], val])}
                />
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Results */}
      <div className="flex-1 overflow-y-auto scrollbar-thin p-4">
        {isLoading ? (
          <div className="flex items-center justify-center py-12">
            <Spinner size="md" />
          </div>
        ) : data && data.products.length > 0 ? (
          <>
            <p className="mb-3 text-xs text-gray-500">
              {data.total} result{data.total !== 1 ? "s" : ""}
            </p>
            <div className="grid grid-cols-2 gap-3">
              {data.products.map((product: any) => (
                <ProductCard
                  key={product.id}
                  product={product}
                  onPlace={onPlaceProduct}
                />
              ))}
            </div>
          </>
        ) : (
          <div className="py-12 text-center text-sm text-gray-500">
            No products found. Try adjusting your search or filters.
          </div>
        )}
      </div>
    </div>
  );
}
