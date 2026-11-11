# Frontend architecture

This document describes the frontend as implemented in this repository. Breaksy is an Expo 54 / React Native application with React Native Web, TypeScript, and Expo Router. `app/` contains file-based routes; `src/` holds shared UI, contexts, domain logic, feature modules, and clients. Platform-specific files include the web landing page, admin screen, media preparation, call media, and storage adapter. Static browser games live in `public/breaksy-games/`.

## Application shell and navigation

`app/_layout.tsx` loads the Jakarta and icon fonts before hiding the splash screen. It nests gesture, safe-area, keyboard, theme, authentication, progression, and toast providers around the router. Analytics, interaction sounds, and the incoming-call listener run in the shell. The root stack hides headers; most screens slide in from the right. Craving, share, and premium use modal presentation; panic, calls, and group rooms have special fade/gesture settings.

Entry behavior is implemented in `app/index.tsx` and `app/open.tsx`:

1. Wait for auth initialization.
2. At `/`, an unauthenticated web visitor sees the landing page; an unauthenticated native visitor goes to `/auth`. `/open` sends unauthenticated users to `/auth` on either platform.
3. An authenticated user whose profile is not onboarded goes to `/onboarding`; otherwise they go to `/(tabs)`.
4. Authentication and email confirmation return through `/open` or `/oauth-callback`. Onboarding saves the profile and plan, then replaces the route with the tabs.

These redirects are entry-flow decisions, not a universal route guard in the root layout. Individual routes and backend operations have their own authentication and access checks. Expo Router also resolves route files not explicitly listed as `Stack.Screen`, including `blog/[slug]` and `oauth-callback`.

### Main tabs

| Route | Screen and responsibilities |
| --- | --- |
| `/(tabs)` | Home: dashboard, streak, notifications, Foxy, daily actions, money, cravings, mood, timeline, and shortcuts. |
| `/(tabs)/journey` | Recovery journey and health milestones, selected by quit type; awards reached milestones. |
| `/(tabs)/play` | Games hub, re-exported from `app/games.tsx`. |
| `/(tabs)/coach` | Buddy coaching conversations, local thread history, message delivery state, and quota. |
| `/(tabs)/social` | Friends/community feed, people and requests, chats, groups, and challenges. |
| `/(tabs)/profile` | Profile, achievements, account actions, and links to settings and other features. |

### Other routes

| Route | Purpose |
| --- | --- |
| `/auth`, `/oauth-callback`, `/onboarding`, `/open` | Sign-in and registration, confirmation callback, initial recovery setup, and entry redirect. |
| `/panic`, `/craving` | Immediate craving support and breathing/distraction flow; craving logging. |
| `/journal`, `/money`, `/stats` | Mood and journal entries, savings goals, and recovery statistics. |
| `/quit-plan`, `/selfies` | Personalized quit plan and private progress photos. |
| `/daily-checkin`, `/rewards`, `/fox`, `/marketplace` | Check-in and rewards, companion evolution, and accessories. |
| `/games` | Standalone games hub; also used as the Play tab. |
| `/privacy`, `/notifications`, `/share`, `/premium` | Privacy and blocks, notification inbox, streak sharing, and subscription offers. |
| `/chat/[id]`, `/call/[id]` | Direct messages and one-to-one audio/video calls. |
| `/group/[id]`, `/group-room/[id]` | Group details/messages and live group call room. |
| `/admin` | Admin dashboard; web uses `app/admin.web.tsx`, native uses `app/admin.tsx`. |
| `/blog`, `/blog/[slug]`, `/guides/[slug]` | Public editorial index, article, and guide pages backed by `src/content/marketing.ts`. |

Home and Profile link to many of these stack screens. Notifications can open a group, chat, or journey; a chat can start a call; a group can open a group room. The panic flow can replace itself with journal, coach, or games. `app/games.tsx` embeds Breaksy Run and Craving Crush in an iframe on web or a WebView on native, communicating game results back to the app for progression rewards.

## State and data flow

