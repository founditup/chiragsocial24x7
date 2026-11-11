# BreakC Feature Requirements Matrix

## Audit scope

- Sources reviewed in full:
  - `QuitBuddy_Feature_Strategy_Complete.pdf` (8 pages)
  - `QuitBuddy_Product_Features_Developer_Spec.pdf` (5 pages)
- Code audited: `/Users/karthikeyan/Desktop/Quitbuddy123-main 3/frontend`
- Audit date: 2026-09-07
- This is a frontend code audit. An API call in the frontend proves an integration point exists, but does not prove the remote service, database policy, payment workflow, AI behavior, or production data contract works.
- The two PDFs substantially overlap. Duplicate requirements are consolidated below while retaining all distinct details, examples, safety rules, roadmap items, and success metrics.

## Status legend

| Status | Meaning |
|---|---|
| Existing | The audited frontend has a visible implementation and/or an integrated client route for the requirement. Backend behavior is not independently verified. |
| New implementation needed | The feature is missing or the present UI is only a partial substitute. It can be advanced materially in the frontend. |
| Future/backend-dependent | Correct delivery requires new or verified server-side data, AI, storage, billing, notification, moderation, analytics, or media-processing capabilities. |

## 1. Product direction, UX, and safety

| ID | Requirement | Status | Current evidence / gap | Acceptance target |
|---|---|---|---|---|
| PD-01 | Product should feel like a personal quit companion and engaging game, not a basic counter. | New implementation needed | Home, coach, social, progress, and rewards exist, but there is no persistent companion or playable product loop. See `app/(tabs)/index.tsx`, `app/(tabs)/coach.tsx`, and `app/(tabs)/profile.tsx`. | Home makes the companion, current objective, next meaningful action, and earned reward visible in one scan. |
| PD-02 | Core loop: Quit -> earn XP -> evolve fox -> play -> track progress -> AI support -> repeat. | New implementation needed | XP, streaks, achievements, check-ins, and coach entry points exist independently; evolution, games, selfie progress, coins, and loop orchestration do not. | Every qualifying action writes one reward event and visibly advances the next loop step without double-awarding. |
| PD-03 | Daily actions should take seconds; deeper coaching may take longer. | Existing | Craving logging and 60-second breathing are short flows; coach supports open-ended chat. See `app/craving.tsx` and `app/panic.tsx`. | A routine check-in is completable in under 30 seconds; emergency support starts in one tap. |
| PD-04 | Experience must be positive, personal, private, habit-forming, and non-shaming. | Existing | Supportive relapse copy, personal reasons in panic context, privacy controls, streaks, and notifications are present. See `app/(tabs)/profile.tsx`, `app/panic.tsx`, and `app/privacy.tsx`. | No copy blames the user; sensitive sharing requires a deliberate action; daily return prompts lead to meaningful support. |
| PD-05 | Premium value must solve real problems rather than remove arbitrary limits. | New implementation needed | Paywall promises coaching and analytics, but most differentiated premium outcomes in the PDFs are absent or unverified. See `app/premium.tsx`. | Entitlements map to a documented free/premium table and preserve core safety support for free users. |
| PD-06 | AI is behavioral support, not a doctor; no medical promises or guaranteed recovery claims. | New implementation needed | Coach is labeled an AI Quit Coach, but no persistent scope disclaimer or claim guard is visible. Some health timeline copy may read as definitive. | Coach and health surfaces use qualified educational language and state that the app is not medical care. |
| PD-07 | Provide escalation guidance to professional or emergency help when appropriate. | Future/backend-dependent | No professional-help, withdrawal-risk, crisis, or emergency escalation UI was found. | Risk rules detect relevant disclosures and show country-appropriate urgent/professional resources without waiting for AI generation. |
| PD-08 | Relapse and missed activity must receive empathetic, non-punitive messaging. | Existing | Relapse sheet says a slip is not the end and offers a supportive restart. See `app/(tabs)/profile.tsx`. | Relapse preserves historical accomplishments, asks what was learned, and never uses loss/shame language. |

## 2. Fox companion, progression, and cosmetics

