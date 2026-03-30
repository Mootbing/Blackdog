/**
 * Wayfair product search scraper with 3D model extraction.
 * Scrapes Wayfair search results and extracts GLB model URLs
 * for products that support their "View in 3D" feature.
 */

export interface WayfairProduct {
  id: string;
  name: string;
  price: number;
  thumbnail: string;
  url: string;
  rating: number | null;
  reviewCount: number | null;
  modelUrl: string | null;
  dimensions: { width: number; height: number; depth: number } | null;
}

/**
 * Parse dimensions from product name (e.g., '84" Sofa' → width ~2.13m)
 */
function parseDimensionsFromName(
  name: string,
): { width: number; height: number; depth: number } | null {
  const inchMatch = name.match(/(\d+\.?\d*)\s*["″'']\s*/);
  if (inchMatch) {
    const inches = parseFloat(inchMatch[1]!);
    const meters = inches * 0.0254;
    if (meters > 0.3 && meters < 5) {
      return { width: meters, height: meters * 0.4, depth: meters * 0.45 };
    }
  }
  return null;
}

/**
 * Verify a model URL is publicly accessible (no auth/CORS blocking)
 * by doing a HEAD request from the server side.
 */
async function isPubliclyAccessible(url: string): Promise<boolean> {
  try {
    const resp = await fetch(url, {
      method: "HEAD",
      headers: { "User-Agent": "BlackDog/1.0" },
      signal: AbortSignal.timeout(4000),
    });
    if (!resp.ok) return false;
    const ct = resp.headers.get("content-type") ?? "";
    return ct.includes("gltf") || ct.includes("octet-stream") || ct.includes("model");
  } catch {
    return false;
  }
}

/**
 * Extract 3D model URL from a Wayfair product page.
 * Wayfair embeds GLB model references in their page data for products
 * that support "View in 3D" / AR features.
 * Every candidate URL is verified to be publicly loadable.
 */
async function extractModelUrl(productUrl: string): Promise<string | null> {
  try {
    const resp = await fetch(productUrl, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36",
        Accept: "text/html",
        "Accept-Encoding": "identity",
        "Accept-Language": "en-US,en;q=0.9",
      },
    });

    if (!resp.ok) return null;
    const html = await resp.text();

    const candidates: string[] = [];

    // Strategy 1: <model-viewer> src (most reliable, designed for browser loading)
    const viewerMatch = html.match(
      /<model-viewer[^>]+src=["'](https?:\/\/[^"'\s]+\.glb[^"']*)["']/i,
    );
    if (viewerMatch) candidates.push(viewerMatch[1]!);

    // Strategy 2: Named model keys in embedded JSON
    const modelJsonMatch = html.match(
      /["'](?:model3d|threeDModel|glbUrl|modelUrl)["']\s*:\s*["'](https?:\/\/[^"'\s]+)["']/i,
    );
    if (modelJsonMatch) candidates.push(modelJsonMatch[1]!);

    // Strategy 3: Any .glb URL in the page
    const glbRegex = /["'](https?:\/\/[^"'\s]+\.glb(?:\?[^"'\s]*)?)["']/gi;
    let match;
    while ((match = glbRegex.exec(html)) !== null) {
      if (!candidates.includes(match[1]!)) candidates.push(match[1]!);
    }

    // Verify each candidate is publicly accessible
    for (const url of candidates) {
      if (await isPubliclyAccessible(url)) return url;
    }

    return null;
  } catch {
    return null;
  }
}

/**
 * Search Wayfair for products by scraping search results.
 * Extracts product data from embedded page JSON and fetches
 * 3D model URLs for top results.
 */
export async function searchWayfair(
  query: string,
): Promise<WayfairProduct[]> {
  try {
    const resp = await fetch(
      `https://www.wayfair.com/keyword.php?keyword=${encodeURIComponent(query)}`,
      {
        headers: {
          "User-Agent":
            "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36",
          Accept: "text/html",
          "Accept-Encoding": "identity",
          "Accept-Language": "en-US,en;q=0.9",
        },
      },
    );

    if (!resp.ok) return [];
    const html = await resp.text();

    // Wayfair embeds product data in __NEXT_DATA__ or window.__APOLLO_STATE__
    const products = parseWayfairResults(html);

    // Fetch 3D model URLs for the first few products (limit to avoid rate limiting)
    const withModels = await enrichWithModels(products.slice(0, 12));

    return withModels;
  } catch (err) {
    console.error("Wayfair search failed:", err);
    return [];
  }
}

function parseWayfairResults(html: string): WayfairProduct[] {
  const products: WayfairProduct[] = [];

  // Strategy 1: Extract from __NEXT_DATA__ JSON
  const nextDataMatch = html.match(
    /<script id="__NEXT_DATA__"[^>]*>(.*?)<\/script>/s,
  );
  if (nextDataMatch) {
    try {
      const data = JSON.parse(nextDataMatch[1]!);
      const items: any[] = extractBrowseProducts(data) ?? [];
      for (const item of items.slice(0, 20)) {
        const product = mapNextDataProduct(item);
        if (product) products.push(product);
      }
      if (products.length > 0) return products;
    } catch {
      // Fall through to other strategies
    }
  }

  // Strategy 2: Extract from embedded Apollo/Redux state
  const stateMatch = html.match(
    /window\.__(?:APOLLO_STATE__|REDUX_STATE__|SSR_DATA__)?\s*=\s*(\{[\s\S]*?\});\s*<\/script>/,
  );
  if (stateMatch) {
    try {
      const state = JSON.parse(stateMatch[1]!);
      const items = extractApolloProducts(state);
      for (const item of items.slice(0, 20)) {
        const product = mapApolloProduct(item);
        if (product) products.push(product);
      }
      if (products.length > 0) return products;
    } catch {
      // Fall through
    }
  }

  // Strategy 3: Regex extraction from HTML product cards
  return parseProductCards(html);
}

/**
 * Navigate nested __NEXT_DATA__ to find the browse/search product list.
 */
function extractBrowseProducts(data: any): any[] | null {
  // Common paths in Wayfair's Next.js data
  const paths = [
    data?.props?.pageProps?.browseModel?.products,
    data?.props?.pageProps?.searchModel?.products,
    data?.props?.pageProps?.initialData?.browse?.products,
    data?.props?.pageProps?.initialData?.search?.products,
    data?.props?.pageProps?.componentData?.products,
  ];
  for (const p of paths) {
    if (Array.isArray(p) && p.length > 0) return p;
  }

  // Deep search for arrays of objects with product-like keys
  return deepFindProducts(data, 3);
}

function deepFindProducts(obj: any, maxDepth: number): any[] | null {
  if (maxDepth <= 0 || !obj || typeof obj !== "object") return null;
  if (Array.isArray(obj)) {
    if (
      obj.length > 2 &&
      obj[0] &&
      typeof obj[0] === "object" &&
      ("name" in obj[0] || "productName" in obj[0]) &&
      ("price" in obj[0] || "listPrice" in obj[0] || "salePrice" in obj[0])
    ) {
      return obj;
    }
    return null;
  }
  for (const key of Object.keys(obj)) {
    const result = deepFindProducts(obj[key], maxDepth - 1);
    if (result) return result;
  }
  return null;
}

function mapNextDataProduct(item: any): WayfairProduct | null {
  const name = item.name ?? item.productName ?? item.title ?? "";
  const price =
    item.salePrice ?? item.price ?? item.listPrice ?? item.minPrice ?? 0;
  const sku = item.sku ?? item.productId ?? item.id ?? "";
  if (!name || !price || !sku) return null;

  const image =
    item.imageUrl ?? item.thumbnail ?? item.primaryImageUrl ?? item.image ?? "";
  const url = item.url ?? item.productUrl ?? item.pdpUrl ?? "";

  return {
    id: String(sku),
    name,
    price: typeof price === "string" ? parseFloat(price) : price,
    thumbnail: image,
    url: url.startsWith("http")
      ? url
      : `https://www.wayfair.com${url || `/product/${sku}.html`}`,
    rating: item.averageRating ?? item.rating ?? null,
    reviewCount: item.reviewCount ?? item.numberOfReviews ?? null,
    modelUrl: null, // Enriched later
    dimensions: parseDimensionsFromName(name),
  };
}

function extractApolloProducts(state: any): any[] {
  const products: any[] = [];
  for (const [key, value] of Object.entries(state)) {
    if (
      key.startsWith("Product:") &&
      value &&
      typeof value === "object" &&
      "name" in (value as any)
    ) {
      products.push(value);
    }
  }
  return products;
}

function mapApolloProduct(item: any): WayfairProduct | null {
  return mapNextDataProduct(item); // Same shape
}

/**
 * Fallback: extract product data directly from HTML product cards.
 */
function parseProductCards(html: string): WayfairProduct[] {
  const products: WayfairProduct[] = [];

  // Wayfair product cards have data attributes and structured class names
  const cardRegex =
    /data-sku="([^"]+)"[\s\S]*?class="[^"]*ProductCard[\s\S]*?<\/article>/gi;
  let match;
  while ((match = cardRegex.exec(html)) !== null && products.length < 20) {
    const sku = match[1]!;
    const card = match[0];

    const nameMatch = card.match(
      /class="[^"]*ProductCard__name[^"]*"[^>]*>([\s\S]*?)<\//,
    );
    const priceMatch = card.match(/\$(\d[\d,]*\.?\d*)/);
    const imgMatch = card.match(/src="(https:\/\/[^"]+\.(?:jpg|webp|png)[^"]*)"/i);
    const linkMatch = card.match(/href="(\/[^"]+\.html)"/);
    const ratingMatch = card.match(/(\d+\.?\d*)\s*(?:out of|\/)\s*5/);

    const name = nameMatch
      ? nameMatch[1]!.replace(/<[^>]*>/g, "").trim()
      : "";
    const price = priceMatch
      ? parseFloat(priceMatch[1]!.replace(",", ""))
      : 0;

    if (!name || !price) continue;

    products.push({
      id: sku,
      name,
      price,
      thumbnail: imgMatch ? imgMatch[1]! : "",
      url: linkMatch
        ? `https://www.wayfair.com${linkMatch[1]}`
        : `https://www.wayfair.com/keyword.php?keyword=${sku}`,
      rating: ratingMatch ? parseFloat(ratingMatch[1]!) : null,
      reviewCount: null,
      modelUrl: null,
      dimensions: parseDimensionsFromName(name),
    });
  }

  return products;
}

/**
 * Enrich products with 3D model URLs by fetching individual product pages.
 * Fetches in parallel with concurrency limit to avoid overwhelming Wayfair.
 */
async function enrichWithModels(
  products: WayfairProduct[],
): Promise<WayfairProduct[]> {
  const CONCURRENCY = 3;
  const results = [...products];

  for (let i = 0; i < results.length; i += CONCURRENCY) {
    const batch = results.slice(i, i + CONCURRENCY);
    const modelUrls = await Promise.all(
      batch.map((p) => extractModelUrl(p.url)),
    );
    for (let j = 0; j < batch.length; j++) {
      results[i + j]!.modelUrl = modelUrls[j] ?? null;
    }
  }

  return results;
}
