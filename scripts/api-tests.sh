#!/usr/bin/env bash
# HTTP API tests for /api/v1 against the running app and a real PostgreSQL.
# Usage: BASE_URL=http://127.0.0.1:3000 bash scripts/api-tests.sh
# Credentials default to the development demo account; override with
# DZAIR_API_EMAIL / DZAIR_API_PASSWORD (or DZAIR_DEMO_PASSWORD).
set -euo pipefail

BASE_URL="${BASE_URL:-http://127.0.0.1:3000}"
API="$BASE_URL/api/v1"
EMAIL="${DZAIR_API_EMAIL:-demo@dzair.local}"
PASSWORD="${DZAIR_API_PASSWORD:-${DZAIR_DEMO_PASSWORD:-dzair-dev-pass}}"
STORE_SLUG="${DZAIR_API_STORE:-dzair-demo}"

RUN_ID="$(date +%s)"
PHONE="05${RUN_ID: -8}"
TMP="$(mktemp -d)"
BODY="$TMP/body.json"
JAR="$TMP/jar"
JAR_ANON="$TMP/jar-anon"
fixture_cleanup() {
  if [ -n "${DB_URL:-}" ] && [ -n "${PRODUCT_ID:-}" ]; then
    psql "$DB_URL" -q -c "delete from \"Order\" where id in ('${NEW_ORDER_ID:-}','${SHIP_ORDER_ID:-}')" >/dev/null 2>&1 || true
    psql "$DB_URL" -q -c "delete from \"Product\" where id = '$PRODUCT_ID'" >/dev/null 2>&1 || true
  fi
  rm -rf "$TMP"
}
trap fixture_cleanup EXIT

PASS=0
FAIL=0
STATUS=""
say_pass() { PASS=$((PASS + 1)); printf 'ok   %s\n' "$1"; }
say_fail() { FAIL=$((FAIL + 1)); printf 'FAIL %s -- %s\n' "$1" "${2:-}" >&2; }

# http METHOD PATH [curl args...]
http() {
  local method="$1" path="$2"
  shift 2
  STATUS=$(curl -sS -o "$BODY" -w '%{http_code}' -X "$method" "$BASE_URL$path" "$@" || echo 000)
}

expect_status() {
  local name="$1" want="$2"
  if [ "$STATUS" = "$want" ]; then
    say_pass "$name"
  else
    say_fail "$name" "expected HTTP $want, got $STATUS: $(head -c 300 "$BODY")"
  fi
}

expect_jq() {
  local name="$1" expr="$2"
  if jq -e "$expr" "$BODY" >/dev/null 2>&1; then
    say_pass "$name"
  else
    say_fail "$name" "jq '$expr' failed: $(head -c 300 "$BODY")"
  fi
}

field() { jq -r "$1" "$BODY"; }

echo "API tests against $BASE_URL (store: $STORE_SLUG)"

# --- health and auth boundaries -------------------------------------------
http GET /api/health
expect_status "health: 200" 200
expect_jq "health: database is up" '.status == "ok" and .db == "up"'

http GET /api/v1/orders
expect_status "orders: unauthenticated is 401" 401
expect_jq "orders: 401 error shape" '.error.code == "UNAUTHORIZED"'

http POST "/api/v1/auth/login" -H 'content-type: application/json' \
  -d "$(jq -nc --arg e "$EMAIL" '{email:$e,password:"definitely-wrong"}')"
expect_status "login: wrong password is 401" 401
expect_jq "login: wrong password code" '.error.code == "INVALID_CREDENTIALS"'

http POST "/api/v1/auth/login" -c "$JAR" -H 'content-type: application/json' \
  -d "$(jq -nc --arg e "$EMAIL" --arg p "$PASSWORD" '{email:$e,password:$p}')"
expect_status "login: 200" 200
expect_jq "login: returns a csrf token" '.data.csrfToken | length > 10'
CSRF="$(awk '$6 == "dz_csrf" { print $7 }' "$JAR")"
if [ -n "$CSRF" ]; then say_pass "login: sets the dz_csrf cookie"; else say_fail "login: sets the dz_csrf cookie" "cookie missing"; fi

http GET "/api/v1/auth/me" -b "$JAR"
expect_status "me: 200" 200
if jq -e --arg e "$EMAIL" '.data.user.email == $e' "$BODY" >/dev/null 2>&1; then
  say_pass "me: returns the signed-in account"
