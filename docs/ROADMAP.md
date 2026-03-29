# BlackDog Roadmap

## 12-Week Development Plan

This roadmap covers the full build from monorepo scaffold to production-ready application. Each phase has a clear milestone that gates progression to the next.

---

## Phase 1: Foundation (Weeks 1-2)

**Goal:** Bootable monorepo with auth, database, and basic project management.

- Monorepo scaffold with Turborepo, pnpm workspaces, and TypeScript configs
- Docker Compose for local services (Postgres with pgvector, Redis, Typesense, MinIO)
- Prisma schema covering all tables:
  - Auth (User, Account, Session, VerificationToken)
  - Projects and Scenes (append-only versioning)
  - Products, Variants, and VendorMappings
  - Models, LODs, BoundingBoxes
  - Asset pipeline jobs and QA results
  - Cart, Orders, OrderItems
  - ShareEvents, CollabSessions, CollabParticipants
  - AIChatMessages
- Initial database migration
- NextAuth setup (Google + GitHub + email providers)
- tRPC boilerplate: context, middleware chain (public/protected/admin), error handling
- Auth, project, and scene routers with Zod validation
- Basic Next.js app with Tailwind CSS: landing page, project list page
- Seed script with sample data

**Milestone:** `pnpm dev` boots all services. User can sign in, create a project, and see it in their project list.

---

## Phase 2: 3D Editor Core + Undo System (Weeks 3-4)

**Goal:** Interactive 3D room editor with multi-room support, measurements, and full undo/redo.

- Address input flow with Google Places autocomplete and geocoding
- Auto-fetch floorplan from address (with fallback to manual SVG/PNG upload)
- React Three Fiber canvas with OrbitControls
- Zustand editor store (scene graph, selection, transforms, camera)
- **Undo/redo system:**
  - Command pattern architecture (Command interface with execute/undo)
  - PlaceObjectCommand, RemoveObjectCommand, TransformObjectCommand, DuplicateObjectCommand, PaintWallCommand, SetFloorMaterialCommand, AddMeasurementCommand, BatchCommand
  - Undo/redo stacks in Zustand (max depth: 100)
  - Ctrl+Z / Ctrl+Shift+Z / Ctrl+Y keyboard shortcuts
  - Toolbar buttons with history dropdown
  - Transform grouping: single undo for full drag operations
- TransformControls (translate/rotate/scale gizmo) with undo-integrated transform commands
- Floorplan SVG import and wall extrusion (Three.js Shape to ExtrudeGeometry)
- Multi-room detection: flood-fill algorithm on wall graph, room labeling, doorway detection from wall gaps
- Per-room rendering: walls, floors, ceilings with independent materials
- Doorway rendering as openings in walls with stored width/height dimensions
- Room list sidebar with camera fly-to transitions
- Window backdrop: Google Street View panorama textures on window openings, oriented by compass bearing
- **Measurement tool:**
  - Click-to-measure with raycasting and surface snapping
  - Dashed lines with distance labels (metric + imperial)
  - Multi-segment chains (Shift+click)
  - Snap to wall corners, object bounding box corners, edges
  - Persistence in scene state JSON
- Placeholder cube placement for testing
- Scene save/load via tRPC
- IndexedDB autosave (every 10 seconds)

**Milestone:** User enters an address, imports a floorplan, sees a multi-room 3D apartment with real outside view through windows, can navigate between rooms, measure distances, place objects, and undo/redo all actions.

---

## Phase 3: Asset Pipeline + LiDAR Import (Weeks 5-6)

**Goal:** Automated 3D model processing and iPhone LiDAR scan support.

- Headless Blender Docker container (`Dockerfile.worker`)
- Python pipeline scripts:
  - `normalize.py` -- center pivot, orient, scale to meters
  - `draco_compress.py` -- Draco geometry compression
  - `generate_lods.py` -- 3 LOD levels by mesh decimation
  - `export_usdz.py` -- iOS AR format export
  - `compute_bbox.py` -- AABB bounding box calculation
  - `render_thumbnail.py` -- 256x256 preview image
  - `qa_checks.py` -- scale validation, texture size, pivot, manifold geometry
- BullMQ worker service with FULL_PIPELINE job type and individual step jobs
- S3 upload flow via presigned URLs
- QA checks with pass/fail results stored in AssetQAResult
- Model3D status tracking (pending/processing/ready/failed)
- Admin dashboard for pipeline monitoring (job list, status, errors)
- **LiDAR scan import:**
  - Accept USDZ, OBJ, PLY, FBX from iPhone Pro scan apps (Polycam, RoomPlan, Scaniverse)
  - Process scan to detect floor plane, walls, and openings
  - Extract room shell geometry (simplified walls as extruded planes)
  - RoomPlan structured USDZ parser -- gold path with pre-segmented rooms, doors, windows
  - Fallback to manual wall tracing when auto-detection is ambiguous
  - Scan quality validation (minimum 3 walls, gap detection)

