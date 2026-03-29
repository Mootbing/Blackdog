# BlackDog API Reference

## Overview

BlackDog exposes a **tRPC** API with 14 routers and 70+ procedures. All procedures use Zod input validation and return typed responses. The API also includes a Stripe webhook endpoint and a WebSocket endpoint for real-time collaboration.

## Authentication

All protected procedures require a Bearer token in the `Authorization` header:

```
Authorization: Bearer <session-token>
```

Tokens are issued by NextAuth upon sign-in (Google, GitHub, or email providers). Public procedures do not require authentication. Admin procedures require the user to have `role: "admin"`.

### Middleware Chain

```
publicProcedure   -- no auth required
protectedProcedure -- valid session required (extends publicProcedure)
adminProcedure     -- valid session + role="admin" required (extends protectedProcedure)
```

## Base URL

Configurable via the `NEXT_PUBLIC_API_URL` environment variable.

- **Local development:** `http://localhost:4001`
- **Production:** `https://api.blackdog.app` (or your deployment URL)

All tRPC procedures are available at `{BASE_URL}/trpc/{router}.{procedure}`.

---

## tRPC Routers

### 1. `auth` -- Authentication & Profile

| Procedure | Type | Auth | Input | Description |
|-----------|------|------|-------|-------------|
| `getSession` | query | public | -- | Returns the current session and user, or null if not authenticated. |
| `getProfile` | query | protected | -- | Returns the authenticated user's full profile. |
| `updateProfile` | mutation | protected | `{ name?: string, image?: string }` | Updates the user's display name and/or avatar URL. |
| `deleteAccount` | mutation | protected | -- | Permanently deletes the user's account and all associated data. |

### 2. `project` -- Project Management

| Procedure | Type | Auth | Input | Description |
|-----------|------|------|-------|-------------|
| `list` | query | protected | `{ cursor?: string, limit?: number }` | Lists the user's projects with cursor pagination. |
| `getById` | query | protected | `{ id: string }` | Returns a project by ID (must be owned by user or public). |
| `create` | mutation | protected | `{ name: string, description?: string, roomType?: string, address?: string }` | Creates a new project. If address is provided, geocodes it via Google Places API. |
| `update` | mutation | protected | `{ id: string, name?: string, description?: string, roomType?: string, address?: string, northBearing?: number, floorLevel?: number, elevatorWidth?: number, elevatorDepth?: number, elevatorHeight?: number, frontDoorWidth?: number, frontDoorHeight?: number }` | Updates project fields. Re-geocodes if address changes. |
| `delete` | mutation | protected | `{ id: string }` | Deletes a project and all associated scenes, share events, and collab sessions. |
| `duplicate` | mutation | protected | `{ id: string }` | Creates a copy of the project with its current active scene. |
| `updateBudget` | mutation | protected | `{ id: string, budget: number, currency?: string }` | Sets or updates the project budget. Set budget to 0 to remove. |

### 3. `scene` -- Scene State & Versioning

| Procedure | Type | Auth | Input | Description |
|-----------|------|------|-------|-------------|
| `load` | query | protected | `{ projectId: string }` | Returns the active scene state (JSON) for a project. |
| `save` | mutation | protected | `{ projectId: string, state: JSON, label?: string }` | Creates a new scene version with the given state. Marks it as active. |
| `autosave` | mutation | protected | `{ projectId: string, state: JSON }` | Creates an autosave version (label="autosave"). Prunes to last 50 autosaves. |
| `versionHistory` | query | protected | `{ projectId: string, cursor?: string, limit?: number }` | Returns the version history for a project (all saved versions). |
| `rollback` | mutation | protected | `{ projectId: string, version: number }` | Creates a new version from the target version's state (never deletes). |

### 4. `product` -- Product Catalog

