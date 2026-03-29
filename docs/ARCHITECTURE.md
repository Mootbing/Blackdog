# BlackDog Architecture

## Overview

BlackDog is a full-stack web platform that converts apartment floorplans into accurate 3D rooms, lets users place purchasable furniture from retailers (IKEA, Amazon), previews in AR, and supports a reliable asset pipeline for 3D models. The system is built as a TypeScript monorepo with clear separation between frontend, backend, real-time collaboration, and background processing.

## System Diagram

```
                                 +------------------+
                                 |   CDN (CloudFront)|
                                 |   Static assets,  |
                                 |   GLB models,     |
                                 |   thumbnails      |
                                 +--------+---------+
                                          |
                                          v
+-------------------+           +------------------+           +------------------+
|                   |  tRPC     |                  |  Prisma   |                  |
|   Client          +---------->+   API Server     +---------->+   PostgreSQL     |
|   (Next.js)       |  HTTP     |   (tRPC)         |           |   (pgvector)     |
|                   |           |                  |           |                  |
|  - React          |           |  - 14 routers    |           |  - Users/Auth    |
|  - R3F (Three.js) |           |  - Auth middleware|           |  - Projects      |
|  - Zustand        |           |  - Zod validation|           |  - Products      |
|  - Tailwind CSS   |           |  - Stripe webhook|           |  - Models/Assets |
|                   |           |                  |           |  - Orders/Cart   |
+--------+----------+           +--------+---------+           +------------------+
         |                               |
         |  WebSocket (Yjs)              |  BullMQ jobs
         v                               v
+-------------------+           +------------------+           +------------------+
|                   |  Redis    |                  |  S3 API   |                  |
|   Collab Server   +---------->+   Worker Service +---------->+   S3 (MinIO)     |
|   (Hocuspocus)    |  pub/sub  |   (BullMQ)       |           |                  |
|                   |           |                  |           |  - Raw uploads   |
|  - Yjs CRDT docs  |           |  - Asset pipeline|           |  - Processed GLB |
|  - Presence/      |           |  - LiDAR scan    |           |  - USDZ files    |
|    awareness      |           |  - Stock checker |           |  - Thumbnails    |
|  - Session auth   |           |  - OG images     |           |  - PBR textures  |
+-------------------+           +--------+---------+           +------------------+
                                         |
                                         v
                                +------------------+
                                |   Redis          |
                                |                  |
                                |  - Job queues    |
                                |  - Collab pub/sub|
                                |  - Session cache |
                                +------------------+

+-------------------+           +------------------+
|                   |  HTTP     |                  |
|   Claude API      |<----------+   API Server     |
|   (Anthropic)     |  tool use |   (assistant     |
|                   |           |    router)       |
+-------------------+           +------------------+

+-------------------+           +------------------+
|                   |  HTTP     |                  |
|   Typesense       |<----------+   API Server     |
|                   |  search   |   (search        |
|  - Product index  |           |    router)       |
|  - Faceted search |           |                  |
|  - Autocomplete   |           |                  |
+-------------------+           +------------------+

+-------------------+
|   External APIs   |
|                   |
|  - Google Places  |
|  - Google Street  |
|    View           |
|  - Stripe         |
|  - Amazon PA-API  |
+-------------------+
```

## Monorepo Structure

The project uses a **pnpm workspace** with **Turborepo** for task orchestration. Code is split into two top-level directories:

### `apps/` -- Deployable Services

| App | Description | Deploys To |
|-----|-------------|------------|
| `web` | Next.js frontend with React, Tailwind CSS, and React Three Fiber. Handles SSR, auth pages, project management, catalog browsing, the 3D editor, AR preview, cart, and checkout. | Vercel |
| `api` | Standalone tRPC HTTP server. Hosts all 14 routers, the Stripe webhook endpoint, and connects to Postgres, Redis, Typesense, S3, and external APIs. | AWS ECS Fargate / GCP Cloud Run |
| `collab` | Hocuspocus WebSocket server for real-time collaborative editing. Manages Yjs CRDT documents, presence/awareness broadcasting, and session persistence. | AWS ECS (sticky sessions or Redis pub/sub) |
| `worker` | BullMQ worker service. Processes background jobs: asset pipeline (Blender), LiDAR scan processing, stock checking, OG image rendering. | AWS ECS (autoscaling on queue depth) |

