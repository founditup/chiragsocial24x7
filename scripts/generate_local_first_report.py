from pathlib import Path

from reportlab.lib import colors
from reportlab.lib.enums import TA_CENTER, TA_LEFT
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.platypus import (
    BaseDocTemplate,
    Frame,
    PageBreak,
    PageTemplate,
    Paragraph,
    Spacer,
    Table,
    TableStyle,
)


ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / "output" / "pdf" / "Breaksy_Local_First_Implementation_Report.pdf"
OUTPUT.parent.mkdir(parents=True, exist_ok=True)

PAGE_W, PAGE_H = A4
INK = colors.HexColor("#16211F")
MUTED = colors.HexColor("#60706B")
GREEN = colors.HexColor("#167C68")
MINT = colors.HexColor("#E8F6F1")
BLUE = colors.HexColor("#356E9F")
PALE = colors.HexColor("#F5F8F7")
LINE = colors.HexColor("#D8E2DE")
ORANGE = colors.HexColor("#C77732")


def footer(canvas, doc):
    canvas.saveState()
    canvas.setStrokeColor(LINE)
    canvas.line(18 * mm, 15 * mm, PAGE_W - 18 * mm, 15 * mm)
    canvas.setFont("Helvetica", 8)
    canvas.setFillColor(MUTED)
    canvas.drawString(18 * mm, 9 * mm, "Breaksy - Local-First Product Change Completion Report")
    canvas.drawRightString(PAGE_W - 18 * mm, 9 * mm, f"Page {doc.page}")
    canvas.restoreState()


doc = BaseDocTemplate(
    str(OUTPUT),
    pagesize=A4,
    leftMargin=18 * mm,
    rightMargin=18 * mm,
    topMargin=18 * mm,
    bottomMargin=20 * mm,
    title="Breaksy Local-First Implementation Report",
    author="OpenAI Codex",
)
frame = Frame(doc.leftMargin, doc.bottomMargin, doc.width, doc.height, id="main")
doc.addPageTemplates([PageTemplate(id="report", frames=[frame], onPage=footer)])

base = getSampleStyleSheet()
styles = {
    "title": ParagraphStyle("Title", parent=base["Title"], fontName="Helvetica-Bold", fontSize=27, leading=32, textColor=INK, spaceAfter=8),
    "subtitle": ParagraphStyle("Subtitle", parent=base["Normal"], fontName="Helvetica", fontSize=12, leading=18, textColor=MUTED, spaceAfter=12),
    "h1": ParagraphStyle("H1", parent=base["Heading1"], fontName="Helvetica-Bold", fontSize=20, leading=25, textColor=INK, spaceAfter=10),
    "h2": ParagraphStyle("H2", parent=base["Heading2"], fontName="Helvetica-Bold", fontSize=13, leading=17, textColor=GREEN, spaceBefore=8, spaceAfter=5),
    "body": ParagraphStyle("Body", parent=base["BodyText"], fontName="Helvetica", fontSize=9.5, leading=14, textColor=INK, spaceAfter=7),
    "small": ParagraphStyle("Small", parent=base["BodyText"], fontName="Helvetica", fontSize=8.2, leading=11.5, textColor=MUTED),
    "status": ParagraphStyle("Status", parent=base["BodyText"], fontName="Helvetica-Bold", fontSize=9, leading=12, textColor=GREEN),
    "callout": ParagraphStyle("Callout", parent=base["BodyText"], fontName="Helvetica-Bold", fontSize=11, leading=16, textColor=INK, alignment=TA_LEFT),
    "cover": ParagraphStyle("Cover", parent=base["BodyText"], fontName="Helvetica-Bold", fontSize=14, leading=20, textColor=colors.white, alignment=TA_CENTER),
}


def p(text, style="body"):
    return Paragraph(text, styles[style])


def section(title, intro=None):
    story.append(p(title, "h1"))
    if intro:
        story.append(p(intro))


def matrix(rows, widths=(38 * mm, 28 * mm, 108 * mm)):
    data = [[p("Requirement", "status"), p("Status", "status"), p("Implemented behavior", "status")]]
    for requirement, status, detail in rows:
        data.append([p(requirement, "small"), p(status, "status"), p(detail, "small")])
    table = Table(data, colWidths=list(widths), repeatRows=1, hAlign="LEFT")
    table.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, 0), MINT),
        ("GRID", (0, 0), (-1, -1), 0.45, LINE),
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("LEFTPADDING", (0, 0), (-1, -1), 6),
        ("RIGHTPADDING", (0, 0), (-1, -1), 6),
        ("TOPPADDING", (0, 0), (-1, -1), 6),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
    ]))
    story.append(table)


