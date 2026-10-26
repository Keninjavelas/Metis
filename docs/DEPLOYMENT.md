# Deployment Architecture

Metis deploys as a Next.js frontend on Vercel and a FastAPI service on Render,
with PostgreSQL hosted on Neon's free plan. Neon free projects do not expire;
Render's free Postgres is deleted 30 days after creation, so it is only suitable
for short-lived previews. `render.yaml` is the source of truth for the API
service; `railway.toml` is an alternative container target for the same image.

```mermaid
graph TD
    Developer[Developer / GitHub] -->|push main| Vercel[Vercel — Next.js]
    Developer -->|push main| Render[Render — FastAPI Docker service]
    Vercel -->|API requests| Render
    Render --> Postgres[(PostgreSQL — Neon free)]
```

## Backend (Render)

The blueprint in `render.yaml` builds `infrastructure/docker/api.Dockerfile`.
The image entrypoint runs `alembic upgrade head`, seeds demo data when enabled,
then starts Uvicorn.

### Required environment variables

| Variable | Purpose |
| --- | --- |
| `APP_ENV` | Must be `production`. |
| `DATABASE_URL` | PostgreSQL connection string. Use a Neon free project (no expiry), direct endpoint, with `?sslmode=require`. |
| `JWT_SECRET` | Stable signing secret; rotating it logs everyone out. |
| `METIS_ENCRYPTION_KEY` | Fernet key for BYOK credentials. Required in production; rotating it makes stored keys unreadable. Generate with `python -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"`. |
| `FRONTEND_URL` | Public frontend origin, used for CORS and OAuth redirects. |
| `BACKEND_URL` | Public API origin, used for OAuth callback URLs. |
| `ALLOWED_ORIGINS` | Comma-separated CORS allow-list; must include `FRONTEND_URL`. |
| `TRUST_PROXY_HEADERS` | `true` behind Render/Railway so rate limits, lockouts, and audit logs see the client IP. |
| `PLATFORM_ADMIN_EMAILS` | Comma-separated emails allowed to read every account (the ledger at `/admin/analytics`). Signup only makes you an admin of your own organization, so list the owner's address here. Unset means nobody sees it. |

`render.yaml` sets `TRUST_PROXY_HEADERS=true` and provisions managed Redis. Set
the `sync: false` values in the Render dashboard before the first deploy.

The live service (`srv-d9370jnavr4c73bh01hg`, `https://metis-72f9.onrender.com`)
was created directly in the Render dashboard rather than from this blueprint, so
blueprint edits do not propagate to it. Keep its Dockerfile path
(`infrastructure/docker/api.Dockerfile`), health check (`/ready`), and
environment variables in sync manually.

### Platform account ledger

`GET /admin/accounts` (plus `GET /feedback`) return
every organization, its creator, and its `subscription_tier`. They are gated on
`PLATFORM_ADMIN_EMAILS`, never on the organization `ADMIN` role, because any
visitor who signs up becomes an admin of their own organization.

Settings are read when the process starts, so changing the allow-list needs a
Render redeploy. The frontend reads the ledger's counts from `/admin/accounts`
and shows the "Account ledger" nav entry from the `is_platform_admin` flag, which
`/auth/me` refreshes on every page load, so an already-signed-in owner sees the
entry as soon as the deploy finishes.

Because `SEED_DEMO_DATA=true` creates a demo tenant in the same table as real
signups, those rows carry `is_seeded` (backfilled by revision `e1a7c4d90b32`).
`GET /admin/accounts?include_seeded=false` drops them from the directory. The
summary keeps its inventory counts (`organizations`, `users`, tier mix) platform-wide
and reports `seeded_organizations`, while its traction counts — `pro_or_above` and the
signup windows — never credit the seed, so a seeded ENTERPRISE tenant cannot read as
paying revenue. The ledger page badges those rows and offers a "hide seed data" toggle.

### Database (Neon)

Production uses the Neon free project `metis-prod-sg`
(`morning-breeze-89645388`, `aws-ap-southeast-1` / Singapore), branch
`br-orange-rain-a1ninhf0`, database `neondb`. `DATABASE_URL` is set directly on
the Render service; the blueprint declares it as `sync: false`, so there is no
Render database to provision or expire. Neon's free plan does not expire.

Render's free Postgres is deleted 30 days after creation, so it never backs
production. The temporary `metis-db` instance created during the migration was
removed on 2026-10-25 once the API was confirmed to be reading from Neon; there
is no expiring database resource left to rotate.

Ad-hoc row maintenance that has no API endpoint (for example removing test
organizations from the account ledger) is preceded by a copy-on-write Neon
backup branch, which freezes the pre-change state as the recovery point while
the maintenance itself runs on the production branch.

To recreate this setup elsewhere:

1. Create (or open) a Neon project in the same region as the API service
   (Singapore for the live Render service). Keep the default branch and database.
2. In **Connect**, copy the **direct** connection string — the host without
   `-pooler` — and keep `?sslmode=require`. The pooled endpoint is meant for
   serverless clients; the long-running Uvicorn process uses the direct one.
3. Set `DATABASE_URL` on the Render service. The blueprint declares it as
   `sync: false`, so there is no Render database to provision or expire.
4. Redeploy. The image entrypoint runs `alembic upgrade head`, seeds the guest
   workspace when `SEED_DEMO_DATA=true`, and starts Uvicorn.

Neon's free plan is permanent (not a trial), with 1 GB of storage per project and
a 6-hour restore history. Compute suspends after five minutes of inactivity; the
first query wakes it in roughly a second. Six hours is not a disaster-recovery
window, so keep logical dumps with `scripts/backup.py` for anything that matters.
Migrations are additive and reversible; never point `alembic` at the wrong
branch.

