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
 * Search IKEA US catalog for products.
 */
export async function searchIkea(
  query: string,
  size = 24,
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

    return items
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
        };
      });
  } catch (err) {
    console.error("IKEA search failed:", err);
    return [];
  }
}