| ID | Requirement | Status | Current evidence / gap | Acceptance target |
|---|---|---|---|---|
| FOX-01 | Fox is a persistent companion on the main home/profile experience, not decoration. | New implementation needed | A static fox emoji appears in profile, coach, share, and completion copy; home has no persistent fox state. | The same companion identity and current state render on home and profile from saved progression data. |
| FOX-02 | Meaningful actions and smoke-free progress award XP and increase level. | Existing | Profile renders an XP/level bar; journal, craving, social posting, and panic flows show XP rewards. See `app/(tabs)/profile.tsx`, `app/journal.tsx`, `app/craving.tsx`, and `app/panic.tsx`. | Server-authoritative, idempotent reward events update XP and level consistently across all screens. |
| FOX-03 | Fox visibly evolves at Day 1, 3, 7, 14, 30, and 90. | New implementation needed | No fox asset set, evolution model, or milestone appearance renderer exists. | Each milestone has a defined base appearance, unlock transition, accessible label, and deterministic fallback asset. |
| FOX-04 | Fox reacts to check-in, milestone, craving, missed activity, and relapse. | New implementation needed | Contextual supportive text exists, but no behavior-driven visual fox state machine exists. | A bounded state model selects happy, excited, supportive, gentle, and empathetic reactions; relapse never selects anger/disappointment. |
| FOX-05 | Unlock outfits, accessories, backgrounds, and props at milestones. | New implementation needed | No inventory, equip flow, or cosmetic UI exists. | Users can inspect unlocked/locked items, equip one item per slot, preview changes, and restore prior selections. |
| FOX-06 | Earned/free catalog includes caps, T-shirts, sneakers, backpacks, sunglasses, and simple backgrounds. | New implementation needed | No catalog exists. | Catalog metadata marks all named starter items earnable without payment. |
| FOX-07 | Premium catalog includes outfits, watches, headphones, special accessories, achievements, seasonal and limited collections. | Future/backend-dependent | No commerce catalog or entitlement service is integrated in the frontend. | Signed catalog responses define price, currency, availability, ownership, season, and accessibility-safe previews. |
| FOX-08 | Use two currencies: earned XP/coins for normal items and real money for premium/limited cosmetics. | Future/backend-dependent | XP is displayed, but coins, wallet ledger, purchases, and cosmetic entitlements are absent. | XP, coins, and paid entitlements have separate immutable ledgers; balances cannot be changed by client input alone. |
| FOX-09 | Coins are earned through staying quit, check-ins, challenges, selfies, games, and AI sessions. | Future/backend-dependent | No coin model exists; several source actions are absent. | A server reward table defines eligible events, limits, idempotency keys, anti-abuse rules, and resulting coin amounts. |
| FOX-10 | Quitting progress must never depend on spending money. | New implementation needed | No cosmetics system exists yet, so this policy is not encoded. | All quit tracking, relapse support, baseline rescue, and progress history remain available without cosmetic purchase. |
| FOX-11 | Individual cosmetics roughly $0.99-$4.99 and bundles roughly $4.99-$9.99, subject to testing/platform economics. | Future/backend-dependent | Current premium checkout is plan-based and INR-priced; no cosmetic products exist. See `app/premium.tsx`. | Prices come from the platform/store backend, not hardcoded client values, and are presented as localized testable offers. |
| FOX-12 | Optional seasonal Fox Pass with free and premium reward tracks. | Future/backend-dependent | No season/pass model exists. | Season dates, tiers, claims, premium entitlement, expiry behavior, and late-claim policy are server-defined and tested. |

## 3. Private selfie progress journey

