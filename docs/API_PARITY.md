# QuitBuddy API Parity

## Purpose and audit basis

This document compares the legacy FastAPI contract in `backend/server.py` with the TypeScript Fastify service in `backend-node/src`. The audit was refreshed on 2026-08-15 from source, not from an older endpoint count.

The legacy router has **63 route decorators**. FastAPI mounts that router at `/api`, so a legacy decorator such as `@api_router.get("/dashboard")` is normalized here as `GET /api/dashboard`. FastAPI placeholders such as `{user_id}` and Fastify placeholders such as `:userId` are treated as the same URL shape.

## Current result

- Legacy method/path handlers present in Fastify: **62/63**.
- Legacy handler not present at the same path: **1/63**, `GET /api/`.
- Functional domains represented in Fastify: auth compatibility, profile, recovery, coach, users, friends, direct chat, private media, feed, privacy, groups, challenges, notifications, moderation, and premium.
- Node-only routes: `GET /healthz`, `GET /readyz`, `GET /v1/me`, `POST /api/coach/message`, and `POST /api/premium/checkout/verify`.
- The Expo frontend uses Supabase Auth directly for register, login, guest login, session restore, and logout. The three `/api/auth/*` mutation routes remain compatibility endpoints for older clients.

`Implemented` in this matrix means a Fastify handler is registered at the normalized legacy method/path. It does **not** mean full response-contract, RLS, provider, device, concurrency, or load-test parity has been proved. Those release gates are listed below.

## Route matrix

