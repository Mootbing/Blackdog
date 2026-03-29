# BlackDog

**Turn any apartment floorplan into a 3D room you can furnish, preview in AR, and buy -- all in your browser.**

BlackDog converts floorplans (SVG uploads or iPhone LiDAR scans) into accurate 3D rooms, lets you place real furniture from retailers like IKEA and Amazon, preview items in augmented reality, collaborate with others in real time, and check out through affiliate links. An AI assistant helps you design your room within budget.

---

## Key Features

- **Floorplan to 3D** -- Import SVG floorplans or iPhone LiDAR scans. Walls, rooms, doorways, and windows are auto-detected and extruded into a navigable 3D apartment.
- **Furniture Catalog** -- Browse and search thousands of real products from IKEA, Amazon, and other retailers with faceted filters (category, dimensions, price, style).
- **Drag-and-Drop Editor** -- Place, move, rotate, and scale furniture in your 3D room with wall snapping, collision detection, and full undo/redo.
- **Wall and Floor Materials** -- Paint individual walls from 50+ color presets or custom hex. Swap floor materials (hardwood, tile, carpet, concrete) with realistic PBR textures.
- **Sun Path Lighting** -- Simulate accurate sunlight based on your apartment's real-world location. Scrub through time of day and seasons to see how light moves through the room.
- **Window Street View** -- Windows render live Google Street View panoramas of the actual outside view from your apartment's coordinates.
- **AI Room Planner** -- Chat with an AI assistant that knows your room dimensions, budget, and style preferences. It searches the catalog, recommends furniture, and places items directly in the scene.
- **Budget Tracking** -- Set a room budget and see a running total as you furnish. Get suggestions for cheaper alternatives when you go over.
- **Fit Check** -- Warns you before checkout if an item's shipping box won't fit through your actual doorways (width and height checked against every doorway on the path from building entry to room).
- **AR Preview** -- Preview any piece of furniture in your real space using AR (iOS Quick Look via USDZ, Android via WebXR).
- **Shareable Room Links** -- Generate a public link to your room design. Visitors can orbit the 3D view, click items to see prices, and buy the whole room in one click.
- **Real-Time Collaboration** -- Invite others to edit your room Figma-style with live cursors, selection locking, and per-user undo.
- **Delivery Timeline** -- See estimated delivery dates for every item. The bottleneck item is highlighted so you know when the whole room will be complete.
- **One-Click Checkout** -- Add items individually or buy the entire room via Stripe. Affiliate links route to the correct retailer.

---

## Tech Stack

| Layer | Technology |
|-------|------------|
| Frontend | Next.js, React, Tailwind CSS, React Three Fiber (Three.js) |
| State | Zustand (editor), Yjs CRDT (collaboration) |
| API | tRPC (14 routers, 70+ procedures), Zod validation |
| Database | PostgreSQL (pgvector), Prisma ORM |
| Search | Typesense (faceted search, autocomplete) |
| Storage | S3 (MinIO locally), CloudFront CDN |
| Cache/Queue | Redis, BullMQ |
| Real-Time | Hocuspocus (Yjs WebSocket server) |
| Auth | NextAuth (Google, GitHub, email) |
| Payments | Stripe Checkout |
| AI | Claude API (Anthropic) with tool use |
| AR | model-viewer, WebXR, USDZ |
| Asset Pipeline | Headless Blender (Docker), Python scripts |
| Infra | Terraform, Vercel (frontend), AWS ECS (API/workers) |
| CI/CD | GitHub Actions |
| Testing | Vitest (unit), Playwright (E2E) |

---

## Quick Start

### Prerequisites

- **Node.js** >= 20
- **pnpm** >= 9.15
- **Docker** and **Docker Compose** (for Postgres, Redis, Typesense, MinIO)

### Setup

```bash
# Clone the repository
git clone https://github.com/your-org/blackdog.git
cd blackdog

# Install dependencies
pnpm install

# Copy environment variables
cp .env.example .env
# Edit .env with your API keys (Google, Stripe, Anthropic)

# Start local services (Postgres, Redis, Typesense, MinIO)
docker-compose up -d

# Run database migrations
pnpm db:migrate

# Seed sample data (10 products, 3 models)
pnpm db:seed

# Start all services in development mode
pnpm dev
```

The app will be available at:
- **Web:** http://localhost:3000
- **API:** http://localhost:4001
- **Collab WebSocket:** ws://localhost:4000
- **MinIO Console:** http://localhost:9001 (minioadmin/minioadmin)

### Useful Commands

```bash
pnpm dev          # Start all services (Turbo)
pnpm build        # Build all packages and apps
pnpm lint         # Lint all packages
pnpm test         # Run unit tests
pnpm test:e2e     # Run Playwright E2E tests
pnpm typecheck    # TypeScript type checking
pnpm db:studio    # Open Prisma Studio (database browser)
pnpm db:migrate   # Run pending migrations
pnpm db:seed      # Seed sample data
pnpm format       # Format code with Prettier
pnpm clean        # Clean all build outputs and node_modules
```

---

## Project Structure

