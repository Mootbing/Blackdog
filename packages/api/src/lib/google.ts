/**
 * Google API helpers for geocoding, Street View, and Places autocomplete.
 */

const GOOGLE_API_KEY = process.env.GOOGLE_API_KEY ?? "";

export interface GeocodeResult {
  lat: number;
  lng: number;
  formattedAddress: string;
}

/**
 * Geocode an address to lat/lng using the Google Geocoding API.
 */
export async function geocodeAddress(
  address: string,
): Promise<GeocodeResult | null> {
  const url = new URL("https://maps.googleapis.com/maps/api/geocode/json");
  url.searchParams.set("address", address);
  url.searchParams.set("key", GOOGLE_API_KEY);

  const resp = await fetch(url.toString());
  const data = (await resp.json()) as {
    status: string;
    results: Array<{
      geometry: { location: { lat: number; lng: number } };
      formatted_address: string;
    }>;
  };

  if (data.status !== "OK" || data.results.length === 0) {
    return null;
  }

  const result = data.results[0]!;
  return {
    lat: result.geometry.location.lat,
    lng: result.geometry.location.lng,
    formattedAddress: result.formatted_address,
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
 * Places Autocomplete stub.
 * TODO: Integrate with Google Places API (New) for production.
 */
export async function placesAutocomplete(
  input: string,
): Promise<Array<{ placeId: string; description: string }>> {
  if (!GOOGLE_API_KEY) {
    return [];
  }

  const url = new URL(
    "https://maps.googleapis.com/maps/api/place/autocomplete/json",
  );
  url.searchParams.set("input", input);
  url.searchParams.set("types", "address");
  url.searchParams.set("key", GOOGLE_API_KEY);

  const resp = await fetch(url.toString());
  const data = (await resp.json()) as {
    predictions: Array<{
      place_id: string;
      description: string;
    }>;
  };

  return data.predictions.map((p) => ({
    placeId: p.place_id,
    description: p.description,
  }));
}
