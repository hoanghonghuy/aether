# Aether

Aether is a Next.js chat UI for connecting to an OpenAI-compatible proxy endpoint.

## Requirements

- Node.js 20+
- npm 10+

## Run locally

```bash
npm install
npm run dev
```

Open http://localhost:3000.

## Environment variables

Set these in your deployment platform (or local `.env.local` if needed):

You can start by copying `.env.example` to `.env.local`.

- `AETHER_PROXY_ALLOWLIST` (optional, recommended): comma-separated list of allowed proxy hostnames.
- `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` (recommended in production): enable server-side rate limiting for API routes.

Example:

```env
AETHER_PROXY_ALLOWLIST=hoanghonghuy-proxy-api.hf.space,api.openai.com
```

## Proxy URL security behavior

Server routes validate `proxyBaseUrl` before proxying:

- Only `http` / `https` protocols are accepted.
- Invalid URLs are rejected.
- Private/loopback hosts are blocked by default (for example `localhost`, `127.0.0.1`, `192.168.x.x`).
- If `AETHER_PROXY_ALLOWLIST` is set, only hosts in that allowlist are accepted.

This validation is applied in both API routes:

- `/api/chat`
- `/api/models`

## API rate limiting

Basic server-side rate limits are applied per client IP:

- `/api/chat`: 20 requests / 5 minutes
- `/api/models`: 60 requests / 5 minutes

Implementation uses Upstash Redis on Vercel. If Upstash env vars are missing, rate limiting is skipped.

429 responses include:

- `Retry-After` header
- `retryAfterSeconds` in JSON body

## Deploy on Vercel

Configure allowlist in Vercel to keep proxy routing locked down:

1. Open your project in Vercel.
2. Go to **Settings** → **Environment Variables**.
3. Add key `AETHER_PROXY_ALLOWLIST`.
4. Add keys `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN`.
5. Set allowlist value to comma-separated hostnames (no protocol), for example:

```env
hoanghonghuy-proxy-api.hf.space,api.openai.com
```

6. Select environments where env vars should apply (`Production`, `Preview`, `Development`).
7. Redeploy after saving env vars.

Notes:

- Hostnames are recommended. Full URLs are also accepted and normalized to hostname.
- If you want different policies per environment, set different values for each environment in Vercel.

## Quality checks

```bash
npm run lint
npm run build
```
