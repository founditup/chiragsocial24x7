# Backend API

This reference describes the Fastify service in `backend-node/src`, which the root README identifies as the application's backend. The older `backend/server.py` is a separate FastAPI/MongoDB implementation with different authentication and contracts; do not assume it is interchangeable with this API.

## Base URL and conventions

The frontend builds its base URL as `${EXPO_PUBLIC_BACKEND_URL}/api`; local backend defaults are shown in the root README as `http://127.0.0.1:3000`. Paths below are complete paths from the backend origin. Send JSON bodies with `Content-Type: application/json`. Path parameters such as `:userId` are UUIDs unless otherwise stated. Optional fields are marked `?`; defaults apply when omitted. Success is HTTP 200 unless another status is stated.

All routes require `Authorization: Bearer <Supabase access token>` except `GET /healthz`, `GET /readyz`, `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/premium/checkout`, and `POST /api/premium/checkout/verify`. The two checkout routes instead require the signed, short-lived checkout token returned in `checkout_path`. The guard validates claims and fetches the user from Supabase. The frontend also uses Supabase directly for session management; this backend does not register a guest, logout, or refresh endpoint.

The Fastify body limit is 1,048,576 bytes. Global rate limiting is 300 requests per minute per IP, with stricter limits on auth, coach messages, and payment routes. Health checks are exempt. Responses may contain private user data; coach and premium status responses explicitly use `Cache-Control: no-store`.

## Errors

The application error handler returns an HTTP error status and:

```json
{"error":{"code":"UNAUTHORIZED","message":"A valid bearer token is required","requestId":"request-id"}}
```

Validation differs by module: auth, profile, recovery and challenges commonly return `422 VALIDATION_ERROR` with field details; community, calls, rooms, coach and payments commonly return `400 VALIDATION_ERROR`. Other examples include `401 UNAUTHORIZED` or `INVALID_CREDENTIALS`, `403 FORBIDDEN` or `EMAIL_NOT_CONFIRMED`, `404 NOT_FOUND` or `PROFILE_NOT_FOUND`, `409 CONCURRENT_UPDATE` or `CONFLICT`, `413 PAYLOAD_TOO_LARGE` or `MEDIA_TOO_LARGE`, and `500 DATABASE_ERROR` or `STORAGE_ERROR`. Feature-specific codes are noted below. Unexpected errors are returned as `INTERNAL_ERROR` without internal details. The rate-limit plugin is configured to build a `429` response with `statusCode`, `code: "RATE_LIMITED"`, `error`, and `message`; clients should not assume every framework/plugin error has the application envelope above. Unmatched routes use Fastify's not-found handling.

## Health and authentication

| Method and path | Request | Success |
| --- | --- | --- |
| `GET /healthz` | None | `{status: "ok"}` |
| `GET /readyz` | None | `{status: "ready"}`; this handler does not probe dependencies |
| `GET /v1/me` | Bearer token | `{id, email}`; email may be null |
| `POST /api/auth/register` | `{email, password, username, display_name}` | `{token, refresh_token, user}`; or HTTP 202 `{token: null, user, email_confirmation_required: true}` |
| `POST /api/auth/login` | `{email, password}` | `{token, refresh_token, user}` |
| `GET /api/auth/me` | Bearer token | Current profile object |

Registration requires a valid email; password 8-72 characters with uppercase, lowercase, number and special character, and no whitespace; username 3-20 characters after lowercasing and removing whitespace, using letters, digits or underscore; display name 1-40 characters. Login password is 1-1,024 characters. Register is limited to 3 requests/15 minutes and login to 5/5 minutes. Auth provider errors include `ACCOUNT_EXISTS`, `WEAK_PASSWORD`, `AUTH_RATE_LIMITED`, `AUTH_PROVIDER_DISABLED`, and `AUTH_REQUEST_FAILED`.

## Profile and recovery

Profile objects include `id`, `email`, `username`, `display_name`, `is_guest`, `avatar`, `bio`, `country`, `age`, `gender`, `quit_types`, `daily_count`, `cost_per_day`, `years_addicted`, `reasons`, `quit_date`, `streak_start`, `onboarded`, `xp`, `cravings_defeated`, `relapse_count`, `created_at`, and `updated_at`.

