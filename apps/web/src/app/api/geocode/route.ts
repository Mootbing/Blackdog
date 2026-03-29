import { NextRequest, NextResponse } from "next/server";

interface NominatimResult {
  place_id: number;
  display_name: string;
  lat: string;
  lon: string;
}

export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams.get("q");

  if (!q || q.length < 3) {
    return NextResponse.json({ results: [] });
  }

  try {
    const url = new URL("https://nominatim.openstreetmap.org/search");
    url.searchParams.set("q", q);
    url.searchParams.set("format", "json");
    url.searchParams.set("limit", "5");

    const resp = await fetch(url.toString(), {
      headers: {
        "User-Agent": "BlackDog/1.0",
      },
    });

    if (!resp.ok) {
      return NextResponse.json(
        { results: [], error: "Geocoding service error" },
        { status: 502 },
      );
    }

    const data = (await resp.json()) as NominatimResult[];

    const results = data.map((item) => ({
      display_name: item.display_name,
      lat: parseFloat(item.lat),
      lon: parseFloat(item.lon),
    }));

    return NextResponse.json({ results });
  } catch {
    return NextResponse.json(
      { results: [], error: "Failed to geocode address" },
      { status: 500 },
    );
  }
}