| Procedure | Type | Auth | Input | Description |
|-----------|------|------|-------|-------------|
| `list` | query | public | `{ cursor?: string, limit?: number, category?: string, minPrice?: number, maxPrice?: number }` | Lists products with optional filters and cursor pagination. |
| `getById` | query | public | `{ id: string }` | Returns a product with its variants and vendor mappings. |
| `getBySlug` | query | public | `{ slug: string }` | Returns a product by its URL-friendly slug. |
| `create` | mutation | admin | `{ name: string, slug: string, description?: string, category: string, subcategory?: string, tags?: string[], priceMin: number, priceMax: number, dimWidth?: number, dimHeight?: number, dimDepth?: number }` | Creates a new product. |
| `update` | mutation | admin | `{ id: string, ...fields }` | Updates product fields. Sets `searchSyncedAt=null` for Typesense re-sync. |
| `delete` | mutation | admin | `{ id: string }` | Soft-deletes a product (sets status to "archived"). |
| `listCategories` | query | public | -- | Returns all distinct product categories with counts. |
| `byCategory` | query | public | `{ category: string, cursor?: string, limit?: number }` | Lists products in a specific category. |
| `findSimilar` | query | public | `{ productId: string, maxResults?: number }` | Finds similar products by dimensions (+/-15%), category, and tag overlap. |
| `findCheaperAlternatives` | query | public | `{ productId: string, maxPrice?: number }` | Finds cheaper products in the same category that fit similar dimensions. |

### 5. `model` -- 3D Model Management

| Procedure | Type | Auth | Input | Description |
|-----------|------|------|-------|-------------|
| `getUploadUrl` | mutation | protected | `{ filename: string, contentType: string }` | Returns a presigned S3 URL for uploading a model file. |
| `confirmUpload` | mutation | protected | `{ productVariantId: string, s3Key: string, format: string }` | Confirms upload and enqueues the asset pipeline job. |
| `getStatus` | query | protected | `{ id: string }` | Returns the processing status of a model (pending/processing/ready/failed). |
| `getByVariant` | query | public | `{ productVariantId: string }` | Returns the model (with LODs and bounding box) for a product variant. |
| `listPending` | query | admin | `{ cursor?: string, limit?: number }` | Lists models in "pending" or "processing" status. |
| `updateMetadata` | mutation | admin | `{ id: string, vertexCount?: number, faceCount?: number }` | Manually updates model metadata. |

### 6. `asset` -- Asset Pipeline Jobs

| Procedure | Type | Auth | Input | Description |
|-----------|------|------|-------|-------------|
| `enqueueJob` | mutation | admin | `{ model3DId: string, type: string, priority?: number, input?: JSON }` | Enqueues a processing job (FULL_PIPELINE, NORMALIZE, DRACO, LOD, USDZ, THUMBNAIL, QA). |
| `getJobStatus` | query | admin | `{ id: string }` | Returns the status and progress of an asset job. |
| `listJobs` | query | admin | `{ status?: string, cursor?: string, limit?: number }` | Lists asset jobs with optional status filter. |
| `cancelJob` | mutation | admin | `{ id: string }` | Cancels a pending or processing job. |
| `retryJob` | mutation | admin | `{ id: string }` | Retries a failed job with the same input. |
| `getQAResults` | query | admin | `{ assetJobId: string }` | Returns QA check results for a completed job. |
| `getQASummary` | query | admin | `{ model3DId: string }` | Returns aggregated QA summary across all jobs for a model. |

### 7. `cart` -- Shopping Cart & Checkout

| Procedure | Type | Auth | Input | Description |
|-----------|------|------|-------|-------------|
| `get` | query | protected | -- | Returns all items in the user's cart with product details. |
| `add` | mutation | protected | `{ productVariantId: string, quantity?: number }` | Adds an item to the cart (or increments quantity if already present). |
| `updateQuantity` | mutation | protected | `{ productVariantId: string, quantity: number }` | Sets the quantity for a cart item. Removes if quantity is 0. |
| `remove` | mutation | protected | `{ productVariantId: string }` | Removes an item from the cart. |
| `clear` | mutation | protected | -- | Removes all items from the cart. |
| `addFromScene` | mutation | protected | `{ sceneId: string }` | Adds all placed items from a scene to the cart ("buy the whole room"). |
| `checkout` | mutation | protected | `{ successUrl: string, cancelUrl: string }` | Creates a Stripe Checkout Session and returns the redirect URL. |
| `getItemCount` | query | protected | -- | Returns the total number of items in the cart (for badge display). |
| `getDeliveryEstimates` | query | protected | -- | Returns estimated delivery dates for all cart items. |
| `runFitCheck` | query | protected | `{ projectId: string }` | Runs fit check for all cart items against the project's doorways. |

### 8. `vendor` -- Vendor Mapping & Price Sync

