import type {
  VendorSearchFilters,
  VendorProduct,
  VendorPrice,
  VendorDelivery,
} from "@milkdog/types";
import { BaseVendorAdapter } from "./adapter.js";

/**
 * IKEA product data adapter stub.
 * TODO: Integrate with IKEA product feed / API for production use.
 * IKEA does not have a public API; integration would use data feeds or scraping.
 */
export class IkeaAdapter extends BaseVendorAdapter {
  constructor() {
    super("ikea");
  }

  /**
   * Search IKEA products.
   * TODO: Implement using IKEA product feed integration.
   */
  async searchProducts(
    _query: string,
    _filters?: VendorSearchFilters,
  ): Promise<VendorProduct[]> {
    // TODO: Implement feed-based search
    return [];
  }

  /**
   * Get a specific product by IKEA article number.
   * TODO: Implement using IKEA product feed lookup.
   */
  async getProduct(_vendorSku: string): Promise<VendorProduct | null> {
    // TODO: Implement feed-based lookup
    return null;
  }

  /**
   * Get current price for an IKEA product.
   * TODO: Implement using IKEA price feed.
   */
  async getPrice(_vendorSku: string): Promise<VendorPrice | null> {
    // TODO: Implement price lookup from feed
    return null;
  }

  /**
   * Get delivery estimate for an IKEA product.
   * TODO: Implement using IKEA delivery API or heuristics.
   */
  async getDeliveryEstimate(
    _vendorSku: string,
    _zipCode?: string,
  ): Promise<VendorDelivery | null> {
    // TODO: IKEA delivery estimates vary by store and product.
    // Could provide heuristic defaults.
    return null;
  }

  /**
   * Build an IKEA affiliate URL.
   */
  buildAffiliateUrl(vendorUrl: string): string {
    // TODO: Add affiliate tracking parameters if IKEA affiliate program is joined
    return vendorUrl;
  }
}
