from pathlib import Path
from reportlab.lib import colors
from reportlab.lib.enums import TA_CENTER
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib.units import mm
from reportlab.pdfgen import canvas
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, PageBreak, Table, TableStyle, KeepTogether, Image

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "output" / "pdf" / "Breaksy_Growth_Admin_SEO_Release_Report.pdf"
OUT.parent.mkdir(parents=True, exist_ok=True)

INK = colors.HexColor("#173028")
GREEN = colors.HexColor("#17836C")
PALE = colors.HexColor("#E8F3EE")
MUTED = colors.HexColor("#66766F")
LINE = colors.HexColor("#D4E0DB")

styles = getSampleStyleSheet()
styles.add(ParagraphStyle(name="TitleB", parent=styles["Title"], fontName="Helvetica-Bold", fontSize=25, leading=30, textColor=INK, spaceAfter=8))
styles.add(ParagraphStyle(name="H1B", parent=styles["Heading1"], fontName="Helvetica-Bold", fontSize=20, leading=25, textColor=INK, spaceAfter=10))
styles.add(ParagraphStyle(name="H2B", parent=styles["Heading2"], fontName="Helvetica-Bold", fontSize=13, leading=17, textColor=GREEN, spaceBefore=8, spaceAfter=6))
styles.add(ParagraphStyle(name="BodyB", parent=styles["BodyText"], fontName="Helvetica", fontSize=9.2, leading=14, textColor=INK, spaceAfter=7))
styles.add(ParagraphStyle(name="SmallB", parent=styles["BodyText"], fontName="Helvetica", fontSize=7.5, leading=10.5, textColor=MUTED))
styles.add(ParagraphStyle(name="CalloutB", parent=styles["BodyText"], fontName="Helvetica", fontSize=9.5, leading=14, textColor=GREEN, backColor=PALE, borderPadding=9, spaceBefore=6, spaceAfter=8))
styles.add(ParagraphStyle(name="CenterB", parent=styles["BodyText"], alignment=TA_CENTER, fontName="Helvetica-Bold", fontSize=9, textColor=INK))

def footer(c: canvas.Canvas, doc):
    c.saveState()
    c.setStrokeColor(LINE); c.line(18*mm, 15*mm, A4[0]-18*mm, 15*mm)
    c.setFont("Helvetica", 6.5); c.setFillColor(MUTED)
    c.drawString(18*mm, 9.5*mm, "Breaksy growth, admin and SEO release - 12 September 2026")
    c.drawRightString(A4[0]-18*mm, 9.5*mm, str(doc.page))
    c.restoreState()

doc = SimpleDocTemplate(str(OUT), pagesize=A4, rightMargin=18*mm, leftMargin=18*mm, topMargin=20*mm, bottomMargin=20*mm, title="Breaksy Growth, Admin and SEO Release Report", author="OpenAI Codex")
story=[]

def title(text, subtitle):
    return [Paragraph(text, styles["H1B"]), Paragraph(subtitle, styles["BodyB"]), Spacer(1, 4*mm)]

def table(rows, widths):
    t=Table(rows, colWidths=widths, repeatRows=1, hAlign="LEFT")
    t.setStyle(TableStyle([("BACKGROUND",(0,0),(-1,0),GREEN),("TEXTCOLOR",(0,0),(-1,0),colors.white),("FONTNAME",(0,0),(-1,0),"Helvetica-Bold"),("FONTNAME",(0,1),(-1,-1),"Helvetica"),("FONTSIZE",(0,0),(-1,-1),7.2),("LEADING",(0,0),(-1,-1),10),("GRID",(0,0),(-1,-1),0.5,LINE),("VALIGN",(0,0),(-1,-1),"TOP"),("ROWBACKGROUNDS",(0,1),(-1,-1),[colors.white,colors.HexColor("#F8FAF9")]),("LEFTPADDING",(0,0),(-1,-1),6),("RIGHTPADDING",(0,0),(-1,-1),6),("TOPPADDING",(0,0),(-1,-1),6),("BOTTOMPADDING",(0,0),(-1,-1),6)]))
    return t

story += [Spacer(1,24*mm), Paragraph("BREAKSY", styles["H2B"]), Paragraph("Growth, Admin Analytics and Search Release", styles["TitleB"]), Paragraph("Production delivery and implementation report", styles["BodyB"]), Spacer(1,15*mm)]
story += [table([["Delivery area","Result"],["Public website","Premium image-led landing page at the canonical domain"],["Editorial","Six indexable journal articles"],["Programmatic search","240 useful guide pages with canonical metadata and HowTo schema"],["Admin","Protected analytics console plus synthetic stakeholder preview"],["Analytics","Local-first event queue and Supabase aggregate RPC migration"],["Deployment","Vercel production deployment dpl_Cr9ifgNwUoaGY21WGhyQpwwv8YRe"]],[46*mm,118*mm]), Spacer(1,12*mm), Paragraph("Release position",styles["H2B"]), Paragraph("The static frontend release is live at https://breaksy-1.vercel.app. Supabase database changes and admin account provisioning are not live because the configured project hostname returns DNS NXDOMAIN and MCP OAuth registration rejects unsupported scopes. The report keeps that boundary explicit.",styles["CalloutB"]), PageBreak()]

