# Nova Horizon

Monorepo for the Nova Horizon website and platform.

- `apps/web`: Next.js website
- `apps/api`: NestJS API backed by Postgres (Neon)
- `docs/ARCHITECTURE.md`: stack decisions and blueprint status
- `render.yaml`: Render deployment for both services

## Local development

1. Use Node.js 26 LTS and start Postgres; set `DATABASE_URL` in `apps/api/.env` (see `apps/api/.env.example`).
2. Apply the schema: `cd apps/api && npm ci && npm run db:migrate`
3. Check the API: `npm run typecheck && npm run build`, then start it with `npm run start:dev` (port 4000)
4. In another terminal: `cd apps/web && npm ci && npm run dev` (port 3000). `/api/v1/*` is proxied to the API.

## Deploy

Connect the repository to Render using `render.yaml`, then set the secrets marked `sync: false` in the Render dashboard.
"# my" 
"# my" 
"# my" 
