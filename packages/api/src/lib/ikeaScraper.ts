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
    const headers: Record<string, string> = {
      "User-Agent":
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36",
    };
    // IKEA CDN needs Referer/Origin to serve assets
    if (url.includes("ikea.com")) {
      headers["Referer"] = "https://www.ikea.com/";
      headers["Origin"] = "https://www.ikea.com";
    }
    const resp = await fetch(url, {
      method: "HEAD",
      headers,
      signal: AbortSignal.timeout(5000),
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
 * Check if an IKEA URL is a blocked auth-gated endpoint (not a public asset).
 * `web-api.ikea.com/dimma/assets/` is the actual 3D model CDN and should be allowed.
 */
function isBlockedIkeaUrl(url: string): boolean {
  if (!url.includes("web-api.ikea.com")) return false;
  // Allow the dimma assets CDN (3D models)
  if (url.includes("/dimma/assets/")) return false;
  // Block all other web-api endpoints (auth-gated)
  return true;
}

/**
 * Extract 3D model (GLB) URL from an IKEA product page.
 * IKEA embeds GLB model references in their product pages for the
 * "View in 3D" / AR feature.
 *
 * Modern IKEA pages are Next.js apps — the 3D model data lives in the
 * __NEXT_DATA__ JSON blob or in inline <script> JSON-LD / product config.
 * We parse those structures first, then fall back to regex scanning.
 *
 * Every candidate URL is verified to be publicly accessible before
 * returning — many IKEA CDN URLs require auth and would fail when
 * loaded by the browser's Three.js loader.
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
        Accept: "text/html,application/xhtml+xml",
        "Accept-Encoding": "identity",
        "Accept-Language": "en-US,en;q=0.9",
        Referer: "https://www.ikea.com/",
      },
    });
    if (!resp.ok) return null;
    const html = await resp.text();

    // Collect all candidate GLB URLs, then verify the first one that's public
    const candidates: string[] = [];

    // Strategy 1: Parse __NEXT_DATA__ JSON for 3D model references
    const nextDataMatch = html.match(
      /<script\s+id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/i,
    );
    if (nextDataMatch?.[1]) {
      try {
        const nextData = JSON.parse(nextDataMatch[1]);
        // Recursively find all GLB URLs in the JSON tree
        const glbUrls = findGlbUrlsInObject(nextData);
        for (const url of glbUrls) {
          if (!isBlockedIkeaUrl(url) && !candidates.includes(url)) {
            candidates.push(url);
          }
        }
      } catch { /* malformed JSON, continue */ }
    }

    // Strategy 2: Parse inline JSON in <script> tags (product config, etc.)
    const scriptJsonRegex = /<script[^>]*type=["']application\/(?:json|ld\+json)["'][^>]*>([\s\S]*?)<\/script>/gi;
    let scriptMatch;
    while ((scriptMatch = scriptJsonRegex.exec(html)) !== null) {
      try {
        const json = JSON.parse(scriptMatch[1]!);
        const glbUrls = findGlbUrlsInObject(json);
        for (const url of glbUrls) {
          if (!isBlockedIkeaUrl(url) && !candidates.includes(url)) {
            candidates.push(url);
          }
        }
      } catch { /* skip */ }
    }

    // Strategy 3: <model-viewer> src attribute
    const viewerMatch = html.match(
      /<model-viewer[^>]+src=["'](https?:\/\/[^"'\s]+\.glb[^"']*)["']/i,
    );
    if (viewerMatch) candidates.push(viewerMatch[1]!);

    // Strategy 4: All GLB URLs in page data
    const glbRegex = /["'](https?:\/\/[^"'\s]*\.glb(?:\?[^"'\s]*)?)["']/gi;
    let match;
    while ((match = glbRegex.exec(html)) !== null) {
      const url = match[1]!;
      if (url.includes("web-api.ikea.com")) continue;
      if (!candidates.includes(url)) candidates.push(url);
    }

    // Strategy 5: USDZ → GLB derivation (IKEA often has both side by side)
    const usdzRegex = /["'](https?:\/\/[^"'\s]*\.usdz(?:\?[^"'\s]*)?)["']/gi;
    let usdzMatch;
    while ((usdzMatch = usdzRegex.exec(html)) !== null) {
      const glbFromUsdz = usdzMatch[1]!.replace(/\.usdz/i, ".glb");
      if (!glbFromUsdz.includes("web-api.ikea.com") && !candidates.includes(glbFromUsdz)) {
        candidates.push(glbFromUsdz);
      }
    }

    // Strategy 6: IKEA's item-specific 3D view page (sometimes has model-viewer)
    // Extract the 8-digit article number from the product ID or URL
    const articleNum = productId.replace(/\D/g, "").slice(-8);
    if (articleNum.length === 8) {
      // Try IKEA's 3D content API
      try {
        const contentResp = await fetch(
          `https://www.ikea.com/us/en/3dview/full/${articleNum}/`,
          {
            headers: {
              "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36",
              Referer: "https://www.ikea.com/",
            },
            signal: AbortSignal.timeout(5000),
          },
        );
        if (contentResp.ok) {
          const viewHtml = await contentResp.text();
          const viewerSrc = viewHtml.match(
            /(?:<model-viewer[^>]+src=["']|["'](?:src|model)["']\s*:\s*["'])(https?:\/\/[^"'\s]+\.glb[^"']*)["']/i,
          );
          if (viewerSrc?.[1] && !candidates.includes(viewerSrc[1])) {
            candidates.push(viewerSrc[1]);
          }
          // Also scan for any GLB URLs in the 3D view page
          const viewGlbUrls = viewHtml.match(/https?:\/\/[^\s"'<>]+\.glb(?:\?[^\s"'<>]*)?/gi);
          if (viewGlbUrls) {
            for (const url of viewGlbUrls) {
              if (!isBlockedIkeaUrl(url) && !candidates.includes(url)) {
                candidates.push(url);
              }
            }
          }
        }
      } catch { /* 3D view not available */ }
    }

    // Strategy 7: Known CDN path patterns
    if (articleNum.length >= 5) {
      candidates.push(
        `https://www.ikea.com/global/assets/of2/${articleNum}/${articleNum}.glb`,
        `https://www.ikea.com/us/en/images/products/${productId}/${productId}.glb`,
      );
    }

    // Verify each candidate is publicly accessible (via our proxy for CORS)
    for (const url of candidates) {
      if (await isPubliclyAccessible(url)) return url;
    }

    return null;
  } catch {
    return null;
  }
}

/**
 * Recursively walk a JSON object/array to find all string values
 * that look like GLB or GLTF URLs.
 */
function findGlbUrlsInObject(obj: unknown): string[] {
  const results: string[] = [];
  if (typeof obj === "string") {
    if (/\.glb(\?|$)/i.test(obj) && obj.startsWith("http")) {
      results.push(obj);
    }
  } else if (Array.isArray(obj)) {
    for (const item of obj) {
      results.push(...findGlbUrlsInObject(item));
    }
  } else if (obj && typeof obj === "object") {
    for (const val of Object.values(obj as Record<string, unknown>)) {
      results.push(...findGlbUrlsInObject(val));
    }
  }
  return results;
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