| ID | Requirement | Status | Current evidence / gap | Acceptance target |
|---|---|---|---|---|
| SELF-01 | User can take one progress selfie per day. | New implementation needed | Image picking exists only for profile avatar and social/chat media; no progress-selfie route or daily record exists. | Camera/library flow creates at most one canonical daily entry while allowing an explicit replace action. |
| SELF-02 | Selfies are private by default and never auto-published. | Future/backend-dependent | General profile/privacy settings exist, but there is no selfie data class or storage policy. See `app/privacy.tsx`. | New selfie records have owner-only access by default; no social post or public URL is created implicitly. |
| SELF-03 | Create a swipeable Day 1 -> Day 7 -> Day 30 -> Day 90 timeline. | New implementation needed | Health timeline exists, but no visual selfie timeline. | Ordered day cards support empty/missed days, loading/error states, zoom, and screen-reader labels. |
| SELF-04 | Show emotional progress messaging such as "Look how far you've come." | New implementation needed | No selfie journey copy exists. | Messaging celebrates participation without claiming visible health changes or judging appearance. |
| SELF-05 | Track a selfie streak separately from the quit streak. | Future/backend-dependent | Only the quit streak is modeled in the audited frontend. | Separate fields, calculations, UI labels, analytics, and tests prove selfie events never modify quit streak state. |
| SELF-06 | Missing a selfie must not reset or imply failure in quitting. | Future/backend-dependent | No selfie streak logic exists. | Missed-selfie tests verify quit streak, XP already earned, milestones, and relapse state remain unchanged. |
| SELF-07 | Remind user when today's selfie is incomplete; optionally include a daily pledge. | Future/backend-dependent | Notification center exists, but no selfie reminder preference/schedule or pledge flow. | Opt-in reminder respects timezone, quiet hours, notification permission, completion state, and easy disablement. |
| SELF-08 | Offer a private 30-day transformation montage/video using milestone days. | Future/backend-dependent | No media timeline or video generation/export pipeline exists. | Generation is user-initiated, cancellable, private, resilient to missing days, and deletes temporary derivatives on schedule. |
| SELF-09 | Export/share a montage only through explicit user choice. | Future/backend-dependent | Streak card sharing exists, not selfie montage consent. See `app/share.tsx`. | Preview clearly lists included photos and audience; final share requires a separate confirmation and never defaults to community. |

## 4. Personalized quit plan

| ID | Requirement | Status | Current evidence / gap | Acceptance target |
|---|---|---|---|---|
| PLAN-01 | Onboarding supports smoking, vaping, alcohol, and multiple habits. | Existing | Multi-select quit types are implemented in onboarding. See `app/onboarding.tsx`. | Multiple selected habits persist and drive habit-specific copy, units, dashboards, and interventions. |
| PLAN-02 | Ask current frequency and typical quantity. | Existing | Daily count is collected; per-habit frequency detail is limited. | For multiple habits, collect and validate quantity/frequency separately with appropriate units. |
| PLAN-03 | Ask when cravings happen and common triggers. | New implementation needed | Trigger options exist in craving logging, but onboarding does not collect craving timing/triggers. | Onboarding captures multi-select triggers plus configurable high-risk times for each habit. |
| PLAN-04 | Ask previous quit attempts and causes of relapse. | New implementation needed | No onboarding fields found. | Optional, non-judgmental fields capture attempts and relapse factors and allow "prefer not to answer." |
| PLAN-05 | Ask preferred quit strategy and target quit date. | New implementation needed | Onboarding only chooses a current/past start offset; no strategy or future target date. | Users can choose immediate, gradual, or clinician-guided planning and a valid target date. |
| PLAN-06 | Ask primary reasons: family, money, fitness/health, appearance, children, mental clarity, self-control, or custom. | Existing | Multi-select predefined and custom reasons exist. See `app/onboarding.tsx`. | All specified reason categories are available, editable later, and usable by rescue mode with consent. |
| PLAN-07 | Ask high-risk situations and support/accountability preferences. | New implementation needed | Country/profile context is collected, but no risk-window or accountability preference step exists. | Users can select risk situations, preferred support person/channel, and opt out of social/accountability features. |
| PLAN-08 | Generate a personal goal, quit date, known triggers, and high-risk periods. | Future/backend-dependent | Onboarding posts profile inputs, but no generated plan screen or plan API is referenced. | A versioned plan is generated from validated inputs, is reviewable before activation, and records source data. |
| PLAN-09 | Plan includes personalized coping strategies, daily actions/check-ins, and craving intervention. | Future/backend-dependent | Generic support tools exist but are not assembled into a user plan. | Each action has rationale, cadence, completion state, edit/skip controls, and a link to the relevant tool. |
| PLAN-10 | Plan includes weekly review, adaptation, and progress summary. | Future/backend-dependent | Weekly stats exist, but no plan review/adaptation workflow. See `app/stats.tsx`. | Weekly review compares plan actions with outcomes, asks for confirmation, and versions any changed plan. |
| PLAN-11 | Personalized quit plan is a major premium conversion feature. | Future/backend-dependent | Premium page does not expose an implemented quit-plan entitlement. | Entitlement is enforced server-side; users can preview value without exposing private plan content or blocking core safety support. |

