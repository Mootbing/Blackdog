import { NextRequest, NextResponse } from "next/server";

/**
 * 3D Model URL Extractor
 *
 * Given a product page URL, fetches the HTML and extracts GLB/GLTF model URLs.
 * Works with IKEA, Wayfair, and any site that embeds 3D models in their pages.
 *
 * Usage: GET /api/model/extract?url=https://www.ikea.com/us/en/p/...
 *
 * Approach (mirrors the hoodini/3d-extracter Chrome extension logic):
 * 1. Fetch the product page HTML
 * 2. Scan script tags for GLB/GLTF URLs
 * 3. Scan data attributes (data-src, data-url, data-model)
 * 4. Scan model-viewer elements
 * 5. For IKEA: also check known GLB CDN patterns and 3D view endpoints
 */

const ALLOWED_HOSTS = [
  "ikea.com",
  "wayfair.com",
  "amazon.com",
  "target.com",
  "westelm.com",
  "crateandbarrel.com",
  "cb2.com",
  "potterybarn.com",
  "article.com",
];

function isAllowedUrl(url: string): boolean {
  try {
    const host = new URL(url).hostname.replace(/^www\./, "");
    return ALLOWED_HOSTS.some((h) => host === h || host.endsWith("." + h));
  } catch {
    return false;
  }
}