| # | Domain | Legacy contract | Fastify status | Evidence and compatibility note |
|---:|---|---|---|---|
| 1 | Auth | `POST /api/auth/register` | Implemented | Supabase email/password compatibility route; returns `202` when email confirmation is required. Current Expo uses `supabase.auth.signUp` directly. |
| 2 | Auth | `POST /api/auth/login` | Implemented | Supabase password-login compatibility route with route-specific rate limit. Current Expo signs in directly. |
| 3 | Auth | `POST /api/auth/guest` | Implemented, externally disabled | Calls Supabase anonymous sign-in, but anonymous sign-ins are currently disabled in the target project's Auth settings. The route therefore returns the provider-disabled error until an operator enables the provider. |
| 4 | Auth/profile | `GET /api/auth/me` | Implemented | Registered by the profile module under the `/api` prefix; returns the mapped `qb_profiles` record and authenticated user fields. |
| 5 | Profile | `POST /api/onboarding` | Implemented | Validates onboarding fields, updates the authenticated profile, and awards onboarding XP only once. |
| 6 | Profile | `PATCH /api/profile` | Implemented | Owner-scoped profile update; maps legacy `avatar` to `avatar_path`. |
| 7 | Recovery | `GET /api/dashboard` | Implemented | Computes streak, money, life regained, milestones, mood, level, and health summary from Supabase data. |
| 8 | Recovery | `GET /api/health-timeline` | Implemented | Supports optional `quit_type` and returns achieved/progress state. |
| 9 | Recovery | `POST /api/cravings` | Implemented | Owner-scoped insert plus XP/cravings update. |
| 10 | Recovery | `GET /api/cravings` | Implemented | Owner-scoped bounded list and derived statistics. |
| 11 | Recovery | `POST /api/journal` | Implemented | Owner-scoped insert and XP update. |
| 12 | Recovery | `GET /api/journal` | Implemented | Owner-scoped bounded journal history. |
| 13 | Recovery | `POST /api/panic/complete` | Implemented | Updates cravings defeated and XP. |
| 14 | Recovery | `GET /api/panic/context` | Implemented | Returns recovery context for the panic flow. |
| 15 | Recovery | `POST /api/relapse` | Implemented | Records relapse and restarts streak. |
| 16 | Goals | `POST /api/goals` | Implemented | Owner-scoped validated goal creation. |
| 17 | Goals | `GET /api/goals` | Implemented | Returns goals with savings progress and estimated days remaining. |
| 18 | Goals | `DELETE /api/goals/{goal_id}` | Implemented | Fastify path is `/api/goals/:goalId`; deletion is constrained to the authenticated owner. |
| 19 | Recovery | `GET /api/achievements` | Implemented | Computes achievements and level from profile state. |
| 20 | Coach | `GET /api/coach/quota` | Implemented | Five daily free messages unless a verified premium payment is active. |
| 21 | Coach | `POST /api/coach/chat` | Implemented | SSE-compatible deterministic support response, persisted history, crisis-sensitive wording, and route-specific rate limit. |
| 22 | Coach | `GET /api/coach/history` | Implemented | Owner-scoped bounded history from `qb_coach_messages`. |
| 23 | Users | `GET /api/users/search` | Implemented | Escaped case-insensitive search with privacy, block, and relationship filtering. |
| 24 | Users | `GET /api/users/suggested` | Implemented | Excludes self, friends, and blocked users; respects private profiles. |
| 25 | Users | `GET /api/users/{user_id}` | Implemented | Fastify path is `/api/users/:userId`; privacy and friendship state determine exposed fields. |
| 26 | Friends | `POST /api/friends/request` | Implemented | Validates target, block state, privacy, and duplicate relationship state. |
| 27 | Friends | `POST /api/friends/respond` | Implemented | Recipient-only accept/decline flow; accepted requests create canonical friendships. |
| 28 | Friends | `GET /api/friends/requests` | Implemented | Authenticated pending incoming requests, bounded to 50. |
| 29 | Friends | `GET /api/friends` | Implemented | Authenticated list with privacy filtering. |
| 30 | Direct chat | `POST /api/chats/{friend_id}/messages` | Implemented | Fastify path uses `:friendId`; friendship/block checks, strict media validation, private Storage upload, and cleanup on insert failure. |
| 31 | Media | `GET /api/media/audio/{message_id}` | Implemented | Fastify path uses `:messageId`; authenticated participant check followed by a short-lived signed Storage redirect. |
| 32 | Direct chat | `GET /api/chats/{friend_id}/messages` | Implemented | Friendship/block authorization, cursor pagination, and five-minute signed media URLs. |
| 33 | Direct chat | `GET /api/chats` | Implemented | Authenticated chat summaries with bounded/cursor-aware data access. |
| 34 | Feed | `POST /api/feed` | Implemented | Validated authenticated post creation. |
| 35 | Feed | `GET /api/feed` | Implemented | Friend/self feed with a bounded fallback; block filtering and aggregate reaction counts. |
| 36 | Feed | `POST /api/feed/{post_id}/like` | Implemented | Fastify path uses `:postId`; toggles the authenticated user's reaction. |
| 37 | Feed | `POST /api/feed/{post_id}/comments` | Implemented | Fastify path uses `:postId`; validated authenticated comment creation. |
| 38 | Feed | `GET /api/feed/{post_id}/comments` | Implemented | Bounded chronological comments with profile cards. |
| 39 | Recovery | `GET /api/stats` | Implemented | Computes streak, money, craving distributions, journal averages, and weekly summary. |
| 40 | Privacy | `PATCH /api/privacy` | Implemented | Owner-scoped validated merge with optimistic concurrency check. |
| 41 | Privacy | `GET /api/privacy` | Implemented | Returns the normalized privacy-settings shape expected by the frontend. |
| 42 | Groups | `POST /api/groups` | Implemented | Creates a group and owner membership; validation and RLS apply. |
| 43 | Groups | `GET /api/groups` | Implemented | Authenticated membership list with cursor pagination. |
| 44 | Groups | `GET /api/groups/discover` | Implemented | Authenticated discovery with cursor pagination. |
| 45 | Groups | `GET /api/groups/{group_id}` | Implemented | Fastify path uses `:groupId`; returns member-aware group detail. |
| 46 | Groups | `POST /api/groups/{group_id}/join` | Implemented | Capacity check, duplicate protection, and user-scoped RLS insert. |
| 47 | Groups | `POST /api/groups/{group_id}/leave` | Implemented | Member-only leave; owner cannot leave through this route. |
| 48 | Groups | `GET /api/groups/{group_id}/messages` | Implemented | Membership authorization and cursor pagination. |
| 49 | Groups | `POST /api/groups/{group_id}/messages` | Implemented | Membership authorization and validated text insert. |
| 50 | Challenges | `POST /api/challenges` | Implemented | Validates type/duration, creates the challenge, and auto-enrolls the creator. |
| 51 | Challenges | `GET /api/challenges` | Implemented | Returns visible challenges and leaderboard-compatible participant data. |
| 52 | Challenges | `POST /api/challenges/{challenge_id}/join` | Implemented | Fastify path uses `:challengeId`; rejects expired challenges and duplicate enrollment. |
| 53 | Notifications | `GET /api/notifications` | Implemented | Owner-scoped bounded list and unread count. |
| 54 | Notifications | `POST /api/notifications/read` | Implemented | Marks the authenticated user's unread notifications read. |
| 55 | Moderation | `POST /api/users/{user_id}/block` | Implemented | Fastify path uses `:userId`; prevents self-block, clears pending requests, and respects RLS. |
| 56 | Moderation | `POST /api/users/{user_id}/unblock` | Implemented | Owner-scoped block deletion. |
| 57 | Moderation | `GET /api/blocks` | Implemented | Owner-scoped bounded blocked-user list. |
| 58 | Moderation | `POST /api/reports` | Implemented | Validated report insert; prevents self-report. |
| 59 | Premium | `POST /api/premium/order` | Implemented, configuration-dependent | Creates a Razorpay order and database transaction only when all required server secrets are present. Otherwise returns `503 PAYMENTS_NOT_CONFIGURED`. |
| 60 | Premium | `GET /api/premium/checkout` | Implemented, configuration-dependent | Signed 15-minute checkout session, restrictive CSP, Razorpay-hosted checkout, and no-store response. |
| 61 | Premium | `POST /api/premium/verify` | Implemented, configuration-dependent | Authenticated legacy verification path with HMAC signature validation and idempotent state transition. |
| 62 | Premium | `GET /api/premium/status` | Implemented | Derives entitlement from verified `paid` transactions and reports whether payment integration is configured. |
| 63 | Legacy health | `GET /api/` | Not implemented at legacy path | Replaced operationally by `GET /healthz` and `GET /readyz`. Add an alias only if an external client or monitor depends on the old URL. |

