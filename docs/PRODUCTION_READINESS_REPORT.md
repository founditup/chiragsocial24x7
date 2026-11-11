# QuitBuddy Production Readiness Report

**Assessment date:** 2026-08-15  
**Repository:** `/Users/karthikeyan/Desktop/Quitbuddy123-main 3`  
**Target Supabase project:** `yrhjkzipdzycjevqepaf`  
**Target Supabase URL:** `https://yrhjkzipdzycjevqepaf.supabase.co`  
**Scope:** Expo/React Native frontend, legacy FastAPI service, replacement Node.js/Fastify service, Supabase Auth/Postgres/Storage schema, security controls, tests, deployment, and scale planning.

## 1. Executive summary

QuitBuddy is a cross-platform recovery application with account onboarding, streak and savings calculations, cravings, journaling, panic support, health milestones, goals, achievements, social feeds, friendships, direct and group chat, challenges, notifications, moderation, coaching, privacy controls, and Razorpay premium flows.

The codebase now has a credible production-oriented architecture:

- Expo Router and React Native provide iOS, Android, and web clients.
- Supabase Auth owns user identities and sessions.
- A TypeScript Fastify service replaces the legacy FastAPI/MongoDB runtime for business APIs.
- Supabase Postgres stores normalized application data behind row-level security.
- Supabase Storage holds direct-message media in a private bucket.
- Razorpay order creation and signature verification are server-side and fail closed when secrets are missing.

The legacy FastAPI source contains 63 `/api` routes. Fastify implements 62 at matching normalized method/path contracts; the only missing legacy alias is `GET /api/`, which is operationally replaced by `GET /healthz` and `GET /readyz`. The Expo client uses direct Supabase Auth, while compatibility auth endpoints remain available for older clients.

The live target database was inspected through the Supabase MCP connection on 2026-08-15. It contained 21 `qb_*` public tables, all with RLS enabled and zero rows. The Supabase security advisor returned no findings. The performance advisor reported only unused-index informational notices, which are expected for an empty database and are not evidence that the indexes should be removed.

This is a substantial improvement over the legacy design, but **the application should not yet be represented as fully production-ready**. The remaining release blockers are operational and validation-heavy:

1. Confirm Supabase Auth provider settings, especially the explicit decision to enable or disable anonymous sign-in.
2. Provision Razorpay and service-role secrets in a server-only secret manager before testing payments.
3. Reconcile the first three SQL files with tracked Supabase migration history.
4. Add database/RLS integration tests, route-level contract tests, and payment/media end-to-end tests.
5. Prove iOS, Android, and web behavior, including media playback and checkout return flow.
6. Add production observability, distributed rate limiting, backup/restore procedures, and incident runbooks.
7. Establish and load-test SLOs before claiming support for 100,000 or 1,000,000 users.
8. Track and remediate the 10 high-severity frontend dependency findings inherited through Metro's `image-size` build tooling; there is currently no compatible Expo SDK 54 audit fix.

The correct readiness statement is: **feature-complete at the route-registration level except for one legacy health alias, with a strong database and security foundation; production launch remains gated on external configuration, integration testing, operational controls, and measured capacity evidence.**

## 2. Scope, evidence, and confidence

### 2.1 Inspected artifacts

This report is based on direct inspection of:

- `backend/server.py`, the legacy FastAPI/MongoDB implementation.
- `backend-node/src`, including app bootstrap, authentication, errors, Supabase clients, and all domain modules.
- `backend-node/test/app.test.ts`, `backend-node/test/config.test.ts`, and `backend-node/test/route-security.test.ts`.
- `frontend/app`, `frontend/src/api`, `frontend/src/context`, reusable UI components, themes, and storage adapters.
- Five SQL files under `supabase/migrations`.
- Current package manifests and scripts.
- Live Supabase tables, migration history, and advisor results for project `yrhjkzipdzycjevqepaf`.

### 2.2 Verified facts versus recommendations

Statements prefixed by **Current** describe inspected implementation or live MCP evidence. Statements prefixed by **Required** or **Recommended** are launch controls that are not proved by the repository alone.

**Confirmed external fact:** anonymous Auth is disabled in the target Supabase project.

No claim is made that:

- email confirmation, CAPTCHA, leaked-password protection, MFA, redirect URLs, or SMTP are configured;
- Razorpay credentials are present or a real/test payment has completed;
- service-role credentials are deployed correctly;
- every RLS policy has passed adversarial integration tests;
- the application has passed App Store, Play Store, privacy, medical, or legal review;
- the system has sustained 100,000 or 1,000,000 users under measured load;
- backup restore, failover, disaster recovery, alerting, or incident response has been exercised.

### 2.3 First-party line inventory

The measured first-party source footprint is **12,479 lines** across Python, TypeScript, TSX, JavaScript, and SQL files, excluding generated/dependency directories such as `node_modules` and `dist`. Including first-party JSON and Markdown brings the inspected project footprint to **29,856 lines**. These counts describe physical lines, not logical statements, complexity, test coverage, or maintainability.

### 2.4 Data classification

QuitBuddy processes data that should be treated as sensitive even if local law does not classify every field as regulated health data:

| Classification | Examples | Minimum handling |
|---|---|---|
| Identity/account | Email, user ID, username, display name, age, country, gender | Least privilege, encrypted transport/storage, retention and deletion rules |
| Recovery/wellbeing | Quit types, usage count, addiction duration, reasons, quit date, cravings, relapse notes, journal mood/stress/sleep | Confidential, owner-only by default, no sensitive logging, explicit retention/export/delete handling |
| Communications | Direct messages, group messages, images, voice recordings | Participant/member authorization, private Storage, short-lived URLs, moderation and retention policy |
| Social graph | Friends, requests, groups, blocks, reports, feed activity | RLS plus application authorization; protect against enumeration and harassment |
| Payments | Razorpay order/payment references, plan, amount, status | Server-side verification, no card data storage, immutable auditability, restricted service-role use |
| Security telemetry | IP, request ID, auth failures, provider errors | Redact credentials and message/wellbeing content; define short retention |

## 3. Architecture

### 3.1 Legacy architecture

