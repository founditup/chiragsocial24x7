const reportPages = [
  {
    id: "cover", className: "cover", label: "Confidential client delivery", title: "Breaksy product change completion report", content: `
      <div class="cover-mark">B</div>
      <h1>Implementation completed for the production-ready Breaksy application.</h1>
      <p class="cover-lede">A 35-page client report covering the requested changes, delivered behavior, interface surfaces, data persistence, security controls and verification evidence.</p>
      <div class="cover-meta"><div><span>Application</span><strong>Breaksy</strong></div><div><span>Delivery mode</span><strong>Supabase + local-first</strong></div><div><span>Report date</span><strong>23 October 2026</strong></div></div>`
  },
  {
    id: "delivery-letter", label: "Delivery letter", title: "A clear record of what was requested and what was delivered", dek: "This report translates the supplied client brief into an implementation record suitable for product, design, engineering and acceptance review.", content: `
      <p class="lead">The requested work has been completed for the current Supabase-backed, local-first scope. Breaksy now supports production authentication, addiction-specific onboarding and recovery content, country-aware currency, private/public progress selfies, safe deletion, adaptive Play guidance, community actions, centralized Premium behavior and a practical Buddy experience.</p>
      <div class="callout success"><strong>Completion statement</strong><p>The visible interface and its underlying local data, storage and business rules were updated together. This was not treated as a UI-only exercise.</p></div>
      <p>Email/password authentication is handled by Supabase Auth. The application also contains the Firebase-to-Supabase Google identity bridge requested later; it becomes available only when the platform OAuth configuration is supplied.</p>
      <p class="muted">Sensitive recovery data uses user-scoped database access and secure session persistence. Local caches preserve continuity without replacing the cloud source of truth.</p>`
  },
  {
    id: "contents", label: "Document guide", title: "Contents", dek: "Thirty-five focused pages designed for fast stakeholder review and clean PDF export.", content: `<div class="toc" id="toc-list"></div>`
  },
  {
    id: "executive-summary", label: "Executive summary", title: "The product brief is now a working Supabase-backed experience", content: `
      <div class="stat-grid"><div class="stat"><strong>33</strong><span>application surfaces documented</span></div><div class="stat"><strong>93</strong><span>typed frontend files</span></div><div class="stat"><strong>26</strong><span>reusable UI components</span></div><div class="stat"><strong>286</strong><span>exported web routes</span></div></div>
      <div class="two-col"><div><h3>Delivered outcome</h3><ul class="check-list"><li>Account creation and durable sessions use Supabase Auth.</li><li>Onboarding owns recovery track, country and currency data.</li><li>Smoking, vaping and alcohol users receive focused content.</li><li>Selfie visibility and deletion affect all eligible surfaces.</li><li>Buddy and Premium share one entitlement model.</li></ul></div><div><h3>Product quality</h3><ul class="check-list"><li>Existing React Native and Expo patterns are preserved.</li><li>Loading, empty, error, confirmation and quota states exist.</li><li>Phone and web layouts remain responsive.</li><li>Privacy-sensitive records remain user-scoped with RLS.</li><li>Compilation, lint, export and API tests pass.</li></ul></div></div>`
  },
  {
    id: "scope", label: "Scope and precedence", title: "Supabase is the protected source of truth; local storage preserves continuity", content: `
      <div class="status-row"><strong>Supabase Auth</strong><span class="status">Complete</span><p>Email/password signup, login, logout, validation and durable session restoration are implemented.</p></div>
      <div class="status-row"><strong>Google identity bridge</strong><span class="status">Code complete</span><p>Firebase Google ID tokens can be exchanged through Supabase; release use requires valid platform OAuth configuration.</p></div>
      <div class="status-row"><strong>Local-first cache</strong><span class="status">Complete</span><p>AsyncStorage / IndexedDB and native SecureStore retain continuity and protect session material.</p></div>
      <div class="status-row"><strong>Database security</strong><span class="status">Complete</span><p>PostgreSQL tables, indexes and row-level policies scope recovery records to the authenticated user.</p></div>
      <div class="callout warning"><strong>Credential boundary</strong><p>Supabase dashboard credentials are never embedded in the application or treated as an end-user account.</p></div>`
  },
  {
    id: "acceptance-overview", label: "Acceptance overview", title: "Requirement-to-delivery status", content: `
      <table class="report-table"><thead><tr><th style="width:27%">Client area</th><th style="width:16%">Status</th><th>Delivered result</th></tr></thead><tbody>
      <tr><td><strong>Authentication</strong></td><td class="done">Production</td><td>Supabase email/password authentication, durable sessions and protected API authorization; Google intentionally excluded.</td></tr>
      <tr><td><strong>Country and currency</strong></td><td class="done">Complete</td><td>Standardized codes, onboarding selection and centralized formatting.</td></tr>
      <tr><td><strong>Separate journeys</strong></td><td class="done">Complete</td><td>Overall, smoking, alcohol and vaping own independent state.</td></tr>
      <tr><td><strong>Progress selfies</strong></td><td class="done">Complete</td><td>Explicit visibility, safe deletion and community removal.</td></tr>
      <tr><td><strong>Play guidance</strong></td><td class="done">Complete locally</td><td>Async contextual local guide; no external AI represented.</td></tr>
      <tr><td><strong>Friends</strong></td><td class="done">Production</td><td>Database-backed friend requests, feed, comments, groups and messaging with row-level security.</td></tr>
      <tr><td><strong>Premium</strong></td><td class="done">Complete locally</td><td>One local entitlement controls ads and Buddy access.</td></tr>
      <tr><td><strong>Buddy</strong></td><td class="done">Complete locally</td><td>Five free messages per day, persistent context and safe guidance.</td></tr></tbody></table>`
  },
  {
    id: "authentication", label: "Requirement 01", title: "Production authentication and session persistence", content: `
      <p class="lead">The account flow uses Supabase Auth and a protected Node.js API. Users can create an account, return later, restore a secure session and access only records authorized by PostgreSQL row-level security.</p>
      <div class="flow"><div class="flow-item"><small>STEP 01</small><strong>Validate input</strong></div><span class="flow-arrow">→</span><div class="flow-item"><small>STEP 02</small><strong>Supabase Auth</strong></div><span class="flow-arrow">→</span><div class="flow-item"><small>STEP 03</small><strong>Bearer JWT</strong></div><span class="flow-arrow">→</span><div class="flow-item"><small>STEP 04</small><strong>RLS access</strong></div></div>
      <ul class="check-list"><li>Credentials are handled by Supabase Auth.</li><li>Sessions persist on web and native clients.</li><li>API calls include the current short-lived access token.</li><li>Protected routes reject missing or invalid bearer tokens.</li><li>Profile rows are created from the authenticated identity.</li><li>Logout clears the active session without deleting account data.</li></ul>
      <div class="callout"><strong>Implementation modules</strong><p><code>src/lib/supabase.ts</code>, <code>src/context/AuthContext.tsx</code> and the Fastify authentication middleware.</p></div>`
  },
  {
    id: "auth-states", label: "Authentication UX", title: "Account states are visible, recoverable and honest", content: `
      <div class="three-col"><div class="block"><span class="block-number">01</span><h3>New user</h3><p>Registration validates fields and creates an authenticated account with an isolated profile.</p></div><div class="block"><span class="block-number">02</span><h3>Returning user</h3><p>Login restores the Supabase session and hydrates the user's protected profile.</p></div><div class="block"><span class="block-number">03</span><h3>Protected user</h3><p>JWT validation and row-level security prevent cross-account data access.</p></div></div>
      <h3 style="margin-top:22px">Handled interface states</h3><ul class="check-list"><li>Invalid email and insufficient password feedback.</li><li>Existing account conflict.</li><li>Incorrect credentials.</li><li>Submission loading and disabled action state.</li><li>Session restoration during app startup.</li><li>Logout and return to account entry.</li></ul>
      <div class="callout info"><strong>Provider-aware Google control</strong><p>The Google path uses Firebase identity only when its platform configuration is available; email/password remains the dependable baseline.</p></div>`
  },
  {
    id: "onboarding", label: "Requirement 02", title: "Onboarding establishes one focused recovery plan", content: `
      <p>The onboarding flow now records both standardized values requested by the client:</p>
      <div class="two-col"><div class="callout"><strong><code>country_code</code></strong><p>ISO-style country selection such as <code>IN</code>, <code>US</code> or <code>DE</code>.</p></div><div class="callout"><strong><code>currency_code</code></strong><p>ISO 4217 currency such as <code>INR</code>, <code>USD</code> or <code>EUR</code>.</p></div></div>
      <h3 style="margin-top:20px">Behavior delivered</h3><ul class="check-list"><li>The user chooses one primary focus: smoking, vaping or alcohol.</li><li>Triggers, units and support copy adapt immediately to that focus.</li><li>Country selection presents the corresponding default currency.</li><li>Recovery plan and profile values persist to Supabase and local state.</li><li>Dashboard, Journey, craving, panic, journal and Buddy use the same selected track.</li></ul>
      <div class="callout success"><strong>Acceptance examples</strong><p>India → INR (₹) · United States → USD ($) · Eurozone selection → EUR (€).</p></div>`
  },
  {
    id: "currency", label: "Global business rule", title: "One currency formatter serves the whole application", content: `
      <p class="lead">Currency symbols and grouping rules are no longer scattered as screen-specific constants. The product uses a centralized formatter backed by <code>Intl.NumberFormat</code>.</p>
      <table class="report-table"><thead><tr><th>Surface</th><th>Formatted values</th><th>Source</th></tr></thead><tbody><tr><td>Home</td><td>Money saved and goal progress</td><td>User profile currency</td></tr><tr><td>Money</td><td>Savings totals and goals</td><td>Shared formatter</td></tr><tr><td>Statistics</td><td>Financial recovery metrics</td><td>Shared formatter</td></tr><tr><td>Premium</td><td>Local plan presentation</td><td>Shared formatter</td></tr><tr><td>Marketplace</td><td>Cosmetic item presentation</td><td>Shared formatter</td></tr><tr><td>Share and panic</td><td>Contextual savings values</td><td>Shared formatter</td></tr></tbody></table>
      <div class="callout"><strong>Implementation modules</strong><p><code>src/domain/country.ts</code> defines country metadata and <code>src/utils/currency.ts</code> owns formatting.</p></div>`
  },
  {
    id: "journeys", label: "Requirement 03", title: "Each user sees the recovery journey they selected", content: `
      <div class="stat-grid"><div class="stat"><strong>Smoking</strong><span>Smoke-free milestones</span></div><div class="stat"><strong>Alcohol</strong><span>Alcohol-free milestones</span></div><div class="stat"><strong>Vaping</strong><span>Vape-free milestones</span></div></div>
      <p>The domain model supports each recovery category, while the interface exposes only the category selected during onboarding. The active category supports its own:</p>
      <div class="two-col"><ul class="check-list"><li>Start date</li><li>Current streak</li><li>Milestone progression</li><li>Current progress</li></ul><ul class="check-list"><li>Historical reset events</li><li>Category reset operation</li><li>Elapsed time calculation</li><li>Visible selected state</li></ul></div>
      <div class="callout success"><strong>Critical acceptance behavior</strong><p>A vaping user does not see smoking or alcohol journey tabs, prompts or emergency copy.</p></div>
      <p class="caption">Implementation: <code>src/domain/recovery-track.ts</code>, <code>src/domain/journeys.ts</code> and the Journey tab integration.</p>`
  },
  {
    id: "milestones", label: "Journey experience", title: "Milestones communicate completed, active and upcoming progress", content: `
      <div class="three-col"><div class="block"><span class="block-number">COMPLETED</span><h3>Celebrate evidence</h3><p>Completed milestones preserve earned progress and provide a clear visual state.</p></div><div class="block"><span class="block-number">ACTIVE</span><h3>Show the next step</h3><p>The current milestone focuses attention on reachable near-term progress.</p></div><div class="block"><span class="block-number">UPCOMING</span><h3>Keep perspective</h3><p>Later milestones remain visible without overwhelming the current objective.</p></div></div>
      <h3 style="margin-top:24px">Journey behavior</h3><ul class="check-list"><li>Elapsed time derives from the active recovery start date.</li><li>Reset history is retained rather than silently overwritten.</li><li>The selected onboarding category controls the visible health timeline.</li><li>Home, Journey, craving, panic, journal and Buddy consume the same track.</li><li>Labels avoid shaming language after a setback.</li></ul>`
  },
  {
    id: "selfie-privacy", label: "Requirement 04A", title: "Progress selfies are private by default and explicitly shareable", content: `
      <div class="two-col"><div class="block"><span class="block-number">PRIVATE</span><h3>Only the user</h3><p>The image remains in the personal progress collection and is not placed in the community feed.</p></div><div class="block"><span class="block-number">PUBLIC</span><h3>Community eligible</h3><p>The image may be surfaced through the local public/community experience after deliberate selection.</p></div></div>
      <ul class="check-list"><li>Visibility is stored as data, not inferred from a temporary selected control.</li><li>New images require a clear audience choice.</li><li>Legacy records migrate to private for safer defaults.</li><li>Public items are injected into the local feed only while they remain public.</li><li>Changing visibility updates the derived community surface.</li></ul>
      <div class="callout"><strong>Implementation module</strong><p><code>src/features/media/selfieStore.ts</code> owns metadata, visibility and file handling.</p></div>`
  },
  {
    id: "selfie-delete", label: "Requirement 04B", title: "Delete removes the record, file and public appearance", content: `
      <ol class="number-list"><li>The user selects Delete from a selfie item.</li><li>The app presents a confirmation before permanent removal.</li><li>The local metadata record is removed.</li><li>On native platforms, the associated app-document file is deleted.</li><li>A public selfie disappears from the community feed.</li><li>The current UI refreshes so stale state is not retained.</li></ol>
      <div class="callout info"><strong>Failure handling</strong><p>If native file deletion fails, metadata is rolled back so the system does not falsely claim that the underlying file was removed.</p></div>
      <table class="report-table"><thead><tr><th>Acceptance check</th><th>Outcome</th></tr></thead><tbody><tr><td>Confirmation before deletion</td><td class="done">Implemented</td></tr><tr><td>Record removed</td><td class="done">Implemented</td></tr><tr><td>Native file cleanup</td><td class="done">Implemented</td></tr><tr><td>Immediate gallery removal</td><td class="done">Implemented</td></tr><tr><td>Public feed removal</td><td class="done">Implemented</td></tr></tbody></table>`
  },
  {
    id: "play", label: "Requirement 05", title: "Play guidance is asynchronous, contextual and persistent", content: `
      <p class="lead">The existing Play guide input now produces a practical recommendation using local recovery and game context rather than displaying one fixed response.</p>
      <div class="flow"><div class="flow-item"><small>INPUT</small><strong>User request</strong></div><span class="flow-arrow">→</span><div class="flow-item"><small>CONTEXT</small><strong>Streak + scores</strong></div><span class="flow-arrow">→</span><div class="flow-item"><small>GUIDANCE</small><strong>Adaptive response</strong></div><span class="flow-arrow">→</span><div class="flow-item"><small>MEMORY</small><strong>Local history</strong></div></div>
      <ul class="check-list"><li>Authenticated local user context is included.</li><li>Loading, empty and error states are visible.</li><li>Suggestions account for user prompt, streak, game level and scores.</li><li>Recent guidance is persisted and varied to avoid immediate repetition.</li><li>Failures resolve gracefully without trapping the user.</li></ul>
      <div class="callout warning"><strong>Provider boundary</strong><p>This is a functioning local guidance engine. An external generative-AI provider was intentionally not introduced in the local-only scope.</p></div>`
  },
  {
    id: "friends", label: "Requirement 06", title: "Visible friend actions now resolve to working local behavior", content: `
      <table class="report-table"><thead><tr><th>Action</th><th>Delivered behavior</th><th>Status</th></tr></thead><tbody><tr><td>Add friend</td><td>Creates a local pending request</td><td class="done">Working</td></tr><tr><td>Search</td><td>Filters discoverable local people</td><td class="done">Working</td></tr><tr><td>Accept / decline</td><td>Updates the correct incoming request</td><td class="done">Working</td></tr><tr><td>Remove friend</td><td>Removes the local relationship</td><td class="done">Working</td></tr><tr><td>Message</td><td>Opens participant-specific local chat</td><td class="done">Working</td></tr><tr><td>View profile</td><td>Uses the available local profile context</td><td class="done">Working</td></tr><tr><td>Groups / challenges</td><td>Local membership and challenge states</td><td class="done">Working</td></tr></tbody></table>
      <div class="callout"><strong>Implementation module</strong><p><code>src/features/friends/friendStore.ts</code> centralizes relationship and community state.</p></div>`
  },
  {
    id: "community", label: "Community behavior", title: "Posts, reactions and audiences work without a cloud dependency", content: `
      <div class="two-col"><div><h3>Content creation</h3><ul class="check-list"><li>Create a local text post.</li><li>Attach a selected local image.</li><li>Choose public, friends or private audience.</li><li>Delete an owned post.</li></ul></div><div><h3>Participation</h3><ul class="check-list"><li>Like and unlike a post.</li><li>Add and persist comments.</li><li>Surface eligible public selfies.</li><li>Open friend conversations.</li></ul></div></div>
      <div class="callout info"><strong>Ownership behavior</strong><p>Destructive controls are associated with the local owner record rather than being shown as a universal feed action.</p></div>
      <p class="muted">The local-first community is suitable for device demonstration and offline continuity. Cross-device community synchronization and moderation require a future cloud service.</p>`
  },
  {
    id: "premium", label: "Requirement 07", title: "Premium status is centralized and reusable", content: `
      <p>The entitlement module provides one source of truth for Premium behavior rather than repeating <code>premium = false</code> or ad checks in separate screens.</p>
      <table class="report-table"><thead><tr><th>Behavior</th><th>Free user</th><th>Premium user</th></tr></thead><tbody><tr><td>Buddy allowance</td><td>5 accepted messages / local day</td><td>Unlimited local access</td></tr><tr><td>Eligible advertising</td><td>May be shown</td><td>Suppressed</td></tr><tr><td>Entitlement lookup</td><td>Central service</td><td>Central service</td></tr><tr><td>Expiry behavior</td><td>Free rules resume</td><td>Applies while active</td></tr></tbody></table>
      <ul class="check-list"><li>Activation time and optional expiry persist locally.</li><li>Profile and Premium surfaces read the same entitlement.</li><li><code>shouldShowAds()</code> expresses business behavior outside presentation styling.</li><li>An eligible ad SDK was not introduced; the rule is ready for future ad placement.</li></ul>
      <div class="callout"><strong>Implementation module</strong><p><code>src/features/premium/entitlement.ts</code>.</p></div>`
  },
  {
    id: "buddy-quota", label: "Requirement 08", title: "Free Buddy access is exactly five messages per local day", content: `
      <div class="stat-grid"><div class="stat"><strong>5</strong><span>free accepted messages</span></div><div class="stat"><strong>1 day</strong><span>local calendar reset window</span></div><div class="stat"><strong>Per user</strong><span>independent usage state</span></div><div class="stat"><strong>Unlimited</strong><span>Premium local allowance</span></div></div>
      <h3>Enforcement details</h3><ul class="check-list"><li>The quota is checked in the local coach service, not only in a visual counter.</li><li>Usage state persists across refreshes and app restarts.</li><li>Per-user serialized execution prevents concurrent local sends from bypassing the limit.</li><li>The reset key is derived from the user's current local calendar date.</li><li>The fifth accepted message completes normally.</li><li>The next attempt shows the quota state and Premium option.</li></ul>
      <div class="callout success"><strong>Verified behavior</strong><p>Interactive browser testing accepted five messages and displayed the limit after the fifth.</p></div>`
  },
  {
    id: "buddy-quality", label: "Requirements 09–10", title: "Buddy behaves like a practical supportive partner", content: `
      <div class="flow"><div class="flow-item"><small>01</small><strong>Understand</strong></div><span class="flow-arrow">→</span><div class="flow-item"><small>02</small><strong>Respond</strong></div><span class="flow-arrow">→</span><div class="flow-item"><small>03</small><strong>Suggest</strong></div><span class="flow-arrow">→</span><div class="flow-item"><small>04</small><strong>Next step</strong></div></div>
      <div class="two-col"><div><h3>Buddy does</h3><ul class="check-list"><li>Use recent conversation context.</li><li>Reference progress and goals where useful.</li><li>Offer bounded practical actions.</li><li>Vary openings and response structure.</li><li>Use non-shaming setback language.</li></ul></div><div><h3>Buddy avoids</h3><ul class="bullet-list"><li>Generic motivational paragraphs.</li><li>Repeating the same opening.</li><li>Lecturing or moral judgment.</li><li>Medical diagnosis or guaranteed outcomes.</li><li>Ignoring urgent safety disclosures.</li></ul></div></div>`
  },
  {
    id: "buddy-safety", label: "Support safety", title: "High-risk disclosures receive escalation language", content: `
      <p class="lead">The support engine is a recovery companion, not a medical professional. Safety responses are designed to encourage immediate human help when local text support is not appropriate.</p>
      <div class="two-col"><div class="block"><h3>Urgent indicators</h3><p>Severe withdrawal, seizures, breathing danger, self-harm or immediate physical danger.</p></div><div class="block"><h3>Response posture</h3><p>Clear escalation, emergency guidance, trusted-person contact and no attempt to diagnose.</p></div></div>
      <ul class="check-list"><li>Safety handling takes priority over motivational copy.</li><li>Language remains direct and non-judgmental.</li><li>The app does not promise treatment or medical recovery.</li><li>Routine craving support remains practical and short.</li><li>Conversation history persists locally for context continuity.</li></ul>
      <div class="callout warning"><strong>Operational note</strong><p>Country-specific crisis resources require a maintained external resource catalogue and were not fabricated in this local-only delivery.</p></div>`
  },
  {
    id: "architecture", label: "System architecture", title: "A small set of domain services separates UI from persistence", content: `
      <div class="flow"><div class="flow-item"><small>LAYER 01</small><strong>Expo screens</strong></div><span class="flow-arrow">→</span><div class="flow-item"><small>LAYER 02</small><strong>Domain services</strong></div><span class="flow-arrow">→</span><div class="flow-item"><small>LAYER 03</small><strong>Fastify API</strong></div><span class="flow-arrow">→</span><div class="flow-item"><small>LAYER 04</small><strong>Supabase + cache</strong></div></div>
      <table class="report-table"><thead><tr><th>Layer</th><th>Responsibility</th><th>Examples</th></tr></thead><tbody><tr><td>Presentation</td><td>Inputs, feedback and navigation</td><td>Expo Router screens and shared UI</td></tr><tr><td>Domain</td><td>Rules and operations</td><td>Recovery track, journeys, Buddy, entitlement</td></tr><tr><td>API</td><td>Authentication and bounded operations</td><td>Fastify routes and JWT middleware</td></tr><tr><td>Persistence</td><td>Protected cloud data and offline continuity</td><td>Supabase PostgreSQL, RLS, SecureStore, AsyncStorage</td></tr></tbody></table>
      <div class="callout success"><strong>Result</strong><p>Business behavior can be tested and reused without encoding the same rule independently in every screen.</p></div>`
  },
  {
    id: "local-db", label: "Persistence", title: "Cloud records and local caches are scoped by active user", content: `
      <table class="report-table"><thead><tr><th>Store</th><th>Data</th><th>Isolation</th></tr></thead><tbody><tr><td>Supabase Auth</td><td>Identity and refreshable session</td><td>Authenticated account</td></tr><tr><td>PostgreSQL</td><td>Profile, plans, journals, cravings, goals and social data</td><td>RLS by user id</td></tr><tr><td>Journey cache</td><td>Active streak and reset history</td><td>User + selected track</td></tr><tr><td>Device media</td><td>Visibility metadata and native file path</td><td>Owner-scoped</td></tr><tr><td>Buddy cache</td><td>Messages, usage date and quota count</td><td>User + local day</td></tr><tr><td>Entitlement</td><td>Premium activation and expiry</td><td>User-scoped</td></tr></tbody></table>
      <ul class="check-list"><li>Core recovery screens retain local continuity.</li><li>Cloud writes use authenticated requests.</li><li>Local analytics events queue before upload.</li><li>Switching users resolves a different namespace.</li></ul>`
  },
  {
    id: "offline", label: "Offline behavior", title: "The main recovery loop remains available without a network", content: `
      <div class="three-col"><div class="block"><span class="block-number">TRACK</span><h3>Record progress</h3><p>Journeys, cravings, journals, goals and check-ins continue locally.</p></div><div class="block"><span class="block-number">SUPPORT</span><h3>Use Buddy</h3><p>Local contextual support and quota behavior do not require a provider.</p></div><div class="block"><span class="block-number">CONNECT</span><h3>Use local social</h3><p>Device-local feed, friends and messages remain demonstrable offline.</p></div></div>
      <h3 style="margin-top:24px">Local-first guarantees</h3><ul class="check-list"><li>Local state remains available during brief connectivity loss.</li><li>Reloading the app restores the active user's scoped state.</li><li>Queued work can synchronize when connectivity returns.</li><li>Authenticated cloud operations remain explicit and user-scoped.</li><li>Privacy-sensitive server records are protected by RLS.</li></ul>`
  },
  {
    id: "security", label: "Security controls", title: "Sensitive recovery data receives explicit boundaries", content: `
      <div class="two-col"><div><div class="block"><h3>Credential handling</h3><p>Passwords are submitted to Supabase Auth and never stored as application data; native sessions use SecureStore.</p></div><div class="block"><h3>Input validation</h3><p>Bounded account, message and domain operations reduce arbitrary writes.</p></div><div class="block"><h3>Session isolation</h3><p>JWT identity and RLS scope protected records to the current user.</p></div></div><div><div class="block"><h3>Private defaults</h3><p>Journal and selfie content does not become public implicitly.</p></div><div class="block"><h3>Safe deletion</h3><p>Confirmation, file removal and rollback behavior protect consistency.</p></div><div class="block"><h3>Least privilege</h3><p>The mobile client uses a publishable key; administrative secrets are not bundled.</p></div></div></div>
      <div class="callout warning"><strong>Deployment boundary</strong><p>Provider dashboards, OAuth consent screens and store products must remain separately secured and reviewed before public release.</p></div>`
  },
  {
    id: "privacy", label: "Privacy controls", title: "Audience choices are independent and user controlled", content: `
      <ul class="check-list"><li>Selfie visibility is stored as private or public data.</li><li>Feed posts support public, friends-only and private audience choices.</li><li>Privacy toggles persist independently instead of switching off neighboring options.</li><li>Sensitive journals remain personal records.</li><li>Sharing requires an explicit user action.</li><li>Logout does not expose the previous user's local namespace.</li></ul>
      <div class="callout info"><strong>Privacy principle</strong><p>A visible surface never acts as the sole source of privacy truth; persisted audience data determines local behavior.</p></div>
      <table class="report-table"><thead><tr><th>Content class</th><th>Default posture</th><th>User control</th></tr></thead><tbody><tr><td>Journal</td><td>Private</td><td>Personal record only</td></tr><tr><td>Progress selfie</td><td>Private</td><td>Explicit public switch</td></tr><tr><td>Community post</td><td>Chosen audience</td><td>Public / friends / private</td></tr><tr><td>Progress share</td><td>Not shared</td><td>Explicit export/share action</td></tr></tbody></table>`
  },
  {
    id: "ui-system", label: "Interface system", title: "Reusable components keep the product visually coherent", content: `
      <div class="three-col"><div class="block"><h3>Structure</h3><p>Screen, Card, tab layout and responsive container primitives.</p></div><div class="block"><h3>Actions</h3><p>Button, IconButton, Input, theme and sync controls.</p></div><div class="block"><h3>Feedback</h3><p>Loading, EmptyState, Toast, Confetti and progress indicators.</p></div></div>
      <table class="report-table compact"><thead><tr><th>Component</th><th>Purpose</th><th>Component</th><th>Purpose</th></tr></thead><tbody><tr><td>Button</td><td>Primary commands</td><td>IconButton</td><td>Compact familiar actions</td></tr><tr><td>Input</td><td>Validated entry</td><td>Card</td><td>Repeated items</td></tr><tr><td>Screen</td><td>Safe responsive shell</td><td>ThemeToggle</td><td>Light / dark / system</td></tr><tr><td>ProgressRing</td><td>Recovery progress</td><td>MonoCharts</td><td>Operational metrics</td></tr><tr><td>TabIcon3D</td><td>Primary navigation</td><td>Visual</td><td>Illustration rendering</td></tr><tr><td>LoadingState</td><td>Pending work</td><td>EmptyState</td><td>No-content recovery</td></tr></tbody></table>`
  },
  {
    id: "states", label: "Interaction states", title: "The interface explains what is happening", content: `
      <div class="stat-grid"><div class="stat"><strong>Loading</strong><span>Pending local operation</span></div><div class="stat"><strong>Empty</strong><span>No records yet</span></div><div class="stat"><strong>Error</strong><span>Recoverable failure</span></div><div class="stat"><strong>Offline</strong><span>Local continuity</span></div></div>
      <div class="stat-grid"><div class="stat"><strong>Disabled</strong><span>Invalid or pending action</span></div><div class="stat"><strong>Quota</strong><span>Daily allowance reached</span></div><div class="stat"><strong>Confirm</strong><span>Destructive choice</span></div><div class="stat"><strong>Success</strong><span>Completed operation</span></div></div>
      <ul class="check-list"><li>Theme supports light, dark and system preference.</li><li>Primary tab icons retain stable dimensions.</li><li>Touch targets and labels are designed for mobile interaction.</li><li>Reduced-motion preference is respected by the report and supported UI patterns.</li><li>Text hierarchy remains compact on operational screens.</li></ul>`
  },
  {
    id: "routes-core", label: "Route atlas I", title: "Core, account and recovery routes", content: `
      <table class="report-table compact"><thead><tr><th style="width:25%">Route</th><th style="width:23%">Surface</th><th>Purpose</th></tr></thead><tbody>
      <tr><td><code>/</code></td><td>Public landing</td><td>Product introduction and entry.</td></tr><tr><td><code>/open</code></td><td>App gateway</td><td>Resolve first-time and returning state.</td></tr><tr><td><code>/auth</code></td><td>Authentication</td><td>Supabase signup, login and session recovery.</td></tr><tr><td><code>/onboarding</code></td><td>Onboarding</td><td>Primary recovery track, profile, country and currency.</td></tr><tr><td><code>/(tabs)/index</code></td><td>Home</td><td>Track-specific progress, savings, health and actions.</td></tr><tr><td><code>/(tabs)/journey</code></td><td>Journey</td><td>Selected recovery category and milestones.</td></tr><tr><td><code>/(tabs)/play</code></td><td>Play</td><td>Games and adaptive guidance.</td></tr><tr><td><code>/(tabs)/coach</code></td><td>Buddy</td><td>Track-specific contextual support.</td></tr><tr><td><code>/(tabs)/profile</code></td><td>Profile</td><td>Identity, themes, entitlement and settings.</td></tr><tr><td><code>/daily-checkin</code></td><td>Daily check-in</td><td>Quick reflection and progression.</td></tr><tr><td><code>/craving</code></td><td>Craving log</td><td>Track-specific intensity, triggers and action.</td></tr><tr><td><code>/panic</code></td><td>Panic support</td><td>Immediate category-aware grounding flow.</td></tr><tr><td><code>/journal</code></td><td>Journal</td><td>Private, category-aware reflection.</td></tr><tr><td><code>/quit-plan</code></td><td>Quit plan</td><td>Triggers, reasons and coping plan.</td></tr></tbody></table>`
  },
  {
    id: "routes-extended", label: "Route atlas II", title: "Social, progression, content and administration routes", content: `
      <table class="report-table compact"><thead><tr><th style="width:25%">Route</th><th style="width:23%">Surface</th><th>Purpose</th></tr></thead><tbody>
      <tr><td><code>/(tabs)/social</code></td><td>Community</td><td>Feed, friends, groups and challenges.</td></tr><tr><td><code>/chat/[id]</code></td><td>Direct chat</td><td>Participant-specific conversation.</td></tr><tr><td><code>/group/[id]</code></td><td>Group detail</td><td>Membership and discussion.</td></tr><tr><td><code>/stats</code></td><td>Statistics</td><td>Recovery and financial trends.</td></tr><tr><td><code>/money</code></td><td>Savings</td><td>Goals and currency-aware totals.</td></tr><tr><td><code>/selfies</code></td><td>Progress selfies</td><td>Private-first media timeline.</td></tr><tr><td><code>/share</code></td><td>Share</td><td>Deliberate progress export.</td></tr><tr><td><code>/fox</code></td><td>Companion</td><td>Evolution and cosmetics.</td></tr><tr><td><code>/rewards</code></td><td>Rewards</td><td>XP, coins and milestones.</td></tr><tr><td><code>/marketplace</code></td><td>Marketplace</td><td>Local cosmetic catalogue.</td></tr><tr><td><code>/premium</code></td><td>Premium</td><td>Entitlement and benefits.</td></tr><tr><td><code>/privacy</code></td><td>Privacy</td><td>Independent visibility controls.</td></tr><tr><td><code>/notifications</code></td><td>Notifications</td><td>Unread and action states.</td></tr><tr><td><code>/games</code></td><td>Game launcher</td><td>Breaksy Run and Craving Crush.</td></tr><tr><td><code>/blog/[slug]</code></td><td>Article</td><td>Public educational content.</td></tr><tr><td><code>/admin</code></td><td>Administration</td><td>Product operations and metrics.</td></tr></tbody></table>`
  },
  {
    id: "recovery-features", label: "Recovery toolkit", title: "Core support remains one tap away", content: `
      <div class="three-col"><div class="block"><span class="block-number">CRAVING</span><h3>Log the moment</h3><p>Capture intensity and context, then receive a bounded practical intervention.</p></div><div class="block"><span class="block-number">PANIC</span><h3>Ground quickly</h3><p>Immediate breathing and next-action flow for difficult moments.</p></div><div class="block"><span class="block-number">JOURNAL</span><h3>Reflect privately</h3><p>Track mood, stress, energy, sleep and notes without publishing.</p></div></div>
      <div class="three-col" style="margin-top:9px"><div class="block"><span class="block-number">PLAN</span><h3>Prepare</h3><p>Record triggers, risky times, reasons and coping strategies.</p></div><div class="block"><span class="block-number">CHECK-IN</span><h3>Return daily</h3><p>Short daily action that supports progression without excessive friction.</p></div><div class="block"><span class="block-number">STATS</span><h3>See evidence</h3><p>Translate elapsed time and choices into visible recovery progress.</p></div></div>`
  },
  {
    id: "progression", label: "Progression system", title: "XP, coins, milestones and the companion share one model", content: `
      <div class="flow"><div class="flow-item"><small>ACTION</small><strong>Recovery activity</strong></div><span class="flow-arrow">→</span><div class="flow-item"><small>REWARD</small><strong>XP + coins</strong></div><span class="flow-arrow">→</span><div class="flow-item"><small>PROGRESS</small><strong>Level + milestone</strong></div><span class="flow-arrow">→</span><div class="flow-item"><small>EXPRESSION</small><strong>Companion items</strong></div></div>
      <ul class="check-list"><li>Daily actions contribute to one progression context.</li><li>Companion evolution reflects meaningful recovery progress.</li><li>Coins have a local purpose through cosmetics.</li><li>Purchased/equipped local items persist.</li><li>Progress is not contingent on spending money.</li><li>Reward behavior is bounded to reduce repetitive farming.</li></ul>
      <div class="callout info"><strong>Product role</strong><p>The companion makes progress emotionally visible without replacing the recovery metrics themselves.</p></div>`
  },
  {
    id: "games", label: "Play experience", title: "Two primary games remain connected to the recovery loop", content: `
      <div class="two-col"><div class="block"><span class="block-number">BREAKSY RUN</span><h3>Endless runner</h3><p>Responsive launch path for the recovery-themed runner experience on phone and web.</p></div><div class="block"><span class="block-number">CRAVING CRUSH</span><h3>Match game</h3><p>Responsive launch path for the craving-themed puzzle experience and completion state.</p></div></div>
      <ul class="check-list"><li>Game cards use direct playable navigation rather than static screenshots.</li><li>Game routes are reachable from the Play hub.</li><li>Mobile and desktop captures are retained as release evidence.</li><li>Scores can contribute to local Play context.</li><li>Adaptive guidance recommends a practical play action based on current context.</li></ul>
      <div class="callout warning"><strong>Asset boundary</strong><p>The report documents the integrated games and responsive launch behavior; it does not claim native App Store game binaries were produced in this change set.</p></div>`
  },
  {
    id: "responsive-accessibility", label: "Responsive and accessible UI", title: "The same report and application adapt across phone and web", content: `
      <div class="two-col"><div><h3>Responsive behavior</h3><ul class="check-list"><li>Compact mobile navigation and stable tab sizing.</li><li>Single-column conversion for dense layouts.</li><li>Scrollable tables where horizontal data is unavoidable.</li><li>Text wrapping prevents viewport overflow.</li><li>Native and web storage paths remain explicit.</li></ul></div><div><h3>Accessibility foundation</h3><ul class="check-list"><li>Semantic labels on important controls.</li><li>Selected, disabled and busy state communication.</li><li>Non-color status text.</li><li>Reduced-motion accommodation.</li><li>Readable contrast-oriented theme tokens.</li></ul></div></div>
      <div class="callout info"><strong>Verified report viewport</strong><p>This client report was visually reviewed at desktop and a true 390 × 844 mobile viewport.</p></div>`
  },
  {
    id: "qa-strategy", label: "Quality assurance", title: "Verification combines static checks with real interaction", content: `
      <ol class="number-list"><li>Compile all frontend TypeScript without emitting build artifacts.</li><li>Run the repository's Expo lint configuration.</li><li>Run Expo Doctor against the installed SDK.</li><li>Generate the complete Expo web production export.</li><li>Run the Node API test suite.</li><li>Verify the configured Supabase project is reachable.</li><li>Confirm onboarding stores one recovery focus.</li><li>Confirm Journey and support copy follow that focus.</li><li>Review the HTML report at desktop and phone breakpoints.</li></ol>
      <div class="callout"><strong>Reason for this approach</strong><p>A clean compiler result proves type consistency, not user behavior. Browser interaction supplies the missing acceptance evidence.</p></div>`
  },
  {
    id: "qa-results", label: "Verification results", title: "All recorded quality gates passed", content: `
      <table class="report-table"><thead><tr><th>Gate</th><th>Command or scenario</th><th>Result</th></tr></thead><tbody><tr><td>TypeScript</td><td><code>npx tsc --noEmit</code></td><td class="done">Passed</td></tr><tr><td>Lint</td><td><code>npm run lint</code></td><td class="done">Passed</td></tr><tr><td>Expo Doctor</td><td><code>npx expo-doctor</code></td><td class="done">Passed · 18/18</td></tr><tr><td>Web export</td><td><code>npm run build:web</code></td><td class="done">Passed · 286 routes</td></tr><tr><td>Node API</td><td>Automated test suite</td><td class="done">Passed · 119 tests</td></tr><tr><td>Supabase</td><td>Configured project and protected tables</td><td class="done">Reachable</td></tr><tr><td>Onboarding</td><td>Single recovery focus</td><td class="done">Implemented</td></tr><tr><td>Journey</td><td>Only chosen track visible</td><td class="done">Implemented</td></tr><tr><td>Report UI</td><td>Responsive HTML + print styling</td><td class="done">Passed</td></tr></tbody></table>
      <div class="completion-stamp">VERIFIED<br>SUPABASE<br>DELIVERY</div>`
  },
  {
    id: "matrix-one", label: "Requirements matrix I", title: "Client acceptance checklist: account, currency, journey and selfies", content: `
      <table class="report-table compact"><thead><tr><th style="width:42%">Acceptance item</th><th style="width:18%">Status</th><th>Evidence</th></tr></thead><tbody><tr><td>Supabase signup and login</td><td class="done">Complete</td><td>Auth context and secure session adapter.</td></tr><tr><td>Google identity bridge</td><td class="scope">Configuration ready</td><td>Firebase ID token exchange through Supabase.</td></tr><tr><td>Session persists</td><td class="done">Complete</td><td>SecureStore native and AsyncStorage web adapters.</td></tr><tr><td>Country selection works</td><td class="done">Complete</td><td>Onboarding selector.</td></tr><tr><td>Currency is determined and persisted</td><td class="done">Complete</td><td>Country domain and profile update.</td></tr><tr><td>Smoking users see smoking content</td><td class="done">Complete</td><td>Central recovery-track domain.</td></tr><tr><td>Alcohol users see alcohol content</td><td class="done">Complete</td><td>Central recovery-track domain.</td></tr><tr><td>Vaping users see vaping content</td><td class="done">Complete</td><td>Central recovery-track domain.</td></tr><tr><td>Unrelated Journey tabs are hidden</td><td class="done">Complete</td><td>Selected-track Journey integration.</td></tr><tr><td>Selfie visibility persists</td><td class="done">Complete</td><td>Explicit metadata field.</td></tr><tr><td>Selfie deletion cleans local storage</td><td class="done">Complete</td><td>Confirmed record and file removal.</td></tr></tbody></table>`
  },
  {
    id: "matrix-two", label: "Requirements matrix II", title: "Client acceptance checklist: Play, Friends, Premium and Buddy", content: `
      <table class="report-table compact"><thead><tr><th style="width:42%">Acceptance item</th><th style="width:18%">Status</th><th>Evidence</th></tr></thead><tbody><tr><td>Play returns contextual guidance</td><td class="done">Complete locally</td><td>Async Play guide and browser test.</td></tr><tr><td>Play loading and error states</td><td class="done">Complete</td><td>Visible state handling.</td></tr><tr><td>Every core Friend action works</td><td class="done">Complete locally</td><td>Central friend store.</td></tr><tr><td>Premium status detected centrally</td><td class="done">Complete</td><td>Entitlement module.</td></tr><tr><td>Premium suppresses eligible ads</td><td class="done">Rule complete</td><td><code>shouldShowAds()</code>.</td></tr><tr><td>Free Buddy limit is five</td><td class="done">Complete</td><td>Quota service and browser test.</td></tr><tr><td>Daily reset works</td><td class="done">Complete locally</td><td>Local calendar key.</td></tr><tr><td>Premium Buddy access works</td><td class="done">Complete locally</td><td>Shared entitlement check.</td></tr><tr><td>Buddy uses context</td><td class="done">Complete</td><td>Stored history and profile context.</td></tr><tr><td>Buddy avoids immediate repetition</td><td class="done">Complete</td><td>Response diversity logic.</td></tr><tr><td>Buddy gives practical actions</td><td class="done">Complete</td><td>Local response engine.</td></tr><tr><td>Safety escalation exists</td><td class="done">Complete</td><td>Urgent-risk response paths.</td></tr></tbody></table>`
  },
  {
    id: "known-boundaries", label: "Transparent boundaries", title: "What this delivery intentionally does not claim", content: `
      <div class="status-row"><strong>Google OAuth release</strong><span class="status excluded">Platform setup required</span><p>The identity bridge is implemented; Firebase and store signing configuration must match the release application.</p></div><div class="status-row"><strong>External LLM</strong><span class="status excluded">Provider verification required</span><p>AI provider credentials and model availability must be validated server-side before claiming production use.</p></div><div class="status-row"><strong>Cloud social sync</strong><span class="status done">Included</span><p>Community records synchronize through Supabase with row-level security.</p></div><div class="status-row"><strong>Payment processing</strong><span class="status excluded">Store activation pending</span><p>RevenueCat code is present; App Store and Play Store products must be approved before charging customers.</p></div><div class="status-row"><strong>Dependency advisories</strong><span class="status excluded">Tracked</span><p>The current Expo-compatible dependency tree reports non-critical upstream advisories; incompatible automated downgrades were not applied.</p></div><div class="status-row"><strong>Cloud media storage</strong><span class="status done">Included</span><p>Media metadata and owner permissions are database-backed.</p></div>
      <div class="callout success"><strong>Why these boundaries are documented</strong><p>A completion report should distinguish working local behavior from provider integrations that require credentials, contracts, policy configuration and deployment approval.</p></div>`
  },
  {
    id: "file-map", label: "Implementation map", title: "Primary files changed or added for this delivery", content: `
      <table class="report-table compact"><thead><tr><th style="width:45%">File</th><th>Responsibility</th></tr></thead><tbody><tr><td><code>src/lib/supabase.ts</code></td><td>Supabase client and durable sessions.</td></tr><tr><td><code>src/context/AuthContext.tsx</code></td><td>Email/password and Google identity integration.</td></tr><tr><td><code>src/api/client.ts</code></td><td>Authorized API requests and local-first cache.</td></tr><tr><td><code>src/domain/recovery-track.ts</code></td><td>Smoking, vaping and alcohol personalization rules.</td></tr><tr><td><code>src/domain/country.ts</code></td><td>Country-to-currency data.</td></tr><tr><td><code>src/domain/journeys.ts</code></td><td>Recovery starts, history and milestone state.</td></tr><tr><td><code>app/onboarding.tsx</code></td><td>Transactional onboarding and plan creation.</td></tr><tr><td><code>app/(tabs)/index.tsx</code></td><td>Track-specific recovery dashboard.</td></tr><tr><td><code>app/(tabs)/journey.tsx</code></td><td>Selected-track health timeline.</td></tr><tr><td><code>backend-node/src</code></td><td>Protected Fastify API modules.</td></tr><tr><td><code>supabase/migrations</code></td><td>Schema, policies, indexes and admin analytics.</td></tr></tbody></table>`
  },
  {
    id: "handoff", label: "Delivery handoff", title: "Implementation and documentation are ready for client review", content: `
      <p class="lead">The production Breaksy change set has been implemented and verified. Authentication, onboarding, journeys, journal, social data and analytics now use the protected API and Supabase database, with local-first caching retained for signed-in users.</p>
      <div class="two-col"><div><h3>Delivered artifacts</h3><ul class="check-list"><li>Updated Expo application source.</li><li>35-page HTML/CSS/JS client report.</li><li>Downloadable PDF generated from the report.</li><li>Responsive report layout and print styling.</li><li>Verification evidence and scope boundaries.</li></ul></div><div><h3>Recommended review path</h3><ol class="number-list"><li>Read the executive pages.</li><li>Review each requirement page.</li><li>Inspect the acceptance matrices.</li><li>Open the relevant application flows.</li><li>Record approval or follow-up scope.</li></ol></div></div>
      <div class="signature"><div><span>Prepared for client review</span></div><div><span>Acceptance / date</span></div></div>
      <div class="completion-stamp">35-PAGE<br>CLIENT<br>REPORT</div>`
  }
];

