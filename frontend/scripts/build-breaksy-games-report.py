from pathlib import Path

from reportlab.lib.colors import HexColor
from reportlab.lib.pagesizes import A4
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfgen import canvas
from reportlab.lib.utils import ImageReader


ROOT = Path(__file__).resolve().parents[1]
SHOTS = ROOT / "docs" / "screenshots"
OUTPUT = ROOT.parent / "output" / "pdf" / "Breaksy_Premium_Games_Report.pdf"
FONT = ROOT / "assets" / "fonts" / "PlusJakartaSans-Regular.ttf"

W, H = A4
INK = HexColor("#14231F")
MUTED = HexColor("#66746F")
GREEN = HexColor("#16856F")
MINT = HexColor("#DFF5EE")
BLUE = HexColor("#3977B8")
PURPLE = HexColor("#8B5CB3")
ORANGE = HexColor("#D66B3D")
PAPER = HexColor("#F7FAF9")


def setup_fonts():
    pdfmetrics.registerFont(TTFont("Breaksy", str(FONT)))


def footer(pdf, number):
    pdf.setStrokeColor(HexColor("#DCE5E1"))
    pdf.line(42, 30, W - 42, 30)
    pdf.setFillColor(MUTED)
    pdf.setFont("Breaksy", 8)
    pdf.drawString(42, 17, "BREAKSY PREMIUM GAME REBUILD")
    pdf.drawRightString(W - 42, 17, f"{number:02d}")


def page_header(pdf, kicker, title, subtitle=None):
    pdf.setFillColor(GREEN)
    pdf.setFont("Breaksy", 9)
    pdf.drawString(42, H - 50, kicker.upper())
    pdf.setFillColor(INK)
    pdf.setFont("Breaksy", 24)
    pdf.drawString(42, H - 82, title)
    if subtitle:
        pdf.setFillColor(MUTED)
        pdf.setFont("Breaksy", 10)
        pdf.drawString(42, H - 101, subtitle)


def draw_image_fit(pdf, path, x, y, width, height, radius=8):
    image = ImageReader(str(path))
    iw, ih = image.getSize()
    scale = min(width / iw, height / ih)
    dw, dh = iw * scale, ih * scale
    dx, dy = x + (width - dw) / 2, y + (height - dh) / 2
    pdf.saveState()
    clip = pdf.beginPath()
    clip.roundRect(x, y, width, height, radius)
    pdf.clipPath(clip, stroke=0, fill=0)
    pdf.drawImage(image, dx, dy, dw, dh, preserveAspectRatio=True, mask="auto")
    pdf.restoreState()
    pdf.setStrokeColor(HexColor("#D9E3DF"))
    pdf.roundRect(x, y, width, height, radius, stroke=1, fill=0)


def wrap(pdf, text, x, y, width, size=10, leading=15, color=MUTED):
    words = text.split()
    lines, line = [], ""
    for word in words:
        candidate = f"{line} {word}".strip()
        if pdf.stringWidth(candidate, "Breaksy", size) <= width:
            line = candidate
        else:
            lines.append(line)
            line = word
    if line:
        lines.append(line)
    pdf.setFillColor(color)
    pdf.setFont("Breaksy", size)
    for item in lines:
        pdf.drawString(x, y, item)
        y -= leading
    return y


def bullets(pdf, items, x, y, width):
    for item in items:
        pdf.setFillColor(GREEN)
        pdf.circle(x + 3, y + 3, 2.5, fill=1, stroke=0)
        y = wrap(pdf, item, x + 14, y, width - 14, 9.5, 14, INK) - 7
    return y


def stat(pdf, x, y, value, label, color=GREEN):
    pdf.setFillColor(HexColor("#FFFFFF"))
    pdf.roundRect(x, y, 112, 67, 8, fill=1, stroke=0)
    pdf.setFillColor(color)
    pdf.setFont("Breaksy", 22)
    pdf.drawString(x + 12, y + 34, value)
    pdf.setFillColor(MUTED)
    pdf.setFont("Breaksy", 8.5)
    pdf.drawString(x + 12, y + 16, label.upper())


def evidence_page(pdf, number, title, accent, image_name, mechanic, details):
    pdf.setFillColor(PAPER)
    pdf.rect(0, 0, W, H, fill=1, stroke=0)
    page_header(pdf, "Live gameplay evidence", title, mechanic)
    draw_image_fit(pdf, SHOTS / image_name, 42, 190, 265, 520)
    pdf.setFillColor(accent)
    pdf.roundRect(330, 602, 220, 108, 10, fill=1, stroke=0)
    pdf.setFillColor(HexColor("#FFFFFF"))
    pdf.setFont("Breaksy", 9)
    pdf.drawString(346, 680, "DISTINCT GAME LOOP")
    pdf.setFont("Breaksy", 16)
    pdf.drawString(346, 651, title)
    wrap(pdf, mechanic, 346, 630, 185, 9, 13, HexColor("#FFFFFF"))
    pdf.setFillColor(INK)
    pdf.setFont("Breaksy", 14)
    pdf.drawString(330, 570, "What changed")
    bullets(pdf, details, 330, 545, 220)
    footer(pdf, number)
    pdf.showPage()