function extractModelUrls(html: string, baseUrl: string): string[] {
  const models = new Set<string>();

  // 1. Search for GLB/GLTF URLs anywhere in the HTML (script tags, inline JSON, etc.)
  const glbMatches = html.match(/https?:\/\/[^\s"'<>]+\.glb(?:\?[^\s"'<>]*)?/gi);
  if (glbMatches) glbMatches.forEach((u) => models.add(u));

  const gltfMatches = html.match(/https?:\/\/[^\s"'<>]+\.gltf(?:\?[^\s"'<>]*)?/gi);
  if (gltfMatches) gltfMatches.forEach((u) => models.add(u));

  // 2. Search for model/gltf-binary content type references
  const binaryMatches = html.match(/https?:\/\/[^\s"'<>]+(?:model|3d|asset)[^\s"'<>]*(?:\.bin|\.buffer)?/gi);
  if (binaryMatches) {
    binaryMatches
      .filter((u) => /\.(glb|gltf)/i.test(u))
      .forEach((u) => models.add(u));
  }

  // 3. Search for model-viewer src attributes
  const modelViewerSrc = html.match(/<model-viewer[^>]+src=["']([^"']+)["']/gi);
  if (modelViewerSrc) {
    modelViewerSrc.forEach((tag) => {
      const srcMatch = tag.match(/src=["']([^"']+)["']/i);
      if (srcMatch?.[1]) {
        const src = srcMatch[1];
        if (src.startsWith("http")) {
          models.add(src);
        } else {
          try {
            models.add(new URL(src, baseUrl).href);
          } catch { /* skip invalid */ }
        }
      }
    });
  }

  // 4. Search for USDZ files (iOS AR) — some can be converted or indicate 3D availability
  const usdzMatches = html.match(/https?:\/\/[^\s"'<>]+\.usdz(?:\?[^\s"'<>]*)?/gi);
  if (usdzMatches) usdzMatches.forEach((u) => models.add(u));

  return Array.from(models);
}

/**
 * Check if an IKEA URL is a blocked auth-gated endpoint (not a public asset).
 * `web-api.ikea.com/dimma/assets/` is the actual 3D model CDN and should be allowed.
 */
function isBlockedIkeaUrl(url: string): boolean {
  if (!isBlockedIkeaUrl(url)) return false;
  if (url.includes("/dimma/assets/")) return false;
  return true;
}

/**
 * Recursively walk a JSON object/array to find all string values
 * that look like GLB URLs.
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
 * IKEA-specific: try to find the 3D model URL from IKEA's product page.
 * Modern IKEA pages are Next.js apps — model data is in __NEXT_DATA__,
 * inline JSON-LD scripts, or loaded from hub.www.ikea.com CDN.
 */
function extractIkeaModels(html: string): string[] {
  const models: string[] = [];

  // Strategy 1: Parse __NEXT_DATA__ JSON (most reliable on modern IKEA pages)
  const nextDataMatch = html.match(
    /<script\s+id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/i,
  );
  if (nextDataMatch?.[1]) {
    try {
      const nextData = JSON.parse(nextDataMatch[1]);
      const glbUrls = findGlbUrlsInObject(nextData);
      for (const url of glbUrls) {
        if (!isBlockedIkeaUrl(url) && !models.includes(url)) {
          models.push(url);
        }
      }
    } catch { /* malformed JSON */ }
  }

  // Strategy 2: Parse JSON-LD and other inline script JSON
  const scriptJsonRegex = /<script[^>]*type=["']application\/(?:json|ld\+json)["'][^>]*>([\s\S]*?)<\/script>/gi;
  let scriptMatch;
  while ((scriptMatch = scriptJsonRegex.exec(html)) !== null) {
    try {
      const json = JSON.parse(scriptMatch[1]!);
      const glbUrls = findGlbUrlsInObject(json);
      for (const url of glbUrls) {
        if (!isBlockedIkeaUrl(url) && !models.includes(url)) {
          models.push(url);
        }
      }
    } catch { /* skip */ }
  }

  // Strategy 3: Look for IKEA's 3D configuration objects
  const configMatch = html.match(/"3[dD]":\s*\{[^}]*"url"\s*:\s*"([^"]+)"/);
  if (configMatch?.[1]) models.push(configMatch[1]);

  // Strategy 4: Look for model URLs in IKEA's product data JSON
  const modelUrlMatch = html.match(/"modelUrl"\s*:\s*"([^"]+\.glb[^"]*)"/gi);
  if (modelUrlMatch) {
    modelUrlMatch.forEach((m) => {
      const url = m.match(/"([^"]+\.glb[^"]*)"/)?.[1];
      if (url) models.push(url);
    });
  }

  // Strategy 5: Look for IKEA's AR model reference
  const arMatch = html.match(/ar[_-]?model[_-]?url["\s:=]+["']?(https?:\/\/[^\s"']+)/i);
  if (arMatch?.[1]) models.push(arMatch[1]);

  // Strategy 6: USDZ → GLB derivation
  const usdzUrls = html.match(/https?:\/\/[^\s"'<>]+\.usdz(?:\?[^\s"'<>]*)?/gi);
  if (usdzUrls) {
    for (const usdz of usdzUrls) {
      const glb = usdz.replace(/\.usdz/i, ".glb");
      if (!isBlockedIkeaUrl(glb) && !models.includes(glb)) {
        models.push(glb);
      }
    }
  }

  // Strategy 7: Extract product/article ID for CDN pattern URLs
  const productIdMatch = html.match(/data-product-id=["'](\d+)["']/);
  const articleMatch = html.match(/["']articleNumber["']\s*:\s*["'](\d{8})["']/);
  const artNum = articleMatch?.[1] ?? productIdMatch?.[1];
  if (artNum) {
    models.push(
      `https://www.ikea.com/global/assets/of2/${artNum}/${artNum}.glb`,
    );
  }

  return models;
}

export async function GET(req: NextRequest) {
  const url = req.nextUrl.searchParams.get("url");

  if (!url) {
    return NextResponse.json({ error: "Missing url parameter" }, { status: 400 });
  }

  if (!isAllowedUrl(url)) {
    return NextResponse.json(
      { error: "URL host not in allowlist" },
      { status: 403 },
    );
  }

  try {
    const host = new URL(url).hostname;
    const fetchHeaders: Record<string, string> = {
      "User-Agent":
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36",
      Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
      "Accept-Language": "en-US,en;q=0.9",
      "Accept-Encoding": "identity",
    };
    // IKEA requires Referer to serve full page content
    if (host.includes("ikea")) {
      fetchHeaders["Referer"] = "https://www.google.com/";
    }
    const resp = await fetch(url, {
      headers: fetchHeaders,
      signal: AbortSignal.timeout(10_000),
    });

    if (!resp.ok) {
      return NextResponse.json(
        { error: `Upstream returned ${resp.status}` },
        { status: resp.status },
      );
    }

    const html = await resp.text();
    let modelUrls = extractModelUrls(html, url);

    // IKEA-specific extraction
    if (host.includes("ikea")) {
      const ikeaModels = extractIkeaModels(html);
      modelUrls = [...new Set([...modelUrls, ...ikeaModels])];
    }

    return NextResponse.json({
      url,
      models: modelUrls.map((modelUrl) => ({
        url: modelUrl,
        format: modelUrl.match(/\.usdz/i)
          ? "usdz"
          : modelUrl.match(/\.gltf/i)
            ? "gltf"
            : "glb",
      })),
      count: modelUrls.length,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