**Milestone:** Upload a raw FBX and the pipeline produces Draco-compressed GLB + 3 LODs + USDZ + thumbnail + metadata. Upload a LiDAR scan and auto-extract room geometry with walls, windows, and doorways.

---

## Phase 4: Catalog, Materials, Commerce & AI Assistant (Weeks 7-8)

**PUBLIC BETA**

**Goal:** Users can search for furniture, place it in their room, customize materials and lighting, track budget, and get AI-powered room design assistance.

- Product and variant CRUD with admin UI
- Typesense integration: collection schema, full sync, dirty-flag incremental sync (30s cron)
- Search UI with faceted filters (category, dimensions, price range, vendor)
- GLB model loading in editor (Draco + KTX2 texture decompression)
- Furniture placement from catalog search results
- Wall snapping and AABB collision bounds
- **Wall and floor material swapper:**
  - Wall paint color picker: 50 preset colors organized by palette + custom hex input
  - Finish selector: matte (roughness 0.9), satin (0.7), gloss (0.3)
  - Per-wall application (accent walls)
  - Floor material picker: hardwood, tile, carpet, concrete, laminate
  - PBR texture sets (albedo, normal, roughness, AO) in KTX2 from S3
  - Auto-scaled tiling based on room dimensions
  - Per-room independent materials
  - Full undo/redo integration
- **Sun path lighting:**
  - SunCalc-based directional light (azimuth + altitude from lat/lng/date/time)
  - Color temperature shifts: warm orange at sunrise/sunset (2500K), neutral white at noon (5500K)
  - Time-of-day scrubber: horizontal slider, date picker, "Live" mode, animated playback
  - Hemisphere ambient light that shifts with sun position
  - Window light portals: only windows facing the sun receive direct light
  - Night mode: dark ambient, placed lamps become primary light sources
- Amazon PA-API adapter and IKEA feed adapter
- Vendor mapping admin UI
- Seed script with 10 sample SKUs + 3 normalized GLB models
- **Budget mode:**
  - Budget field on project (optional, any currency)
  - Running total in bottom bar with progress bar (green/yellow/red/pulsing red)
  - Cost breakdown panel: itemized list sorted by price, category subtotals
  - Over-budget warning: red overlay on new items that exceed budget
  - Budget suggestions: "Save $X by switching to [cheaper alternative]"
- **AI Room Planner Chat:**
  - Slide-out chat panel with Claude API backend
  - Context-aware: room dimensions, budget, placed items, doorway constraints, materials
  - Function calling tools: searchProducts, placeItem, removeItem, swapItem, setWallColor, setFloorMaterial, setTimeOfDay, checkFit, getAlternatives, budgetCheck
  - Rich product cards with "Place" button, multi-item proposals with "Place all"
  - Streaming SSE responses with real-time token display
  - Chat history persistence per project (AIChatMessage table)
  - Contextual suggested prompts based on room state
  - All AI scene mutations routed through undo/redo command system
  - Rate limiting: 60 messages/hour/user

**Milestone (BETA):** User searches the catalog, places furniture, paints walls, changes floors, scrubs through daylight, tracks budget, and asks the AI to furnish a room within budget -- all with full undo/redo.

---

## Phase 5: AR, Checkout, Sharing, Collab & Smart Checks (Weeks 9-10)

**Goal:** Complete commerce flow, viral sharing, real-time collaboration, and intelligent warnings.

- **AR Preview:**
  - `<model-viewer>` web component for inline 3D preview
  - USDZ download for iOS Quick Look
  - WebXR session for Android Chrome
- **Shopping Cart & Checkout:**
  - Add from catalog, add from scene ("buy the whole room")
  - Stripe Checkout Session integration
  - Webhook handler for order creation
  - Affiliate link display on product cards
  - Order history page
- **Editor Enhancements:**
  - LOD rendering (distance-based detail switching)
  - Version history UI with visual rollback
- **Shareable Room Links:**
  - Share token generation and public URL (`/r/{token}`)
  - Read-only 3D viewer: orbit-only controls, click items to see prices
  - "Buy this entire room" CTA
  - OG image generation (Blender snapshot worker job)
  - Social meta tags (Open Graph, Twitter Cards)
  - Share analytics: views, clicks, carts, checkouts
  - Stats dashboard for room owner
- **Real-Time Collaborative Editing:**
  - Hocuspocus WebSocket server (`apps/collab/`)
  - Yjs CRDT document structure (objects, rooms, doorways, measurements, metadata)
  - CollabProvider: sync between Zustand store and Y.Doc
  - Cursor presence: colored 3D cursors with name labels
  - Selection locking: first-to-grab wins, lock icon for others
  - "Who's here" avatar pill
  - Per-user undo via Y.UndoManager
  - Permission roles: owner, editor, viewer
  - Session management: create, join, end, invite
  - Redis pub/sub for horizontal scaling across instances
  - Max 20 editors per session
