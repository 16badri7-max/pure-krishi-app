# Pure Krishi Admin Application (`admin-app`)

Standalone enterprise Operations & Supply Control portal for Pure Krishi, connected directly to the shared Pure Krishi Supabase PostgreSQL database, Supabase Auth, Supabase Storage, and NestJS Backend (`apps/backend`).

## Role-Based Access Control (5 Roles)
Only active `profiles` rows with one of these roles can authenticate:
- `super_admin` — Full executive governance across all 15 modules, RBAC, finance, and settings.
- `operations_admin` — Daily customer, farmer, catalogue, order, finance, and audit oversight.
- `warehouse_staff` — Cold-chain warehouses, stock approval queue, inventory adjustments, and order packing.
- `agricultural_expert` — Farmer/farm verification, crop health, quality inspections, and AI escalations.
- `delivery_partner` — Order fulfilment dispatch tracking and delivery status updates.

## Environment Variables
Copy `.env.example` to `.env` locally or configure in a **separate** Vercel project (with **Root Directory** set to `admin-app`):

- `VITE_SUPABASE_URL` — Shared Pure Krishi Supabase URL
- `VITE_SUPABASE_ANON_KEY` — Shared Pure Krishi Supabase anon/publishable key
- `VITE_API_URL` *(optional)* — Shared NestJS Backend URL (`apps/backend`)
- `VITE_AI_URL` *(optional)* — Shared FastAPI AI Service URL (`apps/ai-service`)

> **Important:** Deploy `admin-app` as its own Vercel project (Root Directory: `admin-app`). Do **not** overwrite the existing Customer/Farmer deployment at `https://pure-krishi-app.vercel.app/`.

## Database Migration
Apply `supabase/migrations/002_admin_rbac_and_features.sql` in the shared Supabase project after `schema.sql` and `001_upgrade.sql`.

## Local Scripts
- `npm run dev` — Start local Admin dev server (`http://localhost:5176`)
- `npm test` — Run Vitest RBAC & cross-portal sync suites
- `npm run build` — Type-check and build production bundle into `dist/`
