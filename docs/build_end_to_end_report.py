from pathlib import Path
import re

from reportlab.lib import colors
from reportlab.lib.enums import TA_CENTER
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import PageBreak, Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle


ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "docs/BREAKSY_END_TO_END_IMPLEMENTATION_REPORT_2026-09-18.md"
OUTPUT = ROOT / "output/pdf/Breaksy_End_to_End_Implementation_Report_2026-09-18.pdf"

GREEN = colors.HexColor("#137F6D")
NAVY = colors.HexColor("#15323B")
MINT = colors.HexColor("#EAF7F3")
BLUE = colors.HexColor("#4773B8")
LIGHT = colors.HexColor("#F5F8F7")
MID = colors.HexColor("#637471")
LINE = colors.HexColor("#DCE7E3")

for name, path in (
    ("BreaksySans", "/System/Library/Fonts/Supplemental/Arial.ttf"),
    ("BreaksySansBold", "/System/Library/Fonts/Supplemental/Arial Bold.ttf"),
):
    if Path(path).exists():
        pdfmetrics.registerFont(TTFont(name, path))

REGULAR = "BreaksySans" if "BreaksySans" in pdfmetrics.getRegisteredFontNames() else "Helvetica"
BOLD = "BreaksySansBold" if "BreaksySansBold" in pdfmetrics.getRegisteredFontNames() else "Helvetica-Bold"

styles = getSampleStyleSheet()
styles.add(ParagraphStyle(name="CoverTitle", fontName=BOLD, fontSize=30, leading=34, textColor=NAVY, alignment=TA_CENTER, spaceAfter=10))
styles.add(ParagraphStyle(name="CoverSub", fontName=REGULAR, fontSize=12, leading=18, textColor=MID, alignment=TA_CENTER))
styles.add(ParagraphStyle(name="H1x", fontName=BOLD, fontSize=22, leading=27, textColor=NAVY, spaceAfter=12))
styles.add(ParagraphStyle(name="Bodyx", fontName=REGULAR, fontSize=9.4, leading=14, textColor=NAVY, spaceAfter=7))
styles.add(ParagraphStyle(name="Bulletx", fontName=REGULAR, fontSize=9.2, leading=13.3, textColor=NAVY, leftIndent=12, firstLineIndent=-8, spaceAfter=4))
styles.add(ParagraphStyle(name="Smallx", fontName=REGULAR, fontSize=7.7, leading=10, textColor=NAVY))
styles.add(ParagraphStyle(name="Kicker", fontName=BOLD, fontSize=9, leading=12, textColor=GREEN, alignment=TA_CENTER, spaceAfter=12))


def inline(value: str) -> str:
    value = re.sub(r"\*\*(.*?)\*\*", r"<b>\1</b>", value)
    value = re.sub(r"`([^`]+)`", r'<font name="Courier">\1</font>', value)
    for url in re.findall(r"https?://[^\s]+", value):
        value = value.replace(url, f'<link href="{url}" color="#4773B8">{url}</link>')
    return value


def report_table(rows: list[list[Paragraph]]) -> Table:
    table = Table(rows, colWidths=[78 * mm, 78 * mm], repeatRows=1)
    table.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, 0), GREEN),
        ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
        ("FONTNAME", (0, 0), (-1, 0), BOLD),
        ("GRID", (0, 0), (-1, -1), 0.5, LINE),
        ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, LIGHT]),
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("LEFTPADDING", (0, 0), (-1, -1), 6),
        ("RIGHTPADDING", (0, 0), (-1, -1), 6),
        ("TOPPADDING", (0, 0), (-1, -1), 4),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
    ]))
    return table


story = [
    Spacer(1, 28 * mm),
    Paragraph("BREAKSY", styles["Kicker"]),
    Paragraph("End-to-End<br/>Implementation Report", styles["CoverTitle"]),
    Spacer(1, 6 * mm),
    Paragraph("Authentication, recovery journey, privacy, coaching, gamification, games, production API, and deployment verification", styles["CoverSub"]),
    Spacer(1, 17 * mm),
]