- **Auth:** `src/context/AuthContext.tsx` holds the current access token, normalized user profile, and loading state. It restores the Supabase session, subscribes to auth changes, loads `qb_profiles`, and can create a missing profile for older accounts. Email/password and Firebase Google sign-in establish Supabase sessions. Profile refresh and local `setUser` update context; sign-out is local scope.
- **Theme:** `ThemeContext` exposes colors and light/dark mode and persists the selection. Shared primitives in `src/components/ui/`, tokens in `src/theme.ts`, and screen-local styles build the interface.
- **Progression:** `ProgressionContext` restores per-user device state for XP, coins, check-in/selfie activity, accessories, game scores and completed runs. It calculates levels and Foxy evolution and serializes updates. This local progression is distinct from profile fields such as server-side `xp`; it is not the API outbox.
- **Screen state:** Forms, filters, loading/error states, fetched responses, active game/call state, and similar transient UI state are mostly React state in the route components. Focus effects and Supabase Realtime subscriptions refresh relevant screens. Domain helpers in `src/domain/` provide recovery tracks, journeys, and country data.
- **Backend API:** `src/api/client.ts` uses `EXPO_PUBLIC_BACKEND_URL` plus `/api`, attaches the Supabase bearer token, and provides `apiGet`, `apiPost`, `apiPatch`, and `apiDelete`. Authenticated screens use this for dashboard, journal, goals, privacy, community, messaging, calls, and other operations. Some features also access Supabase directly, including profiles/onboarding, notifications, Realtime channels, and admin RPCs. Community and call screens combine API requests with Realtime updates; call media has separate native and web implementations.
- **Coach and premium:** The coach screen stores its threads locally but sends messages and prior history to the coach API; it loads server quota when available and maintains a local usage count. Premium access is resolved through the entitlement and RevenueCat modules, with locally stored entitlement/trial information. Access checks affect features such as games, photos, and Foxy.

## Persistence and sync

`src/utils/storage/` is a JSON key/value wrapper. General data uses AsyncStorage; native secure helpers use Expo SecureStore, while the web secure helpers fall back to AsyncStorage and are not equivalent to a native keychain. Supabase auth uses SecureStore on native and AsyncStorage on web (`src/lib/supabase.ts`). Storage is device/browser scoped and should not be assumed to follow the user across devices.

| Data | Storage and ownership |
| --- | --- |
| Theme | `qb_theme_mode` in general storage. |
| Profile and onboarding | Supabase `qb_profiles` and `qb_quit_plans`; onboarding also writes `breaksy.quit-plan.v2:<user-id>` locally. |
| Progression | AsyncStorage `breakc.progression.v1:<encoded-user-id>`, including XP, coins, cosmetics, and game completion data. |
| Check-in and rewards | General storage keys `breakc_daily_checkin` and `breakc_rewards`; these keys are not user-scoped. Milestone claims and several prompt flags use separate keys, some scoped by user. |
| Coach | `breaksy.coach-chats.v2:<encoded-user-id>` in IndexedDB on web when available, otherwise AsyncStorage; local thread state includes messages and usage. |
| Photos | Per-owner metadata in `breaksy.selfies.v2:<owner-id>`; photo assets are stored in IndexedDB on web or the app document directory on native. The current selfie screen saves new photos locally; it calls cloud deletion for legacy cloud entries. A cloud helper exists, but its presence does not mean new screen captures are uploaded. |
| Premium, friends, play guide | Feature-specific local keys including `breaksy.premium.v2`, `breaksy.friendships.v1`, and `breaksy.play-guide.v1`, scoped by owner/user. |
| API cache and outbox | AsyncStorage `quitbuddy.cache.v1:<user>:<encoded-path>` and `quitbuddy.outbox.v1:<user>`; sync preference is the shared `quitbuddy.cloud-sync.v1` key. |

The API client uses a limited local-first policy, not blanket offline support. Selected GETs (dashboard, stats, journal, goals, achievements, health timeline, panic context, and coach history/quota) return an existing cache immediately and refresh it in the background when sync is enabled. Community reads are not served from this cache. Only cravings, journal, goals, and panic completion writes match the queueable patterns; they are queued when sync is disabled or a request fails with a network error or timeout. Journal and goals receive limited optimistic cache updates. Other errors and unsupported writes are surfaced rather than queued. A cache miss can still make a network request even when sync is disabled.

The shell attempts to flush the signed-in user's queue at startup and on an `online` event; successful API activity also triggers a flush. Flush processes entries in order, stops on the first failure, and retains it and later entries. The cloud-sync preference controls this API cache refresh/outbox behavior, not every direct Supabase operation or all device-local feature storage.

## Source map

- Routing and screen composition: `app/_layout.tsx`, `app/(tabs)/_layout.tsx`, and route files under `app/`.
- Shared state: `src/context/`; reusable components and tokens: `src/components/` and `src/theme.ts`.
- HTTP and offline behavior: `src/api/client.ts` and `src/api/local-first.ts`.
- Auth and integrations: `src/lib/supabase.ts`, `src/lib/firebase-google.ts`, `src/lib/calls.ts`, and `src/features/`.
- Storage implementations: `src/utils/storage/`, `src/features/media/selfieStore.ts`, and `src/features/coach/local-chats.ts`.