## Node-only and compatibility routes

| Route | Purpose | Authentication |
|---|---|---|
| `GET /healthz` | Process liveness | None; excluded from rate limiting |
| `GET /readyz` | Process readiness placeholder | None; excluded from rate limiting; currently does not probe Supabase or third-party dependencies |
| `GET /v1/me` | Minimal bearer-token verification endpoint | Supabase access token |
| `POST /api/coach/message` | Newer alias for the coach SSE handler | Supabase access token |
| `POST /api/premium/checkout/verify` | Checkout-page verification without exposing a user bearer token in the page | Signed checkout token plus valid Razorpay signature |

## Authentication architecture

The current Expo client no longer depends on the legacy custom JWT issue endpoints for normal use:

1. `frontend/src/context/AuthContext.tsx` calls `supabase.auth.signUp`, `signInWithPassword`, `signInAnonymously`, `getSession`, `onAuthStateChange`, and `signOut` directly.
2. `frontend/src/api/client.ts` obtains the current Supabase access token and sends it as `Authorization: Bearer <token>` to `${EXPO_PUBLIC_BACKEND_URL}/api`.
3. Fastify validates token claims and then calls `getUser(token)` before attaching `request.authUser`.
4. Request-scoped Supabase clients forward the bearer token so PostgreSQL RLS remains active.
5. `/api/auth/register`, `/api/auth/login`, and `/api/auth/guest` exist for legacy API compatibility, not as the primary Expo flow.

Anonymous sign-in is **currently disabled** in the target Supabase project's external Auth settings. This is not a code defect: the route and frontend call are present, but the provider rejects the operation. Before enabling it in production, configure abuse controls such as CAPTCHA and auth rate limits, and decide whether anonymous accounts may access community functionality because anonymous sessions use the authenticated database role. Otherwise, disable or remove the guest-entry control in release builds.

## Media contract

The legacy API exposed an audio route and stored media in a less bounded form. The Fastify implementation normalizes direct-message media as follows:

- Private bucket: `qb-media`.
- Maximum decoded object size: 700 KiB.
- Images: JPEG, PNG, or WebP.
- Voice: MP4/M4A, WebM, MP3, AAC, or WAV variants enumerated in the migration.
- File signatures are checked against the declared MIME type.
- Paths are sender-owned UUID paths under `<sender-id>/<image|audio>/...`.
- Database constraints tie media type, path, MIME, and voice duration together.
- Participant reads use RLS and five-minute signed URLs.
- `GET /api/media/audio/:messageId` is authenticated and redirects only after participant authorization.

The Expo chat response uses `audio_url` for voice messages and `image` for image messages. Device-level playback and upload success still require end-to-end tests on iOS, Android, and web.

## Premium and checkout contract

The frontend calls `POST /premium/order`, opens the returned `checkout_path`, and refreshes `GET /premium/status` after checkout. Fastify supports both verification shapes:

- Legacy/native verification: authenticated `POST /api/premium/verify`.
- Hosted checkout verification: `POST /api/premium/checkout/verify` using a signed, expiring checkout token.