## 5. AI quit coach

| ID | Requirement | Status | Current evidence / gap | Acceptance target |
|---|---|---|---|---|
| AI-01 | Provide an ongoing behavioral-support coach with conversation history. | Existing | Coach UI loads history, streams replies, offers quick prompts, and displays quota. See `app/(tabs)/coach.tsx`. | History ownership, retention, deletion, loading, retry, and offline failure behavior are defined and tested. |
| AI-02 | Remember relevant user inputs within privacy/data rules and track progress. | Future/backend-dependent | Frontend sends only the message to the chat endpoint; memory selection and privacy handling are not visible. | Memory is explicit, minimal, user-viewable/editable/deletable, tenant-isolated, and excluded when consent is withdrawn. |
| AI-03 | Identify the trigger, ask useful follow-ups, provide a short intervention, and follow up. | Future/backend-dependent | Quick prompts exist, but adaptive trigger behavior is controlled by an unverified backend model. | Structured orchestration asks one focused question, selects a safe intervention, and records outcome without inventing facts. |
| AI-04 | Adapt response to stress, coffee, anger, boredom, social smoking, and similar context. | Future/backend-dependent | Trigger vocabulary exists in the app but is not passed as structured coach context by this screen. | Supported triggers map to reviewed intervention templates; free text is classified with confidence/fallback handling. |
| AI-05 | AI coach is premium, with a meaningful free/basic boundary. | Future/backend-dependent | Frontend has free-message quota and premium upsell, but entitlement behavior is backend-controlled. | Quota and subscription checks are server-authoritative; baseline crisis/escalation guidance is never paywalled. |
| AI-06 | Provide AI weekly reports and advanced transformation insights for premium users. | Future/backend-dependent | Premium marketing mentions weekly reports, but no report/insight route or UI exists. | Reports cite user data windows, avoid medical conclusions, support correction/deletion, and render useful empty states. |

## 6. Craving Rescue mode

| ID | Requirement | Status | Current evidence / gap | Acceptance target |
|---|---|---|---|---|
| RES-01 | A large, easily accessible "I'm About to Smoke/Drink/Vape" or "Craving Rescue" action. | Existing | Home derives habit-specific urgent copy and links to `/panic`. See `app/(tabs)/index.tsx`. | Reachable in one tap from every primary tab, with an accessible label and no premium gate before immediate support begins. |
| RES-02 | Start by encouraging delay: do not decide yet; give the app five minutes. | New implementation needed | Rescue starts directly with breathing and a 60-second timer. | Opening copy promotes a short delay without coercion and offers immediate exit/professional-help options. |
| RES-03 | Ask what triggered the craving. | New implementation needed | Trigger capture exists in the separate craving logger, not rescue. | Trigger selection is optional, fast, includes "other/unknown," and informs the intervention. |
| RES-04 | Start a 60-second distraction micro-game. | New implementation needed | Current 60-second activity is paced breathing, not a micro-game. | A deterministic 60-second interaction can pause/resume safely and records completion once. |
| RES-05 | Provide breathing or grounding. | Existing | Animated 4-2-4 breathing cycle and meditation lengths are implemented. See `app/panic.tsx`. | Motion-reduction fallback, haptic/audio controls, clear timer, background handling, and cancellation are supported. |
| RES-06 | Offer AI coach conversation and other distraction options. | Existing | Completion links to Buddy and journal and suggests walking/water. | Coach link preserves rescue context; all suggested activities are safe, actionable, and dismissible. |
| RES-07 | Remind user why they quit. | Existing | Panic context renders saved reasons. See `app/panic.tsx`. | Reasons are shown only to the owner, can be hidden, and never appear on screen recording/share surfaces by default. |
| RES-08 | Reward successful completion with XP, coins, level progress, and celebration. | New implementation needed | Panic completion posts to API, shows XP copy/confetti, but has no coins or level progress summary; displayed XP values are inconsistent with PDF examples. | One authoritative reward response renders XP, coins, level delta, unlocks, and an idempotent completion receipt. |
| RES-09 | Advanced rescue may be premium, but immediate high-value support must remain safe and available. | Future/backend-dependent | No advanced/basic rescue entitlement split is modeled. | Free users retain trigger logging, grounding, reasons, and escalation; premium may add personalization, not remove essential support. |

