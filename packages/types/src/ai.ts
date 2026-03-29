import type { Point3D, FloorMaterial, WallMaterial } from './room';

export type AIChatRole = 'user' | 'assistant' | 'system';

export interface AIChatMessageData {
  id: string;
  projectId: string;
  userId: string;
  role: AIChatRole;
  content: string;
  toolCalls?: AIToolCall[];
  toolResults?: AIToolResult[];
  createdAt: Date;
}

export interface AIToolCall {
  id: string;
  name: string;
  input: Record<string, unknown>;
}

export interface AIToolResult {
  toolCallId: string;
  name: string;
  result: Record<string, unknown>;
  isError?: boolean;
}

export interface RoomContext {
  roomId: string;
  roomName: string;
  roomType: string;
  dimensions: { width: number; depth: number; ceilingHeight: number };
  area: number;
  placedItems: PlacedItemContext[];
  budget: number | null;
  remainingBudget: number | null;
  totalSpent: number;
  floorMaterial: FloorMaterial;
  wallColors: Record<string, WallMaterial>;
  doorways: { id: string; width: number; height: number }[];
  windows: { id: string; width: number; height: number; facing: number }[];
}

export interface PlacedItemContext {
  objectId: string;
  productName: string;
  productVariantId: string;
  price: number;
  dimensions: { width: number; height: number; depth: number };
  position: Point3D;
  category: string;
}

export interface AIProductCard {
  productId: string;
  variantId: string;
  name: string;
  price: number;
  thumbnail: string;
  dimensions: { width: number; height: number; depth: number };
  vendor: string;
  fitsThrough: boolean;
  bottleneckDoorway?: string;
}

export interface AIProposal {
  items: AIProductCard[];
  totalPrice: number;
  description: string;
}
