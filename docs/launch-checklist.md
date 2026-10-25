# Metis Launch Checklist

Last verified: August 13, 2026

## Verified locally

- Alembic is aligned and the latest local migration is applied.
- Backend test suite passes: `68 passed` in about 3.5 minutes.
- Frontend production build passes with `next build`.
- The launch-critical Next Gear routes are present:
  - `/plugins`
  - `/projects/[id]`
  - `/snapshot/[uuid]`
  - `/settings/providers`
  - `/settings/team`
  - `/settings/guardian`

## Code quality gates (automated)

- `.github/workflows/ci.yml` — runs on every push to `main` and every PR:
  - Backend: `ruff check` + `alembic upgrade head` + `pytest tests`
  - Frontend: `npm run lint` + `npm run build`

## Deployment assets prepared

- Render backend blueprint: [render.yaml](/C:/Users/aryan/OneDrive/Desktop/Metis/render.yaml)
- Backend environment template: [apps/api/.env.example](/C:/Users/aryan/OneDrive/Desktop/Metis/apps/api/.env.example)
- Frontend environment template: [apps/web/.env.example](/C:/Users/aryan/OneDrive/Desktop/Metis/apps/web/.env.example)

## Launch order

1. Deploy the backend on Render using [render.yaml](/C:/Users/aryan/OneDrive/Desktop/Metis/render.yaml).
2. Fill the Render variables that are marked `sync: false`.
3. Set `FRONTEND_URL`, `BACKEND_URL`, and `ALLOWED_ORIGINS` to the real production URLs.
4. Deploy the frontend on Vercel with the values from [apps/web/.env.example](/C:/Users/aryan/OneDrive/Desktop/Metis/apps/web/.env.example).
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

- Login with email/password.
- Validate OAuth callback URLs if Google or GitHub sign-in is enabled.
- Open pricing and confirm checkout modal launch.
- Complete a Lemon Squeezy checkout in test mode.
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

## UI QA before launch

- Verify mobile layouts for login, pricing, plugins, snapshots, and project detail pages.
- Check presentation mode controls on desktop and tablet widths.
- Confirm loading, error, and empty states on all new flows.
- Verify keyboard navigation for modals, snapshot sharing, and badge embed controls.
- Check color contrast and focus visibility on the updated pages.
- Confirm the streaming console remains readable on narrow viewports.

## Nice-to-have after launch

- Switch `LLM_PROVIDER` from `deterministic` to a live provider once production keys are configured.
- Add a dedicated worker service if you move workflow execution away from `inline`.
- Replace local artifact storage with object storage if artifact retention needs to survive service replacement beyond the attached disk.
- Lighthouse audits at 375px and 768px — completed 2026-10-25 with mobile simulated throttling. Authenticated project workspace: Performance 77 at both widths on a quiet host (best observed 80; 68–69 when the host or the free-tier API is loaded), Accessibility 100, Best Practices 100, CLS 0. The accessibility target is met everywhere; the >80 performance target is met only in favourable runs.
- VS Code extension — packaged as `metis-vscode-0.1.1.vsix` on 2026-10-25. Marketplace publishing remains blocked: no `VSCE_PAT` is configured and the `metis-ai` publisher is not registered.
