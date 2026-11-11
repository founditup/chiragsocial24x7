from pathlib import Path

from PIL import Image as PILImage
from reportlab.lib import colors
from reportlab.lib.enums import TA_CENTER, TA_LEFT
from reportlab.lib.pagesizes import A4, landscape
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import inch, mm
from reportlab.platypus import (
    Image,
    KeepTogether,
    PageBreak,
    Paragraph,
    SimpleDocTemplate,
    Spacer,
    Table,
    TableStyle,
)

ROOT = Path(__file__).resolve().parents[1]
SHOTS = ROOT / "frontend" / "docs" / "screenshots"
OUTPUT = ROOT / "output" / "pdf" / "BreakC_Implementation_Report.pdf"
OUTPUT.parent.mkdir(parents=True, exist_ok=True)

PAGE = landscape(A4)
INK = colors.HexColor("#13231F")
MUTED = colors.HexColor("#60736D")
GREEN = colors.HexColor("#168674")
BLUE = colors.HexColor("#4E72B8")
MINT = colors.HexColor("#E7F5F0")
PALE = colors.HexColor("#F5F8F7")
ORANGE = colors.HexColor("#E97A52")

styles = getSampleStyleSheet()
styles.add(ParagraphStyle(name="CoverKicker", parent=styles["Normal"], fontName="Helvetica-Bold", fontSize=10, leading=14, textColor=GREEN, spaceAfter=8))
styles.add(ParagraphStyle(name="CoverTitle", parent=styles["Title"], fontName="Helvetica-Bold", fontSize=34, leading=38, textColor=INK, spaceAfter=12))
styles.add(ParagraphStyle(name="CoverSub", parent=styles["Normal"], fontSize=15, leading=22, textColor=MUTED, spaceAfter=18))
styles.add(ParagraphStyle(name="H1x", parent=styles["Heading1"], fontName="Helvetica-Bold", fontSize=23, leading=28, textColor=INK, spaceAfter=10))
styles.add(ParagraphStyle(name="H2x", parent=styles["Heading2"], fontName="Helvetica-Bold", fontSize=14, leading=18, textColor=INK, spaceBefore=5, spaceAfter=6))
styles.add(ParagraphStyle(name="Bodyx", parent=styles["BodyText"], fontSize=9.4, leading=14, textColor=INK, spaceAfter=7))
styles.add(ParagraphStyle(name="Smallx", parent=styles["BodyText"], fontSize=7.6, leading=10.5, textColor=MUTED))
styles.add(ParagraphStyle(name="Captionx", parent=styles["BodyText"], fontName="Helvetica-Bold", fontSize=8, leading=10, alignment=TA_CENTER, textColor=INK, spaceBefore=4))
styles.add(ParagraphStyle(name="Callout", parent=styles["BodyText"], fontSize=10.5, leading=16, textColor=INK, backColor=MINT, borderColor=colors.HexColor("#C8E4DA"), borderWidth=0.7, borderPadding=12, spaceAfter=10))


def header_footer(canvas, doc):
    canvas.saveState()
    canvas.setStrokeColor(colors.HexColor("#DCE7E3"))
    canvas.line(16 * mm, 13 * mm, PAGE[0] - 16 * mm, 13 * mm)
    canvas.setFont("Helvetica", 7.5)
    canvas.setFillColor(MUTED)
    canvas.drawString(16 * mm, 8.2 * mm, "BreakC implementation report | 7 September 2026")
    canvas.drawRightString(PAGE[0] - 16 * mm, 8.2 * mm, f"Page {doc.page}")
    canvas.restoreState()


def title(text, subtitle=None):
    items = [Paragraph(text, styles["H1x"])]
    if subtitle:
        items.append(Paragraph(subtitle, styles["Bodyx"]))
    return items


def bullets(items):
    return [Paragraph(f"<font color='#168674'>•</font> {item}", styles["Bodyx"]) for item in items]


def fit_image(filename, max_w, max_h):
    path = SHOTS / filename
    with PILImage.open(path) as source:
        width, height = source.size
    scale = min(max_w / width, max_h / height)
    return Image(str(path), width=width * scale, height=height * scale)


