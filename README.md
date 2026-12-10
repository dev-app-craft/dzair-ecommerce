# Dzair Ecommerce

Merchant workspace for Algerian e-commerce: orders with explicit statuses, stock that warns before it runs out, delivery pricing by wilaya, and a design system — in Arabic (RTL), French and English.

## Stack

- Next.js 16 (App Router) + React 19 + TypeScript
- Tailwind CSS 4 with a token-based design system (`src/app/globals.css`)
- PostgreSQL 15 + Prisma 6
- next-intl for ar / fr / en
- Auth: email + password (Argon2id), httpOnly sessions, CSRF tokens, per-account rate limiting
- Vitest for unit tests

## Requirements

Node.js 20+, pnpm 9+, PostgreSQL 15 (`initdb`, `pg_ctl` on `PATH` for the bundled dev helper).

## Setup

```bash
pnpm install

# Starts a local cluster on 127.0.0.1:5433 and creates the dzair_dev database.
bash scripts/db-up.sh

pnpm db:migrate      # apply migrations
DZAIR_DEMO_PASSWORD=dzair-dev-pass pnpm db:seed
pnpm dev             # http://localhost:3000
```

`DATABASE_URL` falls back to `postgresql://runner@127.0.0.1:5433/dzair_dev?schema=public`; set it to point at your own database.

## Demo account

`demo@dzair.local` with the password printed by the seed (`dzair-dev-pass` unless you set `DZAIR_DEMO_PASSWORD`). The sign-in page shows it in development only.

New accounts can be created at `/ar/register`, `/fr/register` or `/en/register`.

## Scripts

| Command | Purpose |
| --- | --- |
| `pnpm dev` | Development server (starts the local DB first) |
| `pnpm build` / `pnpm start` | Production build and server |
| `pnpm test` | Vitest unit tests |
| `pnpm typecheck` | `tsc --noEmit` |
| `pnpm design:check` | Token parity + WCAG contrast of the design system |
| `node scripts/check-i18n.mjs` | Locale key parity across ar/fr/en |
| `bash scripts/api-tests.sh` | curl tests for `/api/v1` against the running app and PostgreSQL |
| `pnpm db:migrate` / `pnpm db:seed` | Migrations and demo data |

## HTTP API

A versioned JSON API is served under `/api/v1` for the dashboard (auth, orders, products,
customers, shipping, marketing, reports) and the public storefront (catalogue, checkout, order
lookup). Sign in with `POST /api/v1/auth/login`, keep the cookie jar, and send
`x-csrf-token` on writes.

The full contract, error codes, pagination and copy-paste curl examples are in
[`docs/03-api.md`](docs/03-api.md). Verify it end to end with `bash scripts/api-tests.sh`.

## Layout

```
src/app/[locale]/        routes: dashboard, orders, design system, login, register
src/components/          UI primitives, app shell, auth forms
src/server/auth/         sessions, CSRF, Argon2id hashing, rate limiting
src/server/api/          /api/v1 handlers: auth, orders, products, insights, storefront
src/lib/                 formatting, order status machine, wilaya data
prisma/                  schema, migrations, seed
docs/                    reverse-engineering notes, architecture, API contract
scripts/                 database helper and check scripts
```

## Notes

- No secrets are included: configuration comes from the environment.
- Orders are priced with a per-wilaya delivery table seeded for all 58 wilayas.
- Cash on delivery is the default payment flow.
