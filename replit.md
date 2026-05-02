# Workspace

## Overview

pnpm workspace monorepo using TypeScript. Each package manages its own dependencies.

## Stack

- **Monorepo tool**: pnpm workspaces
- **Node.js version**: 24
- **Package manager**: pnpm
- **TypeScript version**: 5.9
- **API framework**: Express 5
- **Database**: PostgreSQL + Drizzle ORM
- **Validation**: Zod (`zod/v4`), `drizzle-zod`
- **API codegen**: Orval (from OpenAPI spec)
- **Build**: esbuild (CJS bundle)

## Key Commands

- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)
- `pnpm --filter @workspace/api-server run dev` — run API server locally

See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details.

## Artifacts

### flip-finder (React + Vite frontend, preview path: `/`)
Pages: Dashboard, AI Deal Finder (`/ai-search`), Find Properties (`/find`), My Properties, Property Detail, Keywords, Search Profiles.

### api-server (Express 5 backend, preview path: `/api`)
Routes:
- `/api/properties` — CRUD for tracked properties
- `/api/keywords` — keyword management
- `/api/search-profiles` — saved search profiles
- `/api/property-search/autocomplete` — Rightmove location autocomplete
- `/api/property-search/for-sale` — Rightmove property search
- `/api/ai-search` — SSE endpoint: AI-powered natural language search + scoring

## AI Deal Finder Feature
Uses OpenAI (via Replit AI Integrations) to:
1. Parse natural language queries (e.g. "Yorkshire within 20 miles") into search parameters
2. Fetch properties from Rightmove API
3. Enrich each property with free public data:
   - Police.uk API — crime rates
   - OpenStreetMap Overpass API — distances to supermarkets, schools, hospitals, A-roads, motorways
4. AI listing analysis — deal signals, red flags, investor summary
5. Composite score 0–100 with letter grade (A–F)
Results streamed via SSE.

## External APIs
- Rightmove (via RapidAPI) — requires `RAPIDAPI_KEY` env var
- OpenAI — via Replit AI Integrations (`AI_INTEGRATIONS_OPENAI_BASE_URL`, `AI_INTEGRATIONS_OPENAI_API_KEY`)
- Police.uk — free, no key required
- OpenStreetMap Overpass — free, no key required
- Nominatim geocoding — free, no key required (1 req/sec rate limit)
