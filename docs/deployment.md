# Krikbuzz Live deployment

Use the two package roots independently. Both have npm lockfiles. Keep a copy
of the previous release settings and use a manual release process. Review
usage limits before enabling always-on compute, storage or Gemini traffic.

| Setting | Railway API | Vercel web |
| --- | --- | --- |
| Root | `/backend` | `frontend` |
| Builder | Railpack, Node 22.x | Vite, Node 22.x |
| Install | `npm ci --include=dev` | `npm ci --include=dev` |
| Build | `npm run build` | `npm run build` |
| Output | `dist/server.js` entry point | `dist` |
| Start | `node dist/server.js` (same as `npm start`) | Static hosting, leave unset |
| Health | `/api/health`, 120 s startup timeout | Check `/` and a deep link |
| Scale | 1 replica, 1 region, sleeping off | Managed CDN |

Select the latest patched Node 22.x release. Local checks used 22.15.0.
Keep dev dependencies through compilation. Railway settings in this guide
are sufficient without a railway.json file.

## 1. Prepare Atlas

1. Use a separate database such as `krikbuzz_live_prod` in the existing
   transaction-capable cluster. Create an application user with `readWrite`
   scoped to that database. Use a different user for tests and development.
2. In [Atlas network access](https://www.mongodb.com/docs/atlas/connect-to-database-deployment/),
   allow only approved outbound addresses. Confirm the addresses remain valid
   on redeploy. [Railway static outbound IPs](https://docs.railway.com/networking/static-outbound-ips)
   require Pro. If unavailable, resolve approved egress before launch. Avoid
   opening Atlas to the internet or upgrading billing as a workaround.
3. Use the Atlas driver URI with the production database name between the
   host slash and the query string. URL-encode credential components.
   Keep TLS enabled. Never paste the URI into a browser build or logs.

## 2. Configure Railway

Choose a stable frontend origin first. Configure the backend service before
its first start. Disable automatic deployments and sleeping. Set the commands
above and generate a public HTTPS domain targeting the injected `PORT`.
Use only the public HTTP edge for inbound user traffic. Rate limiting on
Railway relies on the edge supplying [X-Real-IP](https://docs.railway.com/networking/public-networking/specs-and-limits).
Avoid direct TCP exposure or untrusted private callers bypassing that edge.

| Variable | Production value or source |
| --- | --- |
| `NODE_ENV` | `production` |
| `PORT` | Supplied by Railway. Leave unset in the dashboard |
| `MONGODB_URI` | Private Atlas URI from step 1 |
| `JWT_SECRET` | Dedicated high-entropy random secret, at least 32 characters |
| `CLIENT_URL` | Exact public frontend origin such as `https://your-site.vercel.app` without trailing slash |
| `AI_ENABLED` | `true` for Gemini |
| `GEMINI_API_KEY` | Backend secret required for enabled AI |
| `GEMINI_MODEL` | `gemini-3.1-flash-lite` |
| `RAILPACK_NODE_VERSION` | `22` |
| `RAILPACK_NODE_NPM_INSTALL` | `npm ci --include=dev` |
| `RAILWAY_DEPLOYMENT_DRAINING_SECONDS` | `30` to let SIGTERM finish |
| `RAILWAY_DEPLOYMENT_OVERLAP_SECONDS` | `0` (still requires rollout precautions below) |

Railway supplies `RAILWAY_SERVICE_ID`. Leave `SOCKET_ALLOWED_ORIGINS` unset to
inherit `CLIENT_URL` for Socket.IO and native WebSocket. If overridden, include
the exact frontend HTTPS origin. REST has a single allowed origin. Keep preview
environments isolated. Omit `MONGODB_TEST_URI`, `ADMIN_NAME`, `ADMIN_EMAIL` and
`ADMIN_PASSWORD` from normal runtime, including blank values.

Other optional settings can retain their code defaults. These include
`JWT_EXPIRES_IN=1d`, `DEMO_SIMULATION_INTERVAL_MS=2500`,
`SIMULATION_INTERVAL_MS=10000`, `INNINGS_BREAK_MS=10000`,
`AI_TIMEOUT_MS=5000`, `AI_MAX_CONCURRENT_REQUESTS=3` and
`AI_COMMENTARY_BATCH_MS=6000`. Leave production rate limits and socket limits
at defaults unless capacity testing supports changes. Review Gemini quota
before enabling AI. Missing credentials leave cricket available but prevent
provider-backed moderation and generation.

### Keep a single simulator

Run one API process with no PM2 cluster, second worker, manual simulator or
preview service sharing the production database. The scheduler is process-local.
[Railway rolling replacements](https://docs.railway.com/deployments/reference)
can start a second scheduler before retiring the first, even at zero overlap.
For platform-enforced non-overlap, use a [single attached Railway volume](https://docs.railway.com/volumes/reference)
at an unused path such as `/singleton` if already permitted by your plan.
Atlas remains the only application datastore. Otherwise stop the old release,
confirm shutdown, then start the new one. Manual sequencing cannot guarantee
non-overlap during platform-initiated replacements. Expect a short interruption.

Startup connects to Atlas, initializes indexes and creates or recovers the
demo before listening. No production seed command is needed. On shutdown,
check for scheduler and worker shutdown, HTTP closure and MongoDB disconnect.

## 3. Configure Vercel

1. Import the frontend root with the settings above. Keep Vercel system
   variables enabled so the build guard sees `VERCEL=1`.
2. Set `VITE_API_URL=https://your-api.up.railway.app/api` using the actual
   Railway domain. Omit `VITE_SOCKET_URL` unless overriding the derived
   Socket.IO origin, in which case use the HTTPS origin without `/api`.
   Vite embeds these public values during build. Rebuild after changes.
   Never add database, JWT or Gemini credentials to Vercel.
3. Confirm the final frontend origin matches Railway's `CLIENT_URL`.
   [Vercel SPA rewrites](https://vercel.com/docs/frameworks/frontend/vite)
   in `frontend/vercel.json` serve React Router paths. REST and sockets
   connect directly to Railway.

## 4. Release checks and rollback

1. Check `GET /api/health` for HTTP 200 and `{"status":"ok"}`. Check
   `GET /api/health/details` for database connectivity. The first endpoint
   alone does not monitor database health after startup.
2. Refresh `/matches/demo` and `/leaderboard` directly. Verify the deployed
   assets load, the demo advances and Socket.IO upgrades over WSS. Confirm
   the browser sends HTTPS API calls, and fan login and logout work.
3. Compare `GET /api/matches/demo/balls?since=0` on a fresh demo with
   `wss://your-api.up.railway.app/ws?matchId=demo&since=0`. Reconnect with
   the last received sequence. Verify ordered replay followed by live balls.
   Use a recent cursor on mature databases to avoid a full-history replay.
4. Verify authorized origins, separate rate limits across clients, Gemini
   quota and the absence of duplicate simulators. Test restarts on staging.
   Local latency measurements do not establish hosted performance.
5. If a release fails, stop it before restoring the previous compatible
   backend release and matching frontend build. Preserve Atlas data and
   verify sequence continuity. Never reset a match to fix a failed deploy.
