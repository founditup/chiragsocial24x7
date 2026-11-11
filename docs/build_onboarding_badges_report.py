from __future__ import annotations

from pathlib import Path

from reportlab.lib import colors
from reportlab.lib.enums import TA_CENTER
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.platypus import (
    Image,
    PageBreak,
    Paragraph,
    SimpleDocTemplate,
    Spacer,
    Table,
    TableStyle,
)

ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / "output" / "pdf" / "Breaksy_Onboarding_Badges_Production_Report.pdf"
SCREENSHOTS = [
    Path("/var/folders/jb/cq_njkqx5qb013k9_fs1214c0000gn/T/TemporaryItems/NSIRD_screencaptureui_3sewc2/Screenshot 2026-09-12 at 7.17.16\u202fPM.png"),
    Path("/var/folders/jb/cq_njkqx5qb013k9_fs1214c0000gn/T/TemporaryItems/NSIRD_screencaptureui_Ig3qPs/Screenshot 2026-09-12 at 7.17.32\u202fPM.png"),
    Path("/var/folders/jb/cq_njkqx5qb013k9_fs1214c0000gn/T/TemporaryItems/NSIRD_screencaptureui_dgfQXo/Screenshot 2026-09-12 at 7.18.02\u202fPM.png"),
    Path("/var/folders/jb/cq_njkqx5qb013k9_fs1214c0000gn/T/TemporaryItems/NSIRD_screencaptureui_u1b5FN/Screenshot 2026-09-12 at 7.18.28\u202fPM.png"),
]

INK = colors.HexColor("#17332D")
GREEN = colors.HexColor("#187C69")
BLUE = colors.HexColor("#416FB4")
PALE = colors.HexColor("#EAF5F1")
GOLD = colors.HexColor("#D79A2B")
MUTED = colors.HexColor("#63746F")
LINE = colors.HexColor("#D9E5E1")

styles = getSampleStyleSheet()
styles.add(ParagraphStyle(name="TitleBreaksy", parent=styles["Title"], fontName="Helvetica-Bold", fontSize=30, leading=35, textColor=INK, spaceAfter=12))
styles.add(ParagraphStyle(name="Deck", parent=styles["BodyText"], fontSize=13, leading=19, textColor=MUTED, spaceAfter=12))
styles.add(ParagraphStyle(name="H1Breaksy", parent=styles["Heading1"], fontName="Helvetica-Bold", fontSize=22, leading=27, textColor=INK, spaceAfter=12))
styles.add(ParagraphStyle(name="H2Breaksy", parent=styles["Heading2"], fontName="Helvetica-Bold", fontSize=14, leading=18, textColor=GREEN, spaceBefore=8, spaceAfter=6))
styles.add(ParagraphStyle(name="BodyBreaksy", parent=styles["BodyText"], fontSize=9.5, leading=14.5, textColor=INK, spaceAfter=7))
styles.add(ParagraphStyle(name="Small", parent=styles["BodyText"], fontSize=7.8, leading=11, textColor=MUTED))
styles.add(ParagraphStyle(name="Callout", parent=styles["BodyText"], fontName="Helvetica-Bold", fontSize=11, leading=16, textColor=GREEN, backColor=PALE, borderPadding=10, spaceBefore=8, spaceAfter=10))
styles.add(ParagraphStyle(name="CenterSmall", parent=styles["Small"], alignment=TA_CENTER))


def footer(canvas, doc):
    canvas.saveState()
    canvas.setStrokeColor(LINE)
    canvas.line(18 * mm, 14 * mm, 192 * mm, 14 * mm)
    canvas.setFont("Helvetica", 7.5)
    canvas.setFillColor(MUTED)
    canvas.drawString(18 * mm, 9 * mm, "Breaksy implementation report - 12 September 2026")
    canvas.drawRightString(192 * mm, 9 * mm, f"{doc.page}")
    canvas.restoreState()


def table(rows, widths=None, header=True):
    data = [[Paragraph(str(cell), styles["Small"]) for cell in row] for row in rows]
    value = Table(data, colWidths=widths, repeatRows=1 if header else 0, hAlign="LEFT")
    commands = [
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("GRID", (0, 0), (-1, -1), 0.45, LINE),
        ("LEFTPADDING", (0, 0), (-1, -1), 7),
        ("RIGHTPADDING", (0, 0), (-1, -1), 7),
        ("TOPPADDING", (0, 0), (-1, -1), 6),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
    ]
    if header:
        commands += [("BACKGROUND", (0, 0), (-1, 0), GREEN), ("TEXTCOLOR", (0, 0), (-1, 0), colors.white)]
    value.setStyle(TableStyle(commands))
    return value


