# BlackDog - Implementation Plan

## Context

Build a production-ready web platform ("BlackDog") that converts apartment floorplans into accurate 3D rooms, lets users place purchasable furniture from retailers (IKEA, Amazon), previews in AR, and supports a reliable asset pipeline for 3D models. The repo at `/root/BlackDog` is currently empty. This plan covers the full monorepo scaffold, all backend/frontend/worker services, database schema, asset pipeline, commerce layer, tests, deployment, and a 12-week roadmap.

---

## 1. Monorepo Structure

```
/root/BlackDog/
├── pnpm-workspace.yaml
├── package.json
├── turbo.json
├── .gitignore
├── .env.example
├── .eslintrc.js
├── .prettierrc
├── tsconfig.base.json
├── docker-compose.yml          # Postgres, Redis, Typesense, MinIO (S3-compatible)
├── Dockerfile.worker            # Headless Blender worker
├── apps/
│   ├── web/                     # Next.js frontend (Vercel)
│   ├── api/                     # tRPC standalone server
│   ├── collab/                  # Hocuspocus WebSocket server (Yjs real-time collab)
│   └── worker/                  # BullMQ worker service
├── packages/
│   ├── db/                      # Prisma schema + client
│   ├── api/                     # tRPC router definitions
│   ├── types/                   # Shared TypeScript types
│   ├── validators/              # Zod schemas
│   ├── ui/                      # Shared React/Tailwind components
│   ├── editor-3d/               # React Three Fiber editor (includes ai/ chat panel)
├── scripts/
│   ├── seed.ts                  # Seed 10 sample SKUs + 3 sample models
│   ├── research-capture.ts      # RESEARCH_ONLY model capture script
│   └── blender/                 # Python scripts for headless Blender
│       ├── normalize.py
│       ├── draco_compress.py
│       ├── generate_lods.py
│       ├── export_usdz.py
│       ├── compute_bbox.py
│       ├── render_thumbnail.py
│       └── qa_checks.py
├── infra/
│   ├── terraform/               # AWS/GCP infra (Postgres, Redis, S3, workers)
│   └── vercel.json              # Vercel frontend config
├── tests/
│   ├── playwright/              # E2E tests
│   └── load/                    # Load test scripts
├── docs/
│   ├── ARCHITECTURE.md
│   ├── API.md
│   ├── LEGAL.md                 # Scraping policy, asset provenance
│   ├── ONBOARDING.md            # Retailer partnership checklist
│   └── ROADMAP.md               # 12-week sprint plan
└── .github/
    └── workflows/
        ├── ci.yml               # Lint, test, build
        ├── preview.yml          # PR preview deploys
        └── deploy.yml           # Production deploy on merge
```

---

## 2. Database Schema (Prisma)

**File: `packages/db/prisma/schema.prisma`**

### Auth (NextAuth-compatible)
- `User` (id, name, email, emailVerified, image, role, createdAt, updatedAt)
- `Account` (NextAuth OAuth accounts)
- `Session` (NextAuth sessions)
- `VerificationToken` (NextAuth email verification)

### Projects & Scenes
- `Project` (id, userId, name, description, thumbnail, roomType, isPublic, address, latitude, longitude, floorLevel, northBearing, budget, currency, shareToken, shareCreatedAt, elevatorWidth, elevatorDepth, elevatorHeight, frontDoorWidth, frontDoorHeight, createdAt, updatedAt)
- `Scene` (id, projectId, version, label, state:Json, isActive, createdAt)
  - Append-only versioning: each save creates new row, `isActive` marks current
  - `@@unique([projectId, version])`
  - Autosave label = "autosave", prune to last 50

### Products & Commerce
- `Product` (id, name, slug, description, category, subcategory, tags[], priceMin, priceMax, thumbnail, status, dimWidth/Height/Depth, searchSyncedAt)
- `ProductVariant` (id, productId, sku, name, color, colorHex, size, material, price, inStock, thumbnail)
- `VendorMapping` (id, productVariantId, vendorName, vendorId, vendorSku, vendorUrl, affiliateUrl, vendorPrice, lastSyncedAt)
  - `@@unique([vendorName, vendorSku])`

### 3D Models
- `Model3D` (id, productVariantId:@unique, fileUrl, format, fileSize, vertexCount, faceCount, dracoCompressed, status, processingError)
- `BoundingBox` (id, model3DId:@unique, minX/Y/Z, maxX/Y/Z)
- `ModelLOD` (id, model3DId, level, fileUrl, fileSize, vertexCount, maxDistance)
  - `@@unique([model3DId, level])`

### Asset Pipeline
- `AssetJob` (id, model3DId, type, status, priority, input:Json, output:Json, error, progress, startedAt, completedAt)
- `AssetQAResult` (id, assetJobId, checkName, passed, severity, message, details:Json)

### Cart & Orders
- `CartItem` (id, userId, productVariantId, sceneId?, quantity) with `@@unique([userId, productVariantId])`
- `Order` (id, userId, status, stripeSessionId, subtotal, tax, total, currency, metadata:Json)
- `OrderItem` (id, orderId, productVariantId, quantity, unitPrice, totalPrice, vendorName, affiliateUrl)

### Sharing & Analytics
- `ShareEvent` (id, projectId, eventType: "view"|"item_click"|"add_to_cart"|"checkout", visitorFingerprint, productVariantId?, createdAt)
  - Tracks engagement on shared room links

### AI Chat
- `AIChatMessage` (id, projectId, userId, role: "user"|"assistant"|"system", content, toolCalls:Json?, toolResults:Json?, createdAt)
  - `@@index([projectId, createdAt])` for efficient history loading

### Real-Time Collaboration
- `CollabSession` (id, projectId, createdBy, status: "active"|"ended", maxEditors, createdAt, endedAt)
- `CollabParticipant` (id, sessionId, userId?, displayName, role: "owner"|"editor"|"viewer", joinedAt, leftAt)

### Vendor Delivery & Stock
- `VendorMapping` extended with: `deliveryMinDays` (Int?), `deliveryMaxDays` (Int?), `deliveryNote` (String?)
- `Product` extended with: `clipEmbedding` (Float[]?) — for visual similarity search via pgvector

### Scene State JSON Structure (stored in Scene.state)
The scene JSON blob contains the full editor state including the new features:
```
{
  rooms: [{ id, name, roomType, boundaryPolygon, wallSegments, floorMaterial, wallMaterials, ceilingHeight }],
  doorways: [{ id, roomA, roomB, position, width, height }],
  objects: [{ id, productVariantId, modelId, position, rotation, scale, roomId, visible, locked }],
  measurements: [{ id, points, unit }],
  windows: [{ id, wallId, position, width, height }],
  northBearing: number
}
```

---

## 3. tRPC API (70+ procedures across 14 routers)

**File: `packages/api/src/routers/`**

| Router | Procedures | Auth |
|--------|-----------|------|
| `auth` | getSession, getProfile, updateProfile, deleteAccount | mixed |
| `project` | list, getById, create, update, delete, duplicate, geocode, fetchFloorplan, updateDoorways, updateBudget | protected |
| `scene` | load, save, autosave, versionHistory, rollback | protected |
| `product` | list, getById, getBySlug, create, update, delete, listCategories, byCategory, findSimilar, findCheaperAlternatives | mixed (CRUD = admin) |
| `model` | getUploadUrl, confirmUpload, getStatus, getByVariant, listPending, updateMetadata, uploadScan | mixed |
| `asset` | enqueueJob, getJobStatus, listJobs, cancelJob, retryJob, getQAResults, getQASummary | admin |
| `cart` | get, add, updateQuantity, remove, clear, addFromScene, checkout, getItemCount, getDeliveryEstimates, runFitCheck | protected |
| `vendor` | mapSku, removeSku, listByVariant, listByVendor, syncPrices, listVendors | mixed |
| `search` | products (faceted), suggest (autocomplete), syncAll, syncDirty | mixed |
| `share` | createShareLink, revokeShareLink, getShareStats, trackEvent, getSharedRoom | mixed |
| `collab` | createSession, joinSession, endSession, listParticipants, updateRole | protected |
| `materials` | listWallPaints, listFloorMaterials, getTextureSetUrl | public |
| `lighting` | getSunPosition (given lat/lng/date/time) | public |
| `assistant` | chat (streaming), getHistory, clearHistory | protected |

**Key patterns:**
- 14 routers total (70+ procedures)
- `publicProcedure` / `protectedProcedure` / `adminProcedure` middleware chain
- Zod input validation on all procedures
- Cursor-based pagination throughout
- Stripe webhook handler at `/api/webhooks/stripe` (outside tRPC)
- Google APIs: `GOOGLE_MAPS_API_KEY` (Places, Geocoding, Street View Static, 3D Tiles)

---

## 4. Core Features Implementation

### 4a. Project Creation & Floorplan Import
- **User flow:**
  1. User enters an address (autocomplete via Google Places API)
  2. Geocode address → store lat/lng coordinates on the Project record
  3. Attempt to auto-fetch a floorplan for that address (search real estate listing APIs / public property records where available)
  4. If floorplan found → present to user for confirmation, then import
  5. If not found → prompt user to upload their own SVG/PNG floorplan
- **Floorplan processing:**
  - **Phase 1 (MVP):** SVG/PNG upload → server-side SVG parsing to detect walls → extrude into 3D room shell using Three.js BufferGeometry
  - **Phase 2 (post-beta):** Image processing with edge detection for photo-based floorplans
- **Key files:** `packages/editor-3d/src/floorplan/FloorplanImporter.tsx`, `packages/editor-3d/src/floorplan/wallExtruder.ts`, `apps/web/src/components/project/AddressInput.tsx`
- Three.js Shape → ExtrudeGeometry for walls, floor as PlaneGeometry

