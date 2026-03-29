/**
 * Amazon product search scraper.
 * Fetches Amazon search results page and extracts product data.
 * Falls back to hardcoded catalog if scraping fails.
 */

export interface AmazonScrapedProduct {
  asin: string;
  name: string;
  price: number;
  thumbnail: string;
  url: string;
  rating: number | null;
  reviewCount: number | null;
}

/**
 * Search Amazon for products by scraping search results.
 * Uses multiple extraction strategies to handle Amazon's varying HTML.
 */
export async function scrapeAmazonSearch(
  query: string,
  page = 1,
): Promise<AmazonScrapedProduct[]> {
  const url = `https://www.amazon.com/s?k=${encodeURIComponent(query)}&page=${page}`;

  try {
    const resp = await fetch(url, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36",
        Accept:
          "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "en-US,en;q=0.9",
        "Accept-Encoding": "identity",
      },
    });

    if (!resp.ok) return [];

    const html = await resp.text();
    return parseSearchResults(html);
  } catch (err) {
    console.error("Amazon scrape failed:", err);
    return [];
  }
}

function parseSearchResults(html: string): AmazonScrapedProduct[] {
  const products: AmazonScrapedProduct[] = [];
  const seen = new Set<string>();

  // Strategy: Split HTML by data-asin and extract each product block
  // Amazon embeds product data in HTML attributes and structured content

  // Find all ASINs
  const asinRegex = /data-asin="(B[A-Z0-9]{9})"/g;
  let match;
  const asinPositions: { asin: string; pos: number }[] = [];

  while ((match = asinRegex.exec(html)) !== null) {
    const asin = match[1]!;
    if (!seen.has(asin)) {
      seen.add(asin);
      asinPositions.push({ asin, pos: match.index });
    }
  }

  for (const { asin, pos } of asinPositions) {
    // Get a chunk of HTML around this product (~5KB should cover one result)
    const chunk = html.substring(pos, Math.min(pos + 6000, html.length));

    // Extract name - look for the product title span
    const name = extractName(chunk);
    if (!name || name.length < 5) continue;

    // Extract price
    const price = extractPrice(chunk);

    // Extract image
    const thumbnail = extractImage(chunk);

    // Extract rating
    const rating = extractRating(chunk);

    // Extract review count
    const reviewCount = extractReviewCount(chunk);

    products.push({
      asin,
      name: name.length > 120 ? name.substring(0, 120) + "..." : name,
      price,
      thumbnail,
      url: `https://www.amazon.com/dp/${asin}`,
      rating,
      reviewCount,
    });

    if (products.length >= 20) break;
  }

  return products;
}

function extractName(chunk: string): string | null {
  // Strategy 1: aria-label on the product link
  const ariaMatch = chunk.match(
    /class="a-link-normal[^"]*s-line-clamp[^"]*"[^>]*>\s*<span[^>]*>([\s\S]*?)<\/span>/,
  );
  if (ariaMatch) {
    const text = ariaMatch[1]!.replace(/<[^>]*>/g, "").trim();
    if (text.length > 5) return text;
  }

  // Strategy 2: a-text-normal class
  const textNormal = chunk.match(
    /class="a-size-(?:base-plus|medium|mini)[^"]*"[^>]*>\s*<span[^>]*class="a-text-normal"[^>]*>([\s\S]*?)<\/span>/,
  );
  if (textNormal) {
    const text = textNormal[1]!.replace(/<[^>]*>/g, "").trim();
    if (text.length > 5) return text;
  }

  // Strategy 3: Any a-text-normal
  const anyText = chunk.match(/class="a-text-normal"[^>]*>([\s\S]*?)<\/span>/);
  if (anyText) {
    const text = anyText[1]!.replace(/<[^>]*>/g, "").trim();
    if (text.length > 5) return text;
  }

  // Strategy 4: aria-label on link containing /dp/
  const linkLabel = chunk.match(/href="\/[^"]*\/dp\/[^"]*"[^>]*aria-label="([^"]+)"/);
  if (linkLabel) return linkLabel[1]!;

  return null;
}

function extractPrice(chunk: string): number {
  // Strategy 1: a-offscreen price (most reliable)
  const offscreen = chunk.match(/class="a-offscreen">\$([\d,]+\.?\d*)<\/span>/);
  if (offscreen) return parseFloat(offscreen[1]!.replace(",", ""));

  // Strategy 2: a-price-whole + a-price-fraction
  const whole = chunk.match(/class="a-price-whole">([\d,]+)/);
  const fraction = chunk.match(/class="a-price-fraction">(\d+)/);
  if (whole) {
    const w = parseFloat(whole[1]!.replace(",", ""));
    const f = fraction ? parseFloat(`0.${fraction[1]}`) : 0;
    return w + f;
  }

  return 0;
}

function extractImage(chunk: string): string {
  // Look for the product image
  const imgMatch = chunk.match(
    /src="(https:\/\/m\.media-amazon\.com\/images\/I\/[^"]+?)"/,
  );
  return imgMatch ? imgMatch[1]! : "";
}

function extractRating(chunk: string): number | null {
  const ratingMatch = chunk.match(/(\d+\.?\d*)\s*out of\s*5\s*stars?/i);
  if (ratingMatch) return parseFloat(ratingMatch[1]!);

  const altMatch = chunk.match(/class="a-icon-alt"[^>]*>(\d+\.?\d*) out of 5/);
  if (altMatch) return parseFloat(altMatch[1]!);

  return null;
}

function extractReviewCount(chunk: string): number | null {
  const countMatch = chunk.match(
    /aria-label="([\d,]+)\s*(?:ratings?|reviews?)"/i,
  );
  if (countMatch) return parseInt(countMatch[1]!.replace(",", ""), 10);
  return null;
}