| Procedure | Type | Auth | Input | Description |
|-----------|------|------|-------|-------------|
| `mapSku` | mutation | admin | `{ productVariantId: string, vendorName: string, vendorSku: string, vendorUrl: string, affiliateUrl?: string, vendorPrice: number, deliveryMinDays?: number, deliveryMaxDays?: number, deliveryNote?: string }` | Creates a vendor mapping for a product variant. |
| `removeSku` | mutation | admin | `{ id: string }` | Removes a vendor mapping. |
| `listByVariant` | query | protected | `{ productVariantId: string }` | Lists all vendor mappings for a product variant. |
| `listByVendor` | query | admin | `{ vendorName: string, cursor?: string, limit?: number }` | Lists all mappings for a specific vendor. |
| `syncPrices` | mutation | admin | `{ vendorName: string }` | Triggers a price/stock sync for all products from a vendor. |
| `listVendors` | query | public | -- | Returns a list of all configured vendors with product counts. |

### 9. `search` -- Product Search

| Procedure | Type | Auth | Input | Description |
|-----------|------|------|-------|-------------|
| `products` | query | public | `{ query: string, category?: string, minPrice?: number, maxPrice?: number, minWidth?: number, maxWidth?: number, minHeight?: number, maxHeight?: number, minDepth?: number, maxDepth?: number, vendor?: string, page?: number, perPage?: number }` | Faceted product search via Typesense. Returns results with facet counts. |
| `suggest` | query | public | `{ query: string, limit?: number }` | Autocomplete suggestions as the user types. |
| `syncAll` | mutation | admin | -- | Re-syncs all products to the Typesense index. |
| `syncDirty` | mutation | admin | -- | Syncs only products where `searchSyncedAt` is null (changed since last sync). Called by cron every 30 seconds. |

### 10. `share` -- Shareable Room Links

| Procedure | Type | Auth | Input | Description |
|-----------|------|------|-------|-------------|
| `createShareLink` | mutation | protected | `{ projectId: string }` | Generates a unique share token for the project. Returns the public URL (`/r/{token}`). |
| `revokeShareLink` | mutation | protected | `{ projectId: string }` | Revokes the current share link by clearing the share token. |
| `getShareStats` | query | protected | `{ projectId: string }` | Returns engagement stats: view count, unique visitors, item clicks, carts created, checkouts. |
| `trackEvent` | mutation | public | `{ shareToken: string, eventType: "view" \| "item_click" \| "add_to_cart" \| "checkout", visitorFingerprint: string, productVariantId?: string }` | Records an analytics event on a shared room link. |
| `getSharedRoom` | query | public | `{ token: string }` | Returns the project and active scene for a shared room link. No auth required. |

### 11. `collab` -- Real-Time Collaboration

| Procedure | Type | Auth | Input | Description |
|-----------|------|------|-------|-------------|
| `createSession` | mutation | protected | `{ projectId: string, maxEditors?: number }` | Creates a new collaboration session. Returns the session URL and WebSocket endpoint. |
| `joinSession` | mutation | protected | `{ sessionId: string, displayName?: string }` | Joins an existing collaboration session. Returns a session token (JWT with role). |
| `endSession` | mutation | protected | `{ sessionId: string }` | Ends the session, disconnects all participants, and persists the final state. Owner only. |
| `listParticipants` | query | protected | `{ sessionId: string }` | Lists current and past participants in the session. |
| `updateRole` | mutation | protected | `{ sessionId: string, participantId: string, role: "editor" \| "viewer" }` | Changes a participant's permission level. Owner only. |

### 12. `materials` -- Wall & Floor Materials

| Procedure | Type | Auth | Input | Description |
|-----------|------|------|-------|-------------|
| `listWallPaints` | query | public | -- | Returns all available wall paint presets organized by palette (neutrals, warm, cool, bold). Each includes name, hex color, and optional brand reference. |
| `listFloorMaterials` | query | public | -- | Returns all floor material options (hardwood, tile, carpet, concrete, laminate) with thumbnail URLs and texture set IDs. |
| `getTextureSetUrl` | query | public | `{ textureSetId: string }` | Returns presigned URLs for a PBR texture set (albedo, normal, roughness, AO) in KTX2 format. |

### 13. `lighting` -- Sun Path Simulation

| Procedure | Type | Auth | Input | Description |
|-----------|------|------|-------|-------------|
| `getSunPosition` | query | public | `{ latitude: number, longitude: number, date: string, time: string }` | Computes the sun's azimuth and altitude for a given location and time using the SunCalc algorithm. Returns azimuth (radians), altitude (radians), and recommended color temperature (Kelvin). |

