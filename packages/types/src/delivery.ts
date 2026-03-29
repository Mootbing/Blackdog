export interface DeliveryEstimate {
  productVariantId: string;
  vendorName: string;
  minDays: number | null;
  maxDays: number | null;
  note: string | null;
  estimatedArrival: Date | null;
}

export interface DeliveryTimeline {
  items: DeliveryEstimate[];
  lastArrival: Date | null;
  bottleneckItem: DeliveryEstimate | null;
  allEstimated: boolean;
}