| Method and path | Request | Success |
| --- | --- | --- |
| `POST /api/onboarding` | `{quit_types, quit_date, age?, gender?, country?, daily_count?, cost_per_day?, years_addicted?, reasons?, triggers?, high_risk_time?, previous_attempt?}` | Updated profile |
| `PATCH /api/profile` | At least one of `{display_name?, bio?, avatar?, country?}` | Updated profile |
| `GET /api/privacy` | None | Privacy settings object |
| `PATCH /api/privacy` | At least one privacy field below | Merged privacy settings object |
| `GET /api/dashboard` | None | Streak, savings, life regained, craving count, quote, milestones, mood, health timeline, level, quit types and reasons |
| `GET /api/health-timeline` | Query `quit_type?` (max 50 chars) | `{quit_type, quit_types, items}`; items include `achieved` and `progress` |
| `POST /api/cravings` | `{intensity, emotion?, trigger?, location?, resisted?}` | Created craving with `id`, `user_id`, body fields and `created_at` |
| `GET /api/cravings` | None | `{items, stats: {total, resisted, success_rate, top_trigger, top_emotion}}`, up to 200 items |
| `POST /api/journal` | `{mood, stress, energy, sleep_hours?, notes?}` | Created entry with `id`, `user_id`, body fields and `created_at` |
| `GET /api/journal` | None | `{items}`, up to 400 entries |
| `GET /api/panic/context` | None | `{money_saved, cravings_defeated, reasons, streak_days}` |
| `POST /api/panic/complete` | No body required | `{cravings_defeated, money_saved, xp}` |
| `POST /api/relapse` | `{note?}` or no body | `{message, streak_start}` |
| `POST /api/goals` | `{title, cost, icon?}` | Created goal `{id, user_id, title, cost, icon, created_at}` |
| `GET /api/goals` | None | `{money_saved, monthly, yearly, items}`; goals include `progress` and `days_to_go` |
| `DELETE /api/goals/:goalId` | None | `{ok: true}` |
| `GET /api/achievements` | None | `{items, level}` |
| `GET /api/stats` | None | `{streak_days, money_saved, success_rate, cravings, journal, week, year}` |

Onboarding requires 1-3 unique `quit_types` from `smoking`, `alcohol`, `vaping` and an ISO datetime with timezone offset for `quit_date`, no more than five minutes in the future. `age` defaults to null and is 13-120 when supplied; `daily_count` is an integer 0-10,000; `cost_per_day` is 0-9,999,999,999.99; `years_addicted` is an integer 0-120. `reasons` and `triggers` each allow up to 20 unique nonempty strings, max 100 characters each. Remaining strings default to empty; numeric fields default to zero.

Profile avatar accepts null, an HTTP(S) URL up to 2,048 characters, or a JPEG/PNG/WebP base64 data URL up to 900,000 characters. Privacy fields are `profile_visibility` and `post_visibility` (`public`, `friends`, or `private`), and booleans `show_streak`, `show_money`, `show_badges`, `allow_requests`, `show_online`, `show_last_seen`, `allow_chat`.

Craving `intensity` is an integer 1-5; optional strings default to empty and `resisted` defaults to true. Journal `mood`, `stress`, and `energy` are integers 1-5; `sleep_hours` defaults to 7 and ranges from 0-24; `notes` defaults to empty, max 5,000 characters. Goal title is 1-100 characters, cost is positive and at most 9,999,999,999.99, and icon defaults to `gift`. Relapse note defaults to empty, max 1,000 characters.

## Coach

| Method and path | Request | Success |
| --- | --- | --- |
| `GET /api/coach/quota` | None | `{premium, used, limit, remaining}`; limit and remaining can be null |
| `POST /api/coach/message` | `{message, history?}` | `{content, source}` where source is `provider` or `fallback` |
| `POST /api/coach/chat` | Same as `/message` | Same handler and response |
| `GET /api/coach/history` | None | `{items: []}` |
| `DELETE /api/coach/history` | None | HTTP 204, empty body |

