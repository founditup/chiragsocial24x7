# Breaksy issue review — 30 October 2026

## Evidence reviewed

- 1:52 PM image: the share-streak card displayed a fox instead of Breaksy branding.
- 2:04 PM image: progress photos appeared in the web timeline.
- 2:10 PM image: the Premium page showed $2 weekly, $8 monthly and $60 yearly.
- 1:48 PM video: the community feed waited, then showed a network error.
- 1:57 PM video: a Day 18 camera capture reported success, while its thumbnail remained empty.

## Changes made in source

- Share-streak card: Breaksy logo replaces the fox and is displayed in a circular badge.
- Progress selfies: native photo file validation and thumbnail refresh; private owner-scoped cloud sync with local caching; a visible sync failure state. Existing browser photos upload when that same browser opens the updated app after the storage migration is applied.
- Premium: a free account cannot add or replace a selfie after journey day 7 by selecting an older day. Home opens Premium once after the trial and retains a Premium notice. Plan prices are read from the RevenueCat offering instead of hard-coded amounts.
- Community: feed writes require server success, stale refreshes cannot overwrite new posts or friend state, failed group loads show retry, and web group-management confirmations work.

## Verification

- Frontend TypeScript and targeted lint: passed.
- Backend automated tests: 185 passed.
- Web, Android and iOS JavaScript exports: passed.
- Live API health and protected route probes: passed. Signed-in community use was not tested against a user account.

## Required to complete production release

1. Apply `../supabase/migrations/20261023102410_private_selfies_day_1_30.sql` to the Supabase project configured by this app. The live project currently reports `PGRST205` for `qb_progress_selfies`; photo sync cannot work there until the table and private bucket exist.
2. Configure production RevenueCat SDK keys and store offerings, including the approved weekly, monthly and yearly prices. The checked-in configuration has a test key only. A purchase and restore test on each platform is still required.
3. Sign in to the owning Expo EAS account and build a fresh APK and iOS archive. Existing `builds/Breaksy-preview-v1.apk` and `v2.apk` predate these fixes. Android/iOS JavaScript exports are not installable app packages.
4. Use a test account to verify the live feed, friend list, group controls, paywall and photo sync across web and a fresh device build. The connected Vercel account does not own the linked Breaksy project, so this source has not been deployed to that live web URL.
