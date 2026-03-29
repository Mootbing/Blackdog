/**
 * Typesense client setup and helpers for product search.
 *
 * Requires TYPESENSE_HOST, TYPESENSE_PORT, TYPESENSE_API_KEY env vars.
 */

const TYPESENSE_HOST = process.env.TYPESENSE_HOST ?? "localhost";
const TYPESENSE_PORT = process.env.TYPESENSE_PORT ?? "8108";
const TYPESENSE_API_KEY = process.env.TYPESENSE_API_KEY ?? "";
const TYPESENSE_PROTOCOL = process.env.TYPESENSE_PROTOCOL ?? "http";

/** Products collection schema for Typesense. */
export const productsCollectionSchema = {
  name: "products",
  fields: [
    { name: "id", type: "string" as const },
    { name: "name", type: "string" as const },
    { name: "description", type: "string" as const, optional: true },
    { name: "category", type: "string" as const, facet: true },
    { name: "subcategory", type: "string" as const, optional: true, facet: true },
    { name: "tags", type: "string[]" as const, facet: true },
    { name: "priceMin", type: "float" as const },
    { name: "priceMax", type: "float" as const },
    { name: "dimWidth", type: "float" as const, optional: true },
    { name: "dimHeight", type: "float" as const, optional: true },
    { name: "dimDepth", type: "float" as const, optional: true },
    { name: "thumbnail", type: "string" as const, optional: true },
    { name: "status", type: "string" as const, facet: true },
    { name: "vendorNames", type: "string[]" as const, facet: true, optional: true },
    { name: "createdAt", type: "int64" as const },
  ],
  default_sorting_field: "createdAt",
};

export interface TypesenseProduct {
  id: string;
  name: string;
  description?: string;
  category: string;
  subcategory?: string;
  tags: string[];
  priceMin: number;
  priceMax: number;
  dimWidth?: number;
  dimHeight?: number;
  dimDepth?: number;
  thumbnail?: string;
  status: string;
  vendorNames?: string[];
  createdAt: number;
}

function buildBaseUrl(): string {
  return `${TYPESENSE_PROTOCOL}://${TYPESENSE_HOST}:${TYPESENSE_PORT}`;
}

function headers(): Record<string, string> {
  return {
    "Content-Type": "application/json",
    "X-TYPESENSE-API-KEY": TYPESENSE_API_KEY,
  };
}

/**
 * Sync a single product document to Typesense.
 */
export async function syncProduct(product: TypesenseProduct): Promise<void> {
  const url = `${buildBaseUrl()}/collections/products/documents?action=upsert`;
  await fetch(url, {
    method: "POST",
    headers: headers(),
    body: JSON.stringify(product),
  });
}

export interface SearchParams {
  query: string;
  category?: string;
  minPrice?: number;
  maxPrice?: number;
  minWidth?: number;
  maxWidth?: number;
  minHeight?: number;
  maxHeight?: number;
  minDepth?: number;
  maxDepth?: number;
  vendors?: string[];
  inStock?: boolean;
  page?: number;
  perPage?: number;
  sortBy?: "relevance" | "price_asc" | "price_desc" | "newest";
}

export interface SearchResult {
  hits: Array<{
    document: TypesenseProduct;
    highlight: Record<string, unknown>;
  }>;
  found: number;
  page: number;
}

/**
 * Search products in Typesense with filters, pagination, and sorting.
 */
export async function searchProducts(params: SearchParams): Promise<SearchResult> {
  const filterParts: string[] = [];

  if (params.category) {
    filterParts.push(`category:=${params.category}`);
  }
  if (params.minPrice !== undefined) {
    filterParts.push(`priceMin:>=${params.minPrice}`);
  }
  if (params.maxPrice !== undefined) {
    filterParts.push(`priceMax:<=${params.maxPrice}`);
  }
  if (params.minWidth !== undefined) {
    filterParts.push(`dimWidth:>=${params.minWidth}`);
  }
  if (params.maxWidth !== undefined) {
    filterParts.push(`dimWidth:<=${params.maxWidth}`);
  }
  if (params.minHeight !== undefined) {
    filterParts.push(`dimHeight:>=${params.minHeight}`);
  }
  if (params.maxHeight !== undefined) {
    filterParts.push(`dimHeight:<=${params.maxHeight}`);
  }
  if (params.minDepth !== undefined) {
    filterParts.push(`dimDepth:>=${params.minDepth}`);
  }
  if (params.maxDepth !== undefined) {
    filterParts.push(`dimDepth:<=${params.maxDepth}`);
  }
  if (params.vendors && params.vendors.length > 0) {
    filterParts.push(`vendorNames:=[${params.vendors.join(",")}]`);
  }

  // Status should always be ACTIVE for public search
  filterParts.push(`status:=ACTIVE`);

  let sortByField = "_text_match:desc";
  switch (params.sortBy) {
    case "price_asc":
      sortByField = "priceMin:asc";
      break;
    case "price_desc":
      sortByField = "priceMax:desc";
      break;
    case "newest":
      sortByField = "createdAt:desc";
      break;
  }

  const searchParams = new URLSearchParams({
    q: params.query,
    query_by: "name,description,tags,category",
    filter_by: filterParts.join(" && "),
    sort_by: sortByField,
    page: String(params.page ?? 1),
    per_page: String(params.perPage ?? 20),
  });

  const url = `${buildBaseUrl()}/collections/products/documents/search?${searchParams.toString()}`;
  const resp = await fetch(url, { headers: headers() });
  const data = (await resp.json()) as SearchResult;
  return data;
}

/**
 * Autocomplete / suggest products.
 */
export async function suggestProducts(
  query: string,
): Promise<Array<{ name: string; id: string }>> {
  const searchParams = new URLSearchParams({
    q: query,
    query_by: "name",
    per_page: "5",
    prefix: "true",
  });

  const url = `${buildBaseUrl()}/collections/products/documents/search?${searchParams.toString()}`;
  const resp = await fetch(url, { headers: headers() });
  const data = (await resp.json()) as SearchResult;

  return data.hits.map((h) => ({
    name: h.document.name,
    id: h.document.id,
  }));
}