### 4a-2. Window Backdrop — Google 3D Street View
- **Concept:** Windows detected in the floorplan (or manually placed by the user) render a live backdrop of the actual outside view from the apartment's coordinates, using Google Street View / 3D tiles
- **Implementation:**
  - Store lat/lng + floor level + compass bearing on the Project record
  - For each window in the scene, compute the real-world compass direction the window faces based on its wall orientation + the building's north alignment (user sets north arrow or auto-detect from address)
  - Fetch a Google Street View panorama (Static Street View API or embedded Street View) for the project's coordinates, oriented to match each window's facing direction
  - Render the panorama as a texture on a plane behind each window opening in the 3D scene, using `THREE.TextureLoader` with the Street View tile URL
  - **Fallback:** If Street View imagery is unavailable at those coordinates, use Google Maps Aerial 3D Tiles (Photorealistic 3D Tiles API via `@google/3d-tiles-renderer`) rendered into an offscreen R3F scene and projected onto window planes
  - **Parallax (stretch goal):** As the user orbits the camera inside the room, slightly shift the panorama UV offset to simulate depth parallax through the window
- **APIs required:**
  - Google Places API (address autocomplete + geocoding)
  - Google Street View Static API (panorama images per heading/pitch)
  - Google Photorealistic 3D Tiles API (fallback / premium mode)
- **Key files:**
  - `apps/web/src/components/project/AddressInput.tsx` — address entry + Places autocomplete
  - `packages/editor-3d/src/objects/WindowBackdrop.tsx` — renders Street View texture behind window geometry
  - `packages/editor-3d/src/utils/compassBearing.ts` — computes real-world direction per window
  - `packages/api/src/lib/google.ts` — Google API client (geocode, Street View URLs)
- **Privacy/cost notes:**
  - Google Street View Static API: $7 per 1000 requests (cache aggressively per project)
  - Cache fetched panoramas to S3 so repeated editor loads don't re-fetch
  - Include toggle to disable window backdrops for offline/demo mode

### 4b. 3D Editor
- **State:** Zustand store for scene graph (objects, selection, transform mode, camera)
- **Canvas:** R3F Canvas with OrbitControls, TransformControls (translate/rotate/scale)
- **Object picking:** Raycasting via `useThree` + pointer events
- **Wall snapping:** Nearest-wall detection with configurable snap distance
- **LOD:** `@react-three/drei` Detailed component for distance-based LOD switching
- **Collision bounds:** AABB overlap detection from BoundingBox metadata
- **Key files:**
  - `packages/editor-3d/src/Editor.tsx` - main editor component
  - `packages/editor-3d/src/store/editorStore.ts` - Zustand store
  - `packages/editor-3d/src/scene/SceneRenderer.tsx` - R3F scene
  - `packages/editor-3d/src/controls/TransformGizmo.tsx`
  - `packages/editor-3d/src/controls/WallSnap.ts`
  - `packages/editor-3d/src/objects/FurnitureModel.tsx` - GLB loader with Draco+KTX2

### 4c. Catalog & Search
- Typesense collection "products" with faceted search on category, vendors, dimensions, price
- `packages/api/src/lib/typesense.ts` - client, collection schema, sync helpers
- Search UI: `apps/web/src/components/catalog/SearchPanel.tsx` with instant search, dimension filters, facet sidebar
- Dirty-flag sync: product mutations set `searchSyncedAt=null`, cron calls `syncDirty` every 30s

### 4d. AR Preview
- `<model-viewer>` web component for inline 3D preview and AR
- WebXR for Android Chrome, auto-generated USDZ for iOS Quick Look
- Pipeline pre-generates USDZ files; model-viewer falls back to on-the-fly generation
- **Key file:** `apps/web/src/components/ar/ARPreview.tsx`

### 4e. Asset Pipeline (Headless Blender)
- **Flow:** Upload → S3 staging → BullMQ job → Docker Blender container → S3 production
- **Pipeline steps:** normalize pivot → compute bbox → Draco compress → generate LODs (3 levels) → export USDZ → render thumbnail → run QA checks → write metadata to Postgres
- **QA checks:** scale vs metadata (within 5%), texture size ≤ 2048px, pivot at floor (Y=0), collision mesh present, manifold geometry
- **Containerization:** `Dockerfile.worker` based on `nytimes/blender:latest` or similar, Python scripts in `scripts/blender/`
- **Key files:**
  - `apps/worker/src/processors/assetPipeline.ts` - job orchestration
  - `apps/worker/src/processors/blenderRunner.ts` - Docker exec wrapper
  - `scripts/blender/*.py` - individual Blender Python scripts

### 4f. Commerce Layer
- Abstract `VendorAdapter` interface in `packages/types/src/vendor.ts`
- `AmazonAdapter` - PA-API 5.0 (note: deprecating April 2026, plan Creators API migration)
- `IkeaAdapter` - public feed/catalog approach (no official API exists; legal disclaimers required)
- Affiliate link generation per vendor
- **Key files:** `packages/api/src/lib/vendors/adapter.ts`, `packages/api/src/lib/vendors/amazon.ts`, `packages/api/src/lib/vendors/ikea.ts`

### 4g. Autosave & Version History
- Client-side: IndexedDB snapshots via `idb-keyval` every 10 seconds
- Server-side: tRPC `scene.autosave` debounced to every 30 seconds
- Version history UI with rollback (creates new version from target state, never deletes)
- **Key file:** `packages/editor-3d/src/hooks/useAutosave.ts`

### 4h. Export
- Export scene as glTF bundle + JSON manifest
- JSON manifest includes: object positions, product SKUs, dimensions, affiliate links
- **Key file:** `packages/editor-3d/src/export/sceneExporter.ts`

### 4i. Sun Path Lighting

Simulate accurate natural light based on the apartment's real-world location, time of day, and time of year. Since we already have lat/lng and window positions/orientations, this is almost free data-wise.

- **Solar position calculation:**
  - Use `suncalc` library (or port the algorithm) to compute sun azimuth + altitude for any given (lat, lng, date, time)
  - Returns azimuth (compass direction of sun) and altitude (angle above horizon) in radians
- **Directional light mapping:**
  - Create a `THREE.DirectionalLight` whose position is derived from the solar azimuth/altitude
  - Convert spherical coords (azimuth, altitude) → Cartesian (x, y, z) for the light source position
  - Light color temperature shifts with altitude: warm orange at sunrise/sunset (2500K), neutral white at noon (5500K) — use a color temperature → RGB lookup
  - Light intensity scales with altitude: dim at low angles, full at high noon
  - Shadow map enabled on the directional light (PCFSoftShadowMap for quality)
- **Time-of-day scrubber UI:**
  - Horizontal slider in the editor toolbar: drag to scrub through 24 hours
  - Displays current simulated time (e.g., "4:32 PM")
  - Date picker to change the season (summer vs winter dramatically changes light angles and day length)
  - "Live" mode toggle: syncs to the user's actual current time and updates every minute
  - Animated play button: slowly cycles through the day so user can watch shadows sweep across the room
- **Window light interaction:**
  - Light only enters through window openings — walls block it
  - Each window acts as a light portal: compute which windows face the sun at the current time
  - Windows facing away from the sun get ambient-only light (bounce light approximation)
  - Optional: light shafts / god rays through windows using volumetric fog shader (stretch goal)
- **Ambient light:**
  - `THREE.HemisphereLight` for sky/ground ambient: sky color from sun position (blue overhead, orange at horizon), ground color from floor material
  - Intensity scales inversely with directional light — overcast/night scenes get more ambient
- **Night mode:**
  - When sun is below horizon, switch to nighttime: dark ambient, any placed lamps become the primary light sources
  - Street lights from window backdrop provide faint orange glow through windows
- **Performance:**
  - Shadow map resolution: 2048x2048 default, 1024 on mobile
  - Only one directional light (the sun) casts shadows — lamp objects use point lights without shadows for performance
  - Debounce the scrubber to update lighting at most 30fps during drag
- **Key files:**
  - `packages/editor-3d/src/lighting/SunLight.tsx` — directional light positioned by solar calculation
  - `packages/editor-3d/src/lighting/sunCalc.ts` — sun position math (azimuth, altitude, color temp)
  - `packages/editor-3d/src/lighting/AmbientSky.tsx` — hemisphere light that shifts with time
  - `packages/editor-3d/src/ui/TimeOfDayScrubber.tsx` — slider + date picker + play button
  - `packages/editor-3d/src/lighting/WindowLightPortal.tsx` — computes which windows receive direct sunlight
- **Data needed:** lat, lng (already on Project), window positions + wall normals (already in scene graph), current date/time (client-side or user-selected)

### 4j. Measurement Tool

An in-editor tape measure that lets users click two points and see the exact distance. Critical for answering "will this fit?"

- **Interaction mode:**
  - Toolbar button activates measurement mode (cursor changes to crosshair)
  - Click point A on any surface (floor, wall, furniture) → a pin drops with a snap indicator
  - Click point B → a dashed line renders between A and B with the distance label at the midpoint
  - Distance displayed in both metric (cm/m) and imperial (in/ft) — user preference toggle
  - Multiple measurements can coexist on screen; each is a numbered marker pair
  - Click an existing measurement to delete it, or "Clear all measurements" button
- **Snapping:**
  - Snaps to surface intersections (raycasting against all scene meshes)
  - Snaps to object bounding box corners (nearest corner within 10cm threshold)
  - Snaps to wall corners, floor edges, window edges
  - Visual snap indicator: small circle + "snap" label when snapped to a feature
- **Rendering:**
  - Dashed line using `THREE.LineDashedMaterial` between the two points
  - Distance label as an HTML overlay (via `@react-three/drei` Html component) positioned at line midpoint
  - Label always faces camera (billboard behavior)
  - Pin markers at each endpoint: small sphere with vertical post
  - Different colors for each measurement (auto-assigned from a palette)
- **Multi-segment measurement:**
  - Hold Shift to chain measurements: A→B→C→D, showing individual segment lengths plus total path length
  - Useful for measuring around corners (e.g., L-shaped wall run)
- **Vertical measurements:**
  - Can measure floor to ceiling, floor to window sill, etc.
  - Label includes height annotation when the measurement is primarily vertical
- **Persistence:**
  - Measurements are stored in the scene state JSON so they survive save/load
  - Each measurement: `{ id, points: [{x,y,z}], unit: "metric"|"imperial" }`
  - Togglable visibility: "Show/hide measurements" in the view menu