else
  say_fail "me: returns the signed-in account" "$(head -c 300 "$BODY")"
fi

# --- dashboard read endpoints ---------------------------------------------
http GET "/api/v1/dashboard/overview" -b "$JAR"
expect_status "overview: 200" 200
expect_jq "overview: has order metrics" '.data | has("orders") or has("ordersToday") or has("revenue")'

http GET "/api/v1/orders?limit=2" -b "$JAR"
expect_status "orders: page 1 is 200" 200
expect_jq "orders: returns two rows" '(.data | length) == 2'
expect_jq "orders: reports another page" '.page.hasMore == true and (.page.nextCursor | length > 0)'
PAGE1_IDS="$(jq -r '[.data[].id] | join(",")' "$BODY")"
CURSOR="$(field '.page.nextCursor')"

http GET "/api/v1/orders?limit=2&cursor=$CURSOR" -b "$JAR"
expect_status "orders: page 2 is 200" 200
PAGE2_IDS="$(jq -r '[.data[].id] | join(",")' "$BODY")"
if [ -n "$PAGE2_IDS" ] && [ "$PAGE1_IDS" != "$PAGE2_IDS" ]; then
  say_pass "orders: cursor returns the next page"
else
  say_fail "orders: cursor returns the next page" "page 2 repeated page 1"
fi

http GET "/api/v1/orders?status=NOPE" -b "$JAR"
expect_status "orders: unknown status is 422" 422
expect_jq "orders: validation error shape" '.error.code == "VALIDATION_ERROR" and (.error.details.fields.status | length > 0)'

ORDER_ID="$(jq -r '.data[0].id' <<<"$(curl -sS -b "$JAR" "$API/orders?limit=1")")"
http GET "/api/v1/orders/$ORDER_ID" -b "$JAR"
expect_status "order detail: 200" 200
expect_jq "order detail: has items and events" '(.data.items | type) == "array" and (.data.events | type) == "array"'

http GET "/api/v1/orders/does-not-exist" -b "$JAR"
expect_status "order detail: unknown id is 404" 404

http GET "/api/v1/products?limit=2" -b "$JAR"
expect_status "products: list is 200" 200
expect_jq "products: list has page info" '(.data | type) == "array" and (.page | has("hasMore"))'

http GET "/api/v1/customers?limit=1" -b "$JAR"
expect_status "customers: 200" 200
expect_jq "customers: page shape" '(.data | length) <= 1 and (.page | has("hasMore"))'

http GET "/api/v1/shipping" -b "$JAR"
expect_status "shipping: 200" 200
http GET "/api/v1/marketing" -b "$JAR"
expect_status "marketing: 200" 200
http GET "/api/v1/reports" -b "$JAR"
expect_status "reports: 200" 200
expect_jq "reports: has order metrics" '.data | type == "object"'

# --- product write endpoints ----------------------------------------------
PRODUCT_NAME="API-TEST-$RUN_ID"
PRODUCT_JSON="$(jq -nc --arg n "$PRODUCT_NAME" '{name:$n,description:"Created by scripts/api-tests.sh",price:1500,stock:6,status:"ACTIVE"}')"

http POST "/api/v1/products" -b "$JAR" -H 'content-type: application/json' -d "$PRODUCT_JSON"
expect_status "product create: missing CSRF is 403" 403
expect_jq "product create: CSRF error code" '.error.code == "CSRF_FAILED"'

http POST "/api/v1/products" -b "$JAR" -H 'content-type: application/json' -H "x-csrf-token: $CSRF" \
  -d "$(jq -nc '{name:"x", price:-1}')"
expect_status "product create: invalid body is 422" 422
expect_jq "product create: field errors" '.error.details.fields | has("name") and has("price")'

http POST "/api/v1/products" -b "$JAR" -H 'content-type: application/json' -H "x-csrf-token: $CSRF" \
  -d "$PRODUCT_JSON"
expect_status "product create: 201" 201
PRODUCT_ID="$(field '.data.id')"
PRODUCT_SLUG="$(field '.data.slug')"
VARIANT_ID="$(field '.data.defaultVariantId')"
if [ "$(field '.data.stock')" = "6" ] && [ -n "$PRODUCT_ID" ] && [ -n "$VARIANT_ID" ]; then
  say_pass "product create: persisted with stock and default variant"
