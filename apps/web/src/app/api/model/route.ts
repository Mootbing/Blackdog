import { NextRequest, NextResponse } from "next/server";

export async function GET(req: NextRequest) {
  const url = req.nextUrl.searchParams.get("url");

  if (!url) {
    return NextResponse.json({ error: "Missing url parameter" }, { status: 400 });
  }

  // Only proxy from known model CDNs
  const ALLOWED_PREFIXES = [
    "https://m.media-amazon.com/",
    "https://www.ikea.com/",
    "https://hub.www.ikea.com/",
    "https://cdn.ikea.com/",
    "https://secure.img1-fg.wfcdn.com/", // Wayfair
    "https://assets.weimgs.com/",         // West Elm
  ];
  if (!ALLOWED_PREFIXES.some((p) => url.startsWith(p))) {
    return NextResponse.json({ error: "URL not allowed" }, { status: 403 });
  }

  try {
    const resp = await fetch(url, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
      },
    });

    if (!resp.ok) {
      return NextResponse.json(
        { error: `Upstream returned ${resp.status}` },
        { status: resp.status },
      );
    }

    const buffer = await resp.arrayBuffer();
    const contentType = resp.headers.get("content-type") || "model/gltf-binary";

    return new NextResponse(buffer, {
      headers: {
        "Content-Type": contentType,
        "Cache-Control": "public, max-age=86400, immutable",
        "Access-Control-Allow-Origin": "*",
      },
    });
  } catch (err) {
    return NextResponse.json({ error: "Failed to fetch model" }, { status: 502 });
  }
}