## 7. Quit-connected games and daily engagement

| ID | Requirement | Status | Current evidence / gap | Acceptance target |
|---|---|---|---|---|
| GAME-01 | Games must connect to quitting/craving management rather than unrelated screen time. | New implementation needed | No game route, game component, or game engine dependency was found. | Every game declares a behavioral purpose, session cap, reward rule, accessibility mode, and safe stop condition. |
| GAME-02 | Craving Crusher: 60-second play lowers a craving meter toward zero and awards XP. | New implementation needed | A badge named Craving Crusher exists in demo achievements, but there is no playable game. | Meter responds to play, never claims a craving is medically eliminated, and completion awards once. |
| GAME-03 | Fox Runner: fox avoids cigarette, vape, and alcohol obstacles; survival increases score, XP, and cosmetic rewards. | New implementation needed | No runner or fox assets/state exist. | Obstacles are recognizable but not glamorized; collision, pause, reduced motion, scoring, and reward caps are tested. |
| GAME-04 | 60 Second Calm: breathing/reaction game for immediate craving support. | New implementation needed | A 60-second breathing exercise exists, but no reaction/game layer or game reward contract. | Calm mode works without rapid interaction, includes non-visual cues, and can be launched inside rescue. |
| GAME-05 | Daily Challenge: one quitting-related challenge per day, with XP and fox reaction. | New implementation needed | Social users can create 7/14/30-day competitive challenges; there is no personal daily challenge. See `src/components/social/ChallengesSection.tsx`. | One server-dated daily challenge has progress, completion proof/rules, expiry, reward, and non-shaming skip behavior. |
| GAME-06 | Basic games are free; premium challenges/content can add value. | Future/backend-dependent | No game content or entitlement architecture exists. | Core rescue game stays free; premium content is server-entitled and does not create pay-to-win social rankings. |

## 8. Tracking, rewards, analytics, and retention

| ID | Requirement | Status | Current evidence / gap | Acceptance target |
|---|---|---|---|---|
| CORE-01 | Quit tracker and independent quit streak. | Existing | Home shows start-derived streak and timer; relapse restart is available. See `app/(tabs)/index.tsx` and `app/(tabs)/profile.tsx`. | Streak uses server time/timezone rules, survives device changes, preserves history, and handles relapse atomically. |
| CORE-02 | Money saved and reward goals. | Existing | Home money tile and goals screen/API are present. See `app/money.tsx`. | Calculation is per habit, editable, currency-aware, and clearly labeled as an estimate. |
| CORE-03 | Health milestones and recovery timeline. | Existing | Home health status and habit-filtered journey timeline are present. See `app/(tabs)/journey.tsx`. | Claims are sourced, qualified, habit-specific, locale-aware, and never presented as guaranteed individual outcomes. |
| CORE-04 | Achievements and streaks reinforce progress without harsh punishment. | Existing | Profile badge grid, XP level, milestone toast, and supportive relapse flow exist. | Achievement rules are documented, idempotent, recoverable, and preserve earned history after relapse. |
| CORE-05 | XP rewards meaningful behavior, not app opens. | Existing | Visible rewards are tied to journal, craving, post, and rescue actions; no app-open reward was found. | Reward ledger enforces per-event limits and prevents client replay, duplicate taps, and offline double-awards. |
| CORE-06 | Coins from challenges can buy normal cosmetics. | Future/backend-dependent | Challenges exist, but coins and cosmetics do not. | Challenge settlement is server-authoritative and credits a wallet ledger exactly once. |
| CORE-07 | Milestones unlock visible fox changes and rewards. | New implementation needed | Milestones and achievement states exist without fox evolution/unlock presentation. | Milestone completion opens a reward reveal, updates companion appearance, and records ownership. |
| CORE-08 | Smart personalized reminders. | Future/backend-dependent | Notification center exists; no preference, scheduling, push-token, risk-time, or smart-reminder UI was found. | Opt-in reminders respect quiet hours, timezone, risk windows, habit type, rate limits, and platform permission state. |
| CORE-09 | Advanced analytics for premium users. | Future/backend-dependent | Stats show cravings by hour/triggers, weekly totals, money, mood, stress, and energy; no entitlement or advanced layer is evident. See `app/stats.tsx`. | Premium analytics adds genuinely new insight, transparent calculations, date ranges, export/delete controls, and safe language. |
| CORE-10 | Track Day-1, Day-7, and Day-30 retention. | Future/backend-dependent | No analytics SDK/event instrumentation was found in dependencies or source. | Versioned, consent-aware events define activation and retention cohorts without exposing journal/selfie content. |
| CORE-11 | Track check-in completion, quit streak continuation, and selfie streak participation. | Future/backend-dependent | Journal and streak data exist; selfie does not; no product analytics instrumentation found. | Metrics have precise numerator/denominator, timezone, exclusion, and privacy definitions. |
| CORE-12 | Track rescue usage/completion and repeat AI coach engagement. | Future/backend-dependent | Feature endpoints exist, but no analytics event layer is visible. | Start, step, completion, abandonment, and repeat-use events are pseudonymous and never log free-text messages. |
| CORE-13 | Track free-to-premium, trial-to-paid, churn, ARPPU, and cosmetic purchase rate. | Future/backend-dependent | Checkout UI exists but no analytics/billing reporting surface is present. | Metrics reconcile against billing provider events and exclude client-reported purchase success. |
| CORE-14 | Track meaningful actions per active user per week. | Future/backend-dependent | No shared meaningful-action event taxonomy exists. | A versioned taxonomy includes only defined helpful actions and excludes passive opens/notification impressions. |

