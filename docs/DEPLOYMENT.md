# Deployment Architecture

Metis deploys as a Next.js frontend on Vercel and a FastAPI service on Render,
with PostgreSQL provided either by Neon or by Render's managed Postgres.
`render.yaml` is the source of truth for the API service; `railway.toml` is an
alternative container target for the same image.

```mermaid
graph TD
    Developer[Developer / GitHub] -->|push main| Vercel[Vercel — Next.js]
    Developer -->|push main| Render[Render — FastAPI Docker service]
    Vercel -->|API requests| Render
    Render --> Postgres[(PostgreSQL — Neon or Render)]
```

## Backend (Render)

The blueprint in `render.yaml` builds `infrastructure/docker/api.Dockerfile`.
The image entrypoint runs `alembic upgrade head`, seeds demo data when enabled,
then starts Uvicorn.

### Required environment variables

| Variable | Purpose |
| --- | --- |
| `APP_ENV` | Must be `production`. |
| `DATABASE_URL` | PostgreSQL connection string (Neon or Render Postgres). |
| `JWT_SECRET` | Stable signing secret; rotating it logs everyone out. |
| `METIS_ENCRYPTION_KEY` | Fernet key for BYOK credentials. Required in production; rotating it makes stored keys unreadable. Generate with `python -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"`. |
| `FRONTEND_URL` | Public frontend origin, used for CORS and OAuth redirects. |
| `BACKEND_URL` | Public API origin, used for OAuth callback URLs. |
| `ALLOWED_ORIGINS` | Comma-separated CORS allow-list; must include `FRONTEND_URL`. |
| `TRUST_PROXY_HEADERS` | `true` behind Render/Railway so rate limits, lockouts, and audit logs see the client IP. |

`render.yaml` sets `TRUST_PROXY_HEADERS=true` and provisions managed Redis. Set
the `sync: false` values in the Render dashboard before the first deploy.

The live service (`srv-d9370jnavr4c73bh01hg`, `https://metis-72f9.onrender.com`)
was created directly in the Render dashboard rather than from this blueprint, so
blueprint edits do not propagate to it. Keep its Dockerfile path
(`infrastructure/docker/api.Dockerfile`), health check (`/ready`), and
environment variables in sync manually.

The blueprint currently requests Render's free plans so it can deploy on a Hobby
workspace without a card. Free instances spin down after 15 minutes of idle
traffic, Key Value is in-memory only, free PostgreSQL expires after 30 days,
and `/tmp/metis-artifacts` plus `/tmp/metis-backups` are ephemeral. Upgrade the
service, Key Value, and database plans (and restore a persistent disk) before
relying on this for durable production data.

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
(they stay `sync: false` in `render.yaml`) and never commit them. The store is
in test mode until Lemon Squeezy approves activation and identity verification;
test-mode checkouts render real hosted pages but do not move money. Switch the
API key and variant IDs to their live-mode counterparts after approval.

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