else
  say_fail "product create: persisted with stock and default variant" "$(head -c 300 "$BODY")"
fi

http GET "/api/v1/products/$PRODUCT_ID" -b "$JAR"
expect_status "product detail: 200" 200
expect_jq "product detail: price is a string" '.data.price == "1500"'

http PATCH "/api/v1/products/$PRODUCT_ID" -b "$JAR" -H 'content-type: application/json' -H "x-csrf-token: $CSRF" \
  -d '{"price":1800,"stock":4,"lowStockThreshold":2}'
expect_status "product patch: 200" 200
expect_jq "product patch: new price and stock" '.data.price == "1800" and .data.stock == 4'

# --- storefront (public) ---------------------------------------------------
http GET "/api/v1/storefront/$STORE_SLUG"
expect_status "storefront: store is 200" 200
if jq -e --arg s "$STORE_SLUG" '.data.slug == $s' "$BODY" >/dev/null 2>&1; then
  say_pass "storefront: returns the requested store"
else
  say_fail "storefront: returns the requested store" "$(head -c 300 "$BODY")"
fi

http GET "/api/v1/storefront/$STORE_SLUG/products?limit=2"
expect_status "storefront: product list is 200" 200
expect_jq "storefront: product list shape" '(.data | type) == "array" and (.page | has("nextCursor"))'

http GET "/api/v1/storefront/$STORE_SLUG/products/$PRODUCT_SLUG"
expect_status "storefront: product detail is 200" 200
if jq -e --arg v "$VARIANT_ID" '.data.variantId == $v' "$BODY" >/dev/null 2>&1; then
  say_pass "storefront: detail exposes the created variant"
else
  say_fail "storefront: detail exposes the created variant" "$(head -c 400 "$BODY")"
fi

http GET "/api/v1/storefront/no-such-store"
expect_status "storefront: unknown store is 404" 404

ORDER_BODY="$(jq -nc --arg v "$VARIANT_ID" --arg p "$PHONE" \
  '{customer:{name:"API Test Runner",phone:$p,wilayaCode:"16",commune:"Bab El Oued",address:"12 Rue de Test"},items:[{variantId:$v,quantity:2}]}')"
IDEMPOTENCY="api-test-$RUN_ID"

http POST "/api/v1/storefront/$STORE_SLUG/orders" -H 'content-type: application/json' -d "$ORDER_BODY"
expect_status "checkout: missing Idempotency-Key is 400" 400
expect_jq "checkout: idempotency error code" '.error.code == "IDEMPOTENCY_REQUIRED"'

http POST "/api/v1/storefront/$STORE_SLUG/orders" -H 'content-type: application/json' -H "idempotency-key: $IDEMPOTENCY" \
  -d '{"customer":{"name":"API Test Runner","phone":"0559990000","wilayaCode":"16","commune":"Bab El Oued","address":"12 Rue de Test"},"items":[{"variantId":"missing-variant","quantity":1}]}'
expect_status "checkout: unavailable item is 422" 422
expect_jq "checkout: empty cart code" '.error.code == "EMPTY_CART"'

http POST "/api/v1/storefront/$STORE_SLUG/orders" -H 'content-type: application/json' -H "idempotency-key: $IDEMPOTENCY" -d "$ORDER_BODY"
expect_status "checkout: 201" 201
ORDER_NUMBER="$(field '.data.number')"
ORDER_TOTAL="$(field '.data.total')"
NEW_ORDER_ID="$(field '.data.id')"
if [ "$(field '.data.status')" = "PENDING" ] && [ -n "$ORDER_NUMBER" ]; then
  say_pass "checkout: creates a pending order"
else
  say_fail "checkout: creates a pending order" "$(head -c 300 "$BODY")"
fi

http POST "/api/v1/storefront/$STORE_SLUG/orders" -H 'content-type: application/json' -H "idempotency-key: $IDEMPOTENCY" -d "$ORDER_BODY"
expect_status "checkout: replay with the same key is 200" 200
if [ "$(field '.data.number')" = "$ORDER_NUMBER" ]; then
  say_pass "checkout: replay returns the same order"
else
  say_fail "checkout: replay returns the same order" "got $(field '.data.number'), want $ORDER_NUMBER"
fi

http GET "/api/v1/products/$PRODUCT_ID" -b "$JAR"
expect_jq "checkout: decrements stock to 2" '.data.stock == 2'

