# Deployment and DevOps

[Study plan](00-study-roadmap.md) · [Next chapter](13-advanced-system-design.md) · 9 questions

For a 30–90 second response, speak the answer and rationale together, then walk through the trace prompt using a concrete example.

## 12.01 · Why specify both host and port on Railway?

**Difficulty** — Intermediate

**Interview Answer**

The service must accept traffic outside the container on the port assigned by the platform. The Node listener binds 0.0.0.0 and validated PORT. Express and both real-time paths use that same server. The health endpoint is /api/health. I would test the compiled entry point and confirm that the service reaches the listening state only after startup dependencies have initialized successfully.

**Hinglish Explanation**

Container ke andar sirf localhost bind karoge toh routing fail ho sakti hai.

**Actual Project Implementation**

In `startServer` — Trace startup from PORT parsing to HTTP listen.

**Source Code Reference** — [`backend/src/server.ts:130–131`](../../backend/src/server.ts#L130-L131) · `startServer`

**Code Snippet**

```ts
  httpServer.listen(env.PORT, '0.0.0.0', () => {
    console.info(`Krikbuzz Live API listening on port ${env.PORT}`)
```

**Why This Approach**

This avoids deploying a reachable REST service with a separate unreachable socket port.

**Follow-up Questions**

- **What caused the Vite TypeScript error?** The configuration referenced process directly while the frontend lacked Node type declarations. Commit 6d6f035 replaced those reads with Vite loadEnv. The Vercel guard still validates HTTPS API and optional socket origins. The config was typechecked separately.
- **Why can navigation work but refresh return 404?** In-app navigation changes the browser path after React has loaded. A reload requests that path from Vercel. The rewrite serves index.html for client routes such as /matches/demo. The bundle calls the Railway origin directly for API data.

**Common Mistake** — Hardcoding the development port.

## 12.02 · What caused the Vite TypeScript error?

**Difficulty** — Intermediate

**Interview Answer**

The configuration referenced process directly while the frontend lacked Node type declarations. Commit 6d6f035 replaced those reads with Vite loadEnv. The Vercel guard still validates HTTPS API and optional socket origins. The config was typechecked separately. I would test both a valid HTTPS API URL and a rejected local HTTP URL. Fixing the type issue should preserve the operational guard.

**Hinglish Explanation**

Build green tha phir bhi config editor mein TS2580 tha.

**Actual Project Implementation**

In `loadEnv` — Reproduce the standalone config check in the roadmap.

**Source Code Reference** — [`frontend/vite.config.ts:6–7`](../../frontend/vite.config.ts#L6-L7) · `loadEnv`

**Code Snippet**

```ts
const env = loadEnv('production', false, ['VERCEL', 'VITE_API_URL', 'VITE_SOCKET_URL'])
if (env.VERCEL === '1') {
```

**Why This Approach**

The normal frontend project checks src and can miss configuration-only errors.

**Follow-up Questions**

- **Why can navigation work but refresh return 404?** In-app navigation changes the browser path after React has loaded. A reload requests that path from Vercel. The rewrite serves index.html for client routes such as /matches/demo. The bundle calls the Railway origin directly for API data.
- **Why specify both host and port on Railway?** The service must accept traffic outside the container on the port assigned by the platform. The Node listener binds 0.0.0.0 and validated PORT. Express and both real-time paths use that same server. The health endpoint is /api/health.

**Common Mistake** — Installing a second React copy for a config typing issue.

## 12.03 · Why can navigation work but refresh return 404?

**Difficulty** — Intermediate

**Interview Answer**

In-app navigation changes the browser path after React has loaded. A reload requests that path from Vercel. The rewrite serves index.html for client routes such as /matches/demo. The bundle calls the Railway origin directly for API data. My verification would include loading an inner URL in a fresh tab and confirming the actual application content appears after JavaScript loads.

**Hinglish Explanation**

Refresh pe server ko bhi route handle karna padta hai.

**Actual Project Implementation**

In `rewrites` — Open an inner route directly in a new browser tab.

**Source Code Reference** — [`frontend/vercel.json:3–4`](../../frontend/vercel.json#L3-L4) · `rewrites`

**Code Snippet**

```json
  "rewrites": [{ "source": "/(.*)", "destination": "/index.html" }]
}
```

**Why This Approach**

The server can return the application shell while React chooses the view. HTTP 200 alone cannot establish rendering.

**Follow-up Questions**

- **How do you debug an HTTPS site connecting to localhost?** Inspect the built request origin and Vercel build-time variables first. The API URL includes /api. Socket.IO uses its origin or a configured override without the REST suffix. The HTTPS origin allows a secure WebSocket upgrade.
- **What caused the Vite TypeScript error?** The configuration referenced process directly while the frontend lacked Node type declarations. Commit 6d6f035 replaced those reads with Vite loadEnv. The Vercel guard still validates HTTPS API and optional socket origins. The config was typechecked separately.

**Common Mistake** — Proxying native WebSocket through a static rewrite.

## 12.04 · How do you debug an HTTPS site connecting to localhost?

**Difficulty** — Intermediate

**Interview Answer**

Inspect the built request origin and Vercel build-time variables first. The API URL includes /api. Socket.IO uses its origin or a configured override without the REST suffix. The HTTPS origin allows a secure WebSocket upgrade. If requests work locally but fail in a hosted tab, I would inspect the requested URL and actual browser origin before considering any backend code change.

**Hinglish Explanation**

Backend setting badalne se purana browser bundle nahi badlega.

**Actual Project Implementation**

In `socketOrigin` — Compare the compiled API base with the socket origin.

**Source Code Reference** — [`frontend/src/services/endpoints.ts:5–6`](../../frontend/src/services/endpoints.ts#L5-L6) · `socketOrigin`

**Code Snippet**

```ts
  return new URL(override?.trim() || apiUrl, window.location.origin).origin
}
```

**Why This Approach**

A changed frontend variable needs a rebuild because Vite embeds it in the client bundle.

**Follow-up Questions**

- **What causes production origin mismatches?** An origin contains scheme, host and optional port. A trailing path or slash can make an exact match fail. Production configuration checks CLIENT_URL and explicit socket origins. I would compare the deployed Vercel origin with the allowed browser origin and inspect preflight.
- **Why can navigation work but refresh return 404?** In-app navigation changes the browser path after React has loaded. A reload requests that path from Vercel. The rewrite serves index.html for client routes such as /matches/demo. The bundle calls the Railway origin directly for API data.

**Common Mistake** — Putting a database URI in a VITE variable.

## 12.05 · What causes production origin mismatches?

**Difficulty** — Intermediate

**Interview Answer**

An origin contains scheme, host and optional port. A trailing path or slash can make an exact match fail. Production configuration checks CLIENT_URL and explicit socket origins. I would compare the deployed Vercel origin with the allowed browser origin and inspect preflight. A common configuration mix-up is putting the API domain into CLIENT_URL. That variable needs the browser origin that is allowed to read the response.

**Hinglish Explanation**

CLIENT_URL mein frontend origin hai, API path nahi.

**Actual Project Implementation**

In `checkOrigin` — Test an origin with an accidental trailing slash.

**Source Code Reference** — [`backend/src/config/env.ts:115–116`](../../backend/src/config/env.ts#L115-L116) · `checkOrigin`

**Code Snippet**

```ts
    if (!URL.canParse(value) || !value.startsWith('https://') || new URL(value).origin !== value) {
      ctx.addIssue({ code: 'custom', path: [key], message: 'Expected an HTTPS origin without a path' })
```

**Why This Approach**

Keeping a narrow list avoids giving every preview environment access accidentally.

**Follow-up Questions**

- **How would you diagnose an Atlas startup failure?** First separate URI validation, network reachability and account authorization. The connection helper chooses the runtime database and uses a selection timeout. I would verify the database name, approved egress and transaction support without logging credentials.
- **How do you debug an HTTPS site connecting to localhost?** Inspect the built request origin and Vercel build-time variables first. The API URL includes /api. Socket.IO uses its origin or a configured override without the REST suffix. The HTTPS origin allows a secure WebSocket upgrade.

**Common Mistake** — Adding wildcard origins to silence CORS errors.

## 12.06 · How would you diagnose an Atlas startup failure?

**Difficulty** — Intermediate

**Interview Answer**

First separate URI validation, network reachability and account authorization. The connection helper chooses the runtime database and uses a selection timeout. I would verify the database name, approved egress and transaction support without logging credentials. I would compare the detailed health response after startup with the generic probe. A passing HTTP check alone cannot establish a healthy database connection.

**Hinglish Explanation**

Atlas network aur DB role dono verify karo.

**Actual Project Implementation**

In `connectDB` — Check network reachability before attributing failure to credentials.

**Source Code Reference** — [`backend/src/config/db.ts:20–21`](../../backend/src/config/db.ts#L20-L21) · `connectDB`

**Code Snippet**

```ts
    await mongoose.connect(uri, {
      serverSelectionTimeoutMS: SERVER_SELECTION_TIMEOUT_MS,
```

**Why This Approach**

A successful network connection still leaves index creation and transaction permissions to check.

**Follow-up Questions**

- **Why is one Railway replica insufficient during upgrades?** A replacement may start while the previous process is still draining. Both containers would have independent scheduler flags. The deployment guide recommends non-overlap and enough time for SIGTERM cleanup. No distributed lease exists in the code.
- **What causes production origin mismatches?** An origin contains scheme, host and optional port. A trailing path or slash can make an exact match fail. Production configuration checks CLIENT_URL and explicit socket origins. I would compare the deployed Vercel origin with the allowed browser origin and inspect preflight.

**Common Mistake** — Opening access globally as a first fix.

## 12.07 · Why is one Railway replica insufficient during upgrades?

**Difficulty** — Intermediate

**Interview Answer**

A replacement may start while the previous process is still draining. Both containers would have independent scheduler flags. The deployment guide recommends non-overlap and enough time for SIGTERM cleanup. No distributed lease exists in the code. I would verify the operating procedure with a staging restart and check that the committed stream neither resets nor receives competing attempts.

**Hinglish Explanation**

Replica count ek hai phir bhi rollout mein overlap ho sakta hai.

**Actual Project Implementation**

In `shutdown` — Draw a rolling deploy timeline with two live containers.

**Source Code Reference** — [`backend/src/server.ts:37–38`](../../backend/src/server.ts#L37-L38) · `shutdown`

**Code Snippet**

```ts
    await Promise.all([demoScheduler.stop(), simulationManager.stopAll()])
  } catch {
```

**Why This Approach**

A stop-first rollout accepts downtime to reduce competing simulator risk.

**Follow-up Questions**

- **How would you monitor an AI outage?** Separate provider outcomes from cricket health and user-visible fallback rates. The AI service records request metadata. I would inspect error categories and latency, then correlate with pending age and successful commentary patches. Additional dashboards are proposed.
- **How would you diagnose an Atlas startup failure?** First separate URI validation, network reachability and account authorization. The connection helper chooses the runtime database and uses a selection timeout. I would verify the database name, approved egress and transaction support without logging credentials.

**Common Mistake** — Assuming graceful shutdown automatically elects a leader.

## 12.08 · How would you monitor an AI outage?

**Difficulty** — Intermediate

**Interview Answer**

Separate provider outcomes from cricket health and user-visible fallback rates. The AI service records request metadata. I would inspect error categories and latency, then correlate with pending age and successful commentary patches. Additional dashboards are proposed. For the hosted fallback sample I would want separate counters for rejected output, unavailable configuration and provider failure. They suggest very different next actions.

**Hinglish Explanation**

Health endpoint ke saath AI success aur fallback ratio bhi dekho.

**Actual Project Implementation**

In `run` — Separate provider failure counters from fallback usage.

**Source Code Reference** — [`backend/src/services/ai/ai.service.ts:110–111`](../../backend/src/services/ai/ai.service.ts#L110-L111) · `run`

**Code Snippet**

```ts
  console.info('AI request', {
    feature: parsed.success ? parsed.data.feature : 'invalid',
```

**Why This Approach**

A working scoreboard or successful Ask fallback cannot prove Gemini availability.

**Follow-up Questions**

- **What belongs in CI for this repository?** I would run both packages from their own lockfiles on Node 22 and review the resulting diff before release. Backend checks need an isolated replica set and seeded test squads. Frontend checks include lint and build. Run the load fixture separately and retain results with a commit ID.
- **Why is one Railway replica insufficient during upgrades?** A replacement may start while the previous process is still draining. Both containers would have independent scheduler flags. The deployment guide recommends non-overlap and enough time for SIGTERM cleanup. No distributed lease exists in the code.

**Common Mistake** — Logging full user prompts and credentials.

## 12.09 · What belongs in CI for this repository?

**Difficulty** — Intermediate

**Interview Answer**

I would run both packages from their own lockfiles on Node 22 and review the resulting diff before release. Backend checks need an isolated replica set and seeded test squads. Frontend checks include lint and build. Run the load fixture separately and retain results with a commit ID. I would also check the configuration file independently and use a staged release to verify health, WSS upgrades and cursor progress before promoting the version.

**Hinglish Explanation**

Scripts available hona aur automatic CI chalna alag hai.

**Actual Project Implementation**

In `scripts` — Describe the checks you would require on a pull request.

**Source Code Reference** — [`backend/package.json:8–12`](../../backend/package.json#L8-L12) · `scripts`

**Code Snippet**

```json
    "dev": "tsx watch src/server.ts",
    "build": "tsc",
    "start": "node dist/server.js",
    "typecheck": "tsc --noEmit",
    "test": "vitest run src",
```

**Why This Approach**

This is a proposed release gate. Package scripts alone do not establish a hosted CI pipeline.

**Follow-up Questions**

- **Why specify both host and port on Railway?** The service must accept traffic outside the container on the port assigned by the platform. The Node listener binds 0.0.0.0 and validated PORT. Express and both real-time paths use that same server. The health endpoint is /api/health.
- **How would you monitor an AI outage?** Separate provider outcomes from cricket health and user-visible fallback rates. The AI service records request metadata. I would inspect error categories and latency, then correlate with pending age and successful commentary patches. Additional dashboards are proposed.

**Common Mistake** — Claiming a configured backend lint script.
