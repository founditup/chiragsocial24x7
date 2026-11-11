# Backend architecture

This document describes the code in this checkout, not a verified inventory of a live deployment. Paths below are relative to the project root, one directory above `frontend`.

## System overview

- `frontend/` is an Expo/React Native application. It calls the API at `EXPO_PUBLIC_BACKEND_URL` with `/api` appended and a Supabase access token. It also uses Supabase directly for authentication, selected data and storage operations, and Realtime subscriptions.
- `backend-node/` is the current Fastify/TypeScript API described by the root README. It uses Supabase Auth and PostgreSQL, ordinarily through a request-scoped client carrying the user's bearer token so database policies apply.
- `supabase/migrations/` contains the main PostgreSQL schema, policies, functions, triggers, storage and Realtime changes. `frontend/supabase/migrations/` is a separate migration directory; its contents must also be reconciled with the target database before deployment.
- `backend/server.py` is a separate FastAPI/MongoDB implementation with its own authentication and integrations. The root README directs development to the Node API; the checkout alone does not establish whether the Python service is deployed anywhere.

```text
Expo/web app -- Supabase Auth --> access token
     |              | 
     |              +--> Supabase Data API / Storage / Realtime
     +-- bearer token --> Fastify API --> Supabase Auth + Data API / Storage
                              |--------> OpenRouter (coach)
                              +--------> Razorpay (legacy API payment flow)
Expo/web app --------------------------> RevenueCat (client purchases)
```

## API and authorization

`backend-node/src/app.ts` registers the modules below. Most routes use `/api`; `/healthz`, `/readyz` and `/v1/me` are outside that prefix. Authentication compatibility endpoints (`/api/auth/register` and `/api/auth/login`) are public; normal application operations require a bearer token. The Razorpay hosted checkout and its verification endpoint use a short-lived signed checkout token rather than a bearer token. Consult route files for the exact methods, schemas and exceptions.

| Area | Route families | Responsibility |
| --- | --- | --- |
| Auth and profile | `/api/auth/*`, `/api/onboarding`, `/api/profile`, `/api/privacy`, `/v1/me` | Sign-in compatibility, identity, onboarding and preferences. |
| Recovery | `/api/dashboard`, `/api/health-timeline`, `/api/cravings`, `/api/journal`, `/api/panic/*`, `/api/relapse`, `/api/goals`, `/api/achievements`, `/api/stats` | Progress calculations and recovery records. |
| Social | `/api/users/*`, `/api/friends/*`, `/api/feed/*`, `/api/blocks`, `/api/reports`, `/api/notifications/*` | Discovery, friendships, posts, moderation and notifications. |
| Community | See `backend-node/src/modules/community/community.routes.ts` | Direct and group messaging, groups and community media. |
| Challenges, calls and rooms | `/api/challenges/*`; see `calls/` and `group-rooms/` route files | Challenge membership, call state and signaling, and group audio rooms. |
| Coach | `/api/coach/history`, `/api/coach/quota`, `/api/coach/message`, `/api/coach/chat` | Context-aware coaching and daily quota. |
| Premium | `/api/premium/status`, `/api/premium/order`, `/api/premium/checkout`, `/api/premium/checkout/verify`, `/api/premium/verify` | Razorpay orders, checkout, signature verification and server-side entitlement status. |

The auth guard validates claims and retrieves the user via Supabase Auth. Database requests generally use the publishable key plus the user's token; authorization therefore depends on the target database's grants and RLS policies as well as API checks. The payment module exceptionally uses a server-only service-role client to manage payment transactions. Never expose that key in the app.

Fastify applies Helmet, CORS, a 1 MiB body limit, request timeouts and a global per-IP rate limit, with stricter limits on some routes. Production rejects `*` in `ALLOWED_ORIGINS`; the CORS code also permits HTTP localhost and `127.0.0.1` origins and requests without an Origin. Authorization and cookie headers are redacted in logs. `/healthz` and `/readyz` return static status responses; they do not probe Supabase or external providers.

## Data and client behavior

- Supabase stores profiles, recovery records, social content, notifications, calls, rooms, quota and payment transactions in `qb_` tables. The migration files are the source for schema and policy details; actual applied versions and dashboard settings must be checked separately.
- The app subscribes to Supabase Postgres changes for social activity, notifications, messages, call signals and group rooms. Calls use WebRTC media with API/Supabase signaling; connectivity may require configured TURN infrastructure.
- Community media uses the private `qb-community` Storage bucket and signed URLs. Review the applicable bucket policies alongside table RLS.
- The API client caches selected recovery GETs per user and queues supported cravings, journal, goals and panic-completion writes when offline or sync is disabled. Community writes are not queued. Queue replay is sequential; the first failure stops the flush. This is not a general offline guarantee.
- Coach conversation history is device-local in the current flow; compatibility history endpoints return an empty list or no content. The client sends recent history and the server loads progress context for provider requests. Normal coaching requires OpenRouter; urgent-message handling uses a local response. Quota is persisted via database logic, with limits dependent on server-side premium status.
- Selfie migration history is inconsistent across directories: the root migrations introduce cloud selfies, while `frontend/supabase/migrations/20261024211500_make_progress_selfies_device_only.sql` drops the table and storage policies. A cloud helper remains in source. Check which migrations are actually applied and the active app flow before assuming cloud sync exists or applying either sequence.

## Integrations