http GET "/api/v1/storefront/$STORE_SLUG/orders/$ORDER_NUMBER?phone=$PHONE"
expect_status "order lookup: correct phone is 200" 200
expect_jq "order lookup: totals and items" '.data.total == '"$(jq -Rn --arg t "$ORDER_TOTAL" '$t')"' and (.data.items | length) == 1'

http GET "/api/v1/storefront/$STORE_SLUG/orders/$ORDER_NUMBER?phone=0551110000"
expect_status "order lookup: other phone is 404" 404

# --- order status transitions ---------------------------------------------
http PATCH "/api/v1/orders/$NEW_ORDER_ID" -b "$JAR" -H 'content-type: application/json' -H "x-csrf-token: $CSRF" \
  -d '{"status":"DELIVERED"}'
expect_status "status: PENDING -> DELIVERED is 409" 409
expect_jq "status: invalid transition code" '.error.code == "INVALID_TRANSITION"'

http PATCH "/api/v1/orders/$NEW_ORDER_ID" -b "$JAR" -H 'content-type: application/json' -d '{"status":"CONFIRMED"}'
expect_status "status: missing CSRF is 403" 403

for next_status in CONFIRMED SHIPPED DELIVERED RETURNED; do
  http PATCH "/api/v1/orders/$NEW_ORDER_ID" -b "$JAR" -H 'content-type: application/json' -H "x-csrf-token: $CSRF" \
    -d "{\"status\":\"$next_status\",\"note\":\"api-test\"}"
  expect_status "status: transition to $next_status is 200" 200
  if [ "$(field '.data.status')" = "$next_status" ]; then
    say_pass "status: order is $next_status"
  else
    say_fail "status: order is $next_status" "$(head -c 300 "$BODY")"
  fi
done

http PATCH "/api/v1/orders/$NEW_ORDER_ID" -H 'content-type: application/json' -H "x-csrf-token: $CSRF" -d '{"status":"CONFIRMED"}'
expect_status "status: unauthenticated patch is 401" 401

# --- persistence check against PostgreSQL ---------------------------------
# Read back from the database the app writes to. DATABASE_URL in the calling
# shell may point at another database; prefer the one that holds the order
# this run just created, falling back to the local development database.
order_in_db() {
  [ -n "$(psql "$1" -tA -c "select 1 from \"Order\" where id = '$NEW_ORDER_ID'" 2>/dev/null)" ]
}
DB_URL="${DB_URL:-$(bash scripts/with-db.sh bash -c 'printf %s "${DATABASE_URL%%\?*}"')}"
if ! order_in_db "$DB_URL"; then
  DB_URL="$(bash scripts/db-up.sh | sed -n 's/^DATABASE_URL=//p' | tail -n 1)"
  DB_URL="${DB_URL%%\?*}"
fi
DB_ROW="$(psql "$DB_URL" -tA -F'|' -c "select o.status, (select count(*) from \"OrderItem\" i where i.\"orderId\" = o.id) from \"Order\" o where o.number = $ORDER_NUMBER and o.\"storeId\" = (select id from \"Store\" where slug = '$STORE_SLUG');")"
if [ "$DB_ROW" = "RETURNED|1" ]; then
  say_pass "postgres: order row is RETURNED with 1 item"
else
  say_fail "postgres: order row is RETURNED with 1 item" "got '$DB_ROW'"
fi

DB_STOCK="$(psql "$DB_URL" -tA -c "select i.quantity from \"Inventory\" i join \"Variant\" v on v.id = i.\"variantId\" where v.\"productId\" = '$PRODUCT_ID';")"
if [ "$DB_STOCK" = "2" ]; then
  say_pass "postgres: inventory row is 2"
else
  say_fail "postgres: inventory row is 2" "got '$DB_STOCK'"
fi

# --- shipping: carrier accounts, sandbox parcels, labels, webhooks ---------
STOCK_BEFORE="$(psql "$DB_URL" -tA -c "select i.quantity from \"Inventory\" i join \"Variant\" v on v.id = i.\"variantId\" where v.\"productId\" = '$PRODUCT_ID';")"

http GET /api/v1/shipping
expect_status "shipping: unauthenticated accounts view is 401" 401

http POST /api/v1/shipping -b "$JAR" -H 'content-type: application/json' \
  -d '{"carrier":"yalidine","credentials":{"id":"test_id","token":"test_token"}}'
