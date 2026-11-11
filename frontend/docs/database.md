# Database and Supabase

This document describes the SQL and application code in this checkout, not a verified live database. Paths below are relative to this file. The principal history is in [project-level migrations](../../supabase/migrations/); [frontend migrations](../supabase/migrations/) contain a separate, overlapping history. The repository does not establish which migrations, grants, dashboard settings, or manual changes are present in any deployed project.

## Migration history and reconciliation

The project-level migrations are timestamped SQL files. Read them in timestamp order: later files alter tables, replace policies and functions, add triggers, and backfill data. Broadly, they cover:

- August 2026: profiles and recovery data, social features, auth profile creation, profile privacy, private message media, and social notifications.
- September: quit plans, check-ins, progression, games, badges, analytics, and admin content governance.
- October: indexes and profile backfills; selfies; community visibility and realtime; profile discovery and friend requests; calls and group rooms; group administration and ownership; notification targets; and the atomic coach quota.

The frontend directory has three selfie migrations. Its `20261023102410` file overlaps the project-level file with the same version; the two files are not byte-identical. Its later migrations expand the journey-day range and then drop `public.qb_progress_selfies` and the named selfie storage policies. The last migration **does not delete the `qb-selfies` bucket or its objects**. Its comment says production data was empty when applied, but this checkout cannot verify that claim or its current state. Project-level history alone retains the table and bucket policies; frontend history alone is not a complete baseline for the rest of the app. Do not blindly concatenate or replay both directories: determine the actual migration history, reconcile duplicate versions and order, and review data and dependencies before applying anything. The private chat media migration also states it was not intended to be applied automatically.

There is no checked-in proof here that a fresh replay matches production. Compare the target's migration history, catalog, grants, storage policies, and data with these files before changing it; take an appropriate backup and test the resulting path on a disposable environment first.

## Schema map

Most application tables are in `public` and use the `qb_` prefix. `qb_profiles.id` is linked to Supabase Auth users; many user-owned records reference profiles, and several child records cascade on deletion. The initial definitions and later `ALTER TABLE` statements together determine the columns and constraints.

| Area | Tables and purpose |
| --- | --- |
| Identity and recovery | `qb_profiles`, `qb_cravings`, `qb_journal_entries`, `qb_goals`, `qb_relapses`, `qb_quit_plans`, `qb_daily_checkins`, `qb_coach_messages` |
| Progression | `qb_accessories`, `qb_user_accessories`, `qb_game_sessions`, `qb_progress_ledger`, `qb_badge_definitions`, `qb_user_badges`; `qb_progress_selfies` depends on migration history |
| Social | `qb_friendships`, `qb_friend_requests`, `qb_direct_messages`, `qb_blocks`, `qb_reports`, `qb_notifications` |
| Community | `qb_posts`, `qb_post_likes`, `qb_post_comments`, `qb_groups`, `qb_group_members`, `qb_group_messages` |
| Challenges and billing | `qb_challenges`, `qb_challenge_participants`, `qb_payment_transactions` |
| Calling | `qb_calls`, `qb_call_signals`, `qb_group_rooms`, `qb_group_room_participants`, `qb_group_room_signals` |
| Analytics and internal state | `public.qb_analytics_events`; `private.qb_admin_allowlist`, `private.qb_content_drafts`, and `private.qb_coach_daily_usage` |

The history defines foreign keys, check constraints and indexes for common access paths, including inboxes, user timelines, group messages, and foreign keys. Examples of important uniqueness constraints include pending friend requests, group membership, a live room per group, and the coach usage row per user and UTC day. Consult the SQL for exact columns, delete actions, constraints and indexes rather than treating this map as a schema dump.

## Authentication, RLS and grants

The [frontend client](../src/lib/supabase.ts) uses `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`. The [backend request client](../../backend-node/src/supabase.ts) uses a publishable key and forwards the caller's authorization token; ordinary requests therefore depend on database privileges and RLS as well as route checks. The backend's premium routes separately construct a service-role client using `SUPABASE_SERVICE_ROLE_KEY` for payment operations. That key is privileged and must remain server-only. Do not assume route-level checks protect direct Data API access.

