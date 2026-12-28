# Base44 development notes

## Runtime and data

- Port 3000 serves the cloned React source through Vite, not `dist/`. `app.js` and `style.css` are legacy files and are not loaded by `index.html`.
- `docker-compose.base44.yml` runs two services: `web` (Vite, published on host port 3000) and `api` (`server/dev-backend.mjs`, internal port 3100). Vite proxies same-origin `/api` requests to `http://api:3100` (see `vite.config.js`, gated on `BASE44_PREVIEW_MODE`).
- **`server/dev-backend.mjs` is a development-only local backend that speaks the Base44 HTTP API** the SDK expects (auth, `User/me`, entity CRUD for `stages`, `reflections`, `users`, analytics no-op). It exists because the hosted backend for this app returns `403 not_deployed`.
- It persists everything to `/data/base44.json` on the `backend_data` Docker volume, so stages, reflections, accounts, and sessions survive container restarts and recreation. The file is written atomically with mode 0600. Do not delete that volume; back up the file before schema or seed changes.
- The store seeds the three original stages and the preview account **only when it creates a new data file**. Existing data is never overwritten by the seed.
- Preview account: `demo@rebridge.app` / `rebridge-demo`. It is shown on the login page only in Vite dev (`import.meta.env.DEV`). Never rely on it outside local development.
- Registration generates a six-digit code that is shown on the verification screen and logged by the `api` service (development only). Passwords are stored scrypt-hashed; tokens are HMAC-signed and remain valid across restarts.
- The SDK's sign-out URL points at the hosted Base44 host, so `AuthContext.logout` clears the local session and stays in the app when `import.meta.env.DEV` is true. Google sign-in is hidden in dev because the hosted provider flow cannot serve this app.
- The preview uses the three original stages: `Stage 1: Internal Assessment & Reflection`, `Stage 2: Mediated Indirect Outreach`, and `Stage 3: Controlled Direct Communication`, in that order.
- `scripts/wait-for-backend.mjs` still runs before Vite; Compose also gates `web` on the `api` healthcheck.

## Hosted deployment limitation

- Device sign-in is confirmed. CLI 0.1.32 successfully pushes `reflections`, `stages`, and `users` via `base44 --app-id <app-id> entities push -y`.
- Despite successful schema pushes, the hosted entity endpoints return HTTP 403 with `extra_data.reason: not_deployed`. CLI success alone does NOT prove deployment; check the actual entity endpoints.
- Do not switch the preview to the hosted API while this platform-side availability failure persists. Do not change visibility/authentication to get around it. No verified production URL exists.

## Preview-only settings

- Compose passes through `BASE44_PREVIEW_MODE` from the platform; never hardcode it to `1`. The shared Vite proxy override applies ONLY when the value is exactly `"1"`. Unset or any other value preserves the original non-preview config.
- `MODAL_SANDBOX_ID` is a Compose-only compatibility trigger for `@base44/vite-plugin`'s existing sandbox binding, polling, and HMR behavior. That plugin does not supply the API proxy, so the explicit preview-only proxy is required.
- The dependency lockfile exists; use `npm ci` on container startup to preserve it. Install only inside the runtime container, not on the host.

## Verification

```sh
docker compose -f docker-compose.base44.yml up -d
docker compose -f docker-compose.base44.yml ps
curl -fsS http://localhost:3000/
curl -fsS http://localhost:3000/api/apps/6ac2a2c658b71f654f65e2f3/entities/stages
curl -fsS -X POST -H 'Content-Type: application/json' \
  -d '{"email":"demo@rebridge.app","password":"rebridge-demo"}' \
  http://localhost:3000/api/apps/6ac2a2c658b71f654f65e2f3/auth/login
```

Verify the real UI: sign in with the preview account, confirm the three stages populate, submit a reflection, confirm it appears in the list, and delete only that test record afterward. Restarting the `api` service must keep existing reflections and sessions.