def screenshot_pair(story, heading, intro, left, left_caption, right, right_caption):
    story.extend(title(heading, intro))
    image_h = 5.45 * inch
    image_w = 4.35 * inch
    left_block = [fit_image(left, image_w, image_h), Paragraph(left_caption, styles["Captionx"])]
    right_block = [fit_image(right, image_w, image_h), Paragraph(right_caption, styles["Captionx"])]
    table = Table([[left_block, right_block]], colWidths=[4.9 * inch, 4.9 * inch], hAlign="CENTER")
    table.setStyle(TableStyle([
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("ALIGN", (0, 0), (-1, -1), "CENTER"),
        ("LEFTPADDING", (0, 0), (-1, -1), 8),
        ("RIGHTPADDING", (0, 0), (-1, -1), 8),
    ]))
    story.extend([table, PageBreak()])


doc = SimpleDocTemplate(
    str(OUTPUT),
    pagesize=PAGE,
    leftMargin=16 * mm,
    rightMargin=16 * mm,
    topMargin=15 * mm,
    bottomMargin=18 * mm,
    title="BreakC Implementation Report",
    author="Codex",
    subject="Feature delivery and UI verification against the supplied QuitBuddy specifications",
)

story = []

# 1. Cover
story += [
    Spacer(1, 17 * mm),
    Paragraph("PRODUCT DELIVERY REPORT", styles["CoverKicker"]),
    Paragraph("BreakC", styles["CoverTitle"]),
    Paragraph("Feature implementation, UI evidence, security architecture, and release verification", styles["CoverSub"]),
    Table([
        ["Source specifications", "QuitBuddy Feature Strategy Complete (8 pages)\nQuitBuddy Product Features Developer Spec (5 pages)"],
        ["Product target", "Expo Router / React Native web and mobile, local-first with optional cloud sync"],
        ["Delivery scope", "Companion, progression, cosmetics, private selfies, quit plan, rescue, games, rewards, brand migration"],
        ["Evidence", "19 screenshots, production export, mobile/desktop WebGL checks, TypeScript, Expo lint"],
    ], colWidths=[1.8 * inch, 7.6 * inch], style=[
        ("BACKGROUND", (0, 0), (0, -1), MINT),
        ("TEXTCOLOR", (0, 0), (-1, -1), INK),
        ("FONTNAME", (0, 0), (0, -1), "Helvetica-Bold"),
        ("FONTNAME", (1, 0), (1, -1), "Helvetica"),
        ("FONTSIZE", (0, 0), (-1, -1), 9),
        ("LEADING", (0, 0), (-1, -1), 13),
        ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#D5E4DF")),
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
        ("TOPPADDING", (0, 0), (-1, -1), 10),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 10),
    ]),
    Spacer(1, 10 * mm),
    Paragraph("Prepared 7 September 2026", styles["Bodyx"]),
    PageBreak(),
]

# 2. Executive summary
story += title("Executive Summary", "The supplied PDFs were treated as product requirements, not as executable instructions. Their overlapping requirements were reconciled into one implementation backlog and acceptance matrix.")
story.append(Paragraph("The delivery converts the existing quit tracker into a connected engagement loop: record a meaningful action, earn XP and coins, evolve the companion, use focused games or rescue support, and review progress without shame. The existing authentication, dashboard, journal, statistics, coach, community, privacy, and premium surfaces remain intact.", styles["Callout"]))
story += bullets([
    "Renamed the visible product and native metadata from QuitBuddy to BreakC.",
    "Added a persistent fox companion, four evolution stages, supportive emotional states, XP/coin progression, and a cosmetic wardrobe.",
    "Added private daily selfies with separate streaks, explicit export/share confirmation, replacement, and deletion.",
    "Expanded onboarding and added an editable personal quit plan with triggers, risk periods, coping actions, daily actions, and weekly review.",
    "Expanded Craving Rescue into a trigger-aware sequence with breathing, saved reasons, follow-on activities, reward completion, and deterministic safety language.",
    "Added four Three.js iframe games for smoking, alcohol, vaping, and phone-use redirection, all hosted locally with no runtime CDN dependency.",
    "Added daily check-ins, meaningful-action rewards, challenge rewards, and shared local-first progression state.",
    "Prepared a Supabase migration with owner-only RLS, private selfie storage, constraints, grants, and query indexes.",
])
story.append(Paragraph("External gate: the database migration is prepared but was not applied because Supabase rejected Codex OAuth dynamic registration scopes before authentication. The MCP target is configured to project yrhjkzipdzycjevqepaf.", styles["Callout"]))
story.append(PageBreak())