The migrations enable RLS on application tables and define policies mainly for `authenticated`. A table grant does not itself grant access to every row: RLS applies separately. Conversely, the early feature migration grants authenticated CRUD on all existing public tables and sets default table privileges; later migrations revoke or narrow some privileges. Evaluate both effective grants and all surviving policies on the target, including permissive policies that can combine. An authenticated role can also include anonymous-auth users; whether that provider is enabled is a deployment setting.

The intended policy boundaries in the checked-in history include:

- Recovery records generally use `auth.uid() = user_id` for ownership; profile writes are self-scoped. Profile reads also depend on the configured public/friends/private visibility and friendship. `qb_search_profiles` is a separately granted, security-definer discovery RPC with a restricted result shape and its own privacy checks; it is not equivalent to selecting the profile table.
- Friend requests and friendships have participant-specific policies, with later repairs to request delivery and acceptance. Direct messages are scoped to sender/recipient; consult the later receipt policies and route checks for permitted updates and sends.
- Post visibility is `public`, `friends`, or `private`; the later post-read helper considers friendship and blocks. Like and comment visibility and insertion depend on a visible post. Later migrations allow comment deletion by the comment author or post owner. Group messages require group membership; group management and owner transfer have additional policies, triggers, and RPCs. Group metadata and membership have their own policies and should not be assumed private solely because group messages are restricted.
- Calls and signals are participant-scoped; group-room access depends on membership and room participation. Later lifecycle migrations constrain updates and clean up presence when membership ends.
- Notifications are recipient-scoped; later SQL revokes direct insert and unrestricted update, grants update of `read_at`, and uses triggers for generated events. Analytics permits authenticated insertion of an actor's own events; payment records have an owner-read policy, with privileged payment writes in the backend.
- Catalog-like data and challenge participation have broader authenticated read policies than personal recovery data. Check each operation independently: a SELECT policy does not imply INSERT, UPDATE, or DELETE access.

Auth signup creates a profile through a privileged trigger; later SQL repairs/backfills profiles. Other privileged functions implement discovery, notifications, admin dashboard/content drafts, call transitions, group ownership and coach quota. The admin functions check a private allowlist, and the coach quota uses an atomic private ledger rather than deletable chat history. Security-definer functions run with elevated privileges: inspect their `search_path`, caller validation, execute grants and arguments individually. Some private helpers deliberately grant `authenticated` execute for policy evaluation; `private` is not a substitute for checking grants or exposed-schema configuration.

## Storage and realtime

- `qb-media` is configured as a private direct-message bucket, with owner-path uploads/deletes and reads for the owner or a message participant. The migration sets a 716,800-byte limit and allowed image/audio MIME types. The backend creates signed URLs; access still depends on the storage policy and the target's actual configuration.
- `qb-community` is private, with a 2 MiB image limit. Upload/delete policies are owner-path scoped; the read policy references a post, whose visibility is itself controlled by RLS.
- `qb-selfies` was private with owner-path policies and a 5 MiB image limit. The frontend device-only migration drops those named policies and the table, but not the bucket or objects. Other policies or manual changes could still affect access in a deployed project.

Migrations add community, social, notification, call and room tables to the `supabase_realtime` publication. Publication membership is not proof that a client can read every event: verify realtime settings, privileges and row visibility in the target environment.

## Verification and open questions

No live database, storage bucket, deployment configuration, or migration history was inspected for this document. In particular, confirm the authoritative migration directory and applied versions; whether the selfie table, bucket, objects or alternative policies exist; Data API exposed schemas and grants; Auth provider settings; service-role secret handling; and effective privileges of every security-definer function. Inspect RLS policies and grants on the deployed catalog, run Supabase security advisors, and test owner, non-owner, blocked user, group member, anonymous-auth and unauthenticated access, including direct API and storage requests. The repository's [migration contract tests](../../backend-node/test/migration-contract.test.ts) are useful evidence of intended contracts, not proof of deployed behavior.