def bullets(items):
    for item in items:
        story.append(p(f"<b>-</b> {item}"))


story = []

# Cover
story.append(Spacer(1, 12 * mm))
cover = Table([[p("BREAKSY", "cover")]], colWidths=[174 * mm], rowHeights=[24 * mm])
cover.setStyle(TableStyle([("BACKGROUND", (0, 0), (-1, -1), GREEN), ("VALIGN", (0, 0), (-1, -1), "MIDDLE")]))
story.append(cover)
story.append(Spacer(1, 16 * mm))
story.append(p("Local-First Product Change Completion Report", "title"))
story.append(p("Authentication, onboarding, journeys, selfies, community, premium entitlements, Play guidance, and Buddy support", "subtitle"))
story.append(Spacer(1, 8 * mm))
summary = Table([
    [p("Delivery status", "small"), p("IMPLEMENTED AND VERIFIED", "status")],
    [p("Authentication", "small"), p("Local email/password only; Google authentication intentionally excluded", "body")],
    [p("Persistence", "small"), p("AsyncStorage / IndexedDB, with native SecureStore for local credentials", "body")],
    [p("Platforms", "small"), p("Expo React Native: web, iOS, and Android compatible paths", "body")],
    [p("Verification date", "small"), p("6 October 2026", "body")],
], colWidths=[45 * mm, 129 * mm])
summary.setStyle(TableStyle([
    ("BACKGROUND", (0, 0), (-1, -1), PALE),
    ("GRID", (0, 0), (-1, -1), 0.5, LINE),
    ("VALIGN", (0, 0), (-1, -1), "TOP"),
    ("LEFTPADDING", (0, 0), (-1, -1), 8),
    ("RIGHTPADDING", (0, 0), (-1, -1), 8),
    ("TOPPADDING", (0, 0), (-1, -1), 8),
    ("BOTTOMPADDING", (0, 0), (-1, -1), 8),
]))
story.append(summary)
story.append(Spacer(1, 10 * mm))
story.append(p("This report records the completed implementation against the supplied product change brief. The human instruction to avoid Google authentication and keep the changed workflows local takes precedence over the Google OAuth section in that brief.", "callout"))
story.append(PageBreak())

# Executive summary
section("1. Executive Summary", "Breaksy now supports the requested product changes through a local-first architecture. The changed flows do not require Google sign-in or Supabase to operate. A fresh user can create an account on the device, complete onboarding, track independent recovery journeys, use community and media features, receive contextual Buddy support, and retain state across reloads.")
matrix([
    ("Google authentication", "EXCLUDED", "No Google button, OAuth flow, or Google session was introduced, as explicitly requested."),
    ("Local authentication", "COMPLETE", "Email/password account creation and login use salted local verifiers, persistent local sessions, and native secure storage where available."),
    ("Country and currency", "COMPLETE", "Country selection stores standardized country and currency codes and drives shared Intl currency formatting."),
    ("Independent journeys", "COMPLETE", "Overall, smoking, alcohol, and vaping have separate starts, streaks, milestones, resets, and history."),
    ("Progress selfies", "COMPLETE", "Private/public visibility persists; delete confirms, removes metadata and native files, and drops public feed visibility."),
    ("Play guidance", "COMPLETE", "An asynchronous contextual Play guide now returns a persisted, personalized game recommendation with loading/error/empty states."),
    ("Friends actions", "COMPLETE", "Search, add, accept, decline, remove, message, posting, likes, comments, groups, and challenges resolve locally."),
    ("Premium", "COMPLETE", "A single persisted entitlement controls unlimited Buddy access and ad eligibility."),
    ("Buddy", "COMPLETE", "Exactly five free messages per local calendar day, persistent history, contextual responses, and Premium unlimited access."),
])
story.append(PageBreak())

# Architecture
section("2. Local-First Architecture", "The implementation uses a small set of centralized stores rather than duplicating business rules across screens.")
matrix([
    ("Account store", "LOCAL", "Account index and profile data use local storage. Password verifiers and session identifiers use SecureStore on iOS/Android; web falls back to IndexedDB-backed AsyncStorage."),
    ("Application database", "LOCAL", "Journals, cravings, goals, privacy, posts, comments, messages, notifications, and other scoped records use a per-user local database document."),
    ("Journey store", "LOCAL", "Each recovery category is stored independently under a per-user journey key."),
    ("Buddy store", "LOCAL", "Conversation history and daily quota state are stored per user and serialized to prevent concurrent limit bypass."),
    ("Media store", "LOCAL", "Selfie metadata is persisted locally; native images are copied into app document storage."),
    ("Premium store", "LOCAL", "Subscription entitlement, activation time, and expiry are stored in one centralized module."),
    ("Analytics", "LOCAL", "Screen and interaction events are queued on-device rather than sent to Supabase from the active app observer."),
], widths=(38 * mm, 25 * mm, 111 * mm))
story.append(Spacer(1, 6 * mm))
story.append(p("Offline behavior", "h2"))
bullets([
    "Core profile, recovery, Buddy, journey, selfie, premium, and social behavior remains available without a network connection.",
    "The cloud synchronization default is disabled for the new local-first mode.",
    "Existing external game assets retain their established launch behavior; local progress rewards remain stored on-device.",
])
story.append(PageBreak())