The blueprint requests Render's free web and Key Value plans so it can deploy on
a Hobby workspace without a card. Free web instances spin down after 15 minutes
of idle traffic, Key Value is in-memory only, and `/tmp/metis-artifacts` plus
`/tmp/metis-backups` are ephemeral. Upgrade the service and Key Value plans (and
restore a persistent disk) before relying on this for durable production data.

### Demo workspace

The login page's **Demo workspace** button needs the seeded guest account. The
container entrypoint runs `python -m scripts.seed_guests` on every start; in
production it only does work when `SEED_DEMO_DATA=true`. The blueprint sets it
to `true`. Set it to `false` for a private deployment that should not expose
demo accounts, then redeploy.

Hackathon mode seeds a project into the signed-in demo organization and
requires an Admin or Architect role.

### Billing (Lemon Squeezy)

Paid subscriptions use Lemon Squeezy hosted checkout. The store bills in INR:
Metis Pro is ₹665/month and Metis Team is ₹2,375/month.

The current test-mode store (`506135`) uses:

| Setting | Value |
| --- | --- |
| Pro product / variant | `1468748` / `2290546` |
| Team product / variant | `1468960` / `2290857` |
| Webhook | `145877` → `https://metis-72f9.onrender.com/api/webhooks/lemonsqueezy` |
| Webhook events | `order_created`, `subscription_created`, `subscription_updated`, `subscription_resumed`, `subscription_unpaused`, `subscription_expired`, `subscription_paused` |

Production backend values:

```dotenv
FRONTEND_URL=https://web-five-silk-59.vercel.app
BACKEND_URL=https://metis-72f9.onrender.com
ALLOWED_ORIGINS=https://web-five-silk-59.vercel.app
LEMONSQUEEZY_API_KEY=<from Lemon Squeezy API settings>
LEMONSQUEEZY_STORE_ID=506135
LEMONSQUEEZY_PRO_PRODUCT_ID=1468748
LEMONSQUEEZY_TEAM_PRODUCT_ID=1468960
LEMONSQUEEZY_PRO_VARIANT_ID=2290546
LEMONSQUEEZY_TEAM_VARIANT_ID=2290857
LEMONSQUEEZY_WEBHOOK_SECRET=<webhook signing secret>
```

The API key and signing secret are secrets: set them in the Render dashboard
(they stay `sync: false` in `render.yaml`) and never commit them.

> **Status as of 2026-10-26: not yet activated.** Store `506135` is still in
> **Test mode**. Test-mode checkouts render real hosted pages and fire real
> webhooks, but they do not move money, so nothing on the pricing page can be
> charged today. Activation itself is a store-owner action (identity
> verification, then flipping the store live) and cannot be done from the repo.
> After it completes: copy the Pro and Team products into live mode, replace
> `LEMONSQUEEZY_API_KEY` and the variant IDs with their live counterparts, and
> register a separate live webhook and signing secret.

The backend must be publicly reachable for webhook deliveries. Point the
Lemon Squeezy webhook at `https://<api-host>/api/webhooks/lemonsqueezy` and
subscribe it to the subscription and order events.

- `FRONTEND_URL` is used as the checkout return URL, so it must be the public
  origin. Buyers land on `/settings/billing?checkout=success`, where the UI
  explains that the plan updates when the webhook arrives.
- The webhook verifies `X-Signature` (HMAC-SHA256 of the raw body) and resolves
  the plan from the live variant ID, falling back to checkout metadata.
- Cancelled subscriptions keep paid access until `ends_at`; expired, paused, and
  unpaid subscriptions return the organization to Starter limits.
- Build the Vercel frontend with `NEXT_PUBLIC_ENABLE_BILLING=true`; without it
  the UI labels checkout as unavailable even when the backend is configured.

### Health checks

`GET /ready` returns 200 only when the database (and Redis, in `celery` mode)
responds; it returns 503 otherwise. Render uses this as the health check path.

## Frontend (Vercel)

Set the Vercel project root to `apps/web` and configure these build-time
variables (redeploy after changing them, since Next.js inlines them):

| Variable | Example |
| --- | --- |
| `NEXT_PUBLIC_API_BASE_URL` | `https://metis-72f9.onrender.com` |
| `NEXT_PUBLIC_APP_URL` | `https://web-five-silk-59.vercel.app` |
| `NEXT_PUBLIC_ENABLE_BILLING` | `true` — the backend has Lemon Squeezy configured |

`vercel.json` keeps the monorepo build pointed at `apps/web`.

## Railway (alternative)

`railway.toml` builds the same Docker image and uses `/ready` as the health
check. The image entrypoint runs migrations and the demo seed before starting
Uvicorn. Configure the same environment variables in the Railway dashboard.
If `WORKFLOW_EXECUTION_MODE=celery`, add a second service that runs
`celery -A app.worker.celery_app worker`.

## Post-deploy verification

1. `curl -fsS https://<api-host>/ready` returns `{"status":"ok"}`.
2. Sign in with the demo account or create a new account.
3. Open a project, run the pipeline, and confirm the streaming console reaches
   `COMPLETED`.
4. Open **Settings → Guardian**, save a schedule, and confirm it survives a
   reload.
5. Confirm `SEED_DEMO_DATA` matches the intended demo posture.
6. Sign in as an address in `PLATFORM_ADMIN_EMAILS` and open `/admin/analytics`;
   the ledger must list the organization you just created. Sign in as anybody
   else and confirm the entry and `GET /admin/accounts` are both absent/403.
7. Open **Settings → Account** and change the password, then sign in again with
   the new one.
8. Start a checkout from `/pricing` and expect a **test-mode** page; live billing
   is not enabled yet.

See [launch-checklist.md](./launch-checklist.md#open-items) for the work that is
still outstanding and owned outside this repository.