Premium is never activated from a client assertion alone. Activation requires a Razorpay HMAC signature matching the stored order, matching amount/currency/plan, and an atomic `created` to `paid` transition. This flow is intentionally unavailable without `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, and server-only `SUPABASE_SERVICE_ROLE_KEY`.

## Database and migration dependency

The route set depends on all five local SQL files:

| File | Route dependency |
|---|---|
| `202608150001_quitbuddy_foundation.sql` | Profiles, recovery, social, chat, feed, groups, notifications, blocks, and reports |
| `202608150002_auth_and_feature_completion.sql` | Auth profile trigger, coach history, challenges, participants, and payment transactions |
| `202608150003_indexes_and_profile_rls.sql` | Foreign-key indexes and privacy-aware profile reads |
| `202608150004_private_chat_media.sql` | Private bucket, direct-message media columns/constraints, and Storage policies |
| `202608150005_social_rls_and_notifications.sql` | Social mutation policies and trusted notification triggers |

Live MCP inspection of project `yrhjkzipdzycjevqepaf` on 2026-08-15 found 21 `qb_*` public tables, all with RLS enabled, and the `private_chat_media` and `social_rls_and_notifications` migrations in Supabase migration history. The first three SQL changes are reflected in the live schema, but were applied outside tracked migration history; reconcile migration history before introducing a second environment.

## Verification evidence

The current repository provides the following automated evidence:

- `npm run typecheck` in `backend-node`: TypeScript compilation without emit.
- `npm run build` in `backend-node`: production TypeScript build.
- `npm test` in `backend-node`: 100 passing Vitest tests across `test/app.test.ts`, `test/config.test.ts`, and `test/route-security.test.ts` in the 2026-08-15 verification run.
- Tests cover health/readiness, unauthenticated rejection across protected route families, route registration, public validation edges, security headers, configured CORS preflight, denied origins, request IDs, one-MiB body rejection, global and auth-route rate-limit exhaustion, bounded 404 behavior, production wildcard-CORS rejection, required configuration, timeout validation, and origin normalization.
- `npm run lint` and `npx tsc --noEmit` in `frontend` passed at the last recorded run.
- Expo Doctor passed all 18/18 checks in the 2026-08-15 verification run.
- `npm audit --omit=dev` in `backend-node` reported zero vulnerabilities.
- Frontend `npm audit` still reports 10 high-severity findings. They collapse to the Metro build-tool dependency on vulnerable `image-size` parsers; the suggested forced fix downgrades Expo to 53 and is not a compatible Expo SDK 54 remediation. This remains a tracked dependency risk and must not be represented as resolved.
- Live Supabase security advisor returned no findings on 2026-08-15.
- Live performance advisor returned only `unused_index` informational notices, expected while every `qb_*` table has zero rows. Index removal is not justified by an empty database.

## Remaining parity and release gates

Route registration is substantially complete, but production release still requires broader proof:

| Gate | Required evidence |
|---|---|
| Legacy root | Decide whether `GET /api/` must remain; add and test an alias if any external consumer depends on it. |
| Contract tests | Compare status codes and response bodies for representative legacy and Fastify requests, including validation failures. |
| RLS negative tests | Prove that user A cannot read or mutate user B's recovery, messages, profile-private fields, payments, notifications, or Storage objects. |
| Auth settings | Verify email confirmation, redirect URLs, password policy, leaked-password protection, anonymous sign-in decision, CAPTCHA, and rate limits in the target Supabase project. |
| Media devices | Send, receive, replay, expire, and reject image/voice media on iOS, Android, and web. |
| Payments | Use Razorpay test mode to verify success, bad signature, replay, duplicate callback, expired checkout token, provider failure, refund handling, and status refresh. |
| Social concurrency | Test duplicate friend requests, simultaneous friendship acceptance, group capacity races, duplicate challenge joins, and notification fan-out. |
| Pagination | Test cursor stability under concurrent inserts for chat and group routes; add cursor pagination to currently fixed-limit social/recovery lists before high-volume use. |
| Coach safety | Review crisis wording, quota boundaries, health disclaimers, retention, and escalation requirements with qualified product/legal stakeholders. |
| Load | Establish measured SLOs and load-test authenticated dashboard, chat, feed, notifications, coach, and checkout flows. |

## Completion definition

The migration may be described as **method/path complete except for the legacy root health alias**. It must not be described as fully production-ready until the external settings, secrets, RLS-negative tests, payment tests, device media tests, observability, backup/restore, and load gates in `PRODUCTION_READINESS_REPORT.md` are satisfied.