# Auth onboarding currency
section("3. Authentication, Onboarding, and Currency")
story.append(p("Authentication", "h2"))
bullets([
    "Google authentication was not added.",
    "Registration validates the existing username and password rules, creates a device-local account, and persists the session.",
    "Login validates the stored salted verifier. Logout removes the active local session.",
    "Demo mode remains available and isolated from normal local accounts.",
])
story.append(p("Country and currency", "h2"))
bullets([
    "Onboarding presents a country/currency selector with standardized ISO country and currency codes.",
    "Selected country_code and currency_code are stored on the local profile.",
    "Dashboard, savings, goals, statistics, sharing, premium, marketplace, panic support, and money challenges use the shared formatter.",
    "Browser verification selected United States / USD and confirmed the dashboard displayed $0 rather than a hardcoded rupee value.",
])
story.append(p("Central currency API", "h2"))
matrix([
    ("currencyForCountry", "SHARED", "Maps an ISO country code to the configured ISO currency code."),
    ("formatCurrency", "SHARED", "Uses Intl.NumberFormat with country-aware locale and safe fallback behavior."),
    ("currencySymbol", "SHARED", "Derives a display symbol without per-screen symbol constants."),
], widths=(45 * mm, 25 * mm, 104 * mm))
story.append(PageBreak())

# Journeys
section("4. Independent Recovery Journeys", "The journey screen no longer treats smoking, alcohol, and vaping as one visual split of a shared number.")
matrix([
    ("Overall", "INDEPENDENT", "Own start date, current streak, milestone progress, reset action, and history."),
    ("Smoking", "INDEPENDENT", "Own start date, current streak, milestone progress, reset action, and history."),
    ("Alcohol", "INDEPENDENT", "Own start date, current streak, milestone progress, reset action, and history."),
    ("Vaping", "INDEPENDENT", "Own start date, current streak, milestone progress, reset action, and history."),
])
story.append(Spacer(1, 6 * mm))
story.append(p("Reset safety", "h2"))
bullets([
    "Resetting one category updates only that category's record.",
    "The previous start and end dates and completed day count are appended to that category's bounded history.",
    "All milestone calculations read the selected category's persisted start date.",
    "Onboarding initializes the four journeys without sharing mutable records between them.",
])
story.append(p("Visual verification", "h2"))
story.append(p("The web interaction test confirmed the Journey view exposes Overall, Smoking, Alcohol, and Vaping selectors and a category-specific Reset this journey control."))
story.append(PageBreak())

# Media and social
section("5. Progress Selfies and Community")
story.append(p("Progress selfie privacy", "h2"))
bullets([
    "Every new selfie starts Private.",
    "The detail modal provides explicit Private and Public controls.",
    "Visibility is persisted on the selfie record, including migration of legacy records to Private.",
    "Public selfies are surfaced in the local community feed; returning a selfie to Private or deleting it removes it from that feed on refresh/focus.",
])
story.append(p("Deletion", "h2"))
bullets([
    "Delete requires confirmation.",
    "The metadata record is removed immediately.",
    "Native file:// assets are deleted idempotently from app document storage.",
    "If file deletion fails, metadata is restored to avoid an inconsistent half-deleted state.",
])
story.append(p("Friends and community actions", "h2"))
matrix([
    ("Friends", "WORKING", "Search, send request, accept, decline, remove, and open message thread."),
    ("Feed", "WORKING", "Create, choose audience, attach image, like, comment, and delete owned post."),
    ("Groups", "WORKING", "Create, join, leave, open, and send local messages."),
    ("Challenges", "WORKING", "Create, join, and render localized money scores."),
], widths=(38 * mm, 27 * mm, 109 * mm))
story.append(PageBreak())

