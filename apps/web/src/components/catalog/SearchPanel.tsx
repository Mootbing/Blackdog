"use client";

import { useState } from "react";
import { SearchInput, Button, Spinner } from "@blackdog/ui";
import { trpc } from "@/lib/trpc";
import { ProductCard } from "./ProductCard";

interface SearchPanelProps {
  onPlaceProduct?: (product: any) => void;
  onDragStartProduct?: (product: any) => void;
  className?: string;
}

export function SearchPanel({ onPlaceProduct, onDragStartProduct, className }: SearchPanelProps) {
  const [query, setQuery] = useState("sofa");
  const { data, isLoading } = trpc.search.products.useQuery(
    {
      query: query || "furniture",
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

      {/* Results */}
      <div className="flex-1 overflow-y-auto p-4">
        {isLoading ? (
          <div className="flex items-center justify-center py-12">
            <Spinner size="md" />
          </div>
        ) : data && data.products.length > 0 ? (
          <>
            <p className="mb-3 text-xs text-[#717171]">
              {data.total} result{data.total !== 1 ? "s" : ""}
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