- **Delivery Date Aggregation:**
  - Vendor delivery estimates from API/feed (min/max days + notes)
  - Timeline visualization in cart and checkout
  - Bottleneck item highlighting ("This item delays your complete room by 2 weeks")
  - "Find faster alternative" link on slow items
  - Project-level delivery summary on shared links
- **Fit Check (Doorway Clearance):**
  - Algorithm: check all rotations of item box dimensions against every doorway on path from building entry to target room
  - Uses actual doorway widths from floorplan/scan detection
  - Red warning badges on items that do not fit
  - Checkout-time blocking warning (dismissible for items within 5cm tolerance)
  - Doorway dimension editor (click to correct auto-detected values)
  - Front door + elevator dimension fields in project settings
- **Similar Items Suggestions:**
  - Dimension + category + tag matching via Typesense
  - Out-of-stock detection with yellow warning badge
  - Suggestions panel with "Swap" action (same position/rotation)
  - Background stock checker job (every 6 hours)
  - Visual similarity via CLIP embeddings + pgvector (stretch goal)

**Milestone:** User previews furniture in AR, checks out via Stripe, shares a room link, invites a partner to co-edit Figma-style with live cursors, sees delivery timelines, gets warned about items that will not fit through doorways, and swaps out-of-stock items.

---

## Phase 6: Polish & Ship (Weeks 11-12)

**Goal:** Production-ready application with tests, monitoring, CI/CD, and documentation.

- **Testing:**
  - Playwright E2E tests: editor flow, multi-room, measurements, undo/redo, materials, sun lighting, AR, checkout, sharing, fit check, budget, AI chat
  - Unit tests (Vitest): fit check algorithm, sun calc, room detection, delivery estimates, similarity matching, command undo/redo, collab sync
  - Load tests: concurrent GLB downloads from CDN, concurrent Typesense queries
- **Monitoring:**
  - Sentry integration in web and API apps
  - Health endpoints on API and worker services
  - Prometheus metrics from workers (job duration, queue depth, QA pass rate)
  - Grafana dashboards
- **Infrastructure:**
  - Terraform manifests: VPC, RDS, ElastiCache, S3+CloudFront, ECS (API + worker + collab)
  - GitHub Actions CI/CD: lint, test, build, PR preview deploys, production deploy on merge
  - Vercel frontend config
- **Performance:**
  - Progressive model loading with lazy textures
  - Cold load optimization (target under 2 seconds)
  - Upload sanitization and virus scan hook
  - Signed S3 URLs with expiration
  - API rate limiting
- **Polish:**
  - Scene export (glTF bundle + JSON manifest with SKUs and affiliate links)
  - Security hardening
  - Documentation: README, ARCHITECTURE, API, LEGAL, ONBOARDING, ROADMAP

**Milestone:** CI green on all checks, preview deploys functional for PRs, production deploy on merge to main, all features tested end-to-end.

---

## Post-Launch Roadmap

These items are planned for after the initial 12-week build:

### Near-Term (Months 4-6)

- **Photo-based floorplan import:** Edge detection for camera-captured floorplans (no SVG required)
- **Commenter role in collab:** Annotations pinned to 3D locations (no edit permissions)
- **Google 3D Tiles fallback:** Photorealistic 3D Tiles API as premium window backdrop when Street View is unavailable
- **Window parallax:** UV offset shifts as camera orbits to simulate depth through windows
- **Light shafts:** Volumetric fog shader for god rays through windows (stretch visual effect)
- **Amazon Creators API migration:** Replace PA-API 5.0 before April 2026 deprecation

### Mid-Term (Months 7-9)

- **Mobile-first editor:** Touch-optimized editor experience for iPad and tablets
- **Custom furniture upload:** Let users upload their own furniture models (not just vendors)
- **Room templates:** Pre-designed room layouts (e.g., "Mid-Century Living Room") that users can start from
- **Vendor analytics dashboard:** Let retail partners see how their products perform (views, placements, purchases)
- **Multi-language support:** i18n for the UI and catalog data
- **WebRTC collab transport:** Peer-to-peer option for collab to reduce server load

### Long-Term (Months 10+)

- **AI room scanning from photos:** Upload room photos and AI generates the 3D room shell (no LiDAR needed)
- **Spatial audio preview:** Simulate how a room sounds with different floor/wall materials
- **Smart home integration:** Place and preview smart devices (lights, speakers) with functional simulation
- **White-label solution:** Embeddable room designer for retailer websites
- **Interior designer marketplace:** Connect users with professional designers who use BlackDog
- **Social feed:** Public gallery of room designs with likes, comments, and "remix" (duplicate + edit)