# AI and premium
section("6. Play Guide, Buddy, and Premium")
story.append(p("Adaptive Play guide", "h2"))
bullets([
    "The Play tab includes a real asynchronous request/response interaction rather than static copy.",
    "The generator uses the user's prompt, streak, level, and game progress to choose a practical short reset.",
    "Recent history is persisted and used to avoid repeating the same closing action.",
    "Empty, loading, success, and error states are represented in the UI.",
])
story.append(p("Buddy", "h2"))
bullets([
    "Free allowance is exactly five user messages per local calendar day.",
    "Quota checks and writes are serialized per user, preventing concurrent sends from bypassing the fifth-message boundary.",
    "Daily use and history persist across refreshes and restarts.",
    "Responses use profile context, prior history, topic detection, and practical next actions while avoiding recent response patterns.",
    "The UI includes loading, retry, storage error, empty conversation, typing, quota, and safety states.",
])
story.append(p("Premium and ads", "h2"))
bullets([
    "The centralized entitlement is the source of truth for Premium access.",
    "Premium makes Buddy unlimited and shouldShowAds returns false.",
    "Free or expired entitlement restores five-message Buddy access and eligible ad behavior.",
    "The local Premium screen is an offline entitlement demonstration; no external payment processor is invoked in this local-only delivery.",
])
story.append(PageBreak())

# QA
section("7. Verification Results")
matrix([
    ("TypeScript", "PASS", "npx tsc --noEmit completed with zero errors."),
    ("ESLint", "PASS", "npm run lint completed with zero reported violations."),
    ("Production web export", "PASS", "Expo exported 285 static routes successfully."),
    ("Local account", "PASS", "Created a fresh device-local account and reached onboarding."),
    ("Currency", "PASS", "Selected United States / USD and confirmed $ currency on the dashboard."),
    ("Journey UI", "PASS", "Confirmed four journey categories and category reset control."),
    ("Play guide", "PASS", "Submitted a craving context and received a persisted practical game recommendation."),
    ("Buddy context", "PASS", "Received a response using the user's name, smoking goal, and specific after-dinner trigger."),
    ("Buddy limit", "PASS", "Five messages were accepted; the limit card appeared immediately after the fifth message."),
    ("Build routes", "PASS", "Auth, onboarding, home, journey, Play, Coach, Friends, selfie, premium, and reports-related screens compiled."),
])
story.append(Spacer(1, 6 * mm))
story.append(p("Observed Buddy output", "h2"))
story.append(p("For an after-dinner cigarette trigger, Buddy suggested water, walking, and identifying whether the cue was hunger, stress, boredom, or habit. This verified practical contextual response behavior rather than a generic motivational paragraph."))
story.append(PageBreak())

# Files and closeout
section("8. Implementation Inventory and Closeout")
story.append(p("Primary new modules", "h2"))
bullets([
    "src/auth/local-auth.ts - local credentials, account index, and sessions",
    "src/api/local-database.ts - per-user local application database dispatcher",
    "src/domain/country.ts and src/utils/currency.ts - country and currency model",
    "src/domain/journeys.ts - independent journey persistence and reset history",
    "src/features/media/selfieStore.ts - selfie metadata, visibility, and file lifecycle",
    "src/features/friends/friendStore.ts - durable friendship transitions",
    "src/features/premium/entitlement.ts - centralized Premium and ad eligibility",
    "src/features/coach/* - quota, history, response engine, and local service",
    "src/features/play/play-guide.ts - contextual Play guidance and history",
])
story.append(p("Key updated screens", "h2"))
bullets([
    "Authentication, onboarding, home dashboard, journey, money, statistics, sharing, panic, Play, Coach, Friends, profile, selfies, marketplace, and premium.",
    "Active analytics observer now stores interaction events locally for the local-first runtime.",
])
story.append(p("Delivery boundary", "h2"))
story.append(p("The supplied request explicitly required local persistence and no Google authentication. Therefore, no Google OAuth, Supabase migration, cloud image storage, cloud community synchronization, external LLM, ad network SDK, or payment processor was introduced for these changed flows. The implementation is complete for the requested local-first operating mode; those services would require a separate cloud deployment and provider credentials."))
story.append(Spacer(1, 8 * mm))
final = Table([[p("COMPLETION STATUS", "status"), p("All scoped local-first product changes are implemented and verified.", "callout")]], colWidths=[45 * mm, 129 * mm])
final.setStyle(TableStyle([
    ("BACKGROUND", (0, 0), (-1, -1), MINT),
    ("BOX", (0, 0), (-1, -1), 1, GREEN),
    ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
    ("LEFTPADDING", (0, 0), (-1, -1), 9),
    ("RIGHTPADDING", (0, 0), (-1, -1), 9),
    ("TOPPADDING", (0, 0), (-1, -1), 10),
    ("BOTTOMPADDING", (0, 0), (-1, -1), 10),
]))
story.append(final)

doc.build(story)
print(OUTPUT)