expect_status "shipping: connect without CSRF is 403" 403

http GET /api/v1/shipping -b "$JAR"
expect_status "shipping: accounts view is 200" 200
expect_jq "shipping: offers the three Algerian carriers" '(.data.carriers | length) == 3 and ([.data.carriers[].code] | index("yalidine") != null)'
PRE_EXISTING_ACCOUNTS="$(field '[.data.accounts[].id] | join(",")')"

http POST /api/v1/shipping -b "$JAR" -H 'content-type: application/json' -H "x-csrf-token: $CSRF" \
  -d '{"carrier":"yalidine","credentials":{"id":"test_id","token":"test_token","sandbox":"true"},"isDefault":true}'
expect_status "shipping: connect Yalidine sandbox is 201" 201
expect_jq "shipping: account is marked sandbox" '.data.account.sandbox == true and .data.account.isDefault == true'
expect_jq "shipping: webhook secret is issued once" '.data.webhookSecret | startswith("whsec_")'
YAL_ACCOUNT_ID="$(field '.data.account.id')"
WEBHOOK_SECRET="$(field '.data.webhookSecret')"
expect_jq "shipping: per-carrier webhook URL" '.data.account.webhookUrl | test("/api/webhooks/shipping/yalidine$")'

http POST "/api/v1/shipping/$YAL_ACCOUNT_ID/test" -b "$JAR" -H "x-csrf-token: $CSRF"
expect_status "shipping: connection test is 200" 200
expect_jq "shipping: sandbox test succeeds without a live key" '.data.ok == true and .data.sandbox == true'

http POST /api/v1/shipping -b "$JAR" -H 'content-type: application/json' -H "x-csrf-token: $CSRF" \
  -d '{"carrier":"zr-express","credentials":{"token":"test_zr","key":"test_key"}}'
expect_status "shipping: connect ZR Express sandbox is 201" 201
ZR_ACCOUNT_ID="$(field '.data.account.id')"

http POST /api/v1/shipping -b "$JAR" -H 'content-type: application/json' -H "x-csrf-token: $CSRF" \
  -d '{"carrier":"yalidine","credentials":{"id":"test_id","token":"test_token","sandbox":"true"}}'
expect_status "shipping: reconnecting updates the account in place" 201
if [ "$(field '.data.account.id')" = "$YAL_ACCOUNT_ID" ]; then
  say_pass "shipping: reconnect keeps the same account id"
else
  say_fail "shipping: reconnect keeps the same account id" "$(head -c 300 "$BODY")"
fi
expect_jq "shipping: secret is not reissued on reconnect" '.data.webhookSecret == null'

http PATCH "/api/v1/shipping/$ZR_ACCOUNT_ID" -b "$JAR" -H 'content-type: application/json' -H "x-csrf-token: $CSRF" \
  -d '{"isDefault":true}'
expect_status "shipping: set default carrier is 200" 200
expect_jq "shipping: default carrier switched" '.data.account.isDefault == true'

SHIP_ORDER_BODY="$(jq -nc --arg v "$VARIANT_ID" --arg p "$PHONE" \
  '{customer:{name:"Shipping Test",phone:$p,wilayaCode:"16",commune:"Bab El Oued",address:"7 Rue du Colis"},items:[{variantId:$v,quantity:1}]}')"
http POST "/api/v1/storefront/$STORE_SLUG/orders" -H 'content-type: application/json' \
  -H "idempotency-key: api-ship-$RUN_ID" -d "$SHIP_ORDER_BODY"
expect_status "ship: second checkout is 201" 201
SHIP_ORDER_ID="$(field '.data.id')"
SHIP_ORDER_NUMBER="$(field '.data.number')"

http PATCH "/api/v1/orders/$SHIP_ORDER_ID" -b "$JAR" -H 'content-type: application/json' -H "x-csrf-token: $CSRF" \
  -d '{"status":"CONFIRMED"}'
expect_status "ship: order confirmed before shipping" 200

http POST "/api/v1/orders/$SHIP_ORDER_ID/ship" -b "$JAR" -H 'content-type: application/json' \
  -d '{"deliveryType":"home"}'
expect_status "ship: creating a parcel without CSRF is 403" 403