def build():
    setup_fonts()
    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    pdf = canvas.Canvas(str(OUTPUT), pagesize=A4)
    pdf.setTitle("Breaksy Premium Games Implementation Report")

    # 1 - Cover
    pdf.setFillColor(HexColor("#103A32"))
    pdf.rect(0, 0, W, H, fill=1, stroke=0)
    pdf.setFillColor(HexColor("#8CE1C5"))
    pdf.setFont("Breaksy", 10)
    pdf.drawString(48, H - 62, "PRODUCT IMPLEMENTATION REPORT")
    pdf.setFillColor(HexColor("#FFFFFF"))
    pdf.setFont("Breaksy", 38)
    pdf.drawString(48, H - 112, "Breaksy")
    pdf.setFont("Breaksy", 24)
    pdf.drawString(48, H - 148, "Premium games and companion rebuild")
    wrap(pdf, "Four distinct Three.js recovery games, Android and iOS delivery, a redesigned fox companion, and production verification.", 48, H - 180, 350, 12, 18, HexColor("#D9F4EB"))
    draw_image_fit(pdf, SHOTS / "03-fox-companion.png", 315, 70, 235, 505, 14)
    pdf.setFillColor(HexColor("#8CE1C5"))
    pdf.setFont("Breaksy", 9)
    pdf.drawString(48, 72, "PRODUCTION BUILD - SEPTEMBER 2026")
    footer(pdf, 1)
    pdf.showPage()

    # 2 - Summary
    pdf.setFillColor(PAPER)
    pdf.rect(0, 0, W, H, fill=1, stroke=0)
    page_header(pdf, "Executive summary", "A real product pass, not a reskin")
    pdf.setFillColor(MINT)
    pdf.roundRect(42, 565, W - 84, 140, 12, fill=1, stroke=0)
    wrap(pdf, "The previous shared game loop was replaced with four purpose-built interactions. Breaksy now exposes Play beside Journey, runs the same game document in web and native WebViews, and uses a premium companion asset with a resilient SVG fallback.", 62, 670, W - 124, 13, 20, INK)
    stat(pdf, 42, 465, "4", "distinct 3D games")
    stat(pdf, 165, 465, "3", "supported platforms", BLUE)
    stat(pdf, 288, 465, "18/18", "Expo doctor checks", PURPLE)
    stat(pdf, 411, 465, "0", "browser console errors", ORANGE)
    pdf.setFillColor(INK)
    pdf.setFont("Breaksy", 15)
    pdf.drawString(42, 420, "Delivered")
    bullets(pdf, [
        "Breaksy identity across Expo metadata, authentication, sharing, premium, home, profile, and API-facing copy.",
        "Play tab immediately beside Journey, while preserving the direct /games route.",
        "Responsive PBR scenes with ACES tone mapping, shadows, touch, pointer, keyboard, pause, sound, particles, HUDs, and result flows.",
        "Android and iOS WebView bridge with loading, error, retry, navigation restrictions, and validated completion messages.",
        "Daily game reward caps, persistent high scores, reduced-motion support, and GPU cleanup on restarts.",
    ], 46, 392, W - 92)
    footer(pdf, 2)
    pdf.showPage()

    # 3 - Hub
    pdf.setFillColor(PAPER)
    pdf.rect(0, 0, W, H, fill=1, stroke=0)
    page_header(pdf, "Navigation and discovery", "Play now lives beside Journey")
    draw_image_fit(pdf, SHOTS / "09b-play-tab.png", 42, 115, 255, 610)
    pdf.setFillColor(INK)
    pdf.setFont("Breaksy", 15)
    pdf.drawString(325, 675, "Game hub")
    bullets(pdf, [
        "A dedicated bottom-tab destination makes daily play discoverable without burying it in profile menus.",
        "Each card has its own color, benefit statement, duration, and launch target.",
        "The hub remains usable as a direct route for home actions and deep links.",
        "Cards and navigation scale from 390 px phone layouts to desktop without nested decorative panels.",
    ], 329, 645, 220)
    pdf.setFillColor(MINT)
    pdf.roundRect(325, 300, 225, 150, 10, fill=1, stroke=0)
    pdf.setFillColor(GREEN)
    pdf.setFont("Breaksy", 10)
    pdf.drawString(342, 418, "PLATFORM DELIVERY")
    wrap(pdf, "Web uses an iframe with same-origin assets. Android and iOS use react-native-webview with a restricted Breaksy asset origin and native completion messaging.", 342, 392, 190, 10, 15, INK)
    footer(pdf, 3)
    pdf.showPage()

    # 4 - Fox
    pdf.setFillColor(PAPER)
    pdf.rect(0, 0, W, H, fill=1, stroke=0)
    page_header(pdf, "Companion redesign", "A mascot with presence and material quality")
    draw_image_fit(pdf, SHOTS / "03-fox-companion.png", 42, 115, 255, 610)
    pdf.setFillColor(INK)
    pdf.setFont("Breaksy", 15)
    pdf.drawString(325, 675, "Premium companion system")
    bullets(pdf, [
        "High-detail 3D fox render with tactile fur, scarf material, cinematic light, and authored proportions.",
        "Mood-aware copy, status treatment, accessory rail, evolution progress, coins, and companion XP remain functional.",
        "A code-native SVG fox remains available as a resilient fallback and supports explicit wardrobe overlays.",
        "Float motion respects the operating system reduced-motion setting.",
    ], 329, 645, 220)
    footer(pdf, 4)
    pdf.showPage()

    evidence_page(pdf, 5, "Craving Crusher", GREEN, "10-smoking-game.png", "Aim at trigger crystals and release measured breath pulses.", [
        "Pointer and touch aiming with a visible focus reticle.",
        "Trigger crystals, restorative breath rings, combo scoring, and breath-energy management.",
        "Low-poly canyon staging, emissive materials, particles, and cinematic fog.",
    ])
    evidence_page(pdf, 6, "Clear Path", BLUE, "11-alcohol-game.png", "Steer a skiff through clear-water gates and away from undertow.", [
        "Continuous lateral steering designed for one-thumb mobile play.",
        "Hydration pickups, route gates, undertow hazards, and a timed clarity boost.",
        "Water corridor, lit gates, current feedback, and distinct blue environment art direction.",
    ])
    evidence_page(pdf, 7, "Cloud Cleanse", PURPLE, "../../tmp/pdfs/vaping-report.jpg", "Shape airflow and dissolve volumetric haze around a purifier.", [
        "Drag-to-position plus hold-to-cleanse creates a separate two-part control loop.",
        "Cloud health, purifier energy recovery, particle feedback, and spatial clearing.",
        "Top-down studio composition with layered cloud volumes and airflow rings.",
    ])
    evidence_page(pdf, 8, "Focus Orbit", ORANGE, "13-phone-game.png", "Protect a calm orbit, collect focus stars, and deflect notifications.", [
        "Circular orbital navigation instead of lane movement.",
        "Collectible stars, incoming notification hazards, and a rechargeable focus shield.",
        "Planet atmosphere, emissive satellite, orbital tracks, and deep-space staging.",
    ])

    # 9 - QA and release
    pdf.setFillColor(PAPER)
    pdf.rect(0, 0, W, H, fill=1, stroke=0)
    page_header(pdf, "Release validation", "Production evidence and remaining boundary")
    draw_image_fit(pdf, SHOTS / "19-game-desktop.png", 42, 410, W - 84, 290)
    pdf.setFillColor(INK)
    pdf.setFont("Breaksy", 14)
    pdf.drawString(42, 375, "Automated verification")
    bullets(pdf, [
        "TypeScript compilation passed with no errors.",
        "Expo lint passed and Expo Doctor passed all 18 checks.",
        "Web export completed successfully with local game assets and vendored Three.js.",
        "Production route suite passed at https://breaksy-1.vercel.app with zero console errors.",
        "All four 390 x 774 WebGL canvases passed 7 of 7 color samples; desktop rendered at 1366 x 830.",
    ], 46, 350, W - 92)
    pdf.setFillColor(HexColor("#FFF4DE"))
    pdf.roundRect(42, 78, W - 84, 82, 8, fill=1, stroke=0)
    pdf.setFillColor(ORANGE)
    pdf.setFont("Breaksy", 9)
    pdf.drawString(58, 135, "RELEASE NOTE")
    wrap(pdf, "Native code paths are implemented and SDK-compatible, but this environment did not run physical Android or iOS hardware. Native game assets are fetched from the pinned Breaksy production host, so first launch requires connectivity.", 58, 115, W - 116, 9, 14, INK)
    footer(pdf, 9)
    pdf.save()


if __name__ == "__main__":
    build()
    print(OUTPUT)
