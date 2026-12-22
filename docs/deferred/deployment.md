# Deployment

**Status:** Not started

## Goal

Serve `fuku.io` from production: the static app plus the API, over HTTPS, with WebSocket support (chat, telnet bridge).

## What exists today

- `pnpm build` produces `app/dist` (static files) and `api/dist/main.js` (a single bundled ESM file; run with `pnpm --filter @fuku/api start`).
- The API reads `HOST` (default `127.0.0.1`), `PORT` (default `3001`) and `LOG_LEVEL`.
- CI (`.github/workflows/ci.yml`) runs format, lint, typecheck, test and build, and uploads `app/dist` as an artifact. There is **no deploy job**.
- The app calls relative `/api/...` URLs, optionally overridden with `VITE_API_BASE`.

## Open questions

- Hosting: one small VM or container running Node behind a reverse proxy, versus static hosting (Cloudflare Pages, Netlify, S3 + CDN) for the app and a separate service for the API.
- Same origin (`fuku.io/api`) or a separate API host? Same origin avoids CORS; a separate one needs CORS config on the API.
- DNS and TLS for `fuku.io`; who owns the domain registrar.
- Outbound TCP: the telnet bridge needs a host that allows outbound connections on port 23 and others. Many serverless platforms do not.

## Proposed approach

1. Dockerfile for the API (multi-stage: pnpm install, `pnpm build`, run `node dist/main.js` as non-root).
2. Reverse proxy (Caddy or nginx): serve `app/dist` with a SPA fallback and long cache headers for hashed assets; proxy `/api` to the API, with WebSocket upgrade enabled and a long read timeout.
3. Optionally let Fastify serve `app/dist` via `@fastify/static` (env `FUKU_STATIC_DIR`) to get a single container.
4. Security headers: CSP (self + data: for the favicon; fonts are self-hosted), HSTS, `X-Content-Type-Options`, `Referrer-Policy`. Rate limiting with `@fastify/rate-limit`; `trustProxy` set correctly behind the proxy.
5. Add a deploy job to CI that runs on `main` after checks pass (environment-protected).
6. Health check on `/api/health`; structured logs are already JSON.

## Tasks

- [ ] Choose hosting
- [ ] Dockerfile and compose file
- [ ] Reverse proxy config with WebSocket
- [ ] Security headers and rate limiting
- [ ] Deploy job in CI
- [ ] Monitoring and uptime check