### `packages/` -- Shared Libraries

| Package | Description |
|---------|-------------|
| `db` | Prisma schema, generated client, migration scripts, and seed data. Single source of truth for the database schema. |
| `api` | tRPC router definitions, middleware (auth, admin), and procedure implementations. Imported by `apps/api`. |
| `types` | Shared TypeScript type definitions: Room, Scene, Materials, FitCheck, Delivery, Collab, AI, Vendor, Sun, Scan, Command. |
| `validators` | Zod schemas for all tRPC procedure inputs. Used by both client and server for validation. |
| `ui` | Shared React components with Tailwind CSS. Buttons, inputs, modals, cards -- used across `web` and `editor-3d`. |
| `editor-3d` | The 3D room editor built with React Three Fiber. Contains the scene renderer, Zustand store, undo/redo system, measurement tool, material swapper, sun lighting, AI chat panel, fit check, collab sync, and all editor UI. |

### Other Directories

| Directory | Purpose |
|-----------|---------|
| `scripts/` | Utility scripts: database seeding, research capture (marked RESEARCH_ONLY), Blender Python scripts for the asset pipeline. |
| `scripts/blender/` | Headless Blender Python scripts: normalize.py, draco_compress.py, generate_lods.py, export_usdz.py, compute_bbox.py, render_thumbnail.py, qa_checks.py. |
| `infra/` | Infrastructure as code: Terraform modules (VPC, RDS, ElastiCache, S3+CloudFront, ECS), Vercel config. |
| `tests/` | End-to-end tests (Playwright) and load tests. |
| `docs/` | Project documentation. |
| `.github/workflows/` | CI/CD: lint+test+build, PR preview deploys, production deploy on merge. |

## Data Flow: Key Operations

### a. User Creates a Project

```
User enters address
    |
    v
Google Places API (autocomplete + geocode)
    |
    v
Store lat/lng on Project record (Postgres)
    |
    v
Attempt auto-fetch floorplan for address
    |
    +-- Found: present for confirmation --> import
    |
    +-- Not found: prompt user to upload SVG/PNG
            |
            v
        SVG parsing: detect walls (closed path regions)
            |
            v
        Flood-fill room detection (identify enclosed rooms)
            |
            v
        Wall extrusion: Three.js Shape -> ExtrudeGeometry
            |
            v
        Doorway detection: gaps in wall segments
            |
            v
        Multi-room scene state (rooms[], doorways[], windows[])
            |
            v
        Scene saved to Postgres (Scene.state JSON blob)
```

### b. User Places Furniture

```
User searches catalog (Typesense faceted search)
    |
    v
Select product variant from results
    |
    v
PlaceObjectCommand created (undo/redo system)
    |
    v
Load GLB model from CDN (Draco + KTX2 decompression)
    |
    v
LOD system selects appropriate detail level
    |
    v
Object placed in scene at computed position
    |
    v
Wall snapping (nearest-wall detection)
    |
    v
Collision bounds check (AABB overlap from BoundingBox)
    |
    v
Scene state updated in Zustand store
    |
    v
Autosave: IndexedDB (10s) + server (30s debounced)
```

### c. Asset Pipeline

```
Upload raw model (FBX/OBJ/GLB) via presigned S3 URL
    |
    v
S3 staging bucket receives file
    |
    v
BullMQ FULL_PIPELINE job enqueued
    |
    v
Docker Blender container processes model:
    |
    +-- 1. normalize.py      (center pivot, orient, scale to meters)
    +-- 2. compute_bbox.py   (AABB bounding box -> Postgres)
    +-- 3. draco_compress.py (geometry compression)
    +-- 4. generate_lods.py  (3 LOD levels by decimation)
    +-- 5. export_usdz.py    (iOS AR format)
    +-- 6. render_thumbnail.py (256x256 preview image)
    +-- 7. qa_checks.py      (scale, textures, pivot, manifold)
    |
    v
Outputs uploaded to S3 production bucket
    |
    v
Metadata written to Postgres (Model3D, ModelLOD, BoundingBox, AssetQAResult)
    |
    v
Model status set to "ready" (or "failed" with error details)
```

### d. Checkout Flow