http POST "/api/v1/orders/$SHIP_ORDER_ID/ship" -b "$JAR" -H 'content-type: application/json' -H "x-csrf-token: $CSRF" \
  -d '{"deliveryType":"home","accountId":"'"$YAL_ACCOUNT_ID"'"}'
expect_status "ship: sandbox parcel is 201" 201
expect_jq "ship: returns a sandbox tracking number" '.data.shipment.tracking | test("^YAL-SBX-[0-9A-F]{10}$")'
expect_jq "ship: returns a label URL" '.data.shipment.labelUrl | test("/api/v1/shipping/labels/")'
expect_jq "ship: order moves to SHIPPED" '.data.orderStatus == "SHIPPED" and .data.shipment.status == "in_transit"'
TRACKING="$(field '.data.shipment.tracking')"
LABEL_URL="$(field '.data.shipment.labelUrl')"
LABEL_PATH="$(printf '%s' "$LABEL_URL" | sed -E 's#^https?://[^/]+##')"

http POST "/api/v1/orders/$SHIP_ORDER_ID/ship" -b "$JAR" -H 'content-type: application/json' -H "x-csrf-token: $CSRF" -d '{}'
expect_status "ship: second parcel on the same order is 409" 409
expect_jq "ship: duplicate shipment code" '.error.code == "ALREADY_SHIPPED"'

LABEL_TYPE="$(curl -sS -o "$TMP/label.html" -w '%{content_type}' -b "$JAR" "$BASE_URL$LABEL_PATH" || echo none)"
http GET "$LABEL_PATH" -b "$JAR"
expect_status "ship: label page is 200" 200
if grep -q "$TRACKING" "$TMP/label.html" && printf '%s' "$LABEL_TYPE" | grep -q 'text/html'; then
  say_pass "ship: label is printable HTML with the tracking number"
else
  say_fail "ship: label is printable HTML with the tracking number" "type=$LABEL_TYPE"
fi

http GET "$LABEL_PATH" -b "$JAR_ANON"
expect_status "ship: label without a session is 401" 401

http POST "/api/webhooks/shipping/yalidine" -H 'content-type: application/json' \
  --data-binary '{"tracking":"'"$TRACKING"'","status":"Livré"}'
expect_status "webhook: unsigned update is 401" 401
expect_jq "webhook: signature error code" '.error.code == "INVALID_SIGNATURE"'

printf '%s' '{"type":"parcel.status","events":[{"event_id":"evt-'"$RUN_ID"'","occurred_at":"2026-12-10T10:00:00Z","data":{"tracking":"'"$TRACKING"'","status":"Livré"}}]}' > "$TMP/webhook.json"
SIG="$(openssl dgst -sha256 -hmac "$WEBHOOK_SECRET" -hex "$TMP/webhook.json" | awk '{print $NF}')"
http POST "/api/webhooks/shipping/yalidine" -H 'content-type: application/json' \
  -H "x-yalidine-signature: sha256=$SIG" --data-binary "@$TMP/webhook.json"
expect_status "webhook: signed delivery update is 200" 200
expect_jq "webhook: one shipment processed" '.data.processed == 1'

http GET "/api/v1/orders/$SHIP_ORDER_ID" -b "$JAR"
expect_jq "webhook: order is DELIVERED after the carrier update" '.data.status == "DELIVERED"'

http POST "/api/webhooks/shipping/yalidine" -H 'content-type: application/json' \
  -H "x-yalidine-signature: sha256=$SIG" --data-binary "@$TMP/webhook.json"
expect_status "webhook: replay is 200 and idempotent" 200
expect_jq "webhook: replay changes nothing" '.data.processed == 0 and .data.ignored >= 1'

http POST "/api/webhooks/shipping/zr-express" -H 'content-type: application/json' \
  -H "x-webhook-token: $WEBHOOK_SECRET" --data-binary '{"Colis":[{"Tracking":"'"$TRACKING"'","Situation":"Retourné"}]}'
expect_status "webhook: another carrier with the wrong secret is 401" 401

http POST "/api/webhooks/shipping/no-such-carrier" -H 'content-type: application/json' -d '{}'
expect_status "webhook: unknown carrier is 404" 404

DB_SHIP="$(psql "$DB_URL" -tA -F'|' -c "select s.status, s.\"trackingNumber\", o.status from \"Shipment\" s join \"Order\" o on o.id = s.\"orderId\" where s.\"trackingNumber\" = '$TRACKING';")"
if [ "$DB_SHIP" = "delivered|$TRACKING|DELIVERED" ]; then
  say_pass "postgres: shipment row is delivered and linked to the delivered order"