story += title("1. Delivered Product Surfaces","A unified web release that preserves the native Expo application.")
story += [table([["Surface","Purpose","Access"],["Landing","Clear product story and conversion into the existing application","Public"],["Journal","Human-authored recovery and habit-change education","Public"],["Guide library","Search, GEO, and LLM-readable topic/context answers","Public"],["Admin login","Supabase identity entry for operations staff","Public shell, protected data"],["Admin preview","Synthetic dashboard for stakeholder review","Public, no sensitive data"],["Live dashboard","DAU, WAU, MAU, events and feature adoption","Allowlisted admin only"],["Existing app","Onboarding, journey, social, games, coach and profile","Authenticated or local demo"]],[35*mm,84*mm,45*mm]), Paragraph("Routing compatibility",styles["H2B"]), Paragraph("Web root now presents the landing page. The new /open gate restores the correct post-login behavior: signed-out people go to authentication, new users go to onboarding, and onboarded users go to the application tabs. Native iOS and Android root behavior remains unchanged.",styles["BodyB"]), Paragraph("Design language",styles["H2B"]), Paragraph("The landing uses Breaksy's supplied recovery illustration as a first-viewport brand signal, white editorial sections, restrained green accents, visible focus targets, and responsive layouts. The next content band remains visible beneath the hero at mobile and desktop widths.",styles["BodyB"]), PageBreak()]

story += title("2. Landing Page and Journal","A focused public presence rather than a generic marketing template.")
hero=ROOT/"frontend"/"assets"/"images"/"illustrations"/"recovery-buddies.jpg"
if hero.exists():
    img=Image(str(hero),width=164*mm,height=92*mm); story += [img, Spacer(1,4*mm)]
story += [table([["Element","Implementation"],["Hero","Full-bleed recovery illustration, literal Breaksy promise, two direct actions"],["Trust","Local-first, private controls, and non-competitive progress language"],["Feature story","Privacy, support, progress, craving plan, offline journal"],["Journal index","Six editorial cards with readable titles, descriptions, and reading times"],["Article pages","Canonical title/description, structured sections, medical-care disclaimer"],["Responsive QA","Desktop and 390 x 844 phone viewport inspected with zero browser errors"]],[42*mm,122*mm]), PageBreak()]

story += title("3. Search, GEO and LLM Discovery","Static HTML is generated at build time so crawlers receive content and metadata without executing the application.")
story += [table([["Output","Count / behavior"],["Programmatic guides","240 pages from 12 recovery topics x 20 real-life contexts"],["Editorial articles","6 long-form journal entries"],["Public sitemap","248 canonical public URLs"],["Static Expo output","285 total rendered routes including app and system routes"],["Structured data","Schema.org HowTo JSON-LD on every guide"],["Crawler controls","robots.txt allows public content and excludes admin/auth"],["LLM index","llms.txt describes product, primary resources, and safety scope"]],[50*mm,114*mm]), Paragraph("Content quality controls",styles["H2B"]), Paragraph("Every guide has a unique title, description, context statement, three concrete actions, a canonical URL, and an educational-care disclaimer. The generator uses bounded, reviewed topic/context data rather than unconstrained AI text at request time. No user data appears in public pages.",styles["BodyB"]), Paragraph("Technical basis",styles["H2B"]), Paragraph("Expo Router static rendering and generateStaticParams produce real HTML files. Vercel clean URLs serve each artifact directly. The previous catch-all SPA rewrite was removed so crawlers and link previews receive the correct route document.",styles["BodyB"]), PageBreak()]

story += title("4. Super Admin Analytics","A quiet operational dashboard adapted from the supplied MIT-licensed Monocharts visual language.")
story += [table([["Metric","Definition"],["DAU","Distinct signed-in users with an event since current UTC date"],["WAU","Distinct signed-in users over the most recent seven dates"],["MAU","Distinct signed-in users over the most recent thirty dates"],["Events today","Validated event records since current UTC date"],["Feature adoption","Event and distinct-user totals grouped by bounded feature key"],["Stickiness","DAU divided by MAU, shown as a rounded donut"],["Activity rhythm","Thirty-day event density matrix"]],[50*mm,114*mm]), Paragraph("Charts",styles["H2B"]), Paragraph("Rounded line, pill bar, donut, and heatmap components were reimplemented in react-native-svg. They retain the supplied Monocharts character while working across Expo web, iOS, and Android without adding a browser-only chart runtime.",styles["BodyB"]), Paragraph("Preview data",styles["H2B"]), Paragraph("The login screen offers a clearly labeled sample dashboard containing synthetic metrics only: DAU 138, WAU 614, MAU 1,842, and representative feature use. Preview mode never queries or exposes member records. Live mode requires an authenticated, allowlisted account.",styles["CalloutB"]), PageBreak()]

