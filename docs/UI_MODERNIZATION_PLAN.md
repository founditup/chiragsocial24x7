# QuitBuddy UI Modernization Plan

## Goal

Modernize the Expo application without changing its product flows or route contracts. The work should establish one accessible, responsive design system first, then migrate screens in user-impact order. Preserve existing `testID` values while replacing duplicated screen-level UI code.

## Priority 0: Foundation

- [ ] Expand `frontend/src/theme.ts` into semantic tokens for text, surfaces, interactive states, focus rings, overlays, shadows, typography, icon sizes, motion, and responsive breakpoints. Keep light and dark themes at WCAG AA contrast or better.
- [ ] Add reusable primitives in `frontend/src/components/ui/`: `Screen`, `AppHeader`, `Button`, `IconButton`, `TextField`, `SegmentedControl`, `Chip`, `Card`, `ListRow`, `Avatar`, `ModalSheet`, `LoadingState`, `EmptyState`, `ErrorState`, and `Skeleton`.
- [ ] Standardize pressed, disabled, loading, error, destructive, and focus-visible states. Every interaction must have a stable hit target of at least 44 by 44 points.
- [ ] Create a shared route guard/loading shell in `frontend/app/_layout.tsx` so boot, signed-out, onboarding-required, authenticated, expired-session, and offline states are intentional.
- [ ] Remove `LogBox.ignoreAllLogs` before release and replace it with production error reporting. Do not suppress development failures.

## Priority 1: Core User Journey

- [ ] Redesign `frontend/app/auth.tsx` as a focused authentication flow: segmented sign-in/sign-up views, password visibility control, clear inline validation, password-manager support, keyboard-aware layout, and explicit guest-account explanation.
- [ ] Rebuild `frontend/app/onboarding.tsx` as a calm stepper with progress, single-purpose steps, accessible choice cards, validation per step, and a review/confirmation state before submission.
- [ ] Modernize `frontend/app/(tabs)/index.tsx` into the daily recovery dashboard: concise status header, streak and savings hierarchy, actionable craving entry point, skeleton loading, no-data states, and compact personalized progress modules.
- [ ] Rework `frontend/app/panic.tsx` for low-cognitive-load use: one primary action at a time, high contrast, large controls, reduced-motion support, and clear exit/journal/coach paths.
- [ ] Refresh `frontend/app/craving.tsx` and `frontend/app/journal.tsx` with bottom-sheet forms, input helpers, autosave/draft feedback, clear success confirmation, and recovery-safe error handling.

## Priority 2: Community, Coach, and Messaging

- [ ] Rebuild `frontend/app/(tabs)/social.tsx`, `frontend/src/components/social/GroupsSection.tsx`, and `frontend/src/components/social/ChallengesSection.tsx` into sections with consistent list rows, tabs/segmented controls, composer patterns, loading skeletons, empty states, and pagination affordances.
- [ ] Modernize `frontend/app/chat/[id].tsx` and `frontend/app/group/[id].tsx` with virtualized message lists, grouped timestamps, delivery/failed-send state, accessible composer controls, media placeholders, keyboard-safe input, and clear moderation actions.
- [ ] Refresh `frontend/app/(tabs)/coach.tsx` with a chat-first layout, streaming state, retry actions, quota visibility, suggested prompts, and a clear escalation to premium only when relevant.
- [ ] Upgrade `frontend/app/(tabs)/journey.tsx`, `frontend/app/stats.tsx`, and `frontend/app/money.tsx` with accessible charts/cards, readable date ranges, explanatory empty states, and performant list rendering.

## Priority 3: Profile and Supporting Flows

- [ ] Consolidate `frontend/app/(tabs)/profile.tsx`, `frontend/app/privacy.tsx`, `frontend/app/notifications.tsx`, `frontend/app/share.tsx`, and `frontend/app/premium.tsx` around reusable headers, settings rows, confirmation sheets, plan cards, and notification list patterns.
- [ ] Make destructive actions visually and behaviorally distinct: relapse, block, report, delete goal, and logout must require an accessible confirmation sheet with a clear cancel path.
- [ ] Use icon-only controls only when their labels are exposed through `accessibilityLabel` and tooltips on web; retain text for high-consequence actions.

## Cross-Cutting Requirements

- [ ] Add `accessibilityRole`, `accessibilityLabel`, `accessibilityHint`, selected/disabled/busy state, logical focus order, and keyboard navigation to every interactive element. `testID` is not an accessibility substitute.
- [ ] Support Dynamic Type/large fonts without clipped text; test landscape, small phones, tablets, and desktop web. Use a centered desktop content rail and intentional two-column layouts rather than scaling phone layouts indefinitely.
- [ ] Replace ad hoc modals and `Pressable` wrappers with `ModalSheet` and standard controls. Avoid nesting pressables and ensure overlay dismissal does not trigger inner actions.
- [ ] Keep the existing five-tab mobile navigation but introduce a desktop sidebar or wider tab rail only after responsive testing validates it.
- [ ] Revise `frontend/app/+html.tsx` so web document scrolling and keyboard focus work predictably; do not rely on a globally fixed root as the only scrolling model.
- [ ] Keep animation subtle and optional. Respect the operating system reduced-motion preference, especially in panic, celebrations, and transitions.

## Delivery Sequence

1. Foundation tokens, primitives, root state, and accessibility baseline.
2. Auth, onboarding, dashboard, panic, craving, and journal.
3. Coach, social feed, groups, challenges, direct chat, and group chat.
4. Journey, stats, money, profile, privacy, notifications, share, and premium.
5. Responsive polish, visual regression testing, and release readiness.

## Quality Gates

- [ ] Typecheck and lint pass with no ignored app errors.
- [ ] Component tests cover every UI primitive and its loading, disabled, error, and accessibility states.
- [ ] End-to-end flows cover sign-up, sign-in, onboarding, craving logging, journal entry, coach chat, friend request, group join, message send, privacy change, and logout.
- [ ] Visual checks pass on iPhone-sized, Android-sized, tablet, and desktop-web viewports in light/dark modes and large-font settings.
- [ ] No route loses its existing `testID`, navigation path, or backend API contract during migration.
