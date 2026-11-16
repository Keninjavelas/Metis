# Metis Launch Checklist

Last verified: November 15, 2026

## Verified locally

- The migration chain covers the ORM: `tests/test_migration_schema.py` passes
  inside the suite below. Production applies migrations on boot via the image
  entrypoint (`alembic upgrade head`), so a schema gap fails loudly there.
- Backend lint passes: `python -m ruff check app` reports 0 errors.
- Backend test suite passes (`192 passed` in `apps/api`, including causal
  boardroom synthesis, multi-cloud `aws`/`azure`/`gcp` HCL + `terraform
  validate -json` remediation via warm provider cache, SKU-weighted Monte Carlo
  costing, graph-grounded STRIDE & PSD2 checks, LLM retry/fallback auditability,
  `.tfstate`/HCL drift parsing, quota enforcement, `packages/schemas/*.schema.json`
  contracts, and GDPR/webhook commercial checks).
- Frontend checks pass: `npx tsc --noEmit`, `npm run lint`, and `npm run build`
  build all 33 routes cleanly, including `/privacy`, `/terms`, multi-currency
  `/pricing` (USD/EUR/INR), bidirectional `ArchitectureCanvas`, What-If Copilot
  mode, and `Deterministic Fallback` run badges.
- Guardian APScheduler lifespan wired in `apps/api/app/main.py` (`enable_guardian_scheduler` flag, disabled automatically when `app_env == "test"`).
- CI workflow updated (`.github/workflows/ci.yml`): Python 3.12, `hashicorp/setup-terraform@v3`, full `pytest tests -q`, and `npx --workspace web tsc --noEmit`.
- End-to-end smoke suite passes: `2 passed` in about 4.2 minutes
  (`npm run test:e2e`, 2026-10-26). It loads 22 top-level routes in Chromium
  as the demo user and asserts no HTTP >= 400, no React error boundary, and no
  console error.
- Frontend production build passes with `next build`.
- The launch-critical Next Gear routes are present:
  - `/plugins`
  - `/projects/[id]`
  - `/snapshot/[uuid]`
  - `/settings/providers`
  - `/settings/team`
  - `/settings/guardian`

## Code quality gates (automated)

- `.github/workflows/ci.yml` — declares runs on every push to `main` and every PR:
  - Backend: `ruff check` + `alembic upgrade head` + `pytest tests`
  - Frontend: `npm run lint` + `npm run build`
- **Not currently enforced.** On this account, Actions jobs never start: runs
  finish within seconds with `runner_id: 0`, empty `steps`, and no logs (last
  checked 2026-10-24). That is an account-level runner/billing state, not a
  repository defect, so treat CI as *defined but unverified* and run the gates
  locally before merging.

## Deployment assets prepared

- Render backend blueprint: [render.yaml](../render.yaml)
- Backend environment template: [apps/api/.env.example](../apps/api/.env.example)
- Frontend environment template: [apps/web/.env.example](../apps/web/.env.example)

## Launch order

1. Deploy the backend on Render using [render.yaml](../render.yaml).
2. Fill the Render variables that are marked `sync: false`.
3. Set `FRONTEND_URL`, `BACKEND_URL`, and `ALLOWED_ORIGINS` to the real production URLs.
4. Deploy the frontend on Vercel with the values from [apps/web/.env.example](../apps/web/.env.example).
5. Set `NEXT_PUBLIC_API_BASE_URL` to the Render backend URL.
6. Set `NEXT_PUBLIC_APP_URL` to the Vercel production URL or custom domain.
7. Configure the Lemon Squeezy webhook URL to:
   `https://<your-render-domain>/api/webhooks/lemonsqueezy` and subscribe it to
   `order_created` plus the `subscription_*` events (at minimum created, updated,
   cancelled, resumed, expired, paused, unpaused). Set the signing secret as
   `LEMONSQUEEZY_WEBHOOK_SECRET`.
8. Set `LEMONSQUEEZY_API_KEY`, `LEMONSQUEEZY_STORE_ID`, and the Pro/Team variant
   IDs in Render, then build the frontend with `NEXT_PUBLIC_ENABLE_BILLING=true`.
9. Run the production smoke test.

## Production smoke test

Live targets: API `https://metis-72f9.onrender.com` (`/ready` health check),
frontend `https://web-five-silk-59.vercel.app`, database on Neon (`metis-prod-sg`).

Checked on 2026-10-26: `GET /ready` returns `200` with
`{"status":"ok","checks":{"database":"ok"},"env":"production"}`, and `/login` on
the Vercel origin returns `200`. The remaining items need a signed-in browser.