## 9. Premium, social, and accountability ecosystem

| ID | Requirement | Status | Current evidence / gap | Acceptance target |
|---|---|---|---|---|
| ECO-01 | Free tier includes quit tracking, basic streak, money saved, basic health milestones, community, challenges, fox customization, and games. | New implementation needed | Tracking, money, health, community, and social challenges exist; fox customization and games do not. | Entitlement matrix is reflected consistently in UI and server authorization with no misleading locked states. |
| ECO-02 | Premium includes AI coach, personalized plan, advanced rescue/analytics, weekly reports, smart reminders, ad-free use, and premium content. | Future/backend-dependent | Coach quota and premium checkout UI exist; most listed premium deliverables are absent/unverified. | Subscription entitlement is checked server-side and each advertised benefit has a working destination and graceful expiry state. |
| ECO-03 | Test subscription pricing around $7.99/month and $39.99-$49.99/year rather than treating it as fixed. | Future/backend-dependent | Current paywall consumes backend plans and defaults to lifetime/monthly presentation. See `app/premium.tsx`. | Remote-configured localized offers support experiment assignment, legal disclosures, restore purchases, and consistent checkout totals. |
| ECO-04 | Ad-free premium experience. | Future/backend-dependent | No ad SDK or ad surfaces were found. | Do not market ad removal until ads exist; if introduced, premium entitlement suppresses them without reducing safety access. |
| ECO-05 | Accountability partners and friend relationships. | Existing | Friend search, requests, chats, privacy, blocking, and reporting are implemented as frontend integrations. See `app/(tabs)/social.tsx`, `app/chat/[id].tsx`, and `app/privacy.tsx`. | Requests require consent; block/report immediately limits contact; privacy settings are server-enforced. |
| ECO-06 | Community and support groups. | Existing | Feed, comments/likes, groups, discovery, creation, joining, and group chat routes exist. | Moderation, abuse reporting, rate limits, audience visibility, and deletion behavior are enforced by backend policy. |
| ECO-07 | Leaderboards and multi-day challenges. | Existing | Challenge creation/join and per-challenge leaderboard UI exist. See `src/components/social/ChallengesSection.tsx`. | Rankings use server-computed scores, privacy-safe display names, anti-cheat rules, tie handling, and opt-out. |
| ECO-08 | Accountability/social retention connects back to the core reward loop. | New implementation needed | Social posting displays an XP toast, but companion evolution, coins, and loop continuation are absent. | Eligible social actions have capped rewards and direct users to a healthy next action without incentivizing spam. |

## 10. Roadmap and optimization requirements