```
blackdog/
├── apps/
│   ├── web/              # Next.js frontend (Vercel)
│   ├── api/              # tRPC standalone HTTP server
│   ├── collab/           # Hocuspocus WebSocket server (Yjs)
│   └── worker/           # BullMQ background job processor
├── packages/
│   ├── db/               # Prisma schema, client, migrations, seed
│   ├── api/              # tRPC router definitions (14 routers)
│   ├── types/            # Shared TypeScript types
│   ├── validators/       # Zod input schemas
│   ├── ui/               # Shared React/Tailwind components
│   └── editor-3d/        # React Three Fiber 3D editor
├── scripts/
│   ├── seed.ts           # Database seed script
│   ├── research-capture.ts  # RESEARCH_ONLY vendor research
│   └── blender/          # Headless Blender Python scripts
├── infra/
│   ├── terraform/        # AWS infrastructure as code
│   └── vercel.json       # Vercel frontend config
├── tests/
│   ├── playwright/       # E2E tests
│   └── load/             # Load test scripts
├── docs/                 # Documentation
├── docker-compose.yml    # Local development services
├── Dockerfile.worker     # Blender worker container
├── turbo.json            # Turborepo task configuration
├── pnpm-workspace.yaml   # pnpm workspace config
└── tsconfig.base.json    # Shared TypeScript config
```

---

## Development Workflow

### Branching

- `main` -- production branch, auto-deploys on merge
- Feature branches: `feature/description` (e.g., `feature/fit-check-warnings`)
- Bug fixes: `fix/description`
- Releases are tagged from `main`

### Pull Requests

1. Create a feature branch from `main`
2. Make changes and commit with descriptive messages
3. Push and open a PR against `main`
4. CI runs automatically: lint, typecheck, unit tests, build
5. Preview environment deploys for the PR (Vercel)
6. Get code review and approval
7. Merge to `main` -- production deploy triggers automatically

### CI Pipeline

The GitHub Actions CI pipeline (`.github/workflows/ci.yml`) runs on every push and PR:

1. **Lint** -- ESLint across all packages
2. **Typecheck** -- TypeScript compilation check
3. **Test** -- Vitest unit tests
4. **Build** -- Full production build via Turborepo
5. **E2E** -- Playwright tests against a preview build (on PRs)

---

## Environment Variables

All environment variables are documented in `.env.example`. Copy it to `.env` and fill in your values.

| Variable | Required | Description |
|----------|----------|-------------|
| `DATABASE_URL` | Yes | PostgreSQL connection string |
| `NEXTAUTH_URL` | Yes | NextAuth base URL |
| `NEXTAUTH_SECRET` | Yes | NextAuth encryption secret |
| `GOOGLE_CLIENT_ID` | No | Google OAuth client ID |
| `GOOGLE_CLIENT_SECRET` | No | Google OAuth client secret |
| `GITHUB_CLIENT_ID` | No | GitHub OAuth client ID |
| `GITHUB_CLIENT_SECRET` | No | GitHub OAuth client secret |
| `S3_ENDPOINT` | Yes | S3-compatible storage endpoint |
| `S3_ACCESS_KEY` | Yes | S3 access key |
| `S3_SECRET_KEY` | Yes | S3 secret key |
| `S3_BUCKET` | Yes | S3 bucket name |
| `S3_REGION` | Yes | S3 region |
| `S3_CDN_URL` | Yes | Public CDN URL for assets |
| `REDIS_URL` | Yes | Redis connection string |
| `TYPESENSE_HOST` | Yes | Typesense server host |
| `TYPESENSE_PORT` | Yes | Typesense server port |
| `TYPESENSE_API_KEY` | Yes | Typesense API key |
| `GOOGLE_MAPS_API_KEY` | No | Google Maps/Places/Street View API key |
| `STRIPE_SECRET_KEY` | No | Stripe secret API key |
| `STRIPE_WEBHOOK_SECRET` | No | Stripe webhook signing secret |
| `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` | No | Stripe publishable key (client-side) |
| `ANTHROPIC_API_KEY` | No | Anthropic Claude API key (for AI assistant) |
| `NEXT_PUBLIC_COLLAB_URL` | Yes | WebSocket URL for collaboration server |
| `NEXT_PUBLIC_API_URL` | Yes | tRPC API base URL |
| `API_PORT` | No | API server port (default: 4001) |
| `COLLAB_PORT` | No | Collab WebSocket port (default: 4000) |

---

## Deployment

### Frontend (Vercel)

The Next.js app (`apps/web`) deploys to Vercel with auto-deploy on push to `main`. Configuration is in `infra/vercel.json`.

### API Server (AWS ECS Fargate / GCP Cloud Run)

The tRPC API server (`apps/api`) deploys as a containerized service. Terraform manifests in `infra/terraform/` provision the required infrastructure.

### Collab Server (AWS ECS)

The Hocuspocus WebSocket server (`apps/collab`) runs on ECS with either sticky sessions or Redis pub/sub for horizontal scaling.

### Workers (AWS ECS)

The BullMQ worker (`apps/worker`) runs on ECS with autoscaling based on queue depth. The worker container includes headless Blender for asset pipeline processing.

### Database (AWS RDS / Neon)

PostgreSQL with pgvector extension. Managed via Prisma migrations.

### Supporting Services

- **Redis:** AWS ElastiCache or Upstash
- **S3 + CDN:** AWS S3 with CloudFront distribution
- **Typesense:** Typesense Cloud or self-hosted on EC2

---

## Contributing

1. Fork the repository and create a feature branch
2. Follow the existing code patterns and TypeScript conventions
3. Add tests for new features (unit tests with Vitest, E2E tests with Playwright)
4. Ensure `pnpm lint`, `pnpm typecheck`, and `pnpm test` pass
5. Submit a pull request with a clear description of the changes

### Code Style

- TypeScript strict mode
- ESLint with the project configuration
- Prettier for formatting (run `pnpm format`)
- Tailwind CSS for styling (with `prettier-plugin-tailwindcss`)

---

## License

MIT