story += title("5. Analytics and Supabase Security","The database design is prepared as a migration and follows least-privilege access patterns.")
story += [table([["Control","Implementation"],["Event ownership","Authenticated inserts require auth.uid() = user_id"],["Read isolation","Clients receive no direct SELECT grant on raw analytics events"],["Admin membership","Email allowlist resides in private schema with all client grants revoked"],["Aggregate RPC","Security-definer function checks signed JWT email against private allowlist"],["Function access","PUBLIC and anon execution revoked; authenticated execution explicitly granted"],["Input bounds","Event/feature regex checks, route length cap, platform enum, JSON object check"],["Query performance","Time, user/time, and feature/time indexes support aggregate windows"],["Client resilience","At most 100 pending events retained locally; uploads silently retry"]],[45*mm,119*mm]), Paragraph("Prepared migration",styles["H2B"]), Paragraph("supabase/migrations/20260912142952_admin_analytics_content.sql creates the protected analytics model and allowlists admin@breaksy.app. It depends on the project's existing private schema migration and contains no service-role secret.",styles["BodyB"]), Paragraph("External blocker",styles["H2B"]), Paragraph("The configured host yrhjkzipdzycjevqepaf.supabase.co returns NXDOMAIN from both curl and the system resolver. Supabase CLI has no access token, and Codex MCP login fails at dynamic scope registration. Therefore no database mutation or working admin password was fabricated.",styles["CalloutB"]), PageBreak()]

story += title("6. Earlier Client Screenshot Fixes","The prior acceptance items remain in this release and are documented for client sign-off.")
story += [table([["Client request","Completed behavior"],["Community pictures and stories","Photo picker, preview/remove, image-only or captioned posts, signed media cards"],["Privacy switches overwrite each other","Functional state merge and serialized writes keep every option independent"],["Standing fox covers accessory fox","Foreground bitmap removed; one accessory-ready SVG companion remains"],["Selfie Delete and Close unreachable","Bounded, vertically scrollable detail modal with larger named action targets"],["Onboarding parity","Six-step personalized plan with local completion and queued cloud sync"],["Badges requested","Twenty-two streak, craving, and XP badges with locked/unlocked states"]],[60*mm,104*mm]), Paragraph("Acceptance statement",styles["H2B"]), Paragraph("All four screenshot-specific regressions are implemented in the current source and included in the deployed frontend bundle. Cloud-backed photo storage, normalized awards, and structured onboarding persistence still require the unapplied Supabase migration from the earlier release.",styles["CalloutB"]), PageBreak()]

story += title("7. Verification and Deployment","Automated checks and visual review were completed before production publication.")
story += [table([["Check","Result"],["Frontend TypeScript","Passed"],["Expo lint","Passed"],["Expo Doctor","18 / 18 checks passed"],["Backend TypeScript","Passed"],["Backend test suite","103 / 103 tests passed across 3 files"],["Backend build","Passed"],["Static web export","Passed; 285 routes"],["Responsive UI review","Landing desktop + phone, admin preview, journal"],["Browser console","Zero errors on inspected local surfaces"],["Production endpoints","Landing, blog, admin, sampled guide, sitemap, robots, llms all HTTP 200"]],[52*mm,112*mm]), Paragraph("Vercel release",styles["H2B"]), Paragraph("Canonical URL: https://breaksy-1.vercel.app. Deployment ID: dpl_Cr9ifgNwUoaGY21WGhyQpwwv8YRe. The build generated static HTML and deployed successfully to production.",styles["CalloutB"]), PageBreak()]

story += title("8. Handoff and Next Actions","Frontend delivery is complete. The remaining work requires a reachable Supabase project or corrected project URL.")
story += [table([["Priority","Action","Owner"],["1","Confirm the active Supabase project URL/ref; current configured hostname is NXDOMAIN","Project owner"],["2","Authenticate CLI/MCP and apply both pending migrations in order","Database admin"],["3","Run Supabase security and performance advisors; verify RLS allow/deny cases","Database admin"],["4","Create/confirm admin@breaksy.app, then test protected qb_admin_dashboard RPC","Project owner"],["5","Replace production localhost API URL with a deployed Fastify endpoint","Engineering"],["6","Run authenticated web/iOS/Android smoke tests and begin collecting real events","QA"]],[18*mm,118*mm,28*mm]), Paragraph("Admin credentials",styles["H2B"]), Paragraph("No password is supplied in this report because account creation did not reach Supabase. The attempted request failed before transmission due DNS resolution. Issuing an unverified credential would create a false and insecure handoff. Once the project resolves, provision the allowlisted account through Supabase Admin API or Dashboard and store the generated password in a password manager.",styles["CalloutB"]), Paragraph("Conclusion",styles["H2B"]), Paragraph("Breaksy now has a production-deployed public website, journal, 240-page search library, LLM discovery file, and polished admin analytics preview. The signed-user telemetry model and protected aggregate RPC are implemented and reviewed locally. Live Supabase analytics and a usable super-admin login remain blocked by external project connectivity, not by missing frontend or migration code.",styles["BodyB"])]

doc.build(story,onFirstPage=footer,onLaterPages=footer)
print(OUT)