### 14. `assistant` -- AI Room Planner

| Procedure | Type | Auth | Input | Description |
|-----------|------|------|-------|-------------|
| `chat` | mutation | protected | `{ projectId: string, message: string, context: RoomContext }` | Sends a message to the AI assistant with room context. Returns a streaming response (SSE) with text and tool call results. The AI can search the catalog, place/remove/swap items, change materials, check fit, and more. Rate limited to 60 messages/hour/user. |
| `getHistory` | query | protected | `{ projectId: string, cursor?: string, limit?: number }` | Returns chat history for a project (cursor pagination, default last 50 messages). |
| `clearHistory` | mutation | protected | `{ projectId: string }` | Clears the conversation history for a project. Next message starts a fresh context. |

**RoomContext object** (sent with each `chat` call):

```typescript
{
  roomDimensions: { width: number, depth: number, ceilingHeight: number },
  boundaryPolygon: { x: number, z: number }[],
  doorways: { id: string, width: number, height: number, roomA: string, roomB: string }[],
  placedItems: { name: string, variantId: string, position: {x,y,z}, dimensions: {w,h,d}, price: number }[],
  budget: number | null,
  remainingBudget: number | null,
  floorMaterial: string,
  wallColors: { [wallId: string]: string },
  windowPositions: { id: string, wallId: string, width: number, height: number }[],
  roomType: string,
  availableFloorArea: number
}
```

**AI Tool Definitions:**

| Tool | Description |
|------|-------------|
| `searchProducts` | Query Typesense by category, dimensions, price, style tags |
| `placeItem` | Add a product variant to the scene at a computed position |
| `removeItem` | Remove a placed item by name reference |
| `swapItem` | Replace a placed item with an alternative at the same position |
| `setWallColor` | Change a wall's paint color |
| `setFloorMaterial` | Change the floor material |
| `setTimeOfDay` | Adjust the sun lighting scrubber |
| `checkFit` | Check if an item fits through the doorway path |
| `getAlternatives` | Find similar/cheaper items for a given product |
| `budgetCheck` | Report remaining budget and suggest savings |

---

## Webhook Endpoint

### Stripe Webhook

```
POST /api/webhooks/stripe
```

Handles `checkout.session.completed` events from Stripe.

**Headers:**
- `stripe-signature` -- Webhook signature for verification

**Behavior:**
1. Verifies the webhook signature using `STRIPE_WEBHOOK_SECRET`
2. Extracts the Checkout Session from the event
3. Creates an `Order` record with `OrderItems` (from the session metadata)
4. Clears the user's `CartItem` records
5. Returns `200 OK`

**Environment variables required:**
- `STRIPE_SECRET_KEY`
- `STRIPE_WEBHOOK_SECRET`

---

## WebSocket Endpoint

### Real-Time Collaboration

```
wss://collab.blackdog.app/project:{projectId}
```

Hocuspocus WebSocket server for Yjs CRDT synchronization.

**Connection:**
- URL format: `wss://{COLLAB_HOST}/project:{projectId}`
- Local development: `ws://localhost:4000/project:{projectId}`
- Authentication: session token passed as a query parameter or in the initial WebSocket handshake

**Protocol:**
- Yjs binary sync protocol for document state
- Yjs awareness protocol for presence (cursors, selections, locks)
- Custom messages for session management (join, leave, role changes)

**Health Check:**
```
GET http://localhost:4000/health
```

Returns `200 OK` with `{ status: "healthy" }`.

---

## Error Handling

All tRPC procedures return structured errors:

```typescript
{
  code: "BAD_REQUEST" | "UNAUTHORIZED" | "FORBIDDEN" | "NOT_FOUND" | "INTERNAL_SERVER_ERROR",
  message: string,
  data?: any
}
```

Common error codes:
- `UNAUTHORIZED` -- No valid session token provided
- `FORBIDDEN` -- User does not have the required role (e.g., admin procedures)
- `NOT_FOUND` -- Requested resource does not exist or is not accessible
- `BAD_REQUEST` -- Input validation failed (Zod error details included)

## Rate Limits

| Endpoint | Limit |
|----------|-------|
| `assistant.chat` | 60 messages per hour per user |
| `share.trackEvent` | 100 events per minute per IP |
| General API | 1000 requests per minute per user |