- **Key files:**
  - `packages/editor-3d/src/tools/MeasureTool.tsx` — interaction logic, raycasting, snapping
  - `packages/editor-3d/src/tools/MeasurementLine.tsx` — renders the dashed line + label + pins
  - `packages/editor-3d/src/store/editorStore.ts` — measurements array in Zustand store
  - `packages/editor-3d/src/ui/MeasureToolbar.tsx` — unit toggle, clear all, mode activation

### 4k. Wall & Floor Material Swapper

Let users change wall paint colors and floor materials in real time to see how furniture looks against different backdrops.

- **Material library:**
  - Predefined set of wall paints: ~50 colors organized by palette (neutrals, warm, cool, bold) with real paint brand names where possible
  - Predefined floor materials: hardwood (oak, walnut, maple), tile (ceramic, marble, slate), carpet (various colors), concrete, laminate
  - Each floor material is a PBR texture set: albedo, normal, roughness, AO (stored as KTX2 in S3)
  - Texture sets are 1024x1024 tiling textures, downloaded on demand
- **Wall painting:**
  - Click a wall surface in the editor → color picker appears with presets + custom hex input
  - Apply color to individual walls (not all at once) so user can do accent walls
  - Walls are identified by their wall segment ID in the scene graph
  - Material: `THREE.MeshStandardMaterial` with the chosen color, slight roughness (0.7) for realistic paint look
  - Optional: satin/matte/gloss finish selector (changes roughness: matte=0.9, satin=0.7, gloss=0.3)
- **Floor material:**
  - Click the floor plane → material picker opens showing thumbnail previews of each option
  - Selecting a material loads the PBR texture set and applies to the floor `MeshStandardMaterial`
  - Texture tiling scale adjusts automatically based on room dimensions (e.g., hardwood planks should appear at realistic scale)
  - `THREE.RepeatWrapping` on all texture maps, repeat count = floor dimensions / texture real-world size
- **Per-room materials (multi-room):**
  - Each room stores its own wall colors and floor material independently
  - Kitchen might have tile floor while living room has hardwood
- **Scene state:**
  - Store in scene JSON: `wallMaterials: { [wallId]: { color, finish } }`, `floorMaterial: { type, textureSetId, tileScale }`
  - Survives save/load/autosave
- **Key files:**
  - `packages/editor-3d/src/materials/WallPainter.tsx` — wall click handler + color picker UI
  - `packages/editor-3d/src/materials/FloorPicker.tsx` — floor material selection UI with thumbnails
  - `packages/editor-3d/src/materials/pbrLoader.ts` — loads KTX2 PBR texture sets from S3
  - `packages/editor-3d/src/materials/presets.ts` — paint color presets, floor material catalog
  - `packages/types/src/materials.ts` — types for WallMaterial, FloorMaterial, TextureSet

### 4l. LiDAR Room Scan Import (iPhone Pro)

Skip the floorplan entirely — users with iPhone Pro (or iPad Pro) can scan their room with LiDAR and upload the resulting 3D mesh.