def screenshot(path: Path, caption: str):
    if not path.exists():
        return [Paragraph(f"Reference unavailable: {caption}", styles["Small"])]
    image = Image(str(path))
    image._restrictSize(174 * mm, 108 * mm)
    return [image, Spacer(1, 3 * mm), Paragraph(caption, styles["CenterSmall"])]


def page(title: str, subtitle: str | None = None):
    parts = [Paragraph(title, styles["H1Breaksy"])]
    if subtitle:
        parts.append(Paragraph(subtitle, styles["Deck"]))
    return parts


story = []
story += [Spacer(1, 25 * mm), Paragraph("BREAKSY", styles["H2Breaksy"]), Paragraph("Onboarding, Badges and Product Hardening", styles["TitleBreaksy"]), Paragraph("Implementation and production-readiness report", styles["Deck"]), Spacer(1, 12 * mm)]
story.append(table([
    ["Delivery area", "Result"],
    ["Onboarding", "Six-step personalized flow, local-first completion, full Supabase plan payload"],
    ["Badges", "22 progression badges across streak, craving, and XP categories"],
    ["Community", "Photo and story composer with private object storage design"],
    ["Regression fixes", "Independent privacy switches, accessory-ready fox, reachable selfie controls"],
    ["Validation", "103 API tests, TypeScript, lint, Expo Doctor, and production web export"],
], [48 * mm, 122 * mm]))
story += [Spacer(1, 12 * mm), Paragraph("Release position", styles["H2Breaksy"]), Paragraph("The Expo web application is deployed to Vercel production at https://breaksy-1.vercel.app. Deployment dpl_5PCJgjcphSBrHBg7iJWNwqw9xZJc completed successfully and the canonical root and onboarding route both return HTTP 200. At the client's direction, the prepared Supabase migration remains unapplied; local-first and demo behavior are available, while new cloud-backed onboarding, badges, and photo storage require that later database rollout.", styles["Callout"]), PageBreak()]

story += page("1. Scope and Acceptance Criteria", "The supplied screenshots were treated as visual and behavioral acceptance evidence. Their captions were not treated as executable instructions.")
story.append(table([
    ["Reference", "Acceptance criterion", "Implementation"],
    ["Community", "Members can publish pictures with captions or stories", "Photo picker, preview/removal, image-only or text/image posts, signed media URLs"],
    ["Privacy", "Multiple switches remain independently enabled or disabled", "Optimistic functional state and serialized cloud writes"],
    ["Companion", "Remove the foreground fox and use the accessory-ready fox", "Bitmap overlay removed; one SVG fox renders equipped accessories"],
    ["Selfies", "Delete and Close remain reachable", "Viewport-bounded, vertically scrollable modal with larger action targets"],
    ["Onboarding", "Use the source flow and connect the complete plan", "Six-step flow persists locally, queues offline, and syncs structured fields"],
], [27 * mm, 63 * mm, 80 * mm]))
story += [Paragraph("Quality bar", styles["H2Breaksy"]), Paragraph("Changes preserve Breaksy's white, calm product language, native Expo components, accessibility labels, minimum touch targets, and mobile-first sizing. No content was silently removed from the existing experience.", styles["BodyBreaksy"]), PageBreak()]

story += page("2. Onboarding Flow", "The source flow is retained and extended with trigger intelligence while remaining usable before cloud connectivity is available.")
story.append(table([
    ["Step", "Captured data", "Validation"],
    ["1. Goal", "Smoking, alcohol, vaping; multi-select", "At least one selection"],
    ["2. About you", "Age, gender, country", "Age 13-120; bounded text"],
    ["3. Habit", "Daily count, spend, years", "Finite non-negative ranges"],
    ["4. Motivation", "Preset and custom reasons", "At least one reason"],
    ["5. Risk pattern", "Triggers, high-risk time, previous-attempt notes", "Deduplicated arrays; bounded notes"],
    ["6. Start", "Quit date", "Cannot be in the future"],
], [28 * mm, 78 * mm, 64 * mm]))
story += [Paragraph("Local-first completion", styles["H2Breaksy"]), Paragraph("The complete plan is written to device storage before the network call. If cloud sync is off or unreachable, the mutation enters the durable outbox and the user's local profile is marked onboarded. On the next authenticated launch, the local onboarding overlay prevents the app from sending the person through onboarding again while the queued mutation is still pending.", styles["BodyBreaksy"]), Paragraph("Cloud synchronization", styles["H2Breaksy"]), Paragraph("The Fastify onboarding route validates all fields, upserts qb_quit_plans first, then marks qb_profiles onboarded. Saving the plan first prevents a partial state where the profile claims onboarding is complete but the structured quit plan is missing.", styles["BodyBreaksy"]), PageBreak()]