```
User clicks "Buy the whole room" or adds items from catalog
    |
    v
CartItems created/updated in Postgres (per-user, per-variant)
    |
    v
Fit check runs: can each item fit through doorways on path from entry?
    |                   |
    |                   +-- Warning shown for items that don't fit
    |
    v
User proceeds to checkout
    |
    v
cart.checkout tRPC procedure called
    |
    v
Stripe Checkout Session created (line items from cart)
    |
    v
User redirected to Stripe payment page
    |
    v
Payment completed on Stripe
    |
    v
Stripe fires checkout.session.completed webhook
    |
    v
POST /api/webhooks/stripe handler:
    +-- Verify webhook signature
    +-- Create Order + OrderItems in Postgres
    +-- OrderItems include affiliate URLs per vendor
    +-- Clear user's cart
    +-- Return 200 OK to Stripe
```

### e. Real-Time Collaborative Editing

```
Owner clicks "Invite collaborators" -> generates session URL
    |
    v
Collaborators open URL -> WebSocket connection to Hocuspocus
    |
    v
Hocuspocus loads Yjs Y.Doc from Postgres (or creates new)
    |
    v
Full doc state synced to joining client
    |
    v
Edit occurs on any client:
    |
    v
Zustand store mutation -> Yjs Y.Map/Y.Array update
    |
    v
Yjs binary diff (~100 bytes) broadcast via WebSocket
    |
    v
Hocuspocus relays to all connected clients
    |       |
    |       +-- Multi-instance: Redis pub/sub for cross-server relay
    |
    v
Receiving clients apply Yjs update -> Zustand store updates -> R3F re-renders

Presence/Awareness (separate channel):
    - Cursor position (raycasted every 100ms)
    - Selection state (which object each user has selected)
    - Selection lock (first-to-grab wins, others see lock icon)
    - Broadcast via Yjs awareness protocol

Persistence:
    - Hocuspocus periodically snapshots Y.Doc to Scene record in Postgres
    - On all-clients-disconnect: final persist after 60s grace period
```

### f. AI Room Planner

```
User opens chat panel -> types message
    |
    v
Client assembles context JSON:
    - Room dimensions (boundary polygon, ceiling height)
    - All doorway dimensions on path from entry
    - Currently placed items (names, positions, dimensions, prices)
    - Budget and remaining balance
    - Floor material and wall colors
    - Available floor area
    - Window positions and orientations
    - Room type labels
    |
    v
assistant.chat tRPC procedure (streaming)
    |
    v
API server constructs system prompt from context
    |
    v
Claude API call with tool definitions:
    - searchProducts, placeItem, removeItem, swapItem
    - setWallColor, setFloorMaterial, setTimeOfDay
    - checkFit, getAlternatives, budgetCheck
    |
    v
Claude responds with text + tool calls
    |
    v
Tool calls executed server-side:
    - searchProducts -> Typesense query
    - checkFit -> fit check algorithm
    - placeItem -> returns placement instruction to client
    |
    v
Streaming response sent to client via SSE
    |
    v
Client renders:
    - Text in chat bubbles
    - Product cards with "Place" button
    - Multi-item proposals with "Place all"
    - Action confirmations with "Undo" button
    |
    v
User clicks "Place" -> PlaceObjectCommand through undo system
    |
    v
Chat messages persisted to AIChatMessage table (per-project)
```

## Technology Choices and Rationale

### tRPC (API Layer)

**Why tRPC over REST or GraphQL:**
- End-to-end type safety from database to UI with zero code generation
- Zod schemas are shared between client and server validation
- Procedure-level middleware (auth, admin) is cleaner than REST middleware
- Streaming support for AI chat responses (SSE)
- Smaller bundle than Apollo/GraphQL client libraries
- 70+ procedures across 14 routers would be verbose in REST; tRPC keeps them organized and typed

### Yjs (Real-Time Collaboration)

**Why Yjs over OT (Operational Transform) or custom sync:**
- CRDTs handle offline edits and conflict resolution automatically -- no server-side merge logic
- Battle-tested in production (used by Notion, Jupyter, and other collaborative editors)
- Built-in awareness protocol for cursor presence
- Per-user undo via `Y.UndoManager` (same behavior as Figma)
- Binary-encoded updates are extremely compact (~100 bytes per edit)
- Hocuspocus provides a production-ready WebSocket server with persistence hooks
- Works with any transport (WebSocket, WebRTC, or custom)