- Login with email/password.
- Validate OAuth callback URLs if Google or GitHub sign-in is enabled.
- Sign up with a new email and confirm the organization appears in the ledger.
- Open `/admin/analytics` as an address listed in `PLATFORM_ADMIN_EMAILS` and
  confirm the account directory loads; confirm it 403s for every other user.
- Open **Settings → Account** and change the password, then sign in with it.
- Open pricing and confirm checkout modal launch.
- Complete a Lemon Squeezy checkout **in test mode only** — the store is not
  activated for live payments yet, so real charges are impossible.
- Confirm webhook delivery upgrades the org tier.
- Create a project and run the workflow stream.
- Verify plugins list loads and plugin approval/install flows work.
- Create a snapshot and open the public snapshot URL.
- Copy and render both badge variants.
- Toggle presentation mode on a project page.
- Trigger hackathon mode and confirm seeded project playback.
- POST `/feedback` and confirm 201 response.
- GET `/sessions` and confirm active session list is returned.
- POST `/telemetry` and confirm analytics dashboard data at `/telemetry/dashboard`.
- Reload the first page after a cold spin-down and confirm no failed request
  leaves an empty screen.

## UI QA before launch

- Verify mobile layouts for login, pricing, plugins, snapshots, and project detail pages.
- Check presentation mode controls on desktop and tablet widths.
- Confirm loading, error, and empty states on all new flows.
- Verify keyboard navigation for modals, snapshot sharing, and badge embed controls.
- Check color contrast and focus visibility on the updated pages.
- Confirm the streaming console remains readable on narrow viewports.

## Open items

As of 2026-10-26. Most of these are account or owner-side actions, not code
defects — the repository is clean and pushed (`main` == `origin/main`).

- **Lemon Squeezy is not activated for live payments.** Store `506135` is still
  in **Test mode**; identity verification and store activation happen on the
  store-owner side. The wiring is otherwise complete and verified in test mode
  (Pro ₹665 `1468748`/`2290546`, Team ₹2,375 `1468960`/`2290857`, webhook
  `145877` → `/api/webhooks/lemonsqueezy`), so nothing here blocks launch — but
  **no real money can move until activation finishes**, after which the live
  API key, live variant IDs, and a separate live webhook must replace the test
  values. See [DEPLOYMENT.md](./DEPLOYMENT.md#billing-lemon-squeezy).
- **GitHub Actions never runs.** Jobs on this account finish in seconds with
  `runner_id: 0` and no logs (last checked 2026-10-24); it needs an account-level
  runner/billing review, and `gh` is not installed on this host.
- **VS Code extension is unpublished.** `metis-vscode-0.1.1.vsix` builds and
  packages; the marketplace needs a `VSCE_PAT` and a registered `metis-ai`
  publisher.
- **Production still uses `LLM_PROVIDER=deterministic`.** Intentional for now
  (no external keys required), but live model routing stays off until BYOK keys
  are configured.
- **The account ledger is read-only.** `/admin/accounts` lists organizations and
  tiers, but there is no platform-admin endpoint to modify or delete an account;
  the test organizations removed on 2026-10-26 had to be deleted through the
  Neon SQL console.
- **Neon backup branch pending a decision.** `pre-delete-backup-20261026`
  (`br-spring-mouse-a1aslv4d`) still holds the pre-deletion state of those rows.
  Keep it until the deletion is signed off, then drop it — it counts against the
  free-plan storage.
- **Transactional email is unverified in production.** `SMTP_HOST` is declared
  `sync: false`, so it only exists if the Render dashboard has a value; when it
  is unset, verification and password-reset links are logged instead of sent.

## Nice-to-have after launch

- Add a dedicated worker service if you move workflow execution away from `inline`.
- Replace local artifact storage with object storage if artifact retention needs to survive service replacement beyond the attached disk.
- Lighthouse audits at 375px and 768px — completed 2026-10-25 with mobile simulated throttling. Authenticated project workspace: Performance 77 at both widths on a quiet host (best observed 80; 68–69 when the host or the free-tier API is loaded), Accessibility 100, Best Practices 100, CLS 0. The accessibility target is met everywhere; the >80 performance target is met only in favourable runs.
- VS Code extension — packaged as `metis-vscode-0.1.1.vsix` on 2026-10-25. Marketplace publishing remains blocked: no `VSCE_PAT` is configured and the `metis-ai` publisher is not registered.
