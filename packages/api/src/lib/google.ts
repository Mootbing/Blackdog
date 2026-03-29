/**
 * Geocoding and Street View helpers.
 * Uses OpenStreetMap Nominatim (free, no API key) for geocoding.
 * Uses Google Street View for panoramas (requires GOOGLE_API_KEY).
 */

const GOOGLE_API_KEY = process.env.GOOGLE_API_KEY ?? "";

export interface GeocodeResult {
  lat: number;
  lng: number;
  formattedAddress: string;
}

/**
 * Geocode an address to lat/lng using OpenStreetMap Nominatim (free, no key needed).
 */
export async function geocodeAddress(
  address: string,
): Promise<GeocodeResult | null> {
  const url = new URL("https://nominatim.openstreetmap.org/search");
  url.searchParams.set("q", address);
  url.searchParams.set("format", "json");
  url.searchParams.set("limit", "1");
  url.searchParams.set("addressdetails", "1");

  const resp = await fetch(url.toString(), {
    headers: {
      "User-Agent": "BlackDog/1.0",
    },
  });

  const data = (await resp.json()) as Array<{
    lat: string;
    lon: string;
    display_name: string;
  }>;

  if (data.length === 0) {
    return null;
  }

  const result = data[0]!;
  return {
    lat: parseFloat(result.lat),
    lng: parseFloat(result.lon),
    formattedAddress: result.display_name,
  };
}

/**
 * Build a Google Street View static image URL.
 */
export function getStreetViewUrl(
  lat: number,
  lng: number,
  heading = 0,
  pitch = 0,
  size = "600x400",
): string {
  const url = new URL(
    "https://maps.googleapis.com/maps/api/streetview",
  );
  url.searchParams.set("location", `${lat},${lng}`);
  url.searchParams.set("heading", String(heading));
  url.searchParams.set("pitch", String(pitch));
  url.searchParams.set("size", size);
  url.searchParams.set("key", GOOGLE_API_KEY);
  return url.toString();
}

/**
 * Address autocomplete using OpenStreetMap Nominatim.
 */
export async function placesAutocomplete(
  input: string,
): Promise<Array<{ placeId: string; description: string }>> {
  if (input.length < 3) return [];

  const url = new URL("https://nominatim.openstreetmap.org/search");
  url.searchParams.set("q", input);
  url.searchParams.set("format", "json");
  url.searchParams.set("limit", "5");

  const resp = await fetch(url.toString(), {
    headers: {
      "User-Agent": "BlackDog/1.0",
    },
  });

  const data = (await resp.json()) as Array<{
    place_id: number;
    display_name: string;
  }>;

  return data.map((p) => ({
    placeId: String(p.place_id),
    description: p.display_name,
  }));
}
