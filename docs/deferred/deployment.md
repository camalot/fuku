# Deployment

**Status:** Partial

## Goal

Serve `fuku.io` from production: the static app plus the API, over HTTPS, with WebSocket support (chat, telnet bridge).

## What exists today

- `pnpm build` produces `app/dist` (static files) and `api/dist/main.js` (a single bundled ESM file; run with `pnpm --filter @fuku/api start`).
- The API reads `HOST` (default `127.0.0.1`), `PORT` (default `3001`), `LOG_LEVEL`, and optional `FUKU_STATIC_DIR` for serving the built frontend.
- The production Docker image builds and tests the workspace, then serves the frontend and API on port 8080 as a non-root user.
- CI (`.github/workflows/ci.yml`) runs format, lint, typecheck, test and build. There is **no deploy job**.
- The app calls relative `/api/...` URLs, optionally overridden with `VITE_API_BASE`.

## Open questions

- Hosting: where to run the container and its reverse proxy.
- Same origin (`fuku.io/api`) or a separate API host? Same origin avoids CORS; a separate one needs CORS config on the API.
- DNS and TLS for `fuku.io`; who owns the domain registrar.
- Outbound TCP: the telnet bridge needs a host that allows outbound connections on port 23 and others. Many serverless platforms do not.

## Proposed approach

1. Run the container behind a reverse proxy with HTTPS and WebSocket upgrade support.
2. Configure a SPA fallback and long cache headers for hashed assets if needed.
3. Security headers: CSP (self + data: for the favicon; fonts are self-hosted), HSTS, `X-Content-Type-Options`, `Referrer-Policy`. Rate limiting with `@fastify/rate-limit`; `trustProxy` set correctly behind the proxy.
4. Add a deploy job to CI that runs on `main` after checks pass (environment-protected).
5. Health check on `/api/health`; structured logs are already JSON.

## Tasks

- [ ] Choose hosting
- [x] Dockerfile
- [ ] Compose file
- [ ] Reverse proxy config with WebSocket
- [ ] Security headers and rate limiting
- [ ] Deploy job in CI
- [ ] Monitoring and uptime check
