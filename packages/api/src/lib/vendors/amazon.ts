import type {
  VendorSearchFilters,
  VendorProduct,
  VendorPrice,
  VendorDelivery,
} from "@milkdog/types";
import { BaseVendorAdapter } from "./adapter.js";

const AMAZON_PARTNER_TAG = process.env.AMAZON_PARTNER_TAG ?? "";

/**
 * Amazon Product Advertising API adapter stub.
 * TODO: Integrate with PA-API 5.0 for production use.
 * Requires: AMAZON_ACCESS_KEY, AMAZON_SECRET_KEY, AMAZON_PARTNER_TAG env vars.
 */
export class AmazonAdapter extends BaseVendorAdapter {
  constructor() {
    super("amazon");
  }

  /**
   * Search Amazon products.
   * TODO: Implement using PA-API SearchItems operation.
   */
  async searchProducts(
    _query: string,
    _filters?: VendorSearchFilters,
  ): Promise<VendorProduct[]> {
    // TODO: Implement PA-API SearchItems call
    // const paapi = new ProductAdvertisingAPI({
    //   accessKey: process.env.AMAZON_ACCESS_KEY,
    //   secretKey: process.env.AMAZON_SECRET_KEY,
    //   partnerTag: AMAZON_PARTNER_TAG,
    //   marketplace: 'www.amazon.com',
    // });
    return [];
  }

  /**
   * Get a specific product by Amazon SKU/ASIN.
   * TODO: Implement using PA-API GetItems operation.
   */
  async getProduct(_vendorSku: string): Promise<VendorProduct | null> {
    // TODO: Implement PA-API GetItems call
    return null;
  }

  /**
   * Get current price for an Amazon product.
   * TODO: Implement using PA-API GetItems with price information.
   */
  async getPrice(_vendorSku: string): Promise<VendorPrice | null> {
    // TODO: Implement PA-API price lookup
    return null;
  }

  /**
   * Get delivery estimate for an Amazon product.
   * TODO: Implement delivery estimation (not directly available via PA-API).
   */
  async getDeliveryEstimate(
    _vendorSku: string,
    _zipCode?: string,
  ): Promise<VendorDelivery | null> {
    // TODO: Amazon does not expose delivery estimates via PA-API.
    // Could use heuristics based on Prime eligibility.
    return null;
  }

  /**
   * Build an Amazon affiliate URL with the partner tag.
   */
  buildAffiliateUrl(vendorUrl: string): string {
    try {
      const url = new URL(vendorUrl);
      url.searchParams.set("tag", AMAZON_PARTNER_TAG);
      return url.toString();
    } catch {
      return vendorUrl;
    }
  }
}
