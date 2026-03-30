/**
 * Target product search via their Redsky API.
 */

export interface TargetProduct {
  id: string;
  name: string;
  price: number;
  thumbnail: string;
  url: string;
  rating: number | null;
  reviewCount: number | null;
  dimensions: { width: number; height: number; depth: number } | null;
}

function parseDimensionsFromName(name: string): { width: number; height: number; depth: number } | null {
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

export async function searchTarget(query: string): Promise<TargetProduct[]> {
  try {
    const url = new URL(
      "https://redsky.target.com/redsky_aggregations/v1/web/plp_search_v2",
    );
    url.searchParams.set("key", "9f36aeafbe60771e321a7cc95a78140772ab3e96");
    url.searchParams.set("channel", "WEB");
    url.searchParams.set("count", "20");
    url.searchParams.set("keyword", query);
    url.searchParams.set("page", `/s/${query}`);
    url.searchParams.set("pricing_store_id", "3991");
    url.searchParams.set("visitor_id", "test");

    const resp = await fetch(url.toString(), {
      headers: {
        "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36",
        Accept: "application/json",
      },
    });

    if (!resp.ok) return [];
    const data = await resp.json();

    const products: any[] =
      data?.data?.search?.products ?? [];

    return products
      .filter((p: any) => {
        const title = p?.item?.product_description?.title;
        const price = p?.price?.current_retail;
        const tcin = p?.item?.tcin;
        return title && price && tcin;
      })
      .slice(0, 20)
      .map((p: any) => {
        const item = p.item;
        const title = item.product_description?.title ?? "";
        const price = p.price?.current_retail ?? 0;
        const img =
          item.enrichment?.images?.primary_image_url ?? "";
        const rating =
          p.ratings_and_reviews?.statistics?.rating?.average ?? null;
        const reviewCount =
          p.ratings_and_reviews?.statistics?.rating?.count ?? null;
        const tcin = item.tcin ?? "";

        return {
          id: tcin,
          name: title,
          price,
          thumbnail: img,
          url: `https://www.target.com/p/-/A-${tcin}`,
          rating,
          reviewCount,
          dimensions: parseDimensionsFromName(title),
        };
      });
  } catch (err) {
    console.error("Target search failed:", err);
    return [];
  }
}