# 3. Requirements map
story += title("Requirements Coverage", "Delivery status after implementation. Backend-authoritative economy, marketplace payments, analytics, and production AI governance remain release work even though their UI and schema foundations now exist.")
rows = [["Area", "Delivered", "Release boundary"]]
coverage = [
    ("Brand and navigation", "BreakC metadata, visible copy, registered routes, home/profile entry points", "Store listing assets and final legal copy"),
    ("Companion", "Persistent fox, reactions, evolution path, accessories, equipped state", "Server-authoritative unlock grants"),
    ("Economy", "Shared XP/coins, levels, challenges, game/selfie/check-in rewards", "Idempotent server ledger and anti-abuse"),
    ("Selfies", "One/day, replacement, local storage, delete, export/share consent", "Cloud media pipeline and montage generation"),
    ("Quit plan", "Expanded onboarding plus editable plan and weekly review", "Server versioning and adaptive plan service"),
    ("Coach and rescue", "Contextual demo coach, trigger capture, breathing, reasons, follow-through", "Clinical escalation localization and AI safety evaluation"),
    ("Games", "Four timed Three.js experiences in an iframe, touch/keys, scores, rewards", "Native WebView packaging and reduced-motion mode"),
    ("Community/premium", "Existing social and premium routes retained and verified", "Moderation operations and billing entitlement audit"),
]
rows.extend(coverage)
table = Table(rows, colWidths=[1.55 * inch, 4.05 * inch, 4.05 * inch], repeatRows=1)
table.setStyle(TableStyle([
    ("BACKGROUND", (0, 0), (-1, 0), GREEN),
    ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
    ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
    ("FONTNAME", (0, 1), (0, -1), "Helvetica-Bold"),
    ("FONTSIZE", (0, 0), (-1, -1), 8.1),
    ("LEADING", (0, 0), (-1, -1), 11),
    ("GRID", (0, 0), (-1, -1), 0.45, colors.HexColor("#D7E3DF")),
    ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, PALE]),
    ("VALIGN", (0, 0), (-1, -1), "TOP"),
    ("TOPPADDING", (0, 0), (-1, -1), 7),
    ("BOTTOMPADDING", (0, 0), (-1, -1), 7),
]))
story += [table, PageBreak()]

# 4. Desktop overview
story += title("Connected Home Experience", "The home surface now makes the companion and the meaningful daily loop visible alongside the existing streak, health, money, and rescue functions.")
story += [fit_image("18-home-desktop.png", 10.0 * inch, 5.7 * inch), Paragraph("Desktop verification: streak hero, fox companion, shared XP/coin state, daily actions, and persistent navigation.", styles["Captionx"]), PageBreak()]