The legacy application uses an Expo client, a monolithic FastAPI server, MongoDB documents, custom application JWTs, and inline/base64-oriented media patterns. This design concentrates authentication, authorization, persistence, and business calculations in one Python file and makes database-level authorization difficult.

Primary legacy risks include long-lived custom tokens, weak revocation semantics, broad CORS behavior, unauthenticated media access, document-level data coupling, and limited horizontal scaling controls.

### 3.2 Current target architecture

```text
Expo iOS / Android / Web
  |-- direct Supabase Auth calls
  |-- Bearer access token on business API calls
  v
Node.js 22 + Fastify 5
  |-- auth guard: getClaims + getUser
  |-- Zod request validation
  |-- business authorization
  |-- request-scoped Supabase client
  |-- Razorpay server calls and signature verification
  v
Supabase
  |-- Auth identities and sessions
  |-- Postgres: 21 qb_* tables with RLS
  |-- private schema: security-definer trigger functions
  |-- Storage: private qb-media bucket
  `-- generated social notifications
```

### 3.3 Trust boundaries

1. **Client boundary:** Expo code and all `EXPO_PUBLIC_*` values are public. No service-role or Razorpay secret may exist in the client bundle.
2. **API boundary:** Fastify accepts untrusted headers, bodies, query strings, media, and bearer tokens. Validation and authorization must happen before privileged access.
3. **Database boundary:** Request-scoped Supabase clients carry the user's token, preserving RLS. Service-role access bypasses RLS and is limited to verified payment state transitions.
4. **Storage boundary:** Media objects are private. Object paths, bucket policies, database rows, and signed URLs jointly control access.
5. **Provider boundary:** Razorpay responses and callbacks are untrusted until identifiers, amount, currency, order ownership, signature, and state are verified.

### 3.4 Runtime behavior

The Fastify service is stateless for normal requests. This supports horizontal replicas, but the current global rate limit is in-process unless a shared store is configured. At more than one replica, each replica has an independent counter; distributed abuse controls therefore require Redis or an equivalent shared rate-limit service.

`GET /healthz` reports process liveness. `GET /readyz` currently returns a static ready response and does not prove Supabase, Storage, DNS, or Razorpay connectivity. Production orchestration may use the current endpoint for process readiness, but dependency health requires separate synthetic checks or a deliberately bounded readiness probe.

## 4. Frontend and user experience

### 4.1 Current frontend surface

The Expo Router application includes:

- welcome, login, registration, and guest entry;
- multi-step onboarding;
- dashboard/home;
- recovery journey and health timeline;
- craving logging and panic support;
- journal, statistics, savings, and goals;
- coach history, quota, quick prompts, and streaming responses;
- social feed, comments, reactions, friends, search, direct chat, groups, and challenges;
- notifications;
- profile, avatar selection, relapse restart, privacy/block controls, sharing, premium, and logout.

The first screen is the usable authentication experience, not a marketing landing page. Navigation is organized through Expo Router tabs plus focused modal/detail routes.

### 4.2 Theme system

**Current:** `ThemeContext` supports three modes: `light`, `dark`, and `system`. The selected mode is persisted under `qb_theme_mode`; system mode follows `useColorScheme`. Status bar and navigation treatment respond to the effective theme.

The design system centralizes light/dark colors and common spacing, typography, radii, and reusable controls. The profile screen exposes the three modes as an accessible radio-style segmented choice with sun, moon, and device icons.

**Required before release:** capture visual-regression baselines for every primary route in light and dark mode at representative phone, tablet, and web sizes. System mode does not need separate visual snapshots beyond proving that an OS theme change produces the appropriate light/dark result.

### 4.3 Components and iconography

The frontend uses reusable `Button`, `IconButton`, `Input`, `Card`, `Screen`, `LoadingState`, `EmptyState`, and toast/confetti primitives. It uses Expo vector icons, primarily Ionicons, for recognizable actions. Screens include loading, empty, failure, disabled, permission, modal, and quota states rather than only happy-path layouts.

Modernization is visible in compact hierarchy, consistent spacing, restrained card radii, icon-driven actions, tab segmentation, recovery metrics, and platform-responsive navigation. The experience is domain-focused rather than a generic dashboard template.

### 4.4 Accessibility

**Current evidence:** the code contains explicit accessibility roles, labels, hints, selected/checked/busy/disabled states, live regions, and progress semantics across onboarding, home, social, profile, chat, group chat, authentication, and shared controls. Major controls have `testID` attributes that can support automated interaction testing.

**Not yet proved:** WCAG conformance, screen-reader traversal order, dynamic type behavior, color contrast across all states, keyboard-only web use, reduced-motion behavior, focus management after navigation/modals, or voice-control labels.

**Required accessibility acceptance:**

- Test VoiceOver on iOS and TalkBack on Android for auth, onboarding, craving, panic, chat, payment, and logout.
- Test browser keyboard navigation, visible focus, and modal focus trapping.
- Test 200% font scaling without clipped labels or unreachable actions.
- Measure contrast for normal text, muted text, disabled controls, destructive actions, and charts in both themes.
- Respect reduced-motion preferences for confetti and animated progress.
- Provide non-color indicators for selected, success, failure, and progress states.

### 4.5 Frontend authentication and storage

Supabase Auth sessions use AsyncStorage through `@supabase/supabase-js`, with automatic refresh and persistence. This is functional across React Native and web, but storage risk differs by platform.

**Required hardening:** evaluate an Expo SecureStore-backed auth storage adapter for native builds. For web, maintain a strict CSP at the hosting layer, avoid third-party scripts on the app origin, and treat XSS prevention as session protection. Do not place recovery details, tokens, or payment data in analytics events or unencrypted custom storage.

### 4.6 Known frontend integration risks

- Guest entry currently fails because anonymous sign-ins are disabled in the target Supabase Auth settings.
- Registration can require email confirmation; the UI and redirect configuration must match the selected policy.
- Direct-message media requires the `qb-media` bucket and migration constraints/policies.
- Payment checkout requires a reachable HTTPS backend and configured provider secrets.
- SSE is implemented through an XHR-compatible stream path; proxy buffering and mobile network interruption need real-device validation.
- There is no frontend automated test suite in the repository. Existing `testID` coverage is useful but not a substitute for tests.

## 5. Authentication and identity

### 5.1 Current flow

The Expo client performs sign-up, password login, anonymous login, session restoration, auth-state subscription, and logout directly with Supabase. It loads the authenticated user's `qb_profiles` row and creates a fallback profile if needed. A database trigger creates a profile whenever a row is inserted into `auth.users`.

Fastify requires a bearer token on protected routes. The guard first calls `getClaims(token)` and then `getUser(token)`. This combines claim validation with a server check for the current Auth user before assigning `request.authUser`.

### 5.2 Compatibility endpoints

The Node service retains:

- `POST /api/auth/register`;
- `POST /api/auth/login`;
- `POST /api/auth/guest`;
- `GET /api/auth/me`.

These preserve older API consumers. Registration normalizes user metadata and returns `202` if email confirmation prevents an immediate session. Authentication routes have stricter route-specific rate limits than the global limit.

### 5.3 Anonymous users

**Current external state:** Supabase anonymous sign-ins are disabled. “Continue as a guest” therefore cannot succeed until an operator changes that setting. Production must either enable it with the controls below or remove/disable guest entry.

Anonymous users receive valid Supabase sessions and use the authenticated Postgres role. Therefore, enabling guest mode also grants access to any RLS policy available to authenticated users. Before enabling it in production:

- enable CAPTCHA or equivalent bot protection;
- review Supabase auth rate limits;
- decide whether anonymous users may search users, send requests, post, message, join groups, or create reports;
- consider a custom claim or profile flag to restrict social/premium actions;
- define automatic cleanup or conversion rules for abandoned anonymous accounts;
- test linking/conversion to a permanent account without data loss or account takeover.

### 5.4 Required Auth settings

The following are dashboard/operator settings, not repository code:

| Setting | Required decision |
|---|---|
| Email provider | Enable for password registration/login if those features ship |
| Confirm email | Recommended for permanent accounts; if enabled, configure the UI and redirects for pending confirmation |
| Site URL | Set to the canonical production web origin or approved deep-link landing URL |
| Redirect URLs | Add exact production web and app deep-link callbacks; remove development wildcards before launch |
| Anonymous sign-ins | Explicitly enable only if guest mode is approved with abuse controls |
| CAPTCHA | Enable on sign-up and anonymous entry where supported |
| Password policy | Set minimum strength appropriate for consumer accounts |
| Leaked-password protection | Enable if available on the selected Supabase plan |
| Secure password change | Enable and test recovery/reauth flows |
| SMTP | Configure a production sender, SPF, DKIM, DMARC, bounce handling, and branded templates |
| Session duration | Define inactivity and maximum lifetime appropriate to sensitive recovery data |
| MFA | Strongly recommended for staff/admin tooling; evaluate optional user MFA |

## 6. Database design and table catalog

### 6.1 Live state

Live MCP inspection found 21 public `qb_*` tables, all with RLS enabled and all empty at assessment time. The schema uses UUID keys tied to `auth.users`, `timestamptz`, numeric money fields, foreign keys, check constraints, bounded text, and indexes for owner and chronological access paths.

### 6.2 Table catalog

| Table | Purpose | Ownership/access model | Important constraints/indexes |
|---|---|---|---|
| `qb_profiles` | User identity extension, onboarding, recovery baseline, XP, privacy | Self insert/update/delete; privacy-aware authenticated reads | Auth user PK/FK, unique normalized username, bounded fields, age/cost/count checks |
| `qb_cravings` | Craving events | Owner-only | Intensity 1-5; `(user_id, created_at desc)` |
| `qb_journal_entries` | Mood, stress, energy, sleep, notes | Owner-only | 1-5 scales, sleep 0-24, bounded notes; owner/time index |
| `qb_goals` | Savings goals | Owner-only | Positive numeric cost; owner/time index |
| `qb_relapses` | Relapse history | Owner-only | Bounded notes; owner/time index |
| `qb_friendships` | Canonical accepted relationship | Participants can read; accepted-request-gated insert | Composite PK; `user_id < friend_id`; reverse lookup index |
| `qb_friend_requests` | Pending/accepted/declined requests | Participants read; sender inserts; recipient updates | Self-request check, pending uniqueness, recipient/status/time index |
| `qb_direct_messages` | Private text/media messages | Participants read; sender inserts after app checks | Different users, body-or-media, inbox/sender indexes, media consistency constraints |
| `qb_posts` | Community feed posts | Authenticated read with app privacy/block filtering; author insert/delete | Bounded body; created and author/time indexes |
| `qb_post_likes` | Reactions | Authenticated reads required by feed; self mutation | Composite PK; user index |
| `qb_post_comments` | Feed comments | Authenticated reads; author inserts | Bounded body; post/time and author indexes |
| `qb_groups` | Support groups | Authenticated discovery/detail; creator inserts | Bounded name/description; creator index |
| `qb_group_members` | Group membership and owner role | Authenticated membership reads; self joins; non-owner self leaves | Composite PK; role check; user index |
| `qb_group_messages` | Group chat | Members only | Bounded body; group/time and sender indexes |
| `qb_notifications` | Derived social events | Owner-only read/update | Partial unread index; actor index |
| `qb_blocks` | User safety blocks | Blocker-owned | Composite PK, no self-block, blocked-user index |
| `qb_reports` | Moderation reports | Reporter insert; no general user read policy | No self-report, bounded reason/details, reporter/reported indexes |
| `qb_coach_messages` | Coach conversation history/quota basis | Owner-only | Role enum, bounded body, owner/time index |
| `qb_challenges` | Social recovery challenges | Authenticated read; creator insert | Type enum, 1-90 days, valid date range, creator/time index |
| `qb_challenge_participants` | Enrollment and baseline | Authenticated read; self join | Composite PK prevents duplicate join; user/time index |
| `qb_payment_transactions` | Razorpay order/payment state | Owner read; server-only writes in the implemented flow | Unique provider IDs, positive amount, ISO currency shape, status and plan checks |

### 6.3 Trigger functions

Two security-definer functions live in the non-exposed `private` schema and set an empty search path:

- `private.handle_qb_user_created()` creates a normalized `qb_profiles` row after an Auth user is created and handles username collisions.
- `private.qb_emit_social_notification()` creates trusted notifications after friend requests, direct messages, likes, or comments.

Execute privileges are revoked from `public`, `anon`, and `authenticated`. Notification recipients and actors are derived from the mutated row, avoiding arbitrary client-selected notification targets.

### 6.4 Migration history caveat

Local SQL files are numbered `202608150001` through `202608150005`. Live migration history currently lists tracked entries for `social_rls_and_notifications` and `private_chat_media`. The effects of the first three files are present in the live schema, but those changes were applied outside Supabase's tracked migration history.

**Required before additional environments:** choose one canonical migration workflow, baseline the target safely, and prove that a clean Supabase branch can apply all five files in deterministic order. Do not re-run destructive or conflicting DDL blindly against production.

### 6.5 Database evolution rules

- Use additive, backwards-compatible migrations for rolling deploys.
- Add nullable columns or defaults first; backfill in bounded batches; enforce `NOT NULL` later.
- Create large indexes concurrently where platform tooling permits.
- Avoid long transactions and unbounded row rewrites.
- Add every foreign-key lookup index that production queries need, but retain/remove indexes based on measured workload rather than empty-database advisor notices.
- Version API behavior before dropping columns or changing meanings.
- Test every migration and rollback/forward-fix strategy on a branch with representative data volume.

## 7. RLS and authorization

### 7.1 Defense model

Authorization is intentionally layered:

1. Fastify verifies the Supabase session.
2. Route code validates object IDs and business relationships such as friendship, block state, membership, ownership, challenge expiry, and payment ownership.
3. The request-scoped Supabase client carries the user JWT.
4. RLS applies again at Postgres/Storage.

This reduces the impact of a missed route check, but it does not eliminate the need for route authorization tests. Service-role code bypasses RLS and must remain narrowly scoped.

### 7.2 Current RLS strengths

- Personal recovery tables use `auth.uid() = user_id` in `USING` and `WITH CHECK`.
- Profile updates cannot reassign ownership.
- Profile reads incorporate self, public, and accepted-friend visibility.
- Direct-message rows are readable only by sender or recipient.
- Group messages require current group membership.
- Notifications and blocks are owner-scoped.
- Reports are insert-only for ordinary authenticated users.
- Payment rows are readable by their owner; payment writes use server-only credentials after verification.
- Storage upload paths must begin with the authenticated user's ID.
- Storage reads require sender ownership or a matching direct-message participant relationship.

### 7.3 RLS tests still required

Create a disposable Supabase branch with at least three users: owner A, friend B, and unrelated/blocked C. Test each table and Storage operation with real JWTs. At minimum prove:

- A cannot select, update, or delete B's cravings, journal, goals, relapses, coach history, notifications, payments, or privacy data.
- C cannot read A-B direct messages or media by guessing IDs/paths.
- Former friends and blocked users lose chat access according to product policy.
- Non-members cannot read or post group messages.
- A cannot accept a friend request addressed to B.
- A cannot insert friendships without an accepted request.
- A cannot create notifications for arbitrary users.
- Anonymous accounts receive only the explicitly approved capability set.
- The publishable key without a user JWT cannot read application rows.
- Service-role operations are absent from all client bundles and logs.

## 8. Node.js migration and API design

### 8.1 Runtime and framework

The replacement service targets Node.js 22, TypeScript 5.9, Fastify 5, Supabase JS 2.112, Zod 4, Helmet, CORS, rate limiting, and Pino-compatible logging. Dependencies are pinned to exact versions in `backend-node/package.json`.

### 8.2 API coverage

The detailed matrix is in `docs/API_PARITY.md`. Summary:

| Domain | Legacy routes | Matching Fastify routes | Notes |
|---|---:|---:|---|
| Auth/profile/privacy | 9 | 9 | Direct Supabase Auth is primary; compatibility routes retained |
| Recovery/goals/stats | 13 | 13 | Derived calculations query normalized Postgres data |
| Coach | 3 | 3 | Also exposes new `/api/coach/message` alias |
| Users/friends | 7 | 7 | Privacy, relationship, and block checks |
| Direct chat/media | 4 | 4 | Private Storage and signed URLs |
| Feed | 5 | 5 | Posts, reactions, comments |
| Groups | 8 | 8 | Membership and bounded pagination |
| Challenges | 3 | 3 | Creator enrollment and expiry checks |
| Notifications/moderation | 6 | 6 | Trigger-derived notifications, blocks, reports |
| Premium | 4 | 4 | Also exposes checkout-specific verification route |
| Legacy root health | 1 | 0 | Replaced by `/healthz` and `/readyz` |
| **Total** | **63** | **62** | **98.4% normalized method/path parity** |

### 8.3 Validation and errors

Domain routes use Zod schemas and database constraints. The global error envelope is:

```json
{
  "error": {
    "code": "UNAUTHORIZED",
    "message": "A valid bearer token is required",
    "requestId": "..."
  }
}
```

The error handler preserves explicit application errors, Fastify validation status, and native 4xx/5xx status codes. Generic errors receive safe public messages; 5xx errors are logged with request IDs.

### 8.4 Security middleware

**Current:**

- Helmet baseline headers.
- Explicit CORS allowlist; production config rejects `*`.
- Credentialed preflight limited to configured methods and headers.
- One-MiB request body limit.
- Ten-second default request/connection timeout, configurable from 1-120 seconds.
- Global 300 requests/minute per IP plus route-specific auth, coach, and payment limits.
- Caller-provided or generated request IDs.
- Authorization, cookie, and set-cookie log redaction.
- Production `trustProxy` enabled.

**Required at scale:** replace in-memory rate-limit state with a shared store; configure trusted proxy hops explicitly at the deployment edge; rate-limit by both IP and authenticated account; add tighter message/search/report limits; and monitor false positives and bypass patterns.

### 8.5 Coach implementation

The coach currently generates deterministic, locally coded supportive responses rather than calling an external AI provider. It recognizes crisis, relapse, craving, stress, and motivation language; persists user/assistant messages; streams SSE chunks; and enforces five free messages per day unless premium is active.

This avoids an unconfigured AI secret, but it is not a clinical system. Qualified safety review is required for crisis language, jurisdiction-specific resources, product claims, data retention, minors, and escalation. Do not describe the coach as medical advice, diagnosis, therapy, or emergency support.

### 8.6 Premium implementation

Payments fail closed. Without all three payment secrets, order/checkout/verify routes return `503 PAYMENTS_NOT_CONFIGURED`. When configured, the service:

- creates the provider order server-side;
- verifies provider response amount and currency;
- stores a `created` transaction;
- produces a signed 15-minute checkout token;
- serves checkout with restrictive CSP and `no-store`;
- validates order, payment, and HMAC signature;
- uses constant-time comparison;
- verifies ownership and stored amount/currency/plan;
- performs an idempotent `created` to `paid` transition using service-role access;
- derives premium status only from verified `paid` rows.

Refunds and webhook-driven reconciliation are represented in the schema but are not implemented as a complete operational flow. Production billing requires verified webhooks, replay protection, refund/dispute handling, subscription renewal semantics if monthly auto-renewal is intended, reconciliation jobs, and customer support procedures.

## 9. OWASP mapping

This section maps the current implementation to OWASP Top 10 (2021) categories. “Addressed” means meaningful controls exist, not that risk is eliminated.

| OWASP category | Current controls | Remaining work |
|---|---|---|
| A01 Broken Access Control | Supabase Auth, route guards, request-scoped JWT clients, RLS, ownership checks, friendship/block/member checks, private Storage, signed URLs | Automated BOLA/IDOR and RLS-negative suite; staff/admin authorization model; anonymous capability restrictions |
| A02 Cryptographic Failures | HTTPS expected, Supabase-managed auth/session crypto, HMAC SHA-256 payments, constant-time comparison, no card storage | Enforce TLS/HSTS at edge, secret-manager deployment, key rotation, native secure session storage, encrypted backups and restore validation |
| A03 Injection | Zod validation, Supabase query builder, constrained enums/lengths, parameterized database access | Fuzz inputs, audit `.or()` filter construction, add dependency/SAST scanning, ensure logs never interpolate untrusted secrets |
| A04 Insecure Design | Layered authorization, fail-closed payments, bounded media, privacy settings, moderation, abuse rate limits | Threat model anonymous/social abuse, crisis workflows, minors, account recovery, harassment, deletion/export, refund/dispute paths |
| A05 Security Misconfiguration | Production wildcard CORS rejection, Helmet, private bucket, RLS, private functions, config validation | Verify Auth settings, CSP on hosted web app, exact origins/redirects, environment separation, remove development URLs, least-privilege dashboards |
| A06 Vulnerable Components | Exact dependency versions, modern supported runtime targets; backend production audit currently reports zero vulnerabilities | Frontend audit has 10 high findings inherited through Metro's vulnerable `image-size` parsers and no compatible SDK 54 fix; track upstream, constrain untrusted build inputs, add SBOM/update cadence/provenance controls |
| A07 Identification and Authentication Failures | Supabase Auth, token verification, auth-specific limits, session refresh/logout | Email verification decision, CAPTCHA, leaked-password protection, password reset tests, MFA for staff, anonymous conversion tests, account enumeration review |
| A08 Software and Data Integrity Failures | Migration files, provider signature verification, idempotent payment transition | Protected CI/CD, signed artifacts, migration approvals, webhook verification/replay store, backup integrity checks, deployment attestations |
| A09 Security Logging and Monitoring Failures | Structured logs, request IDs, redacted auth/cookie fields, safe error envelopes | Central log aggregation, alerts, audit events, retention, dashboards, on-call ownership, incident exercises, detection for abuse/payment anomalies |
| A10 Server-Side Request Forgery | No user-selected arbitrary backend URL in inspected routes; Razorpay host is hard-coded | Preserve provider allowlist, restrict egress, validate any future URL-fetch/import/avatar features, test DNS/proxy behavior |

### 9.1 Additional mobile and privacy concerns

- Do not embed secrets in Expo environment variables, over-the-air update payloads, source maps, or logs.
- Pin production API and Supabase origins in configuration; consider certificate pinning only after planning rotation and failure recovery.
- Minimize permissions. Camera/photo/microphone prompts must be contextual and recoverable.
- Strip image metadata where product requirements permit; the current implementation validates file signatures but does not prove EXIF removal or malware scanning.
- Define retention and deletion for voice, images, messages, journal entries, reports, and inactive anonymous accounts.
- Provide user export and account deletion workflows before jurisdictions or store policies require them.

## 10. Scaling plan

User-count claims are meaningless without workload assumptions. The following tiers are architectural guidance, not measured guarantees.

### 10.1 Approximately 100 users

The current stateless Fastify service and Supabase schema are structurally suitable for a controlled pilot if external settings and release tests are completed.

Recommended operating model:

- One small Fastify service with health checks and automatic restart.
- Managed Supabase project with backups appropriate to the plan.
- Exact CORS origins and Auth redirects.
- Central error reporting and basic latency/error dashboards.
- Provider test-mode payments or disabled payments.
- Manual moderation and incident ownership.
- Nightly synthetic tests for login, dashboard, craving, message, and logout.

Do not skip RLS tests because the audience is small; a single cross-user disclosure is still a serious incident.

### 10.2 Approximately 100,000 registered users

At this tier, active concurrency and feature usage matter more than total registrations. Required changes should be driven by traces and query plans, but likely needs include:

- Multiple stateless Fastify replicas behind a load balancer.
- Shared Redis-compatible rate limiting, idempotency, and short-lived cache/queue state.
- Supabase pooler configuration and explicit API connection budgets.
- Cursor pagination on every potentially large collection. Some current recovery/social routes use fixed limits and need cursor contracts.
- Background jobs for notification fan-out, media processing, payment reconciliation, retention, and aggregate refresh.
- Batch profile and reaction queries; eliminate measured N+1 patterns.
- CDN delivery for signed Storage objects where compatible with privacy and expiry requirements.
- Database query dashboards, `pg_stat_statements`, slow-query review, and representative `EXPLAIN (ANALYZE, BUFFERS)` in non-production.
- Read-optimized summary tables or materialized views only after measured hot paths justify them.
- Formal on-call, incident severity, customer communication, and status-page processes.
- Load tests for auth bursts, dashboard reads, chat, feed, notification polling, coach quota, Storage signing, and checkout.

### 10.3 Approximately 1,000,000 registered users

One million registered users can still be moderate if daily activity is low, or overwhelming if chat/feed traffic is high. Before making this claim, model DAU, peak concurrent sessions, messages per second, feed reads per second, media throughput, notification fan-out, and payment events.

Likely architecture additions:

- Separate autoscaling API, worker, and scheduled-job deployments.
- Durable queue for fan-out, moderation, media processing, payment reconciliation, deletion/export, and analytics events.
- Partitioning strategy for append-heavy tables such as messages, notifications, cravings, and coach history only after query/maintenance evidence supports it.
- Archival and retention tiers to prevent indefinite hot-table growth.
- Dedicated read models for inbox, feed, dashboard, and leaderboard workloads.
- Aggressive cursor pagination and maximum page sizes.
- Regional latency and data-residency decision; avoid active-active writes without a clear consistency model.
- Provider quotas and backpressure for Auth, Storage, email, CAPTCHA, Razorpay, and observability vendors.
- Capacity-tested pooler, connection limits, CPU, IOPS, WAL, vacuum, bloat, and backup windows.
- Abuse detection for signup farms, spam, harassment, report flooding, and media attacks.
- Formal SLO/error-budget governance and disaster-recovery exercises.

### 10.4 Suggested SLO candidates

These are starting targets to approve and test, not current measurements:

| Signal | Candidate target |
|---|---|
| API availability | 99.9% monthly excluding planned maintenance |
| Read endpoint p95 | Under 400 ms at the API edge, excluding media transfer |
| Mutation p95 | Under 700 ms excluding external payment provider latency |
| 5xx rate | Under 0.5% over 5-minute windows; tighter for core recovery writes |
| Auth success | Over 99% for valid, non-abusive attempts when provider healthy |
| Message durability | No acknowledged message lost |
| Payment activation | No activation without valid signature; reconciliation within defined minutes |
| Recovery point objective | Product/legal decision, suggested 15 minutes or better for paid production tier |
| Recovery time objective | Product decision, suggested 4 hours for initial production maturity |

### 10.5 Load-test scenarios

Use isolated data and non-production providers. Test at expected steady state, peak, and 2x peak:

- registration/login/refresh bursts;
- dashboard plus notifications on app launch;
- craving and journal write bursts around campaign events;
- direct chat send/read with concurrent media signing;
- group message fan-out and group discovery;
- feed read/like/comment contention;
- challenge join races and leaderboard reads;
- coach quota boundary and history growth;
- checkout order, successful verification, bad signatures, duplicates, and provider timeout;
- account deletion/export and retention jobs;
- database failover/provider degradation behavior.

## 11. Testing and quality evidence

### 11.1 Current automated evidence

At the last recorded verification:

- Backend `npm run typecheck` passed.
- Backend `npm run build` passed.
- Backend `npm test` passed 100/100 Vitest tests in three files.
- Frontend `npm run lint` passed.
- Frontend `npx tsc --noEmit` passed.
- Expo Doctor passed 18/18 checks.
- Backend `npm audit --omit=dev` reported zero vulnerabilities.
- Frontend `npm audit` reported 10 high-severity vulnerabilities inherited through Metro and `image-size`.
- Fastify route registration was exercised through app construction/injection.
- Live Supabase security advisor returned no findings.

The backend tests verify liveness/readiness behavior, unauthenticated rejection across protected route families, representative route registration, public validation edges, security headers, CORS allow/deny behavior, request ID handling, oversized-body rejection, global and auth-route rate-limit exhaustion, bounded 404 behavior, wildcard-CORS rejection in production, required Supabase configuration, timeout validation, and origin normalization.

The frontend audit findings resolve to `image-size` denial-of-service advisories pulled through Metro, `metro-config`, `metro-transform-worker`, Expo CLI/Metro packages, and React Native's community CLI plugin. `npm audit fix --force` proposes installing Expo 53, a breaking downgrade from SDK 54, so it is not an acceptable automatic fix. Until Expo/Metro publishes a compatible dependency update, record the exception with an owner and expiry, monitor upstream releases, avoid processing untrusted image formats in build tooling, and rerun the audit on every dependency update.

### 11.2 Gaps

There are no repository tests proving successful authenticated domain behavior against Supabase. There is no frontend unit, component, navigation, visual-regression, or device end-to-end suite. There are no checked-in load tests. Payment and media code have implementation-level protections but no provider/device integration evidence in the repository.

### 11.3 Required test pyramid

**Unit tests**

- Recovery calculations across time zones, DST, future dates, zero cost, multiple quit types, and relapse reset.
- Input schemas and boundary lengths.
- Privacy normalization and visibility decisions.
- Canonical friendships and duplicate/race behavior.
- Media parser, base64 limits, MIME/signature mismatch, and duration constraints.
- Checkout token expiry, signature comparison, amount/currency/plan mismatch, and entitlement expiry.
- Coach quota day boundaries and crisis phrase handling.

**Database/RLS integration tests**

- Apply all migrations to a clean branch.
- Seed multiple users and relationships.
- Exercise every policy with anon, authenticated A/B/C, and service-role contexts.
- Verify triggers, uniqueness, foreign keys, deletes, and Storage policies.

**API contract tests**

- Every route: success, malformed input, missing auth, forbidden object, missing object, conflict, and database/provider error mapping.
- Compare legacy and Node response shapes where backward compatibility is required.
- Verify cursor ordering and no duplicate/omitted rows under concurrent inserts.

**Frontend tests**

- Auth state restoration, email confirmation state, guest-disabled message, logout, and onboarding redirect.
- Core screen loading/error/empty states.
- Light/dark/system snapshots at defined viewports.
- Screen-reader labels and keyboard interaction.
- Chat text/image/voice, permission denial, expired signed URL refresh behavior.
- Payment open/close/success/failure and status refresh.

**Security tests**

- Dependency audit, secret scan, SAST, malicious payload fuzzing, rate-limit bypass, CORS/redirect testing, JWT tampering, ID enumeration, and signed URL leakage.
- Manual authorization review against an OWASP ASVS-derived checklist.

## 12. Deployment and release runbook

### 12.1 Environment model

Use separate Supabase projects for development, staging, and production. Never point local automated tests at production. Use distinct Razorpay test/live keys, Auth redirect lists, API origins, Storage data, email sender configuration, and observability environments.

### 12.2 Build and deploy order

1. Create or refresh an isolated Supabase branch/project.
2. Apply and verify all migrations in order.
3. Generate database types if adopted by the codebase.
4. Run RLS-negative and migration tests.
5. Deploy the Fastify image with publishable Supabase configuration and no payment secrets initially.
6. Verify `/healthz`, `/readyz`, structured errors, CORS, and authenticated smoke tests.
7. Deploy the Expo web/native build against staging.
8. Test registration, confirmation, login, guest decision, onboarding, recovery, social, media, and logout.
9. Add Razorpay test and service-role secrets to the server secret manager.
10. Run payment success/failure/replay/reconciliation tests.
11. Run security scans, device matrix, accessibility checks, and load tests.
12. Approve production migration separately from application deployment.
13. Deploy with canary/percentage rollout and active dashboards.
14. Stop or roll back application traffic on regression; prefer database forward-fixes over destructive rollback after writes.

### 12.3 Database verification commands/checks

- Confirm exactly 21 expected `qb_*` tables and RLS enabled on each.
- Confirm private trigger functions and revoked execute privileges.
- Confirm `qb-media` is private with the expected size/MIME restrictions.
- Run Supabase security and performance advisors.
- Confirm expected indexes and constraints.
- Insert test users through Auth and verify profile trigger behavior.
- Execute cross-user denial tests.
- Verify backups/PITR configuration for the selected plan.

### 12.4 Rollback strategy

Application rollback is straightforward because the API is stateless. Database rollback is not automatically safe. Migrations should be forward-compatible across at least the previous and current API versions. For a failed rollout:

- route traffic back to the previous image;
- disable affected feature flags or provider secrets;
- preserve data and logs;
- use an reviewed forward-fix migration;
- restore from backup only for confirmed destructive corruption and only through the rehearsed recovery procedure.

### 12.5 Release checklist

- [ ] All CI checks green from a clean checkout.
- [ ] Clean staging migration succeeds.
- [ ] RLS-negative suite passes.
- [ ] Supabase security advisor has no unresolved findings.
- [ ] Auth settings and redirect URLs reviewed.
- [ ] Anonymous sign-in is currently disabled; explicitly approve and enable it with abuse controls, or disable/remove guest UI.
- [ ] Production CORS contains exact HTTPS origins only.
- [ ] No development URLs or secrets in client bundles.
- [ ] Media send/read/delete tested on all platforms.
- [ ] Razorpay test suite and reconciliation pass.
- [ ] Backup/PITR and restore drill completed.
- [ ] Alerts, dashboards, on-call, and incident contacts active.
- [ ] Privacy policy, terms, medical disclaimer, retention, export, and deletion reviewed.
- [ ] Performance test meets approved SLOs at modeled peak.
- [ ] Rollback/canary procedure rehearsed.

## 13. Observability and incident response

### 13.1 Current telemetry foundation

Fastify emits structured logs, redacts authorization/cookie headers, and includes a request ID in error responses. This supports correlation but is not a complete observability system.

### 13.2 Required signals

**API metrics**

- request rate, latency p50/p95/p99, status/code distribution, in-flight requests, timeout and body-limit counts;
- per-route and per-version breakdown without recording user content;
- rate-limit hits by route/account/IP risk bucket;
- process CPU, memory, event-loop delay, restarts, and replica count.

**Supabase metrics**

- Auth success/failure/rate limits;
- Postgres CPU, IOPS, storage, connections, pool saturation, locks, deadlocks, slow queries, vacuum/bloat, WAL and replication health;
- Storage error rate, signed URL failures, bytes, and object growth;
- Realtime connection/channel metrics if Realtime is later enabled.

**Business/safety metrics**

- onboarding completion, recovery write success, message send success, report queue age;
- coach quota errors and crisis-pattern events only as privacy-reviewed counters, never raw message logging;
- payment order/verification/reconciliation/refund failures;
- deletion/export job completion.

### 13.3 Logging rules

Never log access/refresh tokens, cookies, service-role keys, Razorpay secrets/signatures, passwords, journal text, message bodies, voice/image contents, detailed relapse notes, or full provider payloads. Hash or minimize identifiers in long-retention analytics. Restrict log access and define retention by environment.

### 13.4 Alert examples

- 5xx rate above 2% for five minutes.
- p95 above the approved SLO for ten minutes.
- auth failures or anonymous sign-ups above modeled thresholds.
- database pool over 80% sustained, lock waits, or storage growth anomaly.
- payment verification failures or reconciliation mismatch.
- report queue age above moderation SLA.
- backup failure or missed restore verification.
- sudden signed URL/storage denial increase.

### 13.5 Incident runbook

For a suspected data-access incident:

1. Declare severity and incident lead.
2. Preserve logs and deployment/migration versions.
3. Disable the affected route, policy, provider, or feature without destroying evidence.
4. Revoke sessions/keys if compromise is plausible.
5. Determine affected users and data categories with privacy/legal stakeholders.
6. Patch in staging, rerun RLS/authorization tests, then canary.
7. Notify users/regulators within applicable requirements.
8. Complete a blameless review with concrete prevention and detection actions.

## 14. Secrets and external settings

### 14.1 Frontend public configuration

These values are required by the Expo application and are public by design:

| Variable | Purpose | Constraint |
|---|---|---|
| `EXPO_PUBLIC_SUPABASE_URL` | Supabase project API URL | Production value must target the intended project |
| `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Browser/mobile-safe Supabase publishable key | Use an enabled publishable key, never service role |
| `EXPO_PUBLIC_BACKEND_URL` | Fastify origin | HTTPS in production, no trailing `/api`; client appends `/api` |