`message` is 1-2,000 trimmed characters. `history` defaults to `[]`, up to 20 `{role: "user" | "assistant", content}` entries, each content 1-2,000 trimmed characters. History is device-local; the compatibility history routes do not store it. Message routes are limited to 10/minute. `402 COACH_DAILY_LIMIT` indicates the free quota is exhausted. Provider failures use `COACH_NOT_CONFIGURED`, `COACH_PROVIDER_RATE_LIMIT`, `COACH_PROVIDER_PAYMENT_REQUIRED`, `COACH_PROVIDER_AUTH`, `COACH_MODEL_UNAVAILABLE`, `COACH_PROVIDER_UNAVAILABLE`, or `COACH_INVALID_RESPONSE`. Urgent-pattern messages use a local fallback.

## Social, feed and notifications

| Method and path | Request | Success |
| --- | --- | --- |
| `GET /api/users/search` | Query `q?`, max 40 characters | `{items}`; empty query returns an empty list |
| `GET /api/users/suggested` | None | `{items}` |
| `GET /api/users/:userId` | None | Profile card plus `bio`, `money_saved`, `cravings_defeated`, `badges`, `friendship`, `private`; visibility can limit fields |
| `POST /api/friends/request` | `{user_id}` | `{status: "pending_sent"}` |
| `POST /api/friends/respond` | `{request_id, accept: boolean}` | `{status: "accepted" | "declined"}` |
| `GET /api/friends/requests` | None | `{items}` |
| `GET /api/friends` | None | `{items}` |
| `DELETE /api/friends/:userId` | None | `{ok: true}` |
| `POST /api/feed` | `{text?, image?, visibility?}` | HTTP 201, created post with author, image URL and reaction counts |
| `GET /api/feed` | None | `{items}`, up to 100 visible posts |
| `DELETE /api/feed/:postId` | None | `{ok: true}`; post owner only |
| `POST /api/feed/:postId/like` | None | `{liked, like_count}`; toggles reaction |
| `GET /api/feed/:postId/comments` | None | `{items}` |
| `POST /api/feed/:postId/comments` | `{text}` | HTTP 201, `{id, post_id, user_id, text, created_at, author}` |
| `DELETE /api/feed/:postId/comments/:commentId` | None | `{ok: true}`; comment author or post owner |
| `POST /api/users/:userId/block` | None | `{ok: true}`; also clears pending requests and friendship |
| `POST /api/users/:userId/unblock` | None | `{ok: true}` |
| `GET /api/blocks` | None | `{items}` |
| `POST /api/reports` | `{user_id, reason, details?}` | HTTP 201, `{ok: true, message}` |
| `GET /api/notifications` | None | `{items, unread}` |
| `POST /api/notifications/read` | None | `{ok: true, unread: 0}`; marks all read |
| `DELETE /api/notifications` | None | `{ok: true, unread: 0}`; clears all |

Feed text defaults to empty and is at most 2,000 characters; an image or nonempty text is required. Visibility defaults to `public` and also accepts `friends` or `private`. Images are validated base64 JPEG, PNG or WebP, up to 700 KiB decoded. Comment text is 1-500 characters. Report reason is 1-60 characters and details defaults to empty, max 500. Friend request conflicts include `ALREADY_FRIENDS`, `REQUEST_EXISTS`, and `REQUEST_RECEIVED`.

## Chats and groups

For `GET` chat messages, groups, group discovery, and group messages, query `limit` defaults to 30 (1-100), and `cursor` is an opaque `next_cursor` from a previous response. These endpoints return `{items, next_cursor}`. `GET /api/chats` accepts the same query schema but currently returns `next_cursor: null` and does not apply the cursor. Message pages are returned oldest-first within each page. Access to direct messages requires friendship and no block; reading messages acknowledges delivery and read status.

