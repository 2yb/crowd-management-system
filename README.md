# 📊 Crowd Management Dashboard

A real-time analytics dashboard that shows how many people are in a venue, who they are, how long they stay and when they come and go. Built for the **Kloudspot Frontend Software Engineer** assessment.

![React](https://img.shields.io/badge/React-18-61dafb?logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178c6?logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-6-646cff?logo=vite&logoColor=white)
![TanStack Query](https://img.shields.io/badge/TanStack_Query-5-ff4154)
![Socket.IO](https://img.shields.io/badge/Socket.IO-live-010101?logo=socketdotio)
![Tests](https://img.shields.io/badge/tests-23_passing-brightgreen)

> **Status:** No deployed demo has been verified yet. See [Known limitations](#-known-limitations).

## 📑 Contents

- [Success criteria](#-success-criteria)
- [What it does](#-what-it-does)
- [How it helps in the real world](#-how-it-helps-in-the-real-world)
- [Workflow](#-workflow)
- [Architecture: frontend, backend, auth, deployment](#-architecture)
- [Methods and performance measures](#-methods-and-performance-measures)
- [Quick start and demo login](#-quick-start)
- [Environment variables](#-environment-variables)
- [Project structure](#-project-structure)
- [Known limitations](#-known-limitations)

## ✅ Success criteria

The system is successful when a user can log in, view live and historical occupancy, understand demographic distribution, and inspect individual entry/exit records through the provided APIs, without depending on backend implementation details.

| Criterion | Where it is met | How |
|---|---|---|
| **Log in** | Login page | `POST /api/auth/login`, JWT kept for the session, inline error on a 401, protected routes. |
| **Live occupancy** | Overview → *Live Occupancy*, bell alerts | Socket.IO `live_occupancy` and `alert` events, filtered by the selected site. |
| **Historical occupancy** | Overview → *Overall Occupancy* chart, *Today's Footfall*, *Avg Dwell Time* | Hourly occupancy, footfall and dwell for today, compared with the same time yesterday. |
| **Demographic distribution** | Overview → *Chart of Demographics* and *Demographics Analysis* | Male and Female split from the demographics API, plus the live gender counts. |
| **Individual entry/exit records** | Crowd Entries page | Paginated table of visitor records with entry and exit times in the site's timezone. |
| **No dependence on backend internals** | Whole app | Only documented endpoints are used. Every response and socket event is validated with Zod. REST goes through a relative `/api` path, so the backend host is not hardcoded in the UI code. Missing or malformed data shows an error with Retry instead of breaking the page. |

## 🎯 What it does

| Page | Shows |
|---|---|
| **Login** | Email and password sign-in with a masked password, a visibility toggle and inline errors. |
| **Overview** | Live occupancy, today's footfall, average dwell time, hourly occupancy and footfall charts, and a gender demographics breakdown. Each metric is compared with the same time yesterday. |
| **Crowd Entries** | Paginated table of visitor entry and exit times, shown in the site's own timezone (for example `02:41 AM`). |
| **Alerts** | A bell with unread markers and a feed of the latest 20 live alerts for the selected site. |
| **Site selector** | Switches the whole dashboard between venues. Numbers from one site never appear under another site's name. |

## 🌍 How it helps in the real world

Venues such as malls, airports and stations need to know how busy they are, right now and compared with normal.

- **Safety and capacity:** live occupancy and alerts help staff spot overcrowding early.
- **Staffing and operations:** hourly footfall shows peaks, so shifts, security and cleaning can be planned around them.
- **Retail and planning:** dwell time and visit trends show how long people stay and whether a venue is busier than yesterday.
- **Audience insight:** aggregated demographics (gender split) inform layout, tenant mix and marketing.
- **Multi-site monitoring:** one dashboard covers many venues across timezones, so a day always means the site's local day.

## 🔄 Workflow

### User journey

```mermaid
flowchart LR
    A([Open app]) --> B{Valid token<br/>in sessionStorage?}
    B -- No --> C[Login page]
    C -->|POST /api/auth/login| D{Credentials OK?}
    D -- 401 --> C
    D -- 200 JWT --> E[Store token]
    B -- Yes --> F
    E --> F[App shell + site list<br/>GET /api/sites]
    F --> G[Select site]
    G --> H[Overview]
    G --> I[Crowd Entries]
    H --> J[(Analytics APIs)]
    I --> J
    F --> K((Socket.IO<br/>live updates))
    K --> H
    F --> L([Logout: clear token<br/>and query cache]) --> C
```

### Data flow

```mermaid
sequenceDiagram
    participant U as Browser (React)
    participant Q as TanStack Query cache
    participant P as /api proxy (Vite dev or Vercel rewrite)
    participant B as Kloudspot backend
    U->>Q: useQuery(site, window)
    alt fresh in cache
        Q-->>U: cached data (no request)
    else missing or stale
        Q->>P: GET /api/analytics/... (AbortSignal, 30s timeout)
        P->>B: forward with Bearer token
        B-->>P: JSON
        P-->>Q: JSON
        Q-->>U: Zod-validated data, card renders
    end
    B-->>U: Socket.IO alert and live_occupancy events
    Note over U: Site change or page change aborts in-flight requests
```

## 🏗 Architecture

### Frontend

| Concern | Choice |
|---|---|
| UI | React 18 and TypeScript, built with Vite 6 |
| Routing | React Router 6, with lazy-loaded pages |
| Server state | TanStack Query (caching, deduplication, cancellation) |
| Validation | Zod schemas for every REST response and socket event |
| Dates and timezones | Luxon, using the site's timezone and DST-aware day windows |
| Charts | Recharts |
| Realtime | Socket.IO client |
| Tests | Vitest and jsdom (23 tests) |

### Backend

The dashboard consumes an existing backend: `https://hiring-dev.internal.kloudspot.com` (API docs at `/api-docs/`). It is not part of this repository.

| Endpoint | Purpose |
|---|---|
| `POST /api/auth/login` | Returns a JWT |
| `GET /api/sites` | Venues and their timezones |
| `/api/analytics/footfall`, `dwell`, `occupancy`, `demographics` | Metrics for a site and time window |
| `/api/analytics/entry-exit` | Paginated entry and exit records |
| Socket.IO | `alert` and `live_occupancy` events |

The backend has no batch endpoint and responses can take 2–15 seconds, which shapes the caching described below.

### Authentication

1. The user submits their email and password to `POST /api/auth/login`. The app never stores or ships credentials.
2. The returned JWT is kept in `sessionStorage`. It is sent as `Authorization: Bearer <token>` on REST calls and as `auth.token` on the socket.
3. Protected pages check the token's expiry. Logout or any `401` clears the token **and the query cache**, so no data from the previous session can leak into the next one.
4. Trade-off: `sessionStorage` can be read by injected scripts. An `httpOnly`, secure cookie would be safer but needs backend support. The Vercel config adds a restrictive Content-Security-Policy to reduce that risk.

### Deployment

```mermaid
flowchart LR
    Dev[Developer] -->|push| Repo[(Git repo)]
    Repo --> V[Vercel build<br/>tsc and vite build]
    V --> CDN[Static SPA on CDN]
    Browser((Browser)) --> CDN
    Browser -->|/api/*| RW[Vercel rewrite]
    RW --> BE[Kloudspot backend]
    Browser -. wss, VITE_API_HOST .-> BE
```

- **Build:** `npm run build` (type check, then Vite build). The output is static files in `dist/`.
- **REST:** the browser calls the relative path `/api`, and `vercel.json` rewrites it to the backend. This avoids CORS.
- **Headers:** `vercel.json` also sets security headers, including the CSP. Its `connect-src` allows the backend over `https` and `wss`.
- **Socket:** connects directly to `VITE_API_HOST`.
- If the backend host changes, update `VITE_API_HOST` and also the rewrite and CSP in `vercel.json`, which cannot read env vars.

## ⚡ Methods and performance measures

Early measurements showed 7 analytics calls on load, each taking 5–15 seconds, which caused timeouts. These changes address it:

| Measure | What it does |
|---|---|
| **Shared sites query** | One `['sites']` key with `staleTime: Infinity`, so the site list is fetched once per session. |
| **Stable cache keys** | Keys are `analytics / metric / site / current or previous / from / to`. The window is rounded down to the minute, so returning to a page reuses cached data instead of refetching. |
| **Stale times** | Analytics stay fresh for 60s. `refetchOnWindowFocus` is off. |
| **Cache yesterday's data** | The comparison window is cached for the session by site, date and cutoff time, so comparisons stay accurate without refetching. |
| **Request cancellation** | Site or page changes abort in-flight requests with `AbortSignal`. |
| **Timeouts and retry** | 30s request timeout. Failed cards show **Retry**. After 5s of loading, "Still loading…" appears. |
| **Independent cards** | Each card renders when its own data arrives. Today's value never waits for yesterday's comparison. |
| **No stale numbers** | Pages are keyed by site, so changing site remounts them with a clear loading state. |
| **Code splitting** | Pages are lazy-loaded. |
| **Readable numbers** | People counts are rounded in chart axes and tooltips. Times are formatted per site timezone. |
| **Accessibility** | `focus-visible` rings, `aria-current` on pagination, reduced-motion support for placeholders. |

**Call budget:** Overview makes 7 analytics requests on first load (footfall, dwell and occupancy for the current and previous windows, plus current demographics). Entries makes 1. Revisiting a page within the same minute makes **0**.

**Quality checks:** `npm test` (23 tests) covers the cache reuse, cancellation, timeout, logout cache clearing, time formatting and pagination. `npm run build` runs the TypeScript check.

## 🚀 Quick start

Requires Node.js 22.12 or newer.

```sh
npm ci
cp .env.example .env     # on Windows: copy .env.example .env
npm run dev              # http://localhost:5173
npm test
npm run build
```

### 🔐 Demo login

**Credentials are not stored in this repository.** Sign in with the username (email) and password supplied with the assessment. They are typed into the login form, sent once to `POST /api/auth/login`, and never persisted. Do not put them in `.env` or any `VITE_*` variable, because Vite embeds those in the public bundle.

## ⚙️ Environment variables

| Variable | Example | Purpose |
|---|---|---|
| `VITE_API_HOST` | `https://hiring-dev.internal.kloudspot.com` | Backend origin for Socket.IO, and the dev-server proxy target for `/api`. No trailing slash. Falls back to the example value if unset. |

The value is public, not a secret. Vite embeds it at build time, so set it in the deployment platform (for example Vercel → Project Settings → Environment Variables) and redeploy after changing it. Keep `.env` out of git and commit only `.env.example`.

Optional: if `public/login-bg.jpg` exists when Vite starts or builds, it is used as the login background. Otherwise a gradient is shown.

## 🗂 Project structure

```
src/
  api.ts            API client, Zod schemas, token, logout, time windows
  queryClient.ts    Shared QueryClient (cleared on logout)
  App.tsx           Shell, sidebar, site selector, routes
  Login.tsx         Sign-in page
  Overview.tsx      Metrics, charts and comparisons
  Entries.tsx       Paginated entry and exit table
  AsyncState.tsx    Loading, "Still loading…" and Retry states
  useLiveUpdates.ts Socket.IO connection and alerts
  *.test.ts(x)      Vitest suites
vite.config.ts      Dev proxy and build config
vercel.json         Rewrite and security headers
```

## ⚠ Known limitations

- No deployed demo has been verified, including deployed headers, login against the deployed API and the direct socket connection.
- The live occupancy comparison uses the hourly bucket containing the same site-local time yesterday, not a confirmed point-in-time value, and is labelled accordingly. The pie chart shows the latest live count or hourly average, not unique visitors.
- Entry gender is optional because it appears in the supplied response but not in the documented record contract.
- The login uses a gradient rather than the pictured office photo. The brand mark, avatars and trend icons are approximations, because the original assets were not supplied.
- Historical data is not refreshed automatically, and live events are not batched.
- The React Router 6 dependency has a high-severity audit advisory. A major upgrade has not been assessed.
- Lint is not configured. Persistent-login and route-guard UI tests, full accessibility checks and end-to-end flows are not yet done.
- Components live directly in `src/` rather than in the requested folder architecture.