| ID | Requirement | Status | Current evidence / gap | Acceptance target |
|---|---|---|---|---|
| ROAD-01 | Phase 1/Core: quit tracking, XP/levels, fox, rewards, money, health, private selfies, separate streaks. | New implementation needed | Tracking, XP UI, badges, money, and health exist; evolving fox, rewards inventory, selfies, and selfie streak do not. | Phase is complete only when each named feature passes its acceptance criteria above. |
| ROAD-02 | Phase 2/Premium: personalized plan, AI coach, rescue, reminders, advanced analytics. | Future/backend-dependent | Coach and basic rescue exist; plan, reminders, verified adaptive AI, and advanced premium analytics remain. | Ship behind explicit entitlements and safety evaluation, with baseline rescue accessible to free users. |
| ROAD-03 | Phase 3/Engagement: Craving Crusher, Fox Runner, 60 Second Calm, Daily Challenges, achievements. | New implementation needed | Achievements and breathing exist; all specified playable experiences and personal daily challenges remain. | Games meet behavioral-purpose, accessibility, reward, performance, and anti-abuse criteria. |
| ROAD-04 | Phase 4/Social-Commerce: accountability, community, leaderboards, marketplace, seasonal collections. | Future/backend-dependent | Social/accountability UI is substantially present; marketplace and seasonal commerce are absent and require backend/store work. | Social safety and commerce entitlement criteria are met before marketplace launch. |
| ROAD-05 | Phase 5/Optimization: A/B test onboarding, paywall, pricing, rewards, notifications, game frequency, and retention loops. | Future/backend-dependent | No experimentation framework or analytics assignment found. | Experiments use stable assignment, predeclared metrics/guardrails, consent, kill switches, and no safety-flow withholding. |
| ROAD-06 | Preserve the eventual ecosystem connection: tracker, fox, transformation, AI, games, and accountability. | New implementation needed | Tracker, AI entry point, and accountability exist; fox evolution, transformation, and games are not connected. | A shared domain model and event contract connect each system without circular client-side state or duplicate rewards. |

## Safety and privacy acceptance criteria

These criteria are release gates, not optional polish.

1. **Behavioral-support boundary:** Every AI and health screen avoids diagnosis, treatment claims, guaranteed outcomes, and statements that a craving or medical risk is definitively gone.
2. **Alcohol withdrawal warning:** Onboarding and rescue must identify potentially dangerous alcohol-withdrawal contexts and direct the user to urgent professional care; the app must not recommend abrupt unsupervised cessation for a potentially dependent user.
3. **Escalation independent of AI:** Crisis, emergency, severe-withdrawal, self-harm, and acute medical guidance must be deterministic and available even when AI/network/payment services fail.
4. **Essential support not paywalled:** Basic craving delay, breathing/grounding, saved reasons, and escalation resources remain accessible without a subscription.
5. **Supportive relapse semantics:** Relapse does not delete historical achievements, shame the user, punish the fox, or claim all progress is lost. Restart actions require confirmation and preserve an auditable history.
6. **Selfies owner-only by default:** Database/storage authorization must deny every non-owner read unless the owner creates a specific share grant. Profile visibility must not implicitly expose selfies.
7. **Explicit selfie sharing consent:** Before any selfie or montage leaves private storage, show the selected assets, destination/audience, metadata implications, and a separate confirmation. Never auto-post.
8. **Media minimization:** Strip unnecessary EXIF/location metadata; encrypt transport and storage; use short-lived signed URLs; define retention/deletion for originals, thumbnails, and montage derivatives.
9. **User control:** Users can view, export, replace, and delete their selfies, coach memory, journal, account, and social content. Deletion includes derived media and documented backup expiry.
10. **Sensitive analytics:** Never send selfie pixels, journal text, coach messages, relapse notes, reasons, exact location, or access tokens to product analytics. Use pseudonymous event IDs and minimum necessary properties.
11. **Server authority:** XP, coins, streaks, achievements, leaderboards, entitlements, purchases, and reward claims are calculated or verified server-side with authorization, idempotency, rate limits, and audit records.
12. **Social safety:** Community and chat require block/report, abuse moderation, visibility enforcement, rate limits, age-policy review, and immediate suppression of blocked-user contact.
13. **Notification privacy:** Lock-screen copy defaults to discreet language, is opt-in where required, respects quiet hours/timezone, and never reveals addiction type or relapse status without explicit preference.
14. **AI data governance:** Document model/provider, retention, training-use policy, prompt-injection defenses, context allowlist, redaction, human escalation, safety tests, and user memory controls.
15. **Accessibility and reduced stimulation:** Rescue and games support reduced motion, muted audio/haptics, screen readers, color-independent status, interruption recovery, and a clear exit.
16. **Evidence-based health copy:** Each health milestone has a reviewed source, date, population caveat, and qualified wording; individual outcomes are not promised.

