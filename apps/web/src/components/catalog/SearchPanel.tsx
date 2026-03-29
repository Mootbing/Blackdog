"use client";

import { useState } from "react";
import { SearchInput, Button, Spinner } from "@blackdog/ui";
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
  onPlaceProduct?: (product: any) => void;
  className?: string;
}

export function SearchPanel({ onPlaceProduct, className }: SearchPanelProps) {
  const [query, setQuery] = useState("sofa");
  const [selectedCategory, setSelectedCategory] = useState<string | undefined>();

  const { data, isLoading } = trpc.search.products.useQuery(
    {
      query: query || "furniture",
      category: selectedCategory,
      perPage: 20,
    },
    {
      enabled: query.length > 0,
    },
  );

  return (
    <div className={`flex h-full flex-col ${className ?? ""}`}>
      {/* Search Input */}
      <div className="p-4">
        <SearchInput
          value={query}
          onChange={setQuery}
          placeholder="Search furniture on Amazon..."
        />
      </div>

      {/* Category Chips */}
      <div className="flex flex-wrap gap-2 px-4 pb-3">
        {CATEGORIES.map((cat) => (
          <button
            key={cat}
            onClick={() => {
              if (selectedCategory === cat) {
                setSelectedCategory(undefined);
              } else {
                setSelectedCategory(cat);
                if (!query) setQuery(cat.toLowerCase());
              }
            }}
            className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
              selectedCategory === cat
                ? "bg-primary text-white"
                : "bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-400 hover:bg-gray-200 dark:hover:bg-gray-700"
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* Results */}
      <div className="flex-1 overflow-y-auto p-4">
        {isLoading ? (
          <div className="flex items-center justify-center py-12">
            <Spinner size="md" />
          </div>
        ) : data && data.products.length > 0 ? (
          <>
            <p className="mb-3 text-xs text-gray-500 dark:text-gray-400">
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
          <div className="py-12 text-center text-sm text-gray-500 dark:text-gray-400">
            {query
              ? "No products found. Try a different search."
              : "Search for furniture to get started."}
          </div>
        )}
      </div>
    </div>
  );
}