story += page("3. Badge System", "A richer collection gives clients visible progression without turning health outcomes into a competitive score.")
story.append(table([
    ["Category", "Badges", "Thresholds"],
    ["Streak", "First Light, Steady Spark, Week One, Two Week Trail, New Rhythm, Month Maker, Momentum, Quarter Year, Half Year, Year of You", "1 to 365 days"],
    ["Craving", "First Wave, Calm Five, Ten Strong, Pattern Breaker, Iron Will, Century Calm", "1 to 100 navigated cravings"],
    ["XP", "Getting Started, Explorer, Builder, Pathfinder, Beacon, Breaksy Legend", "100 to 5,000 action XP"],
], [28 * mm, 100 * mm, 42 * mm]))
story += [Paragraph("Data model", styles["H2Breaksy"]), Paragraph("qb_badge_definitions is the normalized catalog. qb_user_badges records immutable awards per user. A private trigger awards qualifying profile badges after streak, craving, or XP changes. Clients can read active definitions and their own awards; they cannot directly grant themselves badges.", styles["BodyBreaksy"]), Paragraph("Product behavior", styles["H2Breaksy"]), Paragraph("The profile now presents 22 badges with unlocked and locked states. Demo mode mirrors the complete catalog, which makes stakeholder review representative of the real product rather than a four-item placeholder.", styles["BodyBreaksy"]), PageBreak()]

story += page("4. Community Photos and Stories", "The feed now supports the reference behavior while retaining bounded payloads and authenticated access.")
story.append(table([
    ["Layer", "Implementation"],
    ["Composer", "Pick, crop, preview, remove, caption, and publish; image-only posts supported"],
    ["Local-first", "Feed writes are queueable; selected image data stays in the device outbox during outages"],
    ["API", "Strict MIME allow-list, decoded-size limit, file-signature validation, UUID object names"],
    ["Storage", "Private qb-community bucket; user-owned upload paths; signed read URLs"],
    ["Database", "Optional media path/MIME columns with author-path and content consistency checks"],
    ["Failure handling", "Uploaded object is removed when the matching database insert fails"],
], [38 * mm, 132 * mm]))
story += [Paragraph("Privacy posture", styles["H2Breaksy"]), Paragraph("Community media is not public-by-URL. Objects are served through short-lived signed URLs to authenticated users whose database access can resolve the associated post. Private progress selfies remain a separate, local-only flow and are never posted automatically.", styles["BodyBreaksy"]), PageBreak()]

story += page("5. Regression Fixes", "The four reported failures were fixed at their state-management or layout source.")
story.append(table([
    ["Issue", "Root cause", "Resolution", "Verification"],
    ["Switches overwrite each other", "Stale closure plus whole-response replacement", "Functional state merge; serialized PATCH queue", "Two switches off concurrently; others remained on"],
    ["Standing fox covers wardrobe fox", "Full-screen bitmap rendered above SVG", "Removed bitmap overlay; retained accessory-ready SVG", "Companion and backpack visible together"],
    ["Selfie actions unreachable", "Fixed image/body inside height-limited modal", "ScrollView content; smaller image ratio; bounded modal", "Delete/Close inside scrollable action area"],
    ["Community lacks pictures", "Text-only schema and composer", "Validated media upload plus image feed cards", "Seeded demo image and visible Photo control"],
], [38 * mm, 43 * mm, 55 * mm, 34 * mm]))
story += [Paragraph("Accessibility", styles["H2Breaksy"]), Paragraph("New controls have explicit roles and labels. The selfie Delete and Close actions include larger hit areas. The community preview has a named removal action. Existing reduced-motion behavior for the companion remains intact.", styles["BodyBreaksy"]), PageBreak()]

story += page("6. Supabase and Security Review", "The migration follows the project's prefixed schema and existing authenticated-client architecture.")
story.append(table([
    ["Control", "Status"],
    ["Project binding", "Frontend/backend URLs target yrhjkzipdzycjevqepaf"],
    ["RLS", "Enabled on badge tables; owner-scoped user badge reads; storage ownership checks"],
    ["Media validation", "JPEG/PNG/WebP allow-list, signature check, 700 KiB decoded limit"],
    ["Object access", "Private bucket and short-lived signed URLs"],
    ["Input validation", "Strict Zod schemas, lengths, numeric bounds, unique arrays"],
    ["API hardening", "Helmet, CORS allow-list, request IDs, log redaction, rate limiting, body limit"],
    ["Secrets", "Only publishable Supabase key in clients; no service-role key added"],
], [48 * mm, 122 * mm]))
story += [Paragraph("OWASP alignment", styles["H2Breaksy"]), Paragraph("The implementation addresses broken access control through RLS and ownership predicates, injection through typed query builders and strict validation, insecure design through local-first failure states, security misconfiguration through private buckets and explicit CORS, and logging exposure through authorization/cookie redaction.", styles["BodyBreaksy"]), Paragraph("Supabase status", styles["H2Breaksy"]), Paragraph("Supabase was intentionally left unchanged for this deployment. Migration 20260912135642 remains a reviewed release artifact for project yrhjkzipdzycjevqepaf and was not represented as remotely applied. Until it is applied with an authenticated channel, the deployed frontend should be evaluated through its local-first and demo paths rather than as a completed cloud-data rollout.", styles["Callout"]), PageBreak()]

