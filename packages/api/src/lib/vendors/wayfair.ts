import type {
  VendorSearchFilters,
  VendorProduct,
  VendorPrice,
  VendorDelivery,
} from "@blackdog/types";
import { BaseVendorAdapter } from "./adapter";

/**
 * Wayfair vendor adapter.
 * Uses the Wayfair scraper for search and product data.
 */
export class WayfairAdapter extends BaseVendorAdapter {
  constructor() {
    super("wayfair");
  }

  async searchProducts(
    query: string,
    _filters?: VendorSearchFilters,
  ): Promise<VendorProduct[]> {
    const { searchWayfair } = await import("../wayfairScraper");
    const results = await searchWayfair(query);
    return results.map((p) => ({
      vendorName: "wayfair" as const,
      vendorSku: p.id,
      name: p.name,
      price: p.price,
      url: p.url,
      imageUrl: p.thumbnail,
      inStock: true,
      dimensions: p.dimensions ?? undefined,
    }));
  }

  async getProduct(_vendorSku: string): Promise<VendorProduct | null> {
    return null;
  }

  async getPrice(_vendorSku: string): Promise<VendorPrice | null> {
    return null;
  }

  async getDeliveryEstimate(
    _vendorSku: string,
    _zipCode?: string,
  ): Promise<VendorDelivery | null> {
    return null;
  }

  buildAffiliateUrl(vendorUrl: string): string {
    return vendorUrl;
  }
}