Never place `SUPABASE_SERVICE_ROLE_KEY`, `RAZORPAY_KEY_SECRET`, database passwords, SMTP credentials, or signing secrets in `EXPO_PUBLIC_*` variables.

### 14.2 Backend required configuration

| Variable | Required | Purpose |
|---|---:|---|
| `NODE_ENV` | Yes in deployment | Must be `production` in production |
| `HOST` | Usually | Listen address; deployment-dependent |
| `PORT` | Usually | Fastify port |
| `LOG_LEVEL` | Yes | Recommended `info` initially; avoid debug with sensitive integrations |
| `ALLOWED_ORIGINS` | Yes | Comma-separated exact frontend origins; wildcard rejected in production |
| `SUPABASE_URL` | Yes | Server's target Supabase URL |
| `SUPABASE_PUBLISHABLE_KEY` | Yes | Used for token validation and user-scoped Supabase clients |
| `REQUEST_TIMEOUT_MS` | Optional | Defaults to 10,000; valid range 1,000-120,000 |

### 14.3 Backend payment secrets

All three are required for payment order/checkout/verification routes to operate:

| Secret | Purpose | Storage rule |
|---|---|---|
| `RAZORPAY_KEY_ID` | Razorpay account key identifier | Server secret manager; do not expose through Expo config even if provider treats parts as publishable |
| `RAZORPAY_KEY_SECRET` | Order authentication, payment HMAC, checkout token signing | Highest sensitivity; rotate after suspected exposure |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-only update of payment transaction state | Bypasses RLS; restrict to backend deployment and rotate after exposure |

