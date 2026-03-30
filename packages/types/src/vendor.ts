export type VendorName = 'amazon' | 'ikea' | 'wayfair' | 'custom';

export interface VendorAdapter {
  name: VendorName;
  searchProducts(query: string, filters?: VendorSearchFilters): Promise<VendorProduct[]>;
  getProduct(vendorSku: string): Promise<VendorProduct | null>;
  getPrice(vendorSku: string): Promise<VendorPrice | null>;
  getDeliveryEstimate(vendorSku: string, zipCode?: string): Promise<VendorDelivery | null>;
  buildAffiliateUrl(vendorUrl: string): string;
}

export interface VendorSearchFilters {
  category?: string;
  minPrice?: number;
  maxPrice?: number;
  inStock?: boolean;
}

export interface VendorProduct {
  vendorName: VendorName;
  vendorSku: string;
  name: string;
  price: number;
  url: string;
  imageUrl?: string;
  inStock: boolean;
  dimensions?: { width: number; height: number; depth: number };
}

export interface VendorPrice {
  vendorSku: string;
  price: number;
  currency: string;
  inStock: boolean;
  lastChecked: Date;
}

export interface VendorDelivery {
  minDays: number;
  maxDays: number;
  note?: string;
}