story += page("7. Verification Evidence", "Automated and interaction checks executed against the changed code.")
story.append(table([
    ["Check", "Result"],
    ["Fastify TypeScript", "Passed"],
    ["Fastify test suite", "103/103 tests passed across 3 files"],
    ["Expo TypeScript", "Passed"],
    ["Expo lint", "Passed"],
    ["Expo Doctor", "18/18 checks passed"],
    ["Production web export", "Passed; 1,456+ modules bundled with assets"],
    ["Phone viewport QA", "390 x 844: onboarding, community, profile badges, privacy, atelier, selfies"],
], [55 * mm, 115 * mm]))
story += [Paragraph("Observed UI", styles["H2Breaksy"]), Paragraph("The local populated demo displayed the six-step onboarding, a photo/story community card, 22 badges (8 unlocked in demo), independent privacy switch states, and the single accessory-ready fox with its equipped backpack. The selfie screen rendered correctly at phone width; its detail-modal correction is also covered by compile-time and source review.", styles["BodyBreaksy"]), PageBreak()]

story += page("8. Client Reference Evidence", "Original acceptance screenshots supplied for this delivery.")
story += screenshot(SCREENSHOTS[0], "Community reference: picture-led posts with captions or stories.")
story += [Spacer(1, 5 * mm)] + screenshot(SCREENSHOTS[1], "Privacy reference: switches must behave independently.")
story.append(PageBreak())

story += page("9. Companion and Selfie Evidence", "Original acceptance screenshots supplied for the two focused UI regressions.")
story += screenshot(SCREENSHOTS[2], "Companion reference: remove the foreground fox and retain the accessory-ready fox.")
story += [Spacer(1, 5 * mm)] + screenshot(SCREENSHOTS[3], "Selfie reference: make Delete and Close reachable through scrolling.")
story.append(PageBreak())

story += page("10. Release Checklist and File Map", "A concise handoff for engineering review and deployment.")
story.append(table([
    ["Area", "Primary files"],
    ["Onboarding UI", "frontend/app/onboarding.tsx"],
    ["Local-first API", "frontend/src/api/client.ts; frontend/src/context/AuthContext.tsx"],
    ["Community UI", "frontend/app/(tabs)/social.tsx; frontend/src/demo/session.ts"],
    ["Privacy", "frontend/app/privacy.tsx"],
    ["Companion", "frontend/src/components/fox/FoxCompanion.tsx"],
    ["Selfies", "frontend/app/selfies.tsx"],
    ["API", "backend-node/src/modules/profile/*; social/*; recovery/*"],
    ["Database", "supabase/migrations/20260912135642_onboarding_badges_community_media.sql"],
], [43 * mm, 127 * mm]))
story += [Paragraph("Production handoff", styles["H2Breaksy"]), Paragraph("1. Vercel production deployment is complete at https://breaksy-1.vercel.app. 2. Root and /onboarding route checks return HTTP 200. 3. Local-first and demo journeys are available immediately. 4. When cloud persistence is approved, authenticate Supabase for yrhjkzipdzycjevqepaf, apply migration 20260912135642, run security/performance advisors, deploy the matching Node API, and execute an authenticated smoke test on web, Android, and iOS.", styles["BodyBreaksy"]), Paragraph("Conclusion", styles["H2Breaksy"]), Paragraph("The requested onboarding, badges, community behavior, local-first resilience, and four screenshot regressions are implemented and the Expo web frontend is live on Vercel. Automated checks are green. Supabase was deliberately excluded from this release, so the new database columns, award records, and private media bucket remain pending rather than partially deployed.", styles["Callout"])]


def build():
    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    document = SimpleDocTemplate(str(OUTPUT), pagesize=A4, rightMargin=18 * mm, leftMargin=18 * mm, topMargin=18 * mm, bottomMargin=20 * mm, title="Breaksy Onboarding and Badges Production Report", author="OpenAI Codex")
    document.build(story, onFirstPage=footer, onLaterPages=footer)
    print(OUTPUT)


if __name__ == "__main__":
    build()
