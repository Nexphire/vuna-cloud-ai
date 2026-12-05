# VunaCloud AI

An agro-intelligence and harvest marketplace demo connecting Zimbabwean farmers and bulk buyers.

## Run & Operate

- `pnpm --filter @workspace/api-server run dev` — run the API server (port 5000)
- `pnpm --filter @workspace/vuna-cloud-ai run dev` — run the VunaCloud AI web app
- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from the OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)
- Required environment: `DATABASE_URL`; managed AI analysis also uses the Replit OpenAI integration.

## Stack

- pnpm workspaces, Node.js 24, TypeScript 5.9
- API: Express 5
- DB: PostgreSQL + Drizzle ORM
- Validation: Zod (`zod/v4`), `drizzle-zod`
- API codegen: Orval (from OpenAPI spec)
- Build: esbuild (CJS bundle)

## Where things live

- `artifacts/vuna-cloud-ai/` — React/Vite dashboard and map, market, alerts, and listing flows
- `artifacts/api-server/src/routes/` — Express API routes; `src/lib/environment.ts` contains weather and satellite lookups
- `lib/db/src/schema/` — PostgreSQL/Drizzle schema
- `lib/api-spec/openapi.yaml` — API contract; generated client code lives in `lib/api-client-react/`
- `artifacts/api-server/src/lib/seedDemoData.ts` — idempotent Zimbabwe demo profiles and records

## Architecture decisions

- Demo records are synthetic and are labeled as examples; prices and harvest volumes are not verified offers.
- Weather lookups use MET Norway with a three-hour cache and visible CC BY 4.0 attribution.
- NDVI uses Sentinel-2 imagery discovered through Earth Search and sampled at a plot's GPS point; it is not a field-wide measurement.
- AI image analysis is an explicit user action, uses the managed OpenAI integration, consumes Replit credits, and does not persist the uploaded image.
- The map uses Leaflet with OpenStreetMap tiles and visible attribution.

## Product

- Switch between seeded farmer and buyer profiles in a clearly marked demo.
- Review farm plots on an interactive map, with live weather and satellite point readings.
- Filter regional pest alerts, open an alert for details, request an AI-supported image assessment, and ask the crop assistant follow-up questions.
- Farmers place plots by clicking the map and keep a plot journal (statistics, photos, developments, issues, measurements).
- Browse expected harvests by crop, province, search text, and harvest date; farmer profiles can create and update listings.
- Settings page switches the whole UI between English and chiShona (saved per device; `?lang=sn` link also works). AI assessment and assistant answers follow the chosen language.
- 7-day area forecast (MET Norway daily summary with farming hints) on Overview (pick a plot or province) and per plot.

## User preferences

The approved MVP sequence was UI with realistic Zimbabwean demo data, database persistence, then AI analysis and live weather/NDVI integrations.

## Gotchas

- This is a prototype: APIs currently have no authentication or ownership enforcement. Do not use real farm or buyer data until access control is added.
- Uploaded crop images are temporary and not stored; pest alert records retain the assessment text only.
- Plot journal photos are bundled sample images in the web app's public/plot-photos folder. Real photo uploads need sign-in plus App Storage, so users can only add text updates and measurements for now.
- Demo data expansion (extra farmers, plots, journal entries, listings) lives in `artifacts/api-server/src/lib/seedDemoExpansion.ts` and is idempotent.
- Shona mode: wrap every new UI string in `t('English text')` and add the Shona to `src/lib/shona.ts`; values stored in English (crops, stages, soils, statuses) are displayed through `t()` too. User-typed and seeded notes are not translated.
- OpenAI image analysis should only be called after an explicit user request because it consumes Replit credits.

## Pointers

- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details