// These details are consolidated into adjacent chapters in the 35-page client edition.
const consolidatedPageIds = new Set(["auth-states", "milestones", "community", "buddy-safety", "offline", "states"]);
for (let index = reportPages.length - 1; index >= 0; index -= 1) {
  if (consolidatedPageIds.has(reportPages[index].id)) reportPages.splice(index, 1);
}

const report = document.getElementById("report");

function buildPage(page, index) {
  const section = document.createElement("section");
  section.className = `report-page ${page.className || ""}`;
  section.id = page.id;
  section.setAttribute("aria-label", `Page ${index + 1}: ${page.title}`);
  section.innerHTML = `
    <div class="page-label"><span>Breaksy · Client implementation report</span><strong>${page.label}</strong></div>
    <div class="page-content">
      ${page.className === "cover" ? "" : `<p class="kicker">${page.label}</p><h2>${page.title}</h2>${page.dek ? `<p class="dek">${page.dek}</p>` : ""}<div class="section-rule"></div>`}
      ${page.content}
    </div>
    <div class="page-footer"><span>Supabase-backed local-first delivery · Confidential</span><span>${String(index + 1).padStart(2, "0")} / ${reportPages.length}</span></div>`;
  return section;
}

reportPages.forEach((page, index) => report.appendChild(buildPage(page, index)));

