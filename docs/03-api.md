# Dzair Ecommerce — HTTP API (v1)

Base path: `/api/v1`. All request and response bodies are JSON (`content-type: application/json`).
The store is resolved from the signed-in user's membership; the storefront routes take the store
slug in the path and are public.

The API is implemented as Next.js route handlers under `src/app/api/v1/`. Handlers are thin; the
contract logic lives in `src/server/api/`: `http.ts` (errors, auth, CSRF, pagination), `auth.ts`,
`orders.ts`, `products.ts`, `insights.ts`, `storefront.ts`.

## Authentication

Sessions are cookie-based (`dz_session`), created by `POST /api/v1/auth/login`.

1. `POST /api/v1/auth/login` with `{ "email", "password" }`. On success it sets `dz_session` and
   `dz_csrf` cookies and returns the CSRF token in the body.
2. Send the cookie jar (`-b`) on every request.
3. Every write (`POST`, `PATCH`, `DELETE`) must also send `x-csrf-token` with the value of the
   `dz_csrf` cookie. A missing or mismatched token is `403 CSRF_FAILED`.

Sign-in is throttled per IP + email (5 attempts per hour); a successful sign-in clears the counter.
Checkout is throttled per phone number (10 orders per 10 minutes).

## Error shape

```json
{ "error": { "code": "VALIDATION_ERROR", "message": "Request validation failed",
             "details": { "fields": { "price": "Too small: expected number to be >0" } } } }
```

| Status | Code | When |
| --- | --- | --- |
| 400 | `INVALID_JSON`, `IDEMPOTENCY_REQUIRED` | Malformed body, checkout without an idempotency key |
| 401 | `UNAUTHORIZED`, `INVALID_CREDENTIALS` | No session, bad email/password |
| 403 | `FORBIDDEN`, `CSRF_FAILED` | Role lacks the permission, CSRF header missing/mismatched |
| 404 | `NOT_FOUND`, `STORE_NOT_FOUND`, `PRODUCT_NOT_FOUND` | Unknown resource |
| 409 | `INVALID_TRANSITION`, `OUT_OF_STOCK` | Status change not allowed, stock ran out |
| 422 | `VALIDATION_ERROR`, `EMPTY_CART`, `BELOW_MINIMUM` | Invalid input, priced cart empty or below the minimum |
| 429 | `RATE_LIMITED` | Login or checkout throttle hit (`details.retryAfterSeconds`) |
| 500 | `INTERNAL_ERROR` | Unexpected failure; nothing was partially written |

## Pagination

List endpoints take `limit` (1–100, default 20) and `cursor` (the last `id` of the previous page)
and return:

```json
{ "data": [ ... ], "page": { "hasMore": true, "nextCursor": "cmx..." } }
```

Lists are ordered by `createdAt desc, id desc`. Send `cursor` back unchanged; `null` means the end.

## Dashboard endpoints

All require a session. Permissions are enforced per role (`src/server/auth/rbac.ts`).

| Method | Path | Permission | Notes |
| --- | --- | --- | --- |
| GET | `/api/v1/dashboard/overview` | `reports:read` | KPI summary for the dashboard |
| GET | `/api/v1/orders?status=&limit=&cursor=` | `orders:read` | `status` is one of `PENDING…CANCELLED` |
| GET | `/api/v1/orders/{id}` | `orders:read` | Items, totals, customer, status events |
| PATCH | `/api/v1/orders/{id}` | `orders:write` | `{status, note?}`, transitions only |
| GET | `/api/v1/products?status=&limit=&cursor=` | `products:read` | Soft-deleted rows are excluded |
| POST | `/api/v1/products` | `products:write` | Creates product + default variant + inventory |
| GET | `/api/v1/products/{id}` | `products:read` | One product with variants and stock |
| PATCH | `/api/v1/products/{id}` | `products:write` | Partial update; stock changes write an adjustment |
| DELETE | `/api/v1/products/{id}` | `products:write` | Soft delete (archives and hides) |
| GET | `/api/v1/customers?limit=&cursor=` | `customers:read` | Order count, spend, last order |
| GET | `/api/v1/shipping` | `shipping:read` | Carriers and shipment counts |
| GET | `/api/v1/marketing` | `marketing:read` | Promotions and campaign summary |
| GET | `/api/v1/reports` | `reports:read` | 30-day revenue/order metrics and 7-day bars |

Allowed order transitions: `PENDING → CONFIRMED|CANCELLED`, `CONFIRMED → SHIPPED|CANCELLED`,
`SHIPPED → DELIVERED|RETURNED`, `DELIVERED → RETURNED`. Anything else is `409`.

Product create body:

```json
{ "name": "Coffee grinder", "description": "", "price": 4500,
  "compareAtPrice": null, "stock": 12, "lowStockThreshold": 5, "status": "DRAFT" }
```