| Method and path | Request | Success |
| --- | --- | --- |
| `GET /api/chats` | `limit?`, `cursor?` | Friends with `last_message` and `unread` |
| `GET /api/chats/:friendId/messages` | `limit?`, `cursor?` | Paginated direct messages |
| `POST /api/chats/:friendId/messages` | Direct-message body below | HTTP 201, created message |
| `GET /api/media/audio/:messageId` | None | Redirect to a short-lived signed audio URL; participant only |
| `POST /api/groups` | `{name, description?, emoji?, member_ids?}` | HTTP 201, group summary |
| `GET /api/groups` | `limit?`, `cursor?` | Member/owned group summaries |
| `GET /api/groups/discover` | `limit?`, `cursor?` | Other group summaries |
| `GET /api/groups/:groupId` | None | Group summary and `members`; nonmembers receive an empty members list |
| `POST /api/groups/:groupId/join` | None | `{ok: true, membership_role}` for an existing member or owner; nonmembers receive `403 INVITE_ONLY` |
| `POST /api/groups/:groupId/leave` | None | `{ok: true}`; owner response also includes `ownership` |
| `DELETE /api/groups/:groupId` | None | `{ok: true}`; owner only |
| `POST /api/groups/:groupId/members` | `{user_id}` | HTTP 201 `{ok: true, already_member: false}`, or 200 with `already_member: true` |
| `PATCH /api/groups/:groupId/members/:memberId` | `{role: "admin" | "member"}` | `{ok: true, role}`; owner only |
| `DELETE /api/groups/:groupId/members/:memberId` | None | `{ok: true}`; owner/admin subject to role restrictions |
| `GET /api/groups/:groupId/messages` | `limit?`, `cursor?` | Paginated messages; group membership required |
| `POST /api/groups/:groupId/messages` | `{text, parent_message_id?}` | HTTP 201, `{id, group_id, sender_id, parent_message_id, text, created_at}` |

Direct-message body: `{text?, type?, image?, audio?, audio_mime?, duration?}`. `type` defaults to `text`; text messages require nonblank text and cannot contain media. `image` messages require image data; `voice` messages require audio, MIME type and duration in seconds (integer 1-300). Text max is 4,000 characters. Media is base64, at most 700 KiB decoded; images accept JPEG/PNG/WebP and voice accepts MP4/M4A, WebM, MPEG, AAC or WAV MIME types. Media signatures are checked. `GET /api/media/audio/:messageId` redirects rather than returning JSON.

Group name is 1-40 characters, description defaults to empty (max 200), emoji has a default (max 16), and `member_ids` defaults to `[]` (at most 20, deduplicated); invited users must be unblocked friends. Owners and admins add members; the join route does not add a nonmember. Group message text is 1-4,000 trimmed characters; `parent_message_id` can be null or a message UUID in the same group. Group membership errors can include `GROUP_FULL`, `OWNER_ROLE_LOCKED`, `FORBIDDEN`, and `INVALID_REPLY`.

## Challenges

| Method and path | Request | Success |
| --- | --- | --- |
| `GET /api/challenges` | None | `{items}` with challenge and participant progress |
| `POST /api/challenges` | `{title, type?, duration_days?}` | Created challenge with `id`, `title`, `type`, `duration_days`, `creator_id`, `participants`, `start_at`, `end_at`, `created_at` |
| `POST /api/challenges/:challengeId/join` | None | `{ok: true}` |

Title is 1-60 characters, type is `streak`, `cravings`, or `money` (default `streak`), and duration is 1-90 days (default 7). Joining an ended challenge returns `400 CHALLENGE_ENDED`; invalid type returns `400 INVALID_CHALLENGE_TYPE`.

## Calls and group audio rooms

Call objects contain `id`, `caller_id`, `callee_id`, `mode`, `status`, `created_at`, `answered_at`, `ended_at`, `is_caller`, and `participant`. Call mode is `audio` or `video`; status is `ringing`, `accepted`, `declined`, `ended`, or `missed`. Calls require unblocked friends. Room objects contain `id`, `group_id`, `host_id`, `title`, `status`, `created_at`, `ended_at`, `participant_count`, `capacity`, and `participants`; capacity is 12.

