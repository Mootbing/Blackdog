import type {
  VendorAdapter,
  VendorName,
  VendorSearchFilters,
  VendorProduct,
  VendorPrice,
  VendorDelivery,
} from "@blackdog/types";

/**
 * Base no-op VendorAdapter implementation.
 * Vendor-specific adapters extend this with real API integrations.
 */
export class BaseVendorAdapter implements VendorAdapter {
  name: VendorName;

  constructor(name: VendorName) {
    this.name = name;
  }

  async searchProducts(
    _query: string,
    _filters?: VendorSearchFilters,
  ): Promise<VendorProduct[]> {
    return [];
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

/**
 * Factory function to get a vendor adapter by name.
 */
export function getVendorAdapter(name: VendorName): VendorAdapter {
  // Lazy imports avoid circular dependency issues and allow tree-shaking
  switch (name) {
    case "amazon": {
      const { AmazonAdapter } = require("./amazon") as { AmazonAdapter: new () => VendorAdapter };
      return new AmazonAdapter();
    }
    case "ikea": {
      const { IkeaAdapter } = require("./ikea") as { IkeaAdapter: new () => VendorAdapter };
      return new IkeaAdapter();
    }
    case "wayfair": {
      const { WayfairAdapter } = require("./wayfair") as { WayfairAdapter: new () => VendorAdapter };
      return new WayfairAdapter();
    }
    default:
      return new BaseVendorAdapter(name);
  }
}