- **Supported scan apps:**
  - Polycam, 3d Scanner App, Scaniverse, RoomPlan (Apple's native API) — all export to common formats
  - We accept: USDZ, OBJ, PLY, FBX, glTF uploads from these apps
  - Recommended flow: scan with Polycam/RoomPlan → export as USDZ → upload to BlackDog
- **Import pipeline:**
  - Upload scan file via the same model upload flow (presigned S3 URL)
  - BullMQ job processes the scan:
    1. Convert to GLB via headless Blender if not already glTF
    2. Auto-detect floor plane (lowest large horizontal surface)
    3. Auto-detect walls (large vertical surfaces)
    4. Extract room boundary polygon from the floor plane vertices
    5. Detect window and door openings: holes/gaps in wall meshes above a height threshold (windows > 70cm from floor, doors reach floor level)
    6. Generate a simplified room shell (walls as extruded planes, floor as polygon) from the detected geometry — discard the raw scan mesh (too heavy for the editor)
    7. Compute room dimensions and store on Project
  - If auto-detection fails or is ambiguous, present the raw scan in the editor and let the user manually trace walls
- **RoomPlan integration (iOS 16+):**
  - Apple's RoomPlan API directly outputs a structured room model (walls, doors, windows, furniture) as USDZ
  - If the upload is a RoomPlan USDZ, parse the structured data directly — no need for wall detection heuristics
  - Extract: wall positions/dimensions, window positions/sizes, door positions/widths, room boundary
  - This is the gold path — most accurate and requires zero user intervention
- **Scan quality requirements:**
  - Minimum: room boundary detected, at least 3 walls identified
  - Warning if scan has gaps > 1m (incomplete scan)
  - Warning if scan mesh is > 50MB (suggest re-scanning at lower quality)
- **Key files:**
  - `apps/web/src/components/project/ScanUploader.tsx` — upload UI with format guidance
  - `apps/worker/src/processors/scanProcessor.ts` — LiDAR scan processing job
  - `scripts/blender/process_scan.py` — Blender script for scan → room shell extraction
  - `packages/editor-3d/src/floorplan/roomPlanParser.ts` — parses structured RoomPlan USDZ data
  - `packages/types/src/scan.ts` — types for ScanResult, DetectedWall, DetectedOpening

### 4m. Shareable Room Links

Public URLs that let anyone view a room design in 3D, orbit around, click items to see prices, and one-click add everything to cart. This is the viral growth loop.

- **Share flow:**
  1. User clicks "Share" in the editor → generates a unique short URL (e.g., `blackdog.app/r/abc123`)
  2. URL links to a read-only 3D viewer (no editing controls, just orbit + click)
  3. Viewer loads the scene with all furniture models, materials, lighting, window backdrops
  4. Each furniture item is clickable → popup shows: product name, price, vendor, dimensions, "View on [vendor]" affiliate link, "Add to cart" button
  5. "Buy this entire room" CTA button → adds all items to viewer's cart → checkout flow
  6. Viewer can open AR preview of individual items from the shared view
- **Access control:**
  - `Project.isPublic` flag controls shareability
  - Shared link includes a `shareToken` (random 12-char string stored on Project) for unlisted sharing
  - URL: `/r/[shareToken]` — no auth required to view, auth required to add to cart/buy
  - Owner can revoke share by regenerating the token
- **Read-only viewer:**
  - Stripped-down R3F canvas: OrbitControls only (no transform gizmo, no toolbar)
  - Click/tap an item → info card slides in from the right with product details
  - Running price total shown at bottom: "This room: $4,237"
  - "Copy link" and native share buttons (Web Share API on mobile)
  - Social meta tags (Open Graph): room thumbnail, title, total price — looks good when shared on social media
- **SEO / social sharing:**
  - Server-side render the OG image: snapshot the 3D scene to a static image during share creation (BullMQ job renders a Blender snapshot or uses headless Three.js with `toDataURL`)
  - OG tags: `og:title="Living Room by @username — $4,237 on BlackDog"`, `og:image=<snapshot URL>`
  - Twitter card support
- **Analytics:**
  - Track per shared link: views, unique visitors, items clicked, carts created, checkouts completed
  - Show these stats to the room owner on their project dashboard
  - Store in: `ShareEvent` table (shareToken, eventType, visitorId, timestamp)
- **Database additions:**
  - `Project` gets: `shareToken` (String?, unique), `shareCreatedAt` (DateTime?)
  - New table: `ShareEvent` (id, projectId, eventType: "view"|"item_click"|"add_to_cart"|"checkout", visitorFingerprint, productVariantId?, createdAt)
- **Key files:**
  - `apps/web/src/pages/r/[token].tsx` — shared room viewer page (SSR for OG tags)
  - `apps/web/src/components/viewer/RoomViewer.tsx` — read-only 3D viewer with click-to-buy
  - `apps/web/src/components/viewer/ItemInfoCard.tsx` — product details popup
  - `apps/web/src/components/share/ShareDialog.tsx` — share button + link generation + stats
  - `packages/api/src/routers/share.ts` — createShareLink, revokeShareLink, getShareStats, trackEvent
  - `apps/worker/src/processors/ogImageRenderer.ts` — generates OG snapshot image

### 4n. Budget Mode

Running cost tracker for all placed furniture with budget limits and visual feedback.

- **Budget setup:**
  - Optional budget field when creating a project: "What's your budget for this room?" (can be set/changed anytime)
  - Budget stored on Project record: `budget` (Decimal, nullable)
  - Currency follows user preference (stored on User, default USD)
- **Running total:**
  - Persistent bottom bar in the editor shows: `Total: $2,847 / $4,000 budget` with a progress bar
  - Total auto-updates as items are added/removed from the scene
  - Computed from scene graph: sum of `price` for each placed ProductVariant
  - If no budget set, just shows: `Total: $2,847` without the progress bar
- **Visual feedback on items:**
  - When budget is set and remaining budget is visible:
    - Items within budget: normal rendering
    - Placing a new item that would exceed budget: item renders with a red-tinted overlay + warning tooltip "Over budget by $237"
    - User can still place it (budget is advisory, not a hard block)
  - Budget progress bar color: green (0-70%), yellow (70-90%), red (90%+), pulsing red (over budget)
- **Cost breakdown panel:**
  - Expandable panel showing itemized list of all placed furniture with individual prices
  - Sorted by price descending (most expensive first)
  - Each row: thumbnail, product name, variant, price, vendor
  - "Remove" button on each row (removes from scene)
  - Subtotals by category: "Seating: $1,200 | Tables: $800 | Lighting: $347 | Storage: $500"
- **Budget suggestions:**
  - When over budget, show "Save $X by switching to [cheaper alternative]" suggestions
  - Query: for each placed item, find same-category products with lower price that fit the same bounding box (within 10% tolerance)
  - Ranked by savings amount
- **Scene state:**
  - Budget is on the Project record, not in scene state (survives across versions)
  - Running total is computed live, not stored
- **Key files:**
  - `packages/editor-3d/src/ui/BudgetBar.tsx` — bottom bar with total, progress, breakdown toggle
  - `packages/editor-3d/src/ui/CostBreakdown.tsx` — expandable itemized cost panel
  - `packages/editor-3d/src/ui/BudgetWarning.tsx` — red overlay on over-budget item placement
  - `packages/editor-3d/src/hooks/useBudget.ts` — computes running total from scene graph + product prices
  - `packages/api/src/routers/product.ts` — `findCheaperAlternatives` procedure for budget suggestions

### 4o. Similar Items Suggestions

When a placed item goes out of stock or is too expensive, automatically suggest visually and dimensionally similar alternatives.

- **Triggers:**
  - Item's `inStock` field flips to false (detected on scene load or periodic background check)
  - User clicks "Find alternatives" on any placed item
  - Budget mode suggests cheaper swaps (reuses this system)
- **Similarity matching algorithm:**
  - **Dimension match:** Find products in the same category where width, height, depth are within ±15% of the original
  - **Price range:** Default to ±30% of original price (adjustable)
  - **Category match:** Must be same category (e.g., "sofa" → "sofa", not "sofa" → "table")
  - **Tag overlap:** Score by number of shared tags (e.g., "modern", "velvet", "3-seater")
  - **Visual similarity (stretch goal):** Compute CLIP embedding of product thumbnails at ingestion time, store as vector in Postgres (pgvector extension), query by cosine similarity
- **Typesense query construction:**
  - Filter: `category:=[original_category] && dim_width:>=[min] && dim_width:<=[max] && ...` for all three dimensions
  - Sort by tag overlap score (computed client-side from results) or by price proximity
  - Exclude the original product from results
- **UI:**
  - Out-of-stock items in the scene get a yellow warning badge (⚠) floating above them
  - Clicking the badge opens a "Suggestions" panel showing 5-10 alternatives as cards
  - Each card: thumbnail, name, price, dimension comparison ("2cm wider, 5cm shorter"), vendor, "Swap" button
  - "Swap" replaces the item in the scene at the same position/rotation, adjusting scale if dimensions differ
  - If the new item's bounding box doesn't fit (collides with walls/other items), highlight the conflict
- **Background stock checking:**
  - BullMQ recurring job: every 6 hours, check `inStock` status for all products with active vendor mappings
  - Calls vendor APIs (Amazon PA-API, IKEA feed) to refresh availability
  - Updates `ProductVariant.inStock` and `VendorMapping.vendorPrice`
  - If a placed item in any active project goes out of stock, optionally notify the user (email or in-app notification)
- **Database additions:**
  - `Product` gets: `clipEmbedding` (Float[]?, for visual similarity — pgvector)
  - Typesense collection already supports dimension + category filtering
- **Key files:**
  - `packages/editor-3d/src/ui/OutOfStockBadge.tsx` — warning badge on unavailable items
  - `packages/editor-3d/src/ui/SuggestionsPanel.tsx` — alternative items with swap action
  - `packages/api/src/routers/product.ts` — `findSimilar` procedure (dimensions + category + tags)
  - `apps/worker/src/processors/stockChecker.ts` — recurring job to refresh availability
  - `packages/api/src/lib/similarity.ts` — dimension matching + tag overlap scoring

### 4p. Multi-Room Projects

Support full apartments with multiple connected rooms, not just single rooms.

- **Floorplan → multi-room detection:**
  - When importing a floorplan (SVG or LiDAR scan), detect individual rooms by finding enclosed regions
  - SVG: rooms are closed path regions bounded by walls; flood-fill algorithm on the wall graph identifies distinct rooms
  - LiDAR/RoomPlan: rooms come pre-segmented in the structured data
  - Each detected room gets a label: auto-classify by size/shape heuristics (largest = "Living Room", room with plumbing symbols = "Kitchen/Bathroom") or let user name them
- **Room data model:**
  - New `Room` entity in scene state (not a DB table — lives inside the Scene JSON):
    ```
    rooms: [{
      id, name, roomType,
      boundaryPolygon: [{x, z}],  // floor outline in world coords
      wallSegments: [wallId],
      floorMaterial: { ... },
      wallMaterials: { [wallId]: { ... } },
      ceilingHeight: number
    }]
    ```
  - Objects belong to a room based on their floor position (point-in-polygon test)
  - Doorways connect rooms: `doorways: [{ id, roomA, roomB, position, width, height }]`
- **Editor navigation:**
  - Room list sidebar showing all rooms with names and item counts
  - Click a room name → camera flies to that room (smooth transition using `@react-three/drei` CameraControls)
  - "All rooms" view: zoomed-out overhead showing the full apartment
  - Active room is highlighted; inactive rooms are slightly dimmed
  - Items can be placed in any room — no need to "enter" a room first
- **Cross-room features:**
  - Budget total spans the entire apartment (all rooms)
  - Cart includes items from all rooms, grouped by room in the checkout list
  - Shared room link shows the full apartment; viewer can click room names to fly between rooms
  - Export includes all rooms in a single glTF with room hierarchy
- **Doorway rendering:**
  - Doorways are openings in walls (no geometry where the door is)
  - Optional: door model placement (open/closed state) as a special furniture category
  - Doorways store their width and height (extracted from floorplan or user-specified) — used by the fit check system
- **Hallways and transitions:**
  - Hallways are rooms too (roomType: "hallway") — just narrow ones
  - Camera transition between rooms follows the doorway connection path
- **Key files:**
  - `packages/editor-3d/src/floorplan/roomDetector.ts` — flood-fill room detection from wall graph
  - `packages/editor-3d/src/scene/RoomRenderer.tsx` — renders individual room (floor, walls, ceiling)
  - `packages/editor-3d/src/scene/ApartmentRenderer.tsx` — renders all rooms + doorways
  - `packages/editor-3d/src/ui/RoomList.tsx` — sidebar room navigation
  - `packages/editor-3d/src/utils/pointInPolygon.ts` — determines which room an object is in
  - `packages/types/src/room.ts` — Room, Doorway, RoomType types

### 4q. Delivery Date Aggregation

Show estimated delivery dates for every item in the cart/scene, highlight the bottleneck item that arrives last.

- **Data flow:**
  - Each VendorMapping stores delivery estimate data fetched from vendor APIs
  - Amazon PA-API provides estimated delivery dates for Prime-eligible items
  - IKEA: estimated based on zip code + stock availability (from feed data or hardcoded regional estimates)
  - Other vendors: configurable default estimate (e.g., "7-14 business days")
- **Delivery estimate model:**
  - On `VendorMapping`: `deliveryMinDays` (Int?), `deliveryMaxDays` (Int?), `deliveryNote` (String?) — e.g., "Prime 2-day", "Ships from Sweden, 3-5 weeks"
  - Computed per-item: `estimatedArrival = today + deliveryMaxDays` (conservative estimate)
  - Refreshed when vendor prices are synced (stockChecker job)
- **UI in editor (cost breakdown panel):**
  - Each item row shows: delivery estimate badge — "Arrives ~Apr 5" or "2-3 weeks"
  - Items sorted by latest arrival date at the top when in "delivery" sort mode
  - Summary at top of panel: "Everything arrives by Apr 12" or "Last item arrives Apr 12 — Dining Table (IKEA, ships from warehouse)"
  - If any item has no delivery estimate: "Delivery unknown — check vendor site"
- **UI in cart/checkout:**
  - Timeline visualization: horizontal bar showing today → each item's estimated arrival as dots on the timeline
  - Bottleneck item highlighted in amber: "This item delays your complete room by 2 weeks"
  - "Find faster alternative" link on the bottleneck item → triggers similar items search filtered by shorter delivery time
- **Project-level delivery summary:**
  - On the project list page, show: "Estimated complete delivery: Apr 12, 2026"
  - On the shared room link, show: "Order today, room complete by ~Apr 12"
- **Key files:**
  - `packages/api/src/lib/vendors/delivery.ts` — delivery estimate fetching/computation per vendor
  - `packages/editor-3d/src/ui/DeliveryTimeline.tsx` — visual timeline in cost breakdown
  - `apps/web/src/components/cart/DeliveryOverview.tsx` — cart page delivery summary
  - `packages/types/src/delivery.ts` — DeliveryEstimate type

### 4r. Fit Check — Doorway Clearance Warnings

Before checkout, warn if any item's box dimensions won't physically fit through the apartment's actual doorways as detected from the floorplan.

- **How doorway dimensions are known:**
  - Doorways are detected during floorplan import (SVG: gaps in wall segments; LiDAR/RoomPlan: explicitly labeled openings)
  - Each doorway stores: `width` (meters), `height` (meters), `position`, `connectedRooms`
  - Building entry door / apartment front door: user is prompted to specify this doorway's dimensions during project setup ("How wide is your front door?") — or auto-detected from RoomPlan scan
  - Elevator dimensions: optional field on Project (`elevatorWidth`, `elevatorDepth`, `elevatorHeight`) — user prompted if building has elevator
- **Fit check algorithm:**
  - For each item in the cart/scene, get its box dimensions from `BoundingBox` (the shipping box, not the product dimensions — shipping box is wider)
  - If shipping box dimensions aren't available, fall back to product dimensions + 10% padding
  - An item fits through a doorway if: at least one orientation of the box (any rotation of the 3 dimensions) has two dimensions ≤ doorway width and height
  - Formally: for box (W, H, D), check all 3 axis-aligned rotations: (W,H), (W,D), (H,D) — if any pair fits within (doorWidth, doorHeight), it passes
  - **Path check:** the item must fit through ALL doorways on the path from the building entry to the room it's placed in
    - Compute the doorway path: entry door → hallway doorways → room doorway (using the room connectivity graph from multi-room data)
    - The narrowest doorway on the path is the bottleneck
  - **Stairwell check (optional):** if the user specifies no elevator and floor > 1, warn about stairwell turns (configurable stairwell width, default 90cm)
- **UI:**
  - Fit check runs automatically when items are added to scene and on-demand before checkout
  - Items that don't fit get a red warning badge in the editor: "Won't fit through bedroom doorway (72cm wide, item needs 85cm)"
  - In the cost breakdown panel: red row with explanation of which doorway is too narrow
  - In the checkout flow: blocking warning (can be dismissed): "2 items may not fit through your doorways" with details
  - Per-item detail: shows the item dimensions, the bottleneck doorway dimensions, and which orientations were tried
  - "This might still work" soft dismissal for items that are close (within 5cm) — some items can be tilted, disassembled, etc.
- **Doorway management UI:**
  - In the editor, doorways are visible as highlighted openings in walls
  - Click a doorway → edit its width/height (in case auto-detection was wrong)
  - "Add doorway" tool to manually create openings in walls
  - Front door and elevator dimensions editable in Project settings
- **Key files:**
  - `packages/editor-3d/src/fitcheck/fitCheck.ts` — core algorithm: can item fit through doorway in any orientation
  - `packages/editor-3d/src/fitcheck/pathFinder.ts` — finds doorway path from entry to target room
  - `packages/editor-3d/src/fitcheck/FitCheckBadge.tsx` — red warning badge on items that don't fit
  - `packages/editor-3d/src/ui/FitCheckPanel.tsx` — detailed fit check results panel
  - `apps/web/src/components/checkout/FitCheckWarning.tsx` — checkout-time blocking warning
  - `packages/editor-3d/src/ui/DoorwayEditor.tsx` — click-to-edit doorway dimensions
  - `packages/types/src/fitcheck.ts` — FitCheckResult, DoorwayPath types

### 4s. Real-Time Collaborative Editing (Figma-style)

Multiple people can edit the same room simultaneously via a live share URL. Cursors, selections, and changes sync in real time — just like Figma.

- **Architecture: CRDT + WebSocket**
  - Use **Yjs** (CRDT library) as the conflict-free data layer — same tech Figma-style apps use
  - Yjs `Y.Doc` represents the shared scene state: objects, transforms, materials, measurements, rooms
  - Transport: **WebSocket** via `y-websocket` provider (or Hocuspocus server for production)
  - Persistence: Yjs doc state is periodically snapshotted to the Scene record in Postgres (replaces the plain JSON blob)
  - Offline support: Yjs handles offline edits and merges them when reconnected
- **Connection flow:**
  1. Project owner clicks "Invite collaborators" → gets a live session URL: `blackdog.app/edit/[projectId]?session=[sessionToken]`
  2. Anyone with the URL joins the session — no account required for viewing, account required for editing
  3. On connect, client syncs the full Yjs doc state from the WebSocket server
  4. All subsequent edits are broadcast as Yjs updates (tiny binary diffs, not full state)
- **What syncs in real time:**
  - Object placement, removal, transforms (position/rotation/scale)
  - Wall paint color changes, floor material changes
  - Measurement additions/removals
  - Time-of-day scrubber position (so everyone sees the same lighting)
  - Camera position does NOT sync (each user has independent camera)
- **Presence / awareness:**
  - Each connected user has a colored cursor rendered in the 3D scene (small sphere + name label floating above it, using `@react-three/drei` Html)
  - Cursor position = the point where the user's mouse ray intersects the scene (raycasted every 100ms, broadcast via Yjs awareness protocol)
  - User avatar + name in a "who's here" pill in the top-right corner (like Figma)
  - When a user selects an object, that object gets a colored outline matching the user's color — other users see it and know it's being edited
  - Selection lock: if user A is actively dragging an object, user B sees it locked (outline + lock icon) and cannot transform it until A releases. Implemented via Yjs awareness "editing" flag per object.
- **Conflict resolution:**
  - Yjs CRDTs handle concurrent edits automatically — last-writer-wins for simple properties (position, color)
  - For structural changes (add/remove objects), Yjs Array/Map types handle concurrent inserts/deletes without conflicts
  - Edge case: two users drag the same object simultaneously → selection lock prevents this (first to grab wins, second sees lock)
  - Edge case: user A deletes an object while user B is dragging it → B's transform is silently discarded, object disappears for both
- **WebSocket server (Hocuspocus):**
  - Standalone Node.js service in `apps/collab/` using Hocuspocus (Yjs WebSocket server framework)
  - Handles: connection auth (verify session token), document loading (from Postgres), document persistence (periodic save back to Postgres), awareness broadcasting
  - Horizontal scaling: multiple Hocuspocus instances with Redis pub/sub for cross-instance awareness sync
  - Max collaborators per session: 20 (configurable, limited by awareness broadcast bandwidth)
- **Yjs document structure:**
  ```
  Y.Doc {
    objects: Y.Map<objectId, Y.Map<{
      productVariantId, modelId,
      position: Y.Map<{x, y, z}>,
      rotation: Y.Map<{x, y, z}>,
      scale: Y.Map<{x, y, z}>,
      roomId, visible, locked
    }>>,
    rooms: Y.Map<roomId, Y.Map<{name, roomType, floorMaterial, wallMaterials, ceilingHeight}>>,
    doorways: Y.Array<Y.Map<{id, roomA, roomB, position, width, height}>>,
    measurements: Y.Array<Y.Map<{id, points, unit}>>,
    windows: Y.Array<Y.Map<{id, wallId, position, width, height}>>,
    metadata: Y.Map<{northBearing, timeOfDay, ...}>
  }
  ```
- **Undo/redo in collaborative mode:**
  - Yjs has built-in `Y.UndoManager` that tracks per-user undo stacks
  - User A's Ctrl+Z only undoes User A's changes, not User B's — same as Figma behavior
  - The local command-pattern undo system (4t) is replaced by `Y.UndoManager` when in collab mode
- **Permission levels:**
  - **Owner:** full edit + can invite/remove collaborators + can end session
  - **Editor:** full edit (place/move/delete items, change materials)
  - **Commenter (stretch goal):** can add annotations/comments pinned to 3D locations but cannot edit the scene
  - **Viewer:** read-only, can orbit camera, sees real-time changes, can click items to see prices
  - Permission level encoded in the session token (JWT with role claim)
- **Session lifecycle:**
  - Session starts when owner opens the project in editor (Hocuspocus loads the doc)
  - Session persists as long as at least one client is connected
  - When all clients disconnect, Hocuspocus persists final state to Postgres and releases memory after 60s grace period
  - Owner can explicitly "end collaboration session" which disconnects all users and reverts to single-player mode
- **Notifications:**
  - When someone joins/leaves, a small toast notification appears for all participants
  - Optional: in-session chat sidebar (simple text messages broadcast via Yjs awareness, stored ephemerally)
- **Performance:**
  - Yjs updates are binary-encoded and tiny (typically <100 bytes per edit)
  - Awareness updates (cursor positions) throttled to 10fps (100ms interval)
  - 3D model loading is still independent per client (each client loads GLBs from CDN)
  - WebSocket server bandwidth: ~1KB/s per active user during continuous editing
- **Database additions:**
  - `CollabSession` (id, projectId, createdBy, status: "active"|"ended", maxEditors, createdAt, endedAt)
  - `CollabParticipant` (id, sessionId, userId?, displayName, role: "owner"|"editor"|"viewer", joinedAt, leftAt)
- **Infrastructure:**
  - Hocuspocus server deployed as a separate service: `apps/collab/`
  - Needs sticky sessions or Redis pub/sub for multi-instance
  - WebSocket endpoint: `wss://collab.blackdog.app/[projectId]`
  - Health check: WebSocket ping/pong + HTTP `/health` endpoint
- **Key files:**
  - `apps/collab/src/index.ts` — Hocuspocus server entry point
  - `apps/collab/src/auth.ts` — session token verification
  - `apps/collab/src/persistence.ts` — load/save Yjs doc from/to Postgres
  - `packages/editor-3d/src/collab/CollabProvider.tsx` — Yjs provider context for R3F editor
  - `packages/editor-3d/src/collab/useCollabSync.ts` — syncs Zustand store ↔ Yjs doc
  - `packages/editor-3d/src/collab/CursorPresence.tsx` — renders other users' 3D cursors
  - `packages/editor-3d/src/collab/SelectionLock.tsx` — colored outlines + lock icons on objects being edited
  - `packages/editor-3d/src/collab/WhoIsHere.tsx` — user avatars pill in top-right
  - `packages/editor-3d/src/collab/CollabChat.tsx` — optional in-session chat sidebar
  - `packages/api/src/routers/collab.ts` — createSession, joinSession, endSession, listParticipants, updateRole
  - `packages/types/src/collab.ts` — CollabSession, CollabParticipant, CollabRole, AwarenessState types

### 4t. AI Room Planner Chat

A slide-out chat panel in the editor where users can talk to an AI assistant that understands their room, budget, style preferences, and physical constraints — and can search the catalog, recommend items, and drop them directly into the scene.

- **UI:**
  - Floating action button (sparkle/wand icon) in the bottom-right of the editor → opens a slide-out chat panel (~350px wide, docked to the right edge)
  - Chat is a standard message thread: user messages on the right, assistant messages on the left with rich cards
  - Input bar at the bottom with text field + send button + suggested prompts (pill chips above the input)
  - Panel can be resized, collapsed to the FAB, or popped out into a floating window
  - Chat persists across editor sessions (stored per-project)
  - Suggested prompt chips rotate based on context: "Furnish this room for $3,000", "Find a sofa that fits", "Suggest a color scheme", "Fill the living room mid-century modern"

- **What the AI knows (context injected into every request):**
  - Current room dimensions (from scene graph — boundary polygon, ceiling height)
  - All doorway dimensions on the path from entry to this room (for fit checking recommendations)
  - Currently placed items (names, positions, dimensions, prices)
  - Current budget and remaining budget (if set)
  - Floor material and wall colors currently applied
  - Empty floor area available (computed from room polygon minus placed item footprints)
  - Window positions and orientations
  - Room type labels (living room, bedroom, kitchen, etc.)
  - Product catalog access via function calling (search by category, dimensions, price, style tags)

- **AI capabilities (function calling / tool use):**
  - **Search catalog:** query products by natural language → translated to Typesense filters (category, dimensions, price range, tags, vendor)
  - **Place item:** add a specific product variant into the scene at a computed position — AI picks a sensible default location (against a wall for shelves, centered for tables, etc.) using room geometry + existing item positions
  - **Remove item:** remove a placed item by name reference ("remove the floor lamp")
  - **Swap item:** replace a placed item with an alternative (same position/rotation)
  - **Change materials:** set wall color or floor material ("make the walls sage green", "switch to oak hardwood")
  - **Set time of day:** adjust the lighting scrubber ("show me how it looks at sunset")
  - **Budget check:** report remaining budget, suggest where to save money
  - **Fit check:** check if a recommended item will fit through doorways before suggesting it
  - **Style a room:** given a style keyword (e.g., "mid-century modern", "Scandinavian", "industrial"), search for items matching that aesthetic and propose a full set with layout
  - **Fill room:** auto-furnish an empty room based on room type + budget + style — places essential items (bed in bedroom, sofa + coffee table in living room, etc.) with sensible spacing

- **Interaction patterns:**
  - **Conversational furniture shopping:** "I need a desk that's under 120cm wide and under $500" → AI searches, shows 3-5 results as cards in chat (thumbnail, name, price, dimensions) → user clicks "Place this" on a card → item appears in scene
  - **Budget-aware suggestions:** "Furnish my living room for $2,500" → AI proposes a curated set: sofa ($800), coffee table ($200), TV stand ($300), rug ($150), floor lamp ($100), bookshelf ($250) = $1,800 with $700 remaining → user approves all or cherry-picks → items placed with layout
  - **Constraint solving:** "I want a sectional sofa but my front door is only 70cm wide" → AI filters results to sectionals that ship in pieces smaller than 70cm, or modular sofas with segments that fit
  - **Style consultation:** "What color should I paint the accent wall?" → AI considers the floor material, placed furniture colors, and room lighting to suggest complementary colors → user picks one → wall painted
  - **Iterative refinement:** "That sofa is too big, find something similar but smaller" → AI remembers context, adjusts dimension filters, shows new results
  - **Room critique:** "What's missing from this room?" → AI analyzes placed items vs. typical room furnishing lists for the room type, suggests what's missing (e.g., "You have no lighting — consider a floor lamp or pendant light")

- **Response format — rich cards:**
  - Product recommendations render as interactive cards in the chat, not just text
  - Each card: product thumbnail, name, price, dimensions (W×H×D), vendor, fit check status (green check or red warning), "Place" button, "More like this" link
  - Multi-item proposals render as a grouped card with total price and "Place all" button
  - Material suggestions render as color/texture swatches inline in the chat
  - Actions taken (item placed, wall painted) render as confirmation cards with "Undo" button

- **Backend architecture:**
  - New tRPC router: `assistant` with procedures:
    - `chat` — streaming procedure: accepts message + context blob, returns streamed AI response with tool call results
    - `getHistory` — returns chat history for a project
    - `clearHistory` — resets conversation for a project
  - LLM provider: Claude API (Anthropic) with function calling / tool use
    - System prompt includes room context (dimensions, items, budget, materials)
    - Tools defined for: searchProducts, placeItem, removeItem, swapItem, setWallColor, setFloorMaterial, setTimeOfDay, checkFit, getAlternatives
    - Streaming responses via SSE for real-time token display
  - Tool execution: each AI tool call maps to an existing tRPC procedure or Zustand store action
    - `searchProducts` → calls `product.list` with constructed filters
    - `placeItem` → returns placement instruction to client, which dispatches to editor store (PlaceObjectCommand through undo system)
    - `setWallColor` → returns paint instruction, client dispatches PaintWallCommand
    - All scene mutations go through the existing undo/redo command system — user can Ctrl+Z any AI action
  - Context assembly: before each request, client gathers scene context (room dims, placed items, budget) and sends as structured JSON alongside the user message
  - Rate limiting: 60 messages per hour per user (configurable), token budget per conversation turn

- **Chat history persistence:**
  - Chat messages stored in a new DB table:
    - `AIChatMessage` (id, projectId, role: "user"|"assistant"|"system", content: String, toolCalls: Json?, toolResults: Json?, createdAt)
  - History loaded when chat panel opens, paginated (last 50 messages, load more on scroll)
  - Each project has its own conversation thread — context is project-scoped
  - Clear history button resets the conversation (new system prompt on next message)

- **Integration with existing features:**
  - **Budget mode:** AI always knows the budget and remaining balance; factors this into every recommendation; proactively warns "this would put you $200 over budget — want me to find a cheaper option?"
  - **Fit check:** before recommending an item, AI runs fit check against doorway path; items that won't fit are flagged in the response card with the specific doorway bottleneck
  - **Similar items:** when an item is out of stock, AI can proactively suggest alternatives in the chat ("The KALLAX shelf is out of stock — here are 3 similar options")
  - **Multi-room:** AI is room-aware; "furnish the bedroom" targets only that room; "move the lamp to the kitchen" transfers items between rooms
  - **Collab mode:** in collaborative sessions, AI chat is shared — all participants see the conversation and can interact with it; AI actions sync via Yjs like any other edit
  - **Materials:** AI can suggest and apply wall colors and floor materials based on style preferences and existing furniture
  - **Lighting:** AI can set the time-of-day scrubber to show how a recommendation looks in different lighting ("here's how that dark sofa looks in morning light")

- **Suggested prompts (contextual):**
  - Empty room: "Furnish this room", "What do I need for a [room type]?", "Design this room in [style]"
  - Has items, has budget: "Am I on budget?", "Where can I save money?", "What's missing?"
  - Item out of stock: "Find a replacement for [item name]"
  - After placing items: "Does everything fit?", "How does it look at sunset?", "Suggest an accent wall color"

- **Database additions:**
  - `AIChatMessage` (id, projectId, userId, role, content, toolCalls:Json?, toolResults:Json?, createdAt)
  - Index on `(projectId, createdAt)` for efficient history loading

- **Key files:**
  - `packages/editor-3d/src/ai/AIChatPanel.tsx` — slide-out chat UI with message thread, input bar, suggested prompts
  - `packages/editor-3d/src/ai/AIChatFAB.tsx` — floating action button to toggle panel
  - `packages/editor-3d/src/ai/MessageBubble.tsx` — renders text messages, product cards, material swatches, action confirmations
  - `packages/editor-3d/src/ai/ProductCard.tsx` — interactive product recommendation card with "Place" button
  - `packages/editor-3d/src/ai/ProposalCard.tsx` — multi-item grouped proposal with "Place all" and total price
  - `packages/editor-3d/src/ai/useAIChat.ts` — hook managing chat state, streaming, message history, tool call dispatch
  - `packages/editor-3d/src/ai/contextAssembler.ts` — gathers room dimensions, placed items, budget, materials into structured context JSON
  - `packages/api/src/routers/assistant.ts` — tRPC router: chat (streaming), getHistory, clearHistory
  - `packages/api/src/lib/ai/aiClient.ts` — Claude API client wrapper with tool definitions
  - `packages/api/src/lib/ai/tools.ts` — tool schemas and execution handlers (searchProducts, placeItem, setWallColor, checkFit, etc.)
  - `packages/api/src/lib/ai/systemPrompt.ts` — constructs system prompt from room context
  - `packages/types/src/ai.ts` — AIChatMessage, AITool, AIToolCall, AIToolResult, RoomContext types

### 4u. Undo/Redo Stack

Proper Ctrl+Z / Ctrl+Y with a command pattern in the Zustand store. Essential for any editor UX.

- **Command pattern architecture:**
  - Every scene mutation is wrapped in a `Command` object with `execute()` and `undo()` methods
  - Commands are pushed onto an undo stack; redo stack is cleared on new command
  - Stack is stored in Zustand (not in scene state — undo history is session-local, not persisted)
  - Max stack depth: 100 commands (configurable)
- **Command types:**
  - `PlaceObjectCommand` — execute: add object to scene; undo: remove it
  - `RemoveObjectCommand` — execute: remove object; undo: re-add it at original position
  - `TransformObjectCommand` — execute: set new position/rotation/scale; undo: restore previous values
  - `DuplicateObjectCommand` — execute: clone object at offset position; undo: remove clone
  - `PaintWallCommand` — execute: set wall color/finish; undo: restore previous color/finish
  - `SetFloorMaterialCommand` — execute: set floor material; undo: restore previous material
  - `AddMeasurementCommand` — execute: add measurement line; undo: remove it
  - `BatchCommand` — wraps multiple commands as one undoable unit (e.g., "buy the whole room" places many items at once)
- **Command grouping / debouncing:**
  - Transform operations (dragging an object) generate many intermediate positions
  - Group these into a single `TransformObjectCommand`: capture position at drag start, final position at drag end
  - Only push to undo stack on `pointerUp` / transform end, not during drag
  - Consecutive same-type edits on the same object within 500ms are merged (e.g., rapid color changes on the same wall)
- **Keyboard shortcuts:**
  - `Ctrl+Z` / `Cmd+Z` — undo
  - `Ctrl+Shift+Z` / `Cmd+Shift+Z` — redo
  - `Ctrl+Y` / `Cmd+Y` — redo (alternative)
  - Shortcuts registered via a global `useEffect` keydown listener, prevented from bubbling to browser
- **UI:**
  - Undo/redo buttons in the editor toolbar with tooltips showing what will be undone ("Undo: Move Sofa")
  - Buttons are grayed out when stack is empty
  - Optional: undo history dropdown showing the last 10 commands as a list — click any entry to undo back to that point
- **Interaction with autosave:**
  - Undo stack is independent of autosave — undoing doesn't trigger an autosave
  - Autosave captures the current state regardless of undo position
  - If user undoes past the last autosave point, that's fine — the undo stack handles it locally
- **Key files:**
  - `packages/editor-3d/src/commands/Command.ts` — base Command interface
  - `packages/editor-3d/src/commands/PlaceObjectCommand.ts`
  - `packages/editor-3d/src/commands/TransformObjectCommand.ts`
  - `packages/editor-3d/src/commands/PaintWallCommand.ts`
  - `packages/editor-3d/src/commands/SetFloorMaterialCommand.ts`
  - `packages/editor-3d/src/commands/BatchCommand.ts`
  - `packages/editor-3d/src/store/undoStore.ts` — undo/redo stacks, push/undo/redo actions
  - `packages/editor-3d/src/hooks/useUndoShortcuts.ts` — keyboard shortcut registration
  - `packages/editor-3d/src/ui/UndoRedoButtons.tsx` — toolbar buttons + history dropdown

---

## 5. Auth & Payments

- **NextAuth** with Google + GitHub + email providers
- **Stripe** Checkout Sessions for direct purchases
- Stripe webhook at `/api/webhooks/stripe` handles `checkout.session.completed` → updates Order status, clears cart
- No card data stored (Stripe handles PCI compliance)

---

## 6. Testing Strategy

### Unit Tests (Vitest)
- Prisma model operations with test database
- tRPC router procedures (mock context)
- Zustand store logic
- Floorplan parsing / wall extrusion math
- **Location:** co-located `*.test.ts` files

### E2E Tests (Playwright)
- `tests/playwright/editor.spec.ts`: create project → import floorplan → place item → save → export
- `tests/playwright/ar.spec.ts`: navigate to product → open AR preview → verify model-viewer loads
- `tests/playwright/checkout.spec.ts`: add items to cart → proceed to checkout → verify Stripe redirect
- `tests/playwright/search.spec.ts`: search by dimension → verify filtered results → place item

### Load Tests
- `tests/load/asset-serving.ts`: concurrent GLB downloads from CDN
- `tests/load/search.ts`: concurrent Typesense queries

### Monitoring
- Sentry integration in `apps/web` and `apps/api`
- Health endpoints: `GET /health` on API and worker services
- Prometheus metrics exported from worker (job duration, queue depth, QA pass rate)

---

## 7. Deployment

### Local Development
```bash
pnpm install
docker-compose up -d  # Postgres, Redis, Typesense, MinIO
pnpm db:migrate
pnpm db:seed
pnpm dev              # Starts web, api, worker concurrently via Turbo
```

### Production
- **Frontend:** Vercel (`vercel.json` config, auto-deploy on push)
- **API:** AWS ECS Fargate or GCP Cloud Run
- **Workers:** AWS ECS with autoscaling based on queue depth
- **Database:** AWS RDS Postgres or Neon
- **Redis:** AWS ElastiCache or Upstash
- **S3:** AWS S3 with CloudFront CDN
- **Typesense:** Typesense Cloud or self-hosted on EC2

### Infrastructure as Code
- `infra/terraform/` with modules for: VPC, RDS, ElastiCache, S3+CloudFront, ECS (API + worker), IAM roles
- GitHub Actions workflows: CI (lint+test+build), preview deploys on PR, production deploy on merge to main

---

## 8. Legal & Compliance

- `docs/LEGAL.md`: scraping policy - scraping allowed ONLY for ephemeral internal research, never for distribution
- `scripts/research-capture.ts` marked `RESEARCH_ONLY` with legal warning header
- Research assets stored in separate `research/` folder outside production asset bucket
- All captured files tagged with provenance metadata
- Vendor upload portal API for brands to submit licensed 3D models
- Onboarding checklist template at `docs/ONBOARDING.md`

---

## 9. 12-Week Roadmap

### Phase 1: Foundation (Weeks 1-2)
- Monorepo scaffold with Turbo, pnpm, TypeScript configs
- Docker Compose for local services
- Prisma schema + initial migration
- NextAuth setup (Google + email)
- tRPC boilerplate with auth/project/scene routers
- Basic Next.js app with Tailwind, project list page
- **Milestone:** `pnpm dev` boots, user can sign in and create a project

### Phase 2: 3D Editor Core + Undo System (Weeks 3-4)
- Address input flow with Google Places autocomplete + geocoding
- Auto-fetch floorplan attempt from address; fallback to manual upload
- R3F Canvas with OrbitControls
- Zustand editor store (scene graph, selection, transforms)
- **Undo/redo system:** Command pattern architecture, undo/redo stacks in Zustand, all mutations wrapped in commands (PlaceObject, RemoveObject, TransformObject, etc.), Ctrl+Z/Ctrl+Y shortcuts, toolbar buttons with history dropdown
- TransformControls (translate/rotate/scale gizmo) — transform commands with drag-start/drag-end grouping
- Multi-room detection: flood-fill room detection from wall graph, room labeling, doorway detection from wall gaps
- Floorplan SVG import + wall extrusion into 3D room shell (per-room rendering)
- Doorway rendering as wall openings with stored width/height dimensions
- Window backdrop: Street View panorama textures on window openings, oriented by compass bearing
- Room list sidebar navigation with camera fly-to transitions
- **Measurement tool:** click-to-measure with snapping, dashed lines, distance labels, multi-segment chains, persistence in scene state
- Placeholder cube placement for testing
- Scene save/load via tRPC
- IndexedDB autosave
- **Milestone:** User enters address, imports floorplan, sees multi-room 3D apartment with real outside view through windows, can measure distances, undo/redo all actions, navigate between rooms

### Phase 3: Asset Pipeline + LiDAR Import (Weeks 5-6)
- Headless Blender Docker container
- Python scripts: normalize, Draco compress, LOD generation, USDZ export, bbox, thumbnail
- BullMQ worker service with FULL_PIPELINE job type
- S3 upload flow (presigned URLs)
- QA checks implementation
- Model3D status tracking in DB
- Admin dashboard for pipeline monitoring
- **LiDAR scan import:** accept USDZ/OBJ/PLY from iPhone Pro scan apps, process scan to detect floor/walls/openings, extract room shell, RoomPlan structured data parser (gold path), fallback to manual wall tracing
- **Milestone:** Upload FBX → pipeline produces Draco GLB + USDZ + thumbnail + metadata. Upload LiDAR scan → auto-extracts room geometry with walls, windows, doorways.

### Phase 4: Catalog, Materials, Commerce & AI Assistant (Weeks 7-8) -- PUBLIC BETA
- Product/variant CRUD with admin UI
- Typesense integration: collection schema, sync, search API
- Search UI with faceted filters (category, dimensions, price, vendor)
- GLB model loading in editor (Draco + KTX2 loaders)
- Furniture placement from catalog (click search result → place in scene)
- Wall snapping + collision bounds
- **Wall & floor material swapper:** wall paint color picker (50 presets + custom hex, matte/satin/gloss finish), floor material picker (hardwood/tile/carpet/concrete with PBR texture sets), per-room materials, undo integration
- **Sun path lighting:** SunCalc-based directional light, time-of-day scrubber with date picker, color temperature shifts, ambient sky hemisphere light, window light portals, night mode with lamp objects, animated day cycle playback
- Amazon PA-API adapter + IKEA feed adapter
- Vendor mapping admin UI
- Seed script with 10 sample SKUs + 3 normalized GLB models
- **Budget mode:** budget field on project, running total bottom bar, progress bar (green/yellow/red), cost breakdown panel with category subtotals, budget suggestions for cheaper alternatives
- **AI Room Planner Chat:** slide-out chat panel with Claude API backend, context-aware recommendations (room dimensions, budget, placed items, doorway constraints), function calling tools (searchProducts, placeItem, swapItem, setWallColor, setFloorMaterial, checkFit), rich product cards with "Place" button, multi-item proposals with "Place all", streaming responses, chat history persistence per project, contextual suggested prompts, all AI actions routed through undo/redo command system
- **Milestone (BETA):** User searches catalog, places furniture, paints walls, changes floors, scrubs through daylight, tracks budget, asks AI to furnish a room within budget — all with undo/redo

### Phase 5: AR, Checkout, Sharing, Collab & Smart Checks (Weeks 9-10)
- model-viewer integration for AR preview
- USDZ download for iOS Quick Look
- WebXR session for Android
- Shopping cart (add from scene, add from catalog)
- "Buy the whole room" feature (addFromScene)
- Stripe Checkout integration
- Affiliate link display on product cards
- Order history page
- LOD rendering in editor
- Version history UI with rollback
- **Shareable room links:** share token generation, read-only 3D viewer at `/r/[token]`, click-to-buy on items, "Buy this entire room" CTA, OG image generation (Blender snapshot job), social meta tags, share analytics (views, clicks, carts, checkouts), stats dashboard for owner
- **Real-time collaborative editing:** Hocuspocus WebSocket server (`apps/collab/`), Yjs CRDT document syncing scene state, cursor presence (colored 3D cursors + name labels), selection locking (first-to-grab wins), "who's here" avatar pill, per-user undo via `Y.UndoManager`, permission roles (owner/editor/viewer), session management (create/join/end), Redis pub/sub for horizontal scaling, optional in-session chat
- **Delivery date aggregation:** vendor delivery estimates (min/max days + notes), timeline visualization in cart, bottleneck item highlighting, "find faster alternative" link, project-level delivery summary on shared links
- **Fit check — doorway clearance:** check item box dimensions against every doorway on the path from building entry to target room, uses actual doorway widths from floorplan detection, all-orientation rotation check, red warning badges on items that don't fit, checkout-time blocking warning, doorway dimension editor, front door + elevator dimension fields on project settings
- **Similar items suggestions:** dimension + category + tag matching via Typesense, out-of-stock detection badge, suggestions panel with "Swap" action, background stock checker job (every 6h), visual similarity via CLIP embeddings + pgvector (stretch goal)
- **Milestone:** User previews in AR, checks out via Stripe, shares room link that goes viral, invites partner to co-edit the room Figma-style with live cursors, gets warned about items that won't fit through their actual doorways, sees delivery timeline, swaps out-of-stock items

### Phase 6: Polish & Ship (Weeks 11-12)
- Playwright E2E tests (editor flow, multi-room, measurements, undo/redo, materials, sun lighting, AR, checkout, sharing, fit check, budget)
- Unit tests for backend logic (fit check algorithm, sun calc, room detection, delivery estimates, similarity matching)
- Load testing for asset serving and search
- Sentry integration
- Prometheus/Grafana metrics for workers
- Terraform manifests for production infra
- GitHub Actions CI/CD (lint, test, build, preview, deploy)
- Performance optimization: progressive model loading, lazy textures, cold load < 2s
- Security: upload sanitization, virus scan hook, signed S3 URLs, rate limits
- Scene export (glTF + JSON manifest)
- Documentation: README, ARCHITECTURE, API spec, LEGAL, ONBOARDING
- **Milestone:** CI green, preview deploys work, production deploy on merge, all new features tested end-to-end

---

## 10. Implementation Order (for coding session)

Since this is a single coding session producing a runnable deliverable, build in this order:

1. **Root config files** — package.json, pnpm-workspace.yaml, turbo.json, tsconfig.base.json, .gitignore, .eslintrc.js, .prettierrc, .env.example, docker-compose.yml
2. **packages/db** — Prisma schema (all tables including ShareEvent, extended Project/VendorMapping fields), client export, seed script
3. **packages/types** — Shared types: Room, Doorway, Measurement, FitCheckResult, DeliveryEstimate, Command, MaterialPresets, SunPosition, ShareEvent, etc.
4. **packages/validators** — Zod schemas for all inputs including new routers (share, materials, lighting)
5. **packages/api** — tRPC init, context, middleware, all 12 routers (auth, project, scene, product, model, asset, cart, vendor, search, share, materials, lighting)
6. **apps/api** — Standalone tRPC server entry point + Google API client + vendor delivery estimation
7. **apps/web** — Next.js app: pages (home, editor, catalog, cart, checkout, projects, shared room viewer `/r/[token]`), tRPC client, NextAuth, Tailwind
8. **packages/editor-3d** — Core editor systems in this order:
   - a. Zustand store + undo/redo command system (foundation for everything)
   - b. R3F scene, OrbitControls, TransformControls (with undo-integrated transform commands)
   - c. Floorplan importer + wall extrusion + multi-room detection + doorway detection
   - d. Room renderer (per-room walls/floors/ceilings) + room navigation sidebar
   - e. Measurement tool (click-to-measure, snapping, labels)
   - f. Wall painter + floor material swapper (PBR texture loading)
   - g. Sun path lighting (SunCalc, directional light, time scrubber, ambient sky)
   - h. Window backdrop (Street View textures, compass bearing)
   - i. Furniture model loader (GLB + Draco + KTX2, LOD, bounding box)
   - j. Budget bar + cost breakdown panel
   - k. Fit check system (doorway clearance algorithm, path finder, warning badges)
   - l. Autosave (IndexedDB + server) + scene export
9. **apps/worker** — BullMQ workers: asset pipeline, LiDAR scan processor, stock checker, OG image renderer
10. **scripts/blender/** — Python pipeline scripts + scan processing script
11. **Commerce adapters** — Amazon + IKEA + affiliate link layer + delivery estimate fetching
12. **AR components** — model-viewer integration, USDZ handling
13. **Search UI** — Typesense-powered catalog search with facets
14. **AI Room Planner Chat** — assistant tRPC router (streaming chat, history, clearHistory), Claude API client with tool definitions (searchProducts, placeItem, swapItem, setWallColor, setFloorMaterial, checkFit), context assembler (room dims, placed items, budget, materials, doorways), chat panel UI (slide-out panel, FAB toggle, message thread, product cards, proposal cards, suggested prompts), chat history DB table (AIChatMessage), streaming SSE responses, all AI scene mutations routed through undo/redo commands
15. **Sharing system** — share link generation, read-only viewer, OG tags, analytics tracking
16. **Real-time collab** — Hocuspocus server (`apps/collab/`), Yjs doc structure, CollabProvider, cursor presence, selection locks, permission roles, session management, per-user undo
17. **Similar items + out-of-stock** — similarity matching, swap UI, stock checker integration
18. **Delivery timeline** — delivery aggregation UI in cart + checkout
19. **Tests** — Playwright E2E (including new features), unit tests (fit check, sun calc, room detection, undo/redo, measurements, collab sync, AI chat), load tests
20. **Infra** — Terraform (+ Hocuspocus service), GitHub Actions, Vercel config
21. **Docs** — README, ARCHITECTURE, API, LEGAL, ONBOARDING, ROADMAP

---

## 11. Verification Plan

### Local Smoke Test
```bash
pnpm install && pnpm dev
# Verify: app loads at localhost:3000, can sign in, create project
# Verify: address input with autocomplete works, geocodes correctly
# Verify: editor loads R3F canvas, can import sample SVG floorplan
# Verify: floorplan produces multi-room 3D apartment within 30 seconds
# Verify: rooms detected and labeled, doorways rendered as openings
# Verify: can navigate between rooms via sidebar
# Verify: can place a sample SKU from catalog, model loads with bounding box
# Verify: Ctrl+Z undoes placement, Ctrl+Shift+Z redoes it
```

### Measurement Tool Test
```bash
# Activate measurement tool, click two points on floor
# Verify: dashed line renders with correct distance label
# Verify: snaps to wall corners and object bounding box corners
# Verify: measurements persist after save/load
# Verify: Shift+click chains multi-segment measurements
```

### Materials & Lighting Test
```bash
# Click a wall → color picker appears → select a color
# Verify: wall updates in real time, undo reverts the color
# Click floor → material picker → select hardwood
# Verify: PBR textures load, tiling matches room scale
# Drag time-of-day scrubber from morning to evening
# Verify: directional light moves, shadows shift, color temperature changes
# Verify: night mode activates when sun is below horizon
```

### Window Backdrop Test
```bash
# Create project with a real address (e.g., "350 5th Ave, New York, NY")
# Verify: windows show Street View panorama of that location
# Verify: each window faces the correct compass direction
# Verify: panorama cached to S3 on first load, served from cache on reload
```

### Budget & Fit Check Test
```bash
# Set budget to $3000 on project
# Place items totaling $2500 → verify green progress bar
# Place another $800 item → verify red "Over budget" overlay + warning
# Verify cost breakdown panel shows itemized list with category subtotals
# Place a large item (e.g., wide sofa) in a room with a narrow doorway
# Verify: red fit check badge appears with explanation of which doorway is too narrow
# Verify: checkout shows blocking warning about the item
```

### Multi-Room Test
```bash
# Import a multi-room floorplan (apartment SVG with 3+ rooms)
# Verify: rooms auto-detected, each with correct boundary polygon
# Verify: click room in sidebar → camera flies to that room
# Verify: different floor materials per room survive save/load
# Verify: budget total spans all rooms
```

### LiDAR Scan Import Test
```bash
# Upload a sample RoomPlan USDZ file
# Verify: rooms, walls, doorways, windows extracted from structured data
# Verify: doorway dimensions stored correctly
# Verify: editor renders the scanned room geometry
```

### Asset Pipeline Test
```bash
# Upload sample FBX via admin UI or API
# Verify: BullMQ job starts, Blender container processes model
# Verify: Output GLB is Draco-compressed, USDZ generated
# Verify: Metadata (bbox, vertex count) written to Postgres
# Verify: QA checks run and results stored
```

### Search Test
```bash
# Seed 10 products, run syncAll
# Verify: Typesense returns results filtered by width/depth/height
# Verify: Clicking result places model in scene
```

### Sharing Test
```bash
# Click Share → verify short URL generated
# Open shared URL in incognito → verify read-only 3D viewer loads
# Click a furniture item → verify product info card with price and affiliate link
# Click "Buy this entire room" → verify all items added to cart
# Check OG meta tags in page source → verify thumbnail and title present
# Check share stats on owner's dashboard → verify view count incremented
```

### Delivery & Stock Test
```bash
# Seed products with delivery estimates (2-day, 2-week, 4-week items)
# Add all to cart → verify delivery timeline shows bottleneck item
# Mark one item as out of stock in DB
# Reload editor → verify yellow warning badge on out-of-stock item
# Click badge → verify suggestions panel with similar alternatives
# Click "Swap" → verify item replaced at same position
```

### AI Room Planner Test
```bash
# Open editor, click AI FAB → chat panel slides out
# Type "Furnish this living room for $2,000 in mid-century modern style"
# Verify: AI responds with streaming text + product recommendation cards
# Verify: each card shows thumbnail, price, dimensions, fit check status
# Click "Place all" on a multi-item proposal → items appear in scene
# Verify: all placed items went through undo system (Ctrl+Z removes last placed batch)
# Type "That sofa is too big, find something smaller"
# Verify: AI remembers context, adjusts search, shows narrower results
# Type "Paint the accent wall sage green"
# Verify: wall color changes, confirmation card in chat with "Undo" button
# Verify: chat history persists after closing and reopening the panel
# Set budget to $1,500, then ask "Am I on budget?"
# Verify: AI reports current total vs budget and suggests savings if over
```

### AR Test
- Open product page on iPhone Safari → tap AR → Quick Look opens with USDZ
- Open product page on Chrome Android → tap AR → WebXR session starts

### CI Test
```bash
# Push branch, verify GitHub Actions: lint passes, tests pass, build succeeds
# Verify preview environment deploys for PR
```

---

## 12. Risk Areas & Mitigations

| Risk | Mitigation |
|------|-----------|
| Amazon PA-API deprecating April 2026 | Abstract vendor adapter; plan Creators API migration |
| No official IKEA API | Use feed approach with legal disclaimers; vendor upload portal as alternative |
| Blender container cold start time | Pre-warm containers; use ECS capacity providers |
| Large scene JSON blobs | Gzip compression at app layer; prune autosaves to 50 |
| WebXR browser support varies | model-viewer handles fallback chain (webxr → scene-viewer → quick-look) |
| 3D model quality varies by vendor | QA pipeline gates models; manual review for failures |
| Google Street View unavailable at address | Fallback to 3D Tiles; ultimate fallback to sky gradient backdrop |
| LiDAR scan quality varies | Validate minimum wall count; fallback to manual wall tracing |
| Fit check false positives (tilted/disassembled items) | Soft "might still work" dismissal within 5cm tolerance |
| Google API costs at scale | Aggressive panorama caching to S3; cache per (lat,lng,heading) tuple |
| Sun calc accuracy at extreme latitudes | SunCalc library handles polar edge cases; test with Nordic addresses |
| pgvector performance for CLIP similarity | Index with IVFFlat; limit to 100k products before switching to HNSW |
| WebSocket collab scaling | Hocuspocus + Redis pub/sub for multi-instance; cap at 20 editors per session |
| CRDT merge conflicts on rapid concurrent edits | Selection lock prevents same-object contention; Yjs handles structural merges |
| Collab session memory usage | Periodic Yjs doc compaction; release memory 60s after all clients disconnect |
| AI assistant LLM cost per chat turn | Rate limit 60 msgs/hr/user; cache common queries; token budget per turn; use Haiku for simple searches, Sonnet/Opus for complex planning |
| AI placing items in bad positions | AI placement uses room geometry + existing item positions for defaults; user can always undo (Ctrl+Z) or manually adjust; collision detection prevents overlaps |
| AI hallucinating products not in catalog | All recommendations come from Typesense tool calls against actual catalog data; AI cannot invent products |
