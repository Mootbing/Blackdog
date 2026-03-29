/**
 * Walmart product search by scraping their Next.js page data.
 */

export interface WalmartProduct {
  id: string;
  name: string;
  price: number;
  thumbnail: string;
  url: string;
  rating: number | null;
  reviewCount: number | null;
  dimensions: { width: number; height: number; depth: number } | null;
}

/**
 * Parse dimensions from product name (e.g., "87" Sofa" → width ~2.2m)
 */
function parseDimensionsFromName(name: string): { width: number; height: number; depth: number } | null {
  // Pattern: number followed by " or inch or in
  const inchMatch = name.match(/(\d+\.?\d*)\s*["″'']\s*/);
  if (inchMatch) {
    const inches = parseFloat(inchMatch[1]!);
    const meters = inches * 0.0254;
    if (meters > 0.3 && meters < 5) {
      // Assume the dimension is width, estimate others
      return { width: meters, height: meters * 0.4, depth: meters * 0.45 };
    }
  }
  return null;
}

export async function searchWalmart(query: string): Promise<WalmartProduct[]> {
  try {
    const resp = await fetch(
      `https://www.walmart.com/search?q=${encodeURIComponent(query)}`,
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

    const match = html.match(
      /<script id="__NEXT_DATA__"[^>]*>(.*?)<\/script>/s,
    );
    if (!match) return [];

    const data = JSON.parse(match[1]!);
    const items: any[] =
      data?.props?.pageProps?.initialData?.searchResult?.itemStacks?.[0]
        ?.items ?? [];

    return items
      .filter((item: any) => item.name && item.price && item.__typename === "Product")
      .slice(0, 20)
      .map((item: any) => ({
        id: item.usItemId ?? item.id ?? "",
        name: item.name,
        price: item.price,
        thumbnail: item.image ?? "",
        url: `https://www.walmart.com${item.canonicalUrl ?? ""}`,
        rating: item.averageRating ?? null,
        reviewCount: item.numberOfReviews ?? null,
        dimensions: parseDimensionsFromName(item.name),
      }));
  } catch (err) {
    console.error("Walmart search failed:", err);
    return [];
  }
}