`price`, `compareAtPrice` and totals are integer DZD in requests and decimal strings in responses.

## Storefront endpoints (public)

| Method | Path | Notes |
| --- | --- | --- |
| GET | `/api/v1/storefront/{slug}` | Store profile |
| GET | `/api/v1/storefront/{slug}/products?limit=&cursor=` | Active products, newest first |
| GET | `/api/v1/storefront/{slug}/products/{productSlug}` | Product detail incl. `variantId` and stock |
| POST | `/api/v1/storefront/{slug}/orders` | Checkout; requires `Idempotency-Key` |
| GET | `/api/v1/storefront/{slug}/orders/{number}?phone=` | Order status; phone must match the buyer |

Checkout body:

```json
{ "customer": { "name": "Amine B", "phone": "0551234567", "wilayaCode": "16",
                "commune": "Bab El Oued", "address": "12 Rue des Oliviers", "note": "" },
  "items": [ { "variantId": "cmx...", "quantity": 2 } ] }
```

`201` on a new order, `200` on an idempotent replay of the same key. Pricing (subtotal, shipping,
discount, total) is computed server-side from the store settings; the client sends no prices.
Stock is decremented inside the same transaction as the order, and a sold-out line returns
`409 OUT_OF_STOCK` without creating the order.

## curl examples

Sign in and keep the cookies:

```bash
curl -s -c /tmp/dzair.jar -X POST http://localhost:3000/api/v1/auth/login \
  -H 'content-type: application/json' \
  -d '{"email":"demo@dzair.local","password":"dzair-dev-pass"}'

CSRF=$(awk '$6 == "dz_csrf" { print $7 }' /tmp/dzair.jar)
```

Current account, dashboard and reports:

```bash
curl -s -b /tmp/dzair.jar http://localhost:3000/api/v1/auth/me
curl -s -b /tmp/dzair.jar http://localhost:3000/api/v1/dashboard/overview
curl -s -b /tmp/dzair.jar 'http://localhost:3000/api/v1/reports'
```

Orders with pagination, a detail, and a status change:

```bash
curl -s -b /tmp/dzair.jar 'http://localhost:3000/api/v1/orders?limit=5&status=PENDING'
curl -s -b /tmp/dzair.jar http://localhost:3000/api/v1/orders/<order-id>
curl -s -b /tmp/dzair.jar -X PATCH http://localhost:3000/api/v1/orders/<order-id> \
  -H 'content-type: application/json' -H "x-csrf-token: $CSRF" \
  -d '{"status":"CONFIRMED","note":"paid by phone"}'
```

Create, update and archive a product:

```bash
curl -s -b /tmp/dzair.jar -X POST http://localhost:3000/api/v1/products \
  -H 'content-type: application/json' -H "x-csrf-token: $CSRF" \
  -d '{"name":"Coffee grinder","price":4500,"stock":12,"status":"ACTIVE"}'

curl -s -b /tmp/dzair.jar -X PATCH http://localhost:3000/api/v1/products/<product-id> \
  -H 'content-type: application/json' -H "x-csrf-token: $CSRF" \
  -d '{"price":4200,"stock":8}'

curl -s -b /tmp/dzair.jar -X DELETE http://localhost:3000/api/v1/products/<product-id> \
  -H "x-csrf-token: $CSRF" -o /dev/null -w '%{http_code}\n'
```

Storefront: browse and place an order (the idempotency key makes retries safe):

```bash
curl -s http://localhost:3000/api/v1/storefront/dzair-demo
curl -s 'http://localhost:3000/api/v1/storefront/dzair-demo/products?limit=10'
curl -s http://localhost:3000/api/v1/storefront/dzair-demo/products/<product-slug>

curl -s -X POST http://localhost:3000/api/v1/storefront/dzair-demo/orders \
  -H 'content-type: application/json' -H 'idempotency-key: order-abc-123' \
  -d '{"customer":{"name":"Amine B","phone":"0551234567","wilayaCode":"16",
        "commune":"Bab El Oued","address":"12 Rue des Oliviers"},
       "items":[{"variantId":"<variant-id>","quantity":2}]}'

curl -s 'http://localhost:3000/api/v1/storefront/dzair-demo/orders/17?phone=0551234567'
```

Health probe (no auth):

```bash
curl -s http://localhost:3000/api/health
# {"status":"ok","db":"up"}
```

## Tests

`scripts/api-tests.sh` exercises every endpoint above with curl against the running app and its
PostgreSQL database, then reads the order and inventory rows back with `psql` to prove persistence.

```bash
BASE_URL=http://localhost:3000 bash scripts/api-tests.sh
```

It creates one `API-TEST-<timestamp>` product and one order for phone `05…`, then archives the
product through the API. The returned order is left in place as an inspection fixture and named in
the script output.
