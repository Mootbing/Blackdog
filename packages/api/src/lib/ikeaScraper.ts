/**
 * IKEA product search via their public search API.
 * Returns structured product data with names, prices, images, ratings.
 */

export interface IkeaProduct {
  id: string;
  name: string;
  typeName: string;
  price: number;
  currency: string;
  thumbnail: string;
  contextImage: string;
  url: string;
  rating: number | null;
  ratingCount: number | null;
  colors: string[];
  colorHexes: string[];
  modelUrl: string | null;
}

interface IkeaAPIResponse {
  searchResultPage?: {
    products?: {
      main?: {
        items?: Array<{
          product?: {
            id?: string;
            name?: string;
            typeName?: string;
            salesPrice?: {
              numeral?: number;
              currencyCode?: string;
            };
            mainImageUrl?: string;
            contextualImageUrl?: string;
            pipUrl?: string;
            ratingValue?: number;
            ratingCount?: number;
            colors?: Array<{
              name?: string;
              hex?: string;
            }>;
          };
        }>;
      };
    };
  };
}

/**
 * Verify a model URL is publicly accessible (no auth required)
 * by doing a HEAD request and checking for 200 + correct content type.
 * This prevents returning URLs behind IKEA's auth gateway (web-api.ikea.com).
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
    // GLB is model/gltf-binary or application/octet-stream
    return ct.includes("gltf") || ct.includes("octet-stream") || ct.includes("model");
  } catch {
    return false;
  }
}

/**
 * Extract 3D model (GLB) URL from an IKEA product page.
 * IKEA embeds GLB model references in their product pages for the
 * "View in 3D" / AR feature. Every candidate URL is verified to be
 * publicly accessible before returning — many IKEA CDN URLs require
 * auth and would fail when loaded by the browser's Three.js loader.
 */
async function extractIkeaModelUrl(
  pipUrl: string,
  productId: string,
): Promise<string | null> {
  try {
    const resp = await fetch(pipUrl, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36",
        Accept: "text/html",
        "Accept-Encoding": "identity",
      },
    });
    if (!resp.ok) return null;
    const html = await resp.text();

    // Collect all candidate GLB URLs, then verify the first one that's public
    const candidates: string[] = [];

    // Strategy 1: <model-viewer> src attribute (most likely to be public)
    const viewerMatch = html.match(
      /<model-viewer[^>]+src=["'](https?:\/\/[^"'\s]+\.glb[^"']*)["']/i,
    );
    if (viewerMatch) candidates.push(viewerMatch[1]!);

    // Strategy 2: All GLB URLs in page data
    const glbRegex = /["'](https?:\/\/[^"'\s]*\.glb(?:\?[^"'\s]*)?)["']/gi;
    let match;
    while ((match = glbRegex.exec(html)) !== null) {
      const url = match[1]!;
      // Skip IKEA's authenticated API endpoints
      if (url.includes("web-api.ikea.com")) continue;
      if (!candidates.includes(url)) candidates.push(url);
    }

    // Strategy 3: USDZ → GLB derivation
    const usdzMatch = html.match(
      /["'](https?:\/\/[^"'\s]*\.usdz(?:\?[^"'\s]*)?)["']/i,
    );
    if (usdzMatch) {
      const glbFromUsdz = usdzMatch[1]!.replace(/\.usdz/, ".glb");
      if (!glbFromUsdz.includes("web-api.ikea.com") && !candidates.includes(glbFromUsdz)) {
        candidates.push(glbFromUsdz);
      }
    }

    // Strategy 4: Known CDN path patterns
    candidates.push(
      `https://www.ikea.com/global/assets/of2/${productId}/${productId}.glb`,
      `https://www.ikea.com/us/en/images/products/${productId}/${productId}.glb`,
    );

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
 * Enrich IKEA products with 3D model URLs by fetching product pages.
 * Limited concurrency to avoid overloading IKEA's servers.
 */
async function enrichIkeaWithModels(
  products: IkeaProduct[],
): Promise<IkeaProduct[]> {
  const CONCURRENCY = 3;
  const MAX_ENRICH = 10; // Only try first N to keep latency reasonable
  const toEnrich = products.slice(0, MAX_ENRICH);
  const rest = products.slice(MAX_ENRICH);

  for (let i = 0; i < toEnrich.length; i += CONCURRENCY) {
    const batch = toEnrich.slice(i, i + CONCURRENCY);
    const modelUrls = await Promise.all(
      batch.map((p) =>
        p.url ? extractIkeaModelUrl(p.url, p.id) : Promise.resolve(null),
      ),
    );
    for (let j = 0; j < batch.length; j++) {
      batch[j]!.modelUrl = modelUrls[j] ?? null;
    }
  }

  return [...toEnrich, ...rest];
}

/**
 * Search IKEA US catalog for products.
 * Optionally enriches results with 3D model URLs from product pages.
 */
export async function searchIkea(
  query: string,
  size = 24,
  opts?: { fetch3DModels?: boolean },
): Promise<IkeaProduct[]> {
  const url = `https://sik.search.blue.cdtapps.com/us/en/search-result-page?q=${encodeURIComponent(query)}&size=${size}&c=sr`;

  try {
    const resp = await fetch(url, {
      headers: {
        Accept: "application/json",
        "User-Agent": "BlackDog/1.0",
      },
    });

    if (!resp.ok) return [];

    const data: IkeaAPIResponse = await resp.json();
    const items =
      data?.searchResultPage?.products?.main?.items ?? [];

    const products = items
      .filter((item) => item.product?.name && item.product?.salesPrice?.numeral)
      .map((item) => {
        const p = item.product!;
        return {
          id: p.id ?? "",
          name: `${p.name ?? ""} ${p.typeName ?? ""}`.trim(),
          typeName: p.typeName ?? "",
          price: p.salesPrice?.numeral ?? 0,
          currency: p.salesPrice?.currencyCode ?? "USD",
          thumbnail: p.mainImageUrl
            ? p.mainImageUrl.replace(/\/s5\//g, "/e/").replace("f=s", "f=xl")
            : "",
          contextImage: p.contextualImageUrl ?? "",
          url: p.pipUrl ?? "",
          rating: p.ratingValue ?? null,
          ratingCount: p.ratingCount ?? null,
          colors: (p.colors ?? []).map((c) => c.name ?? "").filter(Boolean),
          colorHexes: (p.colors ?? []).map((c) => c.hex ?? "").filter(Boolean),
          modelUrl: null as string | null,
        };
      });

    // Enrich with 3D model URLs if requested
    if (opts?.fetch3DModels) {
      return enrichIkeaWithModels(products);
    }

    return products;
  } catch (err) {
    console.error("IKEA search failed:", err);
    return [];
  }
}