cover = Table([
    [Paragraph("<b>Delivery status</b><br/>Implemented, integrated, tested, and deployed", styles["Bodyx"])],
    [Paragraph('<b>Production app</b><br/><link href="https://breaksy-1.vercel.app" color="#4773B8">breaksy-1.vercel.app</link>', styles["Bodyx"])],
    [Paragraph('<b>Production API</b><br/><link href="https://breaksy-api.vercel.app" color="#4773B8">breaksy-api.vercel.app</link>', styles["Bodyx"])],
], colWidths=[150 * mm])
cover.setStyle(TableStyle([
    ("BACKGROUND", (0, 0), (-1, -1), MINT), ("BOX", (0, 0), (-1, -1), 1, GREEN),
    ("INNERGRID", (0, 0), (-1, -1), 0.5, LINE), ("LEFTPADDING", (0, 0), (-1, -1), 12),
    ("RIGHTPADDING", (0, 0), (-1, -1), 12), ("TOPPADDING", (0, 0), (-1, -1), 9),
    ("BOTTOMPADDING", (0, 0), (-1, -1), 9),
]))
story.extend([cover, Spacer(1, 22 * mm), Paragraph("Prepared 18 September 2026", styles["CoverSub"]), PageBreak()])

forced_pages = {
    "2. Notifications", "5. Endless Runner Games", "8. Fox Companion and Wardrobe",
    "11. Competitor Benchmark", "13. Verification Evidence", "Changed Areas",
}
table_rows: list[list[Paragraph]] = []

for raw in SOURCE.read_text(encoding="utf-8").splitlines():
    line = raw.rstrip()
    if line.startswith("# Breaksy End-to-End") or line.startswith("**Date:") or line.startswith("**Application:") or line.startswith("**Production"):
        continue
    if line.startswith("|"):
        cells = [cell.strip() for cell in line.strip("|").split("|")]
        if not all(set(cell) <= set("-: ") for cell in cells):
            table_rows.append([Paragraph(inline(cell), styles["Smallx"]) for cell in cells])
        continue
    if table_rows:
        story.extend([report_table(table_rows), Spacer(1, 4 * mm)])
        table_rows = []
    if not line:
        story.append(Spacer(1, 2.5 * mm))
    elif line.startswith("## "):
        heading = line[3:]
        if heading in forced_pages:
            story.append(PageBreak())
        story.append(Paragraph(inline(heading), styles["H1x"]))
    elif line.startswith("- "):
        story.append(Paragraph("- " + inline(line[2:]), styles["Bulletx"]))
    else:
        story.append(Paragraph(inline(line), styles["Bodyx"]))

if table_rows:
    story.append(report_table(table_rows))


def decorate(canvas, doc):
    canvas.saveState()
    width, height = A4
    if doc.page > 1:
        canvas.setStrokeColor(LINE)
        canvas.line(20 * mm, height - 15 * mm, width - 20 * mm, height - 15 * mm)
        canvas.setFont(REGULAR, 7.5)
        canvas.setFillColor(MID)
        canvas.drawString(20 * mm, height - 11 * mm, "BREAKSY  |  IMPLEMENTATION REPORT")
        canvas.drawRightString(width - 20 * mm, 10 * mm, str(doc.page))
    canvas.restoreState()


OUTPUT.parent.mkdir(parents=True, exist_ok=True)
document = SimpleDocTemplate(str(OUTPUT), pagesize=A4, rightMargin=20 * mm, leftMargin=20 * mm, topMargin=21 * mm, bottomMargin=18 * mm, title="Breaksy End-to-End Implementation Report", author="Codex")
document.build(story, onFirstPage=decorate, onLaterPages=decorate)
print(OUTPUT)