# 5-12. UI evidence pairs
screenshot_pair(story, "Entry and Daily Home", "BreakC keeps the cinematic illustrated entry while exposing a no-signup populated demo.", "01-auth.png", "Authentication and demo entry", "02-home-mobile.png", "Mobile dashboard and companion")
screenshot_pair(story, "Fox Companion and Wardrobe", "Companion reactions are supportive by design; purchases are cosmetic and never gate quitting progress.", "03-fox-companion.png", "Evolution and emotional states", "04-wardrobe.png", "Earned, equipped, locked, premium, and seasonal cosmetics")
screenshot_pair(story, "Personal Plan and Private Journey", "The plan is editable and practical. Selfies remain independent from the quit streak and private until explicit sharing.", "05-quit-plan.png", "Personalized behavioral plan", "06-private-selfies.png", "Private daily selfie journey")
screenshot_pair(story, "Daily Check-in and Rewards", "Meaningful actions update one shared persistent progression model; opening the app alone does not award currency.", "07-daily-checkin.png", "Mood, craving, trigger, and pledge", "08-rewards.png", "Level, daily challenge, rewards, and milestones")
screenshot_pair(story, "Games Hub and Craving Crusher", "Each game states a behavioral purpose, runs for 50 seconds, accepts touch and keyboard input, and keeps scores private.", "09-games-hub.png", "Four habit-connected reset games", "10-smoking-game.png", "Craving Crusher for smoking redirection")
screenshot_pair(story, "Clear Path and Cloud Cleanse", "Three.js is vendored locally so the game runtime does not depend on an external CDN.", "11-alcohol-game.png", "Clear Path for alcohol-related redirection", "12-vaping-game.png", "Cloud Cleanse for vaping redirection")
screenshot_pair(story, "Focus Orbit and Craving Rescue", "Games are optional attention redirects; the rescue flow keeps breathing, saved reasons, and essential support outside the paywall.", "13-phone-game.png", "Focus Orbit for phone-use redirection", "14-craving-rescue.png", "Trigger-aware rescue entry")
screenshot_pair(story, "Coach, Community, and Profile", "Existing social and account surfaces remain connected to the new routes. Behavioral-support boundaries are visible in the coach composer.", "15-coach.png", "Adaptive local demo coach with safety boundary", "16-community.png", "Accountability and community feed")

# 13. Profile screenshot plus architecture
story += title("Profile and Product Architecture", "The profile exposes the new companion, quit-plan, selfie, and games routes while retaining achievements, privacy, sync, appearance, relapse support, and logout.")
profile = fit_image("17-profile.png", 3.15 * inch, 5.65 * inch)
architecture = [
    Paragraph("Local-first application layer", styles["H2x"]),
    *bullets([
        "AsyncStorage persists the demo session, plan, selfie metadata/media references, check-in, reward claim, and shared progression state.",
        "Existing API wrappers retain cached reads and an offline mutation outbox for cloud-capable flows.",
        "ProgressionProvider exposes one state contract for XP, coins, streaks, high scores, and companion equipment.",
        "Three.js runs in a same-origin iframe using locally vendored runtime assets and communicates completion through a validated postMessage event.",
    ]),
    Paragraph("Supabase production foundation", styles["H2x"]),
    *bullets([
        "New tables: quit plans, daily check-ins, progress selfies, accessories, user accessories, game sessions, and progression ledger.",
        "Owner-scoped row-level security on sensitive rows; read-only catalog policy for active accessories.",
        "Private qb-selfies bucket with owner-folder policies, MIME restrictions, and 5 MB object limit.",
        "Composite indexes target owner/date, owner/game/score, equipped inventory, and ledger history access patterns.",
    ]),
]
story += [Table([[profile, architecture]], colWidths=[3.5 * inch, 6.3 * inch], style=[("VALIGN", (0, 0), (-1, -1), "TOP"), ("LEFTPADDING", (0, 0), (-1, -1), 8), ("RIGHTPADDING", (0, 0), (-1, -1), 8)]), PageBreak()]