The service deliberately treats missing, placeholder, example, or `change-me` style values as unconfigured.

### 14.4 External platform settings

**Supabase**

- Email provider, confirmation, password policy, secure password changes, SMTP, site URL, redirect URLs.
- Anonymous sign-in decision, CAPTCHA, and Auth rate limits.
- Production plan, region, backups/PITR, log retention, network controls, and team MFA.
- Private `qb-media` bucket and applied Storage policies.
- Migration history reconciliation and database branch workflow.

**Razorpay**

- Test/live account and keys.
- Approved domains and checkout behavior.
- Verified webhooks with a separate webhook secret if webhooks are implemented.
- Refund, dispute, settlement, and reconciliation procedures.
- India-specific tax/invoicing and recurring-payment requirements as applicable.

**Hosting/CDN**

- TLS, HSTS, CSP for web, exact CORS, request/body limits, proxy timeouts compatible with SSE, DDoS/WAF controls, secret injection, immutable images, and rollback.

**Email/notifications**

- Auth email sender domain, SPF/DKIM/DMARC, templates, bounce/complaint handling, and rate limits.
- Push notification credentials and privacy policy if push is added; no push provider is documented as configured here.

## 15. Residual risks and prioritized actions

### 15.1 Critical release blockers

| Priority | Risk | Required action |
|---|---|---|
| P0 | Guest route/UI exist, but anonymous Auth is confirmed disabled externally | Enable anonymous sign-in with abuse controls or remove/disable guest entry before release |
| P0 | Payments cannot operate safely without three server secrets and provider testing | Provision test secrets in a secret manager; complete signature, replay, reconciliation, refund, and failure tests before live keys |
| P0 | Route presence is not database authorization proof | Add multi-user RLS/Storage integration tests for all sensitive tables and objects |
| P0 | No production incident/backup restore evidence | Enable appropriate backup/PITR, central monitoring, on-call, and complete a restore and incident exercise |