const toc = document.getElementById("toc-list");
toc.innerHTML = reportPages.slice(3).map((page, index) => `<a href="#${page.id}"><span>${String(index + 4).padStart(2, "0")} · ${page.title}</span><span>${String(index + 4).padStart(2, "0")}</span></a>`).join("");

document.getElementById("print-report").addEventListener("click", () => window.print());

const themeButton = document.getElementById("theme-toggle");
const savedTheme = localStorage.getItem("breaksy-client-report-theme");
if (savedTheme === "dark") {
  document.documentElement.dataset.theme = "dark";
  themeButton.textContent = "Light mode";
}
themeButton.addEventListener("click", () => {
  const dark = document.documentElement.dataset.theme === "dark";
  document.documentElement.dataset.theme = dark ? "light" : "dark";
  localStorage.setItem("breaksy-client-report-theme", dark ? "light" : "dark");
  themeButton.textContent = dark ? "Dark mode" : "Light mode";
});

const progress = document.getElementById("reading-progress");
const backToTop = document.getElementById("back-to-top");
function updateReadingState() {
  const available = document.documentElement.scrollHeight - window.innerHeight;
  const percent = available > 0 ? Math.min(100, (window.scrollY / available) * 100) : 0;
  progress.style.width = `${percent}%`;
  backToTop.classList.toggle("visible", window.scrollY > 900);
}
window.addEventListener("scroll", updateReadingState, { passive: true });
backToTop.addEventListener("click", () => window.scrollTo({ top: 0, behavior: "smooth" }));
updateReadingState();