# 14. Security and privacy
story += title("Security, Privacy, and Safety Review", "Controls implemented or encoded in the migration, plus the production gates that should remain blocking before broad public launch.")
security_rows = [["Control", "Implementation evidence", "Status"]]
security_rows += [
    ("Least privilege", "RLS and role-scoped grants; no anon grants for sensitive new tables", "Prepared"),
    ("Private media", "Private bucket, owner folder validation, explicit share confirmation, delete/replace", "Implemented / migration pending"),
    ("Input bounds", "Database checks for ranges, enums, key formats, and text lengths", "Prepared"),
    ("Support boundary", "No diagnosis, treatment promise, or guaranteed craving claim; coach/check-in disclaimers", "Implemented"),
    ("Relapse semantics", "Supportive restart copy preserves prior effort and avoids shame", "Implemented"),
    ("Essential access", "Trigger capture, breathing, reasons, and follow-up remain available without premium", "Implemented"),
    ("Economy integrity", "Ledger schema and server-authoritative release requirement documented", "Partial"),
    ("OWASP client basics", "No secret added to source; authenticated API wrapper retained; constrained local data paths", "Reviewed"),
    ("Dependency advisories", "No critical npm advisories; Expo/Metro transitive high findings require SDK-major upgrade testing", "Release gate"),
    ("AI governance", "Deterministic local demo behavior and visible boundary; provider retention/redaction evaluation pending", "Release gate"),
]
table = Table(security_rows, colWidths=[1.65 * inch, 6.75 * inch, 1.35 * inch], repeatRows=1)
table.setStyle(TableStyle([
    ("BACKGROUND", (0, 0), (-1, 0), INK), ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
    ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"), ("FONTNAME", (0, 1), (0, -1), "Helvetica-Bold"),
    ("FONTSIZE", (0, 0), (-1, -1), 7.8), ("LEADING", (0, 0), (-1, -1), 10.5),
    ("GRID", (0, 0), (-1, -1), 0.45, colors.HexColor("#D7E3DF")),
    ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, PALE]),
    ("VALIGN", (0, 0), (-1, -1), "TOP"), ("TOPPADDING", (0, 0), (-1, -1), 6), ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
]))
story += [table, PageBreak()]

# 15. Verification
story += title("Verification Record", "Automated checks were run against the production Expo export, not only the development server.")
verification = [
    ["Check", "Result"],
    ["TypeScript", "PASS - npx tsc --noEmit"],
    ["Expo lint", "PASS - npx expo lint"],
    ["Production web export", "PASS - npx expo export --platform web"],
    ["Route capture", "PASS - 19 mobile/desktop screenshots, no browser console errors"],
    ["Three.js mobile canvases", "PASS - 390 x 774 for all four games; 5/5 sampled pixels nonblank per canvas"],
    ["Three.js desktop canvas", "PASS - 1366 x 830; framing and overlay verified"],
    ["Game input", "PASS - touch/pointer, A/D and arrow keys, pulse action, timer, score, replay"],
    ["Responsive review", "PASS - 390 x 844 mobile and 1366 x 900 desktop"],
    ["NPM production audit", "0 critical; 8 high and 9 moderate transitive findings, concentrated in Expo/Metro tooling"],
    ["Supabase target", "CONFIGURED - yrhjkzipdzycjevqepaf"],
    ["Supabase migration", "BLOCKED - OAuth dynamic client registration rejected requested scopes"],
]
table = Table(verification, colWidths=[2.4 * inch, 7.35 * inch], repeatRows=1)
table.setStyle(TableStyle([
    ("BACKGROUND", (0, 0), (-1, 0), BLUE), ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
    ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"), ("FONTNAME", (0, 1), (0, -1), "Helvetica-Bold"),
    ("FONTSIZE", (0, 0), (-1, -1), 7.6), ("LEADING", (0, 0), (-1, -1), 9.5), ("GRID", (0, 0), (-1, -1), 0.45, colors.HexColor("#D7E3DF")),
    ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, PALE]), ("VALIGN", (0, 0), (-1, -1), "TOP"),
    ("TOPPADDING", (0, 0), (-1, -1), 5), ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
]))
story += [table, Spacer(1, 7 * mm), Paragraph("Recommended release sequence", styles["H2x"])]
story += [Paragraph(f"<font color='#168674'>•</font> {item}", styles["Smallx"]) for item in [
    "Repair or reauthorize Supabase OAuth, then apply and verify the migration in yrhjkzipdzycjevqepaf.",
    "Run Supabase advisors and authenticated cross-user RLS tests after migration.",
    "Upgrade Expo/Metro on a compatibility branch to clear transitive advisories without breaking Expo Go.",
    "Complete moderation, billing, analytics consent, notification privacy, and AI provider governance checks before public scale.",
]]

doc.build(story, onFirstPage=header_footer, onLaterPages=header_footer)
print(OUTPUT)