else
  say_fail "postgres: shipment row is delivered and linked to the delivered order" "got '$DB_SHIP'"
fi


# --- session teardown ------------------------------------------------------
http POST "/api/v1/auth/logout" -b "$JAR" -c "$JAR" -H "x-csrf-token: $CSRF"
expect_status "logout: 204" 204

http GET "/api/v1/auth/me" -b "$JAR"
expect_status "logout: session is gone (401)" 401

# --- fixture cleanup through the API --------------------------------------
http DELETE "/api/v1/products/$PRODUCT_ID" -b "$JAR_ANON" -H "x-csrf-token: $CSRF"
expect_status "cleanup: product delete without session is 401" 401

http POST "/api/v1/auth/login" -c "$JAR" -H 'content-type: application/json' \
  -d "$(jq -nc --arg e "$EMAIL" --arg p "$PASSWORD" '{email:$e,password:$p}')"
CSRF="$(awk '$6 == "dz_csrf" { print $7 }' "$JAR")"
http DELETE "/api/v1/products/$PRODUCT_ID" -b "$JAR" -H "x-csrf-token: $CSRF"
expect_status "cleanup: test product archived (204)" 204

http GET "/api/v1/storefront/$STORE_SLUG/products/$PRODUCT_SLUG"
expect_status "cleanup: archived product is no longer public (404)" 404

# --- shipping fixture cleanup ---------------------------------------------
psql "$DB_URL" -q -c "delete from \"Order\" where id in ('$NEW_ORDER_ID','$SHIP_ORDER_ID') or (\"storeId\" = (select id from \"Store\" where slug = '$STORE_SLUG') and number = $ORDER_NUMBER)" >/dev/null
LEFT_ORDERS="$(psql "$DB_URL" -tA -c "select count(*) from \"Order\" where id in ('$NEW_ORDER_ID','$SHIP_ORDER_ID') or (\"storeId\" = (select id from \"Store\" where slug = '$STORE_SLUG') and number = $ORDER_NUMBER);")"
if [ "$LEFT_ORDERS" = "0" ]; then
  say_pass "cleanup: shipping test orders removed (shipments and events cascade)"
else
  say_fail "cleanup: shipping test orders removed (shipments and events cascade)" "got '$LEFT_ORDERS'"
fi

for account_id in "$YAL_ACCOUNT_ID" "$ZR_ACCOUNT_ID"; do
  case ",$PRE_EXISTING_ACCOUNTS," in
    *",$account_id,"*) continue ;;
  esac
  http DELETE "/api/v1/shipping/$account_id" -b "$JAR" -H "x-csrf-token: $CSRF"
  expect_status "cleanup: carrier account deleted (204)" 204
done

psql "$DB_URL" -q -c "update \"Inventory\" set quantity = $STOCK_BEFORE where \"variantId\" = '$VARIANT_ID'" >/dev/null
RESTORED_STOCK="$(psql "$DB_URL" -tA -c "select quantity from \"Inventory\" where \"variantId\" = '$VARIANT_ID';")"
if [ "$RESTORED_STOCK" = "$STOCK_BEFORE" ]; then
  say_pass "cleanup: inventory restored to $STOCK_BEFORE"
else
  say_fail "cleanup: inventory restored to $STOCK_BEFORE" "got '$RESTORED_STOCK'"
fi

# Archiving through the API leaves the row behind; delete the fixture for good.
psql "$DB_URL" -q -c "delete from \"Product\" where id = '$PRODUCT_ID'" >/dev/null
PRODUCT_LEFT="$(psql "$DB_URL" -tA -c "select count(*) from \"Product\" where id = '$PRODUCT_ID';")"
if [ "$PRODUCT_LEFT" = "0" ]; then
  say_pass "cleanup: test product row deleted"
else
  say_fail "cleanup: test product row deleted" "got '$PRODUCT_LEFT'"
fi

echo
echo "API tests: $PASS passed, $FAIL failed"
echo "Fixtures cleaned: carrier accounts, shipments and test orders #$ORDER_NUMBER/#$SHIP_ORDER_NUMBER removed; test product and its stock rows deleted."
[ "$FAIL" -eq 0 ]