## Concise screenshot checklist

Capture both a phone viewport and one narrow/small-device viewport where layout risk is high. Use synthetic data only; no real selfies, messages, names, or tokens.

- [ ] Home: current quit streak, companion state, XP/level, next milestone, money, health, and one-tap rescue.
- [ ] Fox progression: Day 1 and at least one evolved milestone state.
- [ ] Fox inventory/marketplace: earned, locked, equipped, premium, and seasonal item states.
- [ ] Onboarding: multi-habit selection, triggers/high-risk time, prior attempts, reasons, strategy, and target date.
- [ ] Generated quit plan: goal, triggers, daily actions, rescue plan, and weekly review.
- [ ] Private selfie capture: permission rationale and private-by-default confirmation.
- [ ] Selfie journey: Day 1/7/30/90 timeline plus separate quit/selfie streaks.
- [ ] Montage preview: selected images, privacy/audience controls, explicit share confirmation.
- [ ] AI coach: trigger follow-up, tailored intervention, scope disclaimer, and escalation state.
- [ ] Craving Rescue: entry CTA, trigger selection, 60-second intervention, reason reminder, and reward result.
- [ ] Games hub plus one gameplay/result screenshot for Craving Crusher, Fox Runner, 60 Second Calm, and Daily Challenge.
- [ ] Profile: level progress, achievements, equipped fox state, supportive relapse sheet, and preserved-history result.
- [ ] Statistics: basic and premium analytics with qualified health language and empty state.
- [ ] Social: accountability partner, support group, challenge leaderboard, privacy controls, block/report state.
- [ ] Premium: free/premium comparison, localized plan offer, restore/manage purchase, and expiry/error state.
- [ ] Accessibility: reduced-motion game/rescue state, large-text layout, and screen-reader labels documented in test evidence.

## Audit conclusion

The frontend already provides a useful foundation: authentication integration, multi-habit onboarding, quit tracking, money and health progress, XP/levels, achievements, journaling, craving logging, breathing support, AI chat integration, social/accountability surfaces, privacy controls, and a premium checkout entry point. The defining product work in the PDFs is still concentrated in five gaps: a persistent evolving fox and economy, a private selfie journey, a generated/adaptive quit plan, a complete trigger-aware rescue sequence, and quit-connected micro-games. Backend verification is mandatory before any existing API-linked item should be considered production-complete.

## Post-implementation update

The implementation pass completed the principal frontend gaps identified above:

- Persistent BreakC progression now connects XP, coins, check-ins, selfies, games, companion level, equipped cosmetics, and daily challenge rewards.
- The evolving fox companion and wardrobe now cover supportive states, milestone previews, earned items, premium examples, seasonal examples, purchasing, and equipping.
- The private selfie journey now supports one canonical daily entry, replacement, deletion, device-local persistence, separate selfie and quit streaks, export, and explicit share confirmation.
- Onboarding now records triggers, high-risk time, previous attempts, reasons, and quit date; the editable quit-plan screen adds coping actions, daily actions, and weekly review.
- Craving Rescue now starts with trigger identification, continues through a 60-second breathing reset, recalls saved reasons, links to coach/game/journal options, and awards XP/coins with non-guaranteed language.
- The Games hub now embeds four locally hosted Three.js experiences: Craving Crusher, Clear Path, Cloud Cleanse, and Focus Orbit. Each supports touch/keyboard input, a timed session, scoring, replay, and local reward progression.
- A production Supabase migration defines owner-scoped plan, check-in, selfie, accessory, game, and progression tables; private selfie storage; indexes; grants; constraints; and RLS policies. Remote application remains a deployment gate until Supabase OAuth is accepted by the configured MCP/CLI session.

The status tables above intentionally retain the pre-implementation audit as a traceable baseline. The consolidated implementation report and screenshot set are the final verification record for this pass.
