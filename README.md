# ORO storefront

Next.js store for India (INR): catalog, bag, free-gift offer, cash on delivery and
Razorpay checkout, customer accounts, wishlist. Deployed to Cloudflare Workers.

- **Firebase Authentication** signs customers in.
- **Supabase (Postgres)** holds products, stock, profiles and orders. Only server routes talk to it.
- **Razorpay** takes online payments. The server computes every amount.

## Run locally

```bash
pnpm install
cp .env.example .env.local   # then fill it in
pnpm dev
```

## Database

Run these in the Supabase SQL editor, in this order (also listed in `supabase/migrations.txt`):

1. `setup.sql`
2. `customer-accounts.sql`
3. `order-lifecycle.sql`
4. `razorpay-integration.sql`
5. `add-product-gallery-images.sql`
6. `product-size-guide-and-cod-whatsapp.sql`
7. `wishlist.sql`
8. `firebase-auth-migration.sql`
9. `firebase-customer-account.sql`
10. `storefront-hardening.sql`

**Upgrading an existing database:** run only `storefront-hardening.sql`. It is safe to run more
than once. Do this **before** deploying the new code, and do not re-run older files afterwards,
because some of them would restore the old order function.

`admin-dashboard-access.sql`, `admin-store-compatibility.sql` and `remove-storefront-admin.sql`
belong to the separate admin app (see `README-ADMIN-INTEGRATION.md`).

## Services

**Firebase:** enable Email/Password sign-in and add your domain under Authorized domains.

**Razorpay:** turn on automatic capture. Add a webhook to `https://YOUR_DOMAIN/api/webhooks/razorpay`
with the events `payment.captured`, `order.paid`, `refund.processed` and `refund.failed`, using the
same secret as `RAZORPAY_WEBHOOK_SECRET`.

## Deploy (Cloudflare)

`NEXT_PUBLIC_*` values are compiled into the site, so set them as **build** variables. The others
are **runtime** variables or secrets.

```bash
pnpm run deploy   # "pnpm deploy" on its own is a different pnpm command
```

## Checks

```bash
pnpm typecheck
pnpm test        # pricing, bag and redirect rules
pnpm test:db     # every migration on an empty Postgres, plus order behaviour
```

## Store rules

Shipping is free from ₹699 (otherwise ₹150). One complimentary gift from ₹999. The numbers live in
`lib/promotions.ts` and in `storefront-hardening.sql`; a test fails if they differ.

## Before taking real orders

- Publish privacy, terms and refund/cancellation policy pages. Razorpay asks for them at activation.
- Confirm that `hello@oro.store`, the WhatsApp number in the order confirmation page and
  `NEXT_PUBLIC_SITE_URL` are really yours.
- Add rate limiting for `/api/*` (a Cloudflare WAF rule is enough).
- Unpaid online orders keep their stock reserved until the customer or a staff member cancels them.

## Optional Redis cache

Create a free database at Upstash, then add `UPSTASH_REDIS_REST_URL` and
`UPSTASH_REDIS_REST_TOKEN` as **secrets** on the Cloudflare Worker. The catalogue is
then cached for 60 seconds, so product edits can take up to a minute to appear.
Checkout always reads the database. Without these variables nothing changes.

## Operations

Run `supabase/operations.sql` once in the Supabase SQL editor. Until then the shop works, but rate limits, latency metrics, the job queue and staff roles stay off.

- **Rate limits** are per IP and per route, counted in Redis if configured, otherwise Postgres.
- **Job queue**: add a `CRON_SECRET` Worker secret to queue Razorpay webhooks. A cron trigger retries failures every 5 minutes, for about a day.
- **Staff roles**: add a row to `admin_users`. `GET /api/admin/metrics` shows p50/p95/p99 per route; `GET`/`POST /api/admin/jobs` lists and retries failed jobs. Send a Firebase ID token as `Authorization: Bearer`.
- **Logs** are one JSON object per line with `requestId` and `traceId`. Cloudflare traces are on; set `OTEL_EXPORTER_OTLP_ENDPOINT` to also export elsewhere.
- **Tests**: `pnpm test`, `pnpm test:integration`, `pnpm test:db`.

Cloudflare Workers already balances load and scales out. Servers keep no customer state; circuit breakers are per instance.