### Typesense (Search)

**Why Typesense over Elasticsearch or Algolia:**
- Sub-millisecond search with typo tolerance out of the box
- Faceted search with numeric range filters (perfect for dimensions and price)
- Significantly simpler to operate than Elasticsearch (single binary, no JVM)
- Self-hostable with no per-search pricing (unlike Algolia)
- Built-in autocomplete/suggest endpoint
- Easy sync model: dirty-flag on products, cron syncs every 30 seconds

### React Three Fiber (3D Editor)

**Why R3F over raw Three.js or Unity/Unreal:**
- React component model for the 3D scene graph (declarative, composable)
- Seamless integration with the React UI layer (sidebars, panels, overlays)
- Rich ecosystem: `@react-three/drei` for controls, LOD, HTML overlays, etc.
- Zustand store integrates naturally as the scene state manager
- Runs in the browser -- no plugin or download required
- Hot module replacement during development

### Zustand (State Management)

**Why Zustand over Redux or MobX:**
- Minimal boilerplate for a complex editor store (scene graph, selection, transforms)
- Works outside React components (important for Three.js event handlers)
- Compatible with Yjs sync (CollabProvider bridges Zustand and Y.Doc)
- Supports middleware (devtools, persist) without ceremony
- Small bundle size (~1KB)

### Prisma (Database ORM)

**Why Prisma over Drizzle, TypeORM, or raw SQL:**
- Declarative schema file is the single source of truth for the database
- Generated TypeScript client with full type safety
- Migration system handles schema evolution
- Works well with pgvector for CLIP embedding similarity search
- Prisma Studio for quick data inspection during development

### BullMQ (Job Queue)

**Why BullMQ over SQS, RabbitMQ, or Celery:**
- Native Redis-backed queue -- same Redis instance used for collab pub/sub
- TypeScript-first API with strong typing
- Built-in job prioritization, retry logic, and progress tracking
- Dashboard (Bull Board) for monitoring pipeline jobs
- Handles the multi-step asset pipeline well (job chaining, parent-child jobs)

## Performance Considerations

### 3D Model Loading

- **Draco compression:** All GLB models are Draco-compressed in the asset pipeline, reducing geometry data by 80-90%.
- **KTX2 textures:** GPU-compressed textures (Basis Universal) for faster upload to GPU and lower VRAM usage.
- **LOD (Level of Detail):** Three LOD levels per model. `@react-three/drei` `Detailed` component switches based on camera distance: full detail close up, simplified at mid-range, bounding box at far range.
- **Lazy loading:** Models load on demand when placed in the scene, not all at once. Progressive loading with placeholder cubes until GLB is fetched.

### CDN and Caching

- **CloudFront CDN:** All processed assets (GLB, USDZ, thumbnails, PBR textures) served from CloudFront with long cache TTLs.
- **Immutable URLs:** Asset URLs include content hashes for cache busting. Once uploaded, assets never change.
- **Google Street View caching:** Panorama images cached to S3 per (lat, lng, heading) tuple to avoid repeated API calls.

### Editor Performance

- **Shadow maps:** 2048x2048 on desktop, 1024x1024 on mobile. Only the sun directional light casts shadows; point lights from lamps do not.
- **Time scrubber debouncing:** Lighting updates throttled to 30fps during drag operations.
- **Awareness throttling:** Collab cursor positions broadcast at 10fps (100ms intervals), not every frame.
- **Scene autosave:** IndexedDB save every 10 seconds (local), server save every 30 seconds (debounced). Autosave pruned to last 50 versions.
- **Cold load target:** Under 2 seconds for initial editor load (progressive model loading, lazy textures).

### Search Performance

- **Typesense:** Sub-millisecond search responses. Product index synced via dirty-flag mechanism (30-second cron).
- **Cursor-based pagination:** All list endpoints use cursor pagination for consistent performance regardless of dataset size.

### Database Performance

- **pgvector indexes:** IVFFlat index on CLIP embeddings for visual similarity search. Switch to HNSW at 100k+ products.
- **Scene state as JSON:** Stored as a single JSONB column. Gzip compressed at the application layer for large scenes.
- **Append-only versioning:** Scene versions are append-only rows. The `isActive` flag marks the current version. Old autosaves pruned to 50.
