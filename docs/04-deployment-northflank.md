# Deployment: Northflank + Neon PostgreSQL + Cloudflare R2

The app ships as a single Next.js standalone container. PostgreSQL lives on Neon,
media lives on Cloudflare R2, and Northflank runs the container, health checks and
releases.

## Build and release pipeline

| Stage | What happens |
| --- | --- |
| Image build | `Dockerfile` installs with pnpm from the lockfile, runs `prisma generate`, builds Next.js with `output: "standalone"`, then assembles a runtime image with production dependencies only. |
| Migration | The entrypoint runs `prisma migrate deploy` when `RUN_MIGRATIONS=true`, against `DIRECT_URL`. Alternatively, leave it `false` and configure the same command as the Northflank release/pre-deploy command. |
| Start | `node server.js` on `0.0.0.0:${PORT:-3000}` as the non-root `nextjs` user (uid 1001). |
| Health | `GET /api/health` returns `200 {"status":"ok","db":"up"}` when PostgreSQL answers, `503` otherwise. It backs the Docker `HEALTHCHECK` and the Northflank health check. |
| Rollback | Redeploy the previous image tag from the Northflank build history. Migrations are forward-only, so only roll back images built against a schema the current database still satisfies; otherwise ship a new forward migration. |

Locally:

```bash
docker build -t dzair-ecommerce .
docker run --rm -p 3000:3000 --env-file .env dzair-ecommerce
curl -fsS http://127.0.0.1:3000/api/health
```

## 1. Neon PostgreSQL

Create a project and copy both connection strings from **Connect**:

- `DATABASE_URL` - pooled host (`...-pooler...`), used by the app. Keep
  `sslmode=require` and `pgbouncer=true`; add `connect_timeout=15`.
- `DIRECT_URL` - direct host, used only by `prisma migrate deploy`. Pooled
  connections cannot run migrations reliably.

`prisma/schema.prisma` reads both (`url = env("DATABASE_URL")`,
`directUrl = env("DIRECT_URL")`). Create the schema once:

```bash
DATABASE_URL=... DIRECT_URL=... pnpm exec prisma migrate deploy
pnpm exec prisma db seed   # optional demo data
```

## 2. Cloudflare R2

1. Create a bucket (for example `dzair-media`).
2. Create an R2 API token with **Object Read & Write** scoped to that bucket.
   Use the S3 credentials, not the global API key: `R2_ACCESS_KEY_ID` and
   `R2_SECRET_ACCESS_KEY`. `R2_ACCOUNT_ID` is the Cloudflare account id.
3. Optional: connect a custom domain or enable the `r2.dev` public URL and set
   `R2_PUBLIC_URL`. Without it, `publicObjectUrl()` returns a one-hour presigned
   URL instead of a permanent link.
4. Allow `GET`/`PUT` from the site origin if browsers upload directly.

`src/lib/storage/r2.ts` is the only place that talks to R2. It presigns with
SigV4 and needs no extra SDK:

```ts
import { isR2Configured, uploadObject, publicObjectUrl, deleteObject } from "@/lib/storage/r2";

if (isR2Configured()) {
  const { url } = await uploadObject(`products/${productId}.webp`, bytes, "image/webp");
  await deleteObject(`labels/${shipmentId}.pdf`);
}
const label = publicObjectUrl(`labels/${shipmentId}.pdf`); // null when R2 is unset
```

Key convention: `products/...` for catalogue images, `labels/...` for carrier
labels, `imports/...` for bulk feeds.

## 3. Northflank service

1. **Create service -> Build from repository**, choose this repo, Dockerfile
   build, port `3000`, HTTP health check `/api/health`.
2. Add the variables below as secret/environment variables (secret group
   `dzair-production`). Do not put them in the image or the repository.
3. Set the instance count to at least 2 for zero-downtime rolling deploys; the
   app is stateless (sessions live in PostgreSQL).
4. Deploy. The first boot applies migrations when `RUN_MIGRATIONS=true`.

### Environment variables

| Variable | Required | Notes |
| --- | --- | --- |
| `DATABASE_URL` | yes | Neon pooled connection string. |
| `DIRECT_URL` | yes | Neon direct connection string, used by migrations. |
| `NEXT_PUBLIC_APP_URL` | yes | `https://` origin of the site; baked into links at runtime. |
| `APP_URL` | yes | Server-side origin for shipping webhook and sandbox label URLs. |
| `SHIPPING_CREDENTIAL_KEY` | yes in production | 32+ random bytes, base64. Encrypts carrier credentials (AES-256-GCM). Rotating it invalidates stored credentials. |
| `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME` | for media | R2 credentials and bucket. |
| `R2_PUBLIC_URL` | no | Public bucket domain; presigned URLs are used when unset. |
| `PORT` | no | Defaults to `3000`. |
| `NODE_ENV` | yes | `production`. |
| `RUN_MIGRATIONS` | no | `true` to migrate on boot, `false` (default) when Northflank runs the release step. |
| `DZAIR_DEMO_PASSWORD` | seed only | Password for the demo owner created by `prisma db seed`. |

Sessions and CSRF do not need an environment secret: session tokens are random
32-byte values whose SHA-256 hash is stored in PostgreSQL, and the CSRF token is
a per-session random value compared against the `x-csrf-token` header. The only
application encryption secret is `SHIPPING_CREDENTIAL_KEY`.

## 4. Operations

- **Migrations**: `prisma migrate deploy` is idempotent; running it from the
  entrypoint on every boot is safe, but a dedicated release step keeps boot time
  short when several replicas start together.
- **Backups**: enable Neon point-in-time restore and keep R2 object versioning on.
- **Scale**: the SSE endpoint `/api/orders/stream` holds one connection per open
  dashboard tab; size replicas and Northflank request timeouts accordingly.
- **Smoke test after deploy**:

```bash
curl -fsS https://<service>.northflank.app/api/health
curl -fsS -o /dev/null -w '%{http_code}\n' https://<service>.northflank.app/ar
```