### 15.2 High-priority risks

| Priority | Risk | Required action |
|---|---|---|
| P1 | First three schema changes are absent from tracked migration history | Baseline/reconcile migration history and prove clean-environment deployment |
| P1 | No frontend automated or device E2E suite | Add critical-path tests for iOS, Android, and web, including themes, accessibility, media, and checkout |
| P1 | In-memory rate limits do not coordinate across replicas | Add shared rate-limit state before horizontal scaling |
| P1 | Some list routes use fixed limits rather than stable cursors | Add pagination contracts before data volumes can exceed caps |
| P1 | Media is signature-validated but not proven scanned or metadata-stripped | Define scanning/metadata policy and asynchronous quarantine path if required |
| P1 | Coach safety and health claims lack qualified review | Complete clinical/safety/legal content review and escalation policy |
| P1 | Monthly premium is a 30-day entitlement, not a proved recurring subscription lifecycle | Define renewal model, webhooks, grace periods, refunds, and user cancellation semantics |
| P1 | Frontend audit reports 10 high findings through Metro/`image-size`, with no compatible SDK 54 fix | Track upstream Expo/Metro remediation, document the temporary exception, minimize untrusted build inputs, and fail CI on newly introduced independent vulnerabilities |

### 15.3 Medium-priority improvements