| Method and path | Request | Success |
| --- | --- | --- |
| `POST /api/calls` | `{callee_id, mode}` | HTTP 201, call |
| `GET /api/calls/incoming` | None | Latest recent ringing call or null |
| `GET /api/calls/:callId` | None | Call; participant only |
| `PATCH /api/calls/:callId` | `{action: "accept" | "decline" | "end"}` | Updated call |
| `GET /api/calls/:callId/signals` | Query `after?`, nonnegative integer, default 0 | `{items}` for the caller, up to 200 |
| `POST /api/calls/:callId/signals` | `{kind, payload}` | HTTP 201 `{id, kind, created_at}` |
| `GET /api/groups/:groupId/room` | None | Live room or null; group member only |
| `POST /api/groups/:groupId/room` | `{title?}` or no body; title defaults to `Support circle`, max 80 | HTTP 201, created or existing live room, joined by caller |
| `GET /api/group-rooms/:roomId` | None | Room; group member only |
| `POST /api/group-rooms/:roomId/join` | None | Room |
| `POST /api/group-rooms/:roomId/leave` | None | `{ok: true}` |
| `POST /api/group-rooms/:roomId/end` | None | `{ok: true}`; host only |
| `GET /api/group-rooms/:roomId/signals` | Query `after?`, nonnegative integer, default 0 | `{items}` for caller, up to 300 |
| `POST /api/group-rooms/:roomId/signals` | `{recipient_id, kind, payload}` | HTTP 201 `{id, kind, created_at}` |

Signal `kind` is `offer`, `answer`, or `ice`; `payload` is an object whose JSON serialization is at most 16,384 characters. Signal list items include `id`, call or room ID, `sender_id`, `recipient_id`, `kind`, `payload`, and `created_at`. Errors include `INVALID_CALL`, `INVALID_CALL_STATE`, `ROOM_FULL`, `ROOM_ENDED`, and `PARTICIPANT_LEFT`.

## Premium payments

| Method and path | Request | Success |
| --- | --- | --- |
| `GET /api/premium/status` | None | `{premium, plan, expires_at, trial_active, trial_expires_at, entitlements, configured, plans}` |
| `POST /api/premium/order` | `{plan: "monthly" | "lifetime"}` | `{order_id, amount, currency: "INR", checkout_path}` |
| `GET /api/premium/checkout` | Query `order_id`, `token` from `checkout_path` | HTML checkout page, no bearer token |
| `POST /api/premium/checkout/verify` | `{checkout_token, razorpay_order_id, razorpay_payment_id, razorpay_signature}` | `{ok: true, already_processed}`; no bearer token |
| `POST /api/premium/verify` | `{razorpay_order_id, razorpay_payment_id, razorpay_signature}` | `{ok: true, already_processed}`; bearer token required |

Order amounts are in minor INR units: monthly 49,900 and lifetime 299,900. Checkout tokens expire after 15 minutes and bind the order to the user. Verification requires the Razorpay order ID, payment ID and 64-character hexadecimal signature; the server verifies the signature before activation. Order is limited to 5/10 minutes, checkout to 30/10 minutes, and each verification route to 10/10 minutes. Relevant errors include `PAYMENTS_NOT_CONFIGURED`, `LIFETIME_ALREADY_ACTIVE`, `INVALID_CHECKOUT_SESSION`, `CHECKOUT_SESSION_EXPIRED`, `PAYMENT_ORDER_NOT_FOUND`, `INVALID_PAYMENT_SIGNATURE`, `PAYMENT_ALREADY_PROCESSED`, `PAYMENT_STATE_CONFLICT`, and payment provider errors.

## Source map

Route registration and global settings: `backend-node/src/app.ts`; auth guard and error handling: `backend-node/src/auth.ts` and `backend-node/src/errors.ts`. Payload validation and responses are in `backend-node/src/modules/*/*.routes.ts`, corresponding `*.schemas.ts`, and the recovery `routes.ts`. Frontend URL, token and error handling are in `frontend/src/api/client.ts`.