| Integration | Implementation and operational boundary |
| --- | --- |
| Supabase | Auth, PostgreSQL/RLS, Storage and Realtime. The frontend uses a publishable key; the API uses the user token for ordinary operations. Configure auth providers, redirect URLs, grants, policies, buckets and Realtime for the target project. |
| OpenRouter | Optional server configuration enables non-urgent coach replies. Messages, recent history and relevant progress context are sent to the provider. Missing, invalid or unavailable provider configuration produces an API error for ordinary messages. |
| RevenueCat | The frontend SDK fetches and caches entitlements and handles platform purchases. See `frontend/docs/revenuecat.md` for offerings and store setup. |
| Razorpay | The Node API separately creates INR orders, serves checkout and verifies HMAC signatures before marking transactions paid. It requires server-side Razorpay credentials and a Supabase service-role key. |
| Google/Firebase | Optional frontend Google sign-in uses Firebase and Google OAuth configuration; the resulting identity token is used by the auth flow. Configure authorized domains, platform OAuth clients and redirects externally. |
| WebRTC/TURN | Peer media uses WebRTC; call and group-room signaling uses API endpoints and Supabase Realtime. TURN settings are client-visible and should not be treated as a durable secret. |

**Premium boundary:** the frontend checks RevenueCat entitlements, while `backend-node/src/modules/premium/premium.policy.ts` derives server premium from `qb_payment_transactions` for Razorpay. No RevenueCat-to-server entitlement synchronization is established by these files. Verify and reconcile this before relying on RevenueCat purchases to unlock server-enforced features such as coach quota.

## Configuration

Values are intentionally omitted. `EXPO_PUBLIC_*` variables are embedded in client builds and are not secret storage. Set server credentials only in the backend runtime's secret manager or environment.

### Node API

| Variable | Purpose |
| --- | --- |
| `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` | Required Supabase project connection. |
| `ALLOWED_ORIGINS` | Required comma-separated CORS allowlist; wildcard is rejected in production. |
| `NODE_ENV`, `HOST`, `PORT`, `LOG_LEVEL`, `REQUEST_TIMEOUT_MS` | Runtime, listener, logging and timeout settings; defaults are in `backend-node/src/config.ts`. |
| `OPENROUTER_API_KEY`, `OPENROUTER_MODEL`, `OPENROUTER_TIMEOUT_MS` | Optional coach provider key, model and timeout. |
| `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `SUPABASE_SERVICE_ROLE_KEY` | Required together for the Razorpay order/checkout flow; keep server-side. |

The older Python service separately reads `MONGO_URL`, `DB_NAME`, `JWT_SECRET_KEY`, `EMERGENT_LLM_KEY`, `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET`; these are not the Node API configuration.

### Frontend build

| Variable | Purpose |
| --- | --- |
| `EXPO_PUBLIC_BACKEND_URL` | API origin/base URL; the client appends `/api`. |
| `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Required client connection to Supabase. |
| `EXPO_PUBLIC_REVENUECAT_IOS_API_KEY`, `EXPO_PUBLIC_REVENUECAT_ANDROID_API_KEY`, `EXPO_PUBLIC_REVENUECAT_WEB_API_KEY`, `EXPO_PUBLIC_REVENUECAT_TEST_API_KEY`, `EXPO_PUBLIC_REVENUECAT_ENTITLEMENT_ID` | RevenueCat platform SDK keys, development test key and entitlement identifier. |
| `EXPO_PUBLIC_GOOGLE_AUTH_ENABLED`, `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID`, `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID`, `EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID` | Optional Google sign-in switch and OAuth clients. |
| `EXPO_PUBLIC_FIREBASE_API_KEY`, `EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN`, `EXPO_PUBLIC_FIREBASE_PROJECT_ID`, `EXPO_PUBLIC_FIREBASE_APP_ID` | Firebase client configuration for Google sign-in. |
| `EXPO_PUBLIC_TURN_URLS`, `EXPO_PUBLIC_TURN_USERNAME`, `EXPO_PUBLIC_TURN_CREDENTIAL` | Optional client-side TURN server configuration. |

## Running and deployment

1. Use Node 22 for the Node API. Configure its environment and run `npm install` and `npm run dev` in `backend-node/`. For a standalone production process use `npm run build` and `npm start`; set `HOST` appropriately for the hosting environment.
2. Configure the frontend and run `npm install` and `npm run web` in `frontend/`. The root README refers to `.env.example` files; confirm they exist in the checkout before using its copy commands. Do not copy production secrets into frontend configuration.
3. For Vercel, `backend-node/vercel.json` rewrites requests to `api/serverless.ts` and sets a 60-second function maximum. `frontend/vercel.json` builds the web export into `dist` and defines dynamic-route rewrites. They are separate deployment configurations; point the frontend at the deployed API and configure CORS for the frontend origin.
4. `frontend/eas.json` defines internal preview and production EAS build profiles. Configure each environment's public frontend variables and provider-side OAuth, purchase and app identifiers before building.
5. Before applying migrations, compare the target's migration history against both migration directories, especially the selfie changes. Verify Auth redirect settings, RLS/grants, private bucket policies, Realtime publication, and provider credentials in the intended environment. Do not assume deployment configuration proves that any service or migration is live.
6. Check `/healthz` and `/readyz`, then exercise authenticated profile/recovery, realtime social flows and any configured purchases or coaching end to end. Static health responses alone do not validate dependencies.

Backend checks from `backend-node/`: `npm run typecheck`, `npm test`, and `npm run build`. Existing tests include route security, coach, premium policy, group membership and migration contracts. External services and live database policies require separate integration verification.