- Add an optional `GET /api/` alias if legacy external health monitors still use it.
- Make readiness meaningful through bounded dependency/synthetic health, without creating cascading outage behavior.
- Generate typed Supabase database definitions and remove untyped row casts over time.
- Add OpenTelemetry traces and centralized metrics.
- Add account export/deletion, data retention, and anonymous-account cleanup.
- Add moderation administration tooling with explicit staff roles, audit logs, and MFA.
- Add localization strategy and jurisdiction-aware crisis resources.
- Add feature flags for guest social access, coach, media, and payments.

## 16. Production acceptance decision

### 16.1 What is ready

- A modern Expo/React Native UI with light, dark, and system themes.
- Direct Supabase Auth integration and bearer-token API client.
- Fastify registration for 62 of 63 legacy method/path contracts.
- Normalized 21-table Postgres schema with RLS enabled on every application table.
- Private direct-message Storage design and short-lived signed reads.
- Layered route and database authorization.
- Fail-closed Razorpay verification design.
- Baseline security middleware, config validation, structured errors, and 100 passing backend tests.
- Frontend lint, TypeScript, and Expo Doctor checks passing; backend production dependency audit clean.
- Clean live Supabase security-advisor result at assessment time.

### 16.2 What remains before launch

Production launch approval should be withheld until the P0 items are complete and evidenced. P1 items, including the unresolved frontend dependency advisories, should be complete for broad public release or accepted through a time-bounded written risk exception with an owner, compensating controls, monitoring, and an upgrade plan. A tightly controlled internal pilot may accept selected P1 risks only through explicit ownership, limited exposure, and a rollback plan.

### 16.3 Final assessment

QuitBuddy has moved from a monolithic MVP architecture to a substantially stronger Supabase/Postgres and Node.js foundation. The implementation is broad and security-conscious, but production quality is a demonstrated operating condition, not a code adjective. Complete the external configuration, authorization/integration test suite, provider testing, migration discipline, observability, backup/restore, accessibility/device checks, and measured load validation before advertising production readiness or million-user capacity.
