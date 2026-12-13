#!/usr/bin/env python3
"""Render the completed BloodLink paper in the EXACT format of the original
IEEE conference PDF (measured metrics replicated below)."""
import os
import re
from reportlab.lib.pagesizes import letter
from reportlab.lib.colors import black
from reportlab.lib.enums import TA_JUSTIFY, TA_CENTER, TA_LEFT
from reportlab.lib.styles import ParagraphStyle
from reportlab.platypus import (BaseDocTemplate, PageTemplate, Frame, Paragraph,
                                Spacer, Table, TableStyle, NextPageTemplate,
                                KeepTogether, Image as RLImage)
from PIL import Image as PILImage
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfbase.pdfmetrics import registerFontFamily

SRC = "/home/user/blood-link/paper/BloodLink_IEEE_Paper_Completed.md"
OUT = "/home/user/blood-link/paper/BloodLink_IEEE_Paper_Completed.pdf"
FDIR = "/home/user/blood-link/paper/fonts/"

pdfmetrics.registerFont(TTFont("Tinos", FDIR + "Tinos_400Regular.ttf"))
pdfmetrics.registerFont(TTFont("Tinos-Bold", FDIR + "Tinos_700Bold.ttf"))
pdfmetrics.registerFont(TTFont("Tinos-Italic", FDIR + "Tinos_400Regular_Italic.ttf"))
pdfmetrics.registerFont(TTFont("Tinos-BoldItalic", FDIR + "Tinos_700Bold_Italic.ttf"))
registerFontFamily("Tinos", normal="Tinos", bold="Tinos-Bold",
                   italic="Tinos-Italic", boldItalic="Tinos-BoldItalic")

# ---------------- measured geometry of the original PDF ----------------
PAGE_W, PAGE_H = 612.0, 792.0
M_SIDE, M_TOP, M_BOT = 44.6, 56.0, 56.0
TEXT_W = PAGE_W - 2 * M_SIDE          # 522.8
GAP = 16.0
COL_W = (TEXT_W - GAP) / 2.0          # 253.4
COL_X0 = [M_SIDE, M_SIDE + COL_W + GAP]
AVAIL_H = PAGE_H - M_TOP - M_BOT      # 680

def st(name, **kw):
    base = dict(fontName="Tinos", fontSize=10, leading=11.6,
                alignment=TA_JUSTIFY, spaceAfter=0)
    base.update(kw)
    return ParagraphStyle(name, **base)

S = {
    "title":    st("title", fontName="Tinos-Bold", fontSize=16, leading=19, alignment=TA_CENTER),
    "aname":    st("aname", alignment=TA_CENTER, leading=12),
    "aaffil":   st("aaffil", fontName="Tinos-Italic", fontSize=9, leading=10.5, alignment=TA_CENTER),
    "amail":    st("amail", fontSize=9, leading=10.5, alignment=TA_CENTER),
    "abstract": st("abstract"),
    "sect":     st("sect", fontName="Tinos-Bold", alignment=TA_CENTER, spaceBefore=9, spaceAfter=5),
    "sub":      st("sub", fontName="Tinos-BoldItalic", alignment=TA_LEFT, spaceBefore=9, spaceAfter=2),
    "body":     st("body", firstLineIndent=14.4),
    "num":      st("num", alignment=TA_LEFT, leftIndent=21.6, firstLineIndent=-14.4),
    "bullet":   st("bullet", alignment=TA_LEFT, leftIndent=21.6, firstLineIndent=-7.2, bulletIndent=14.4),
    "eq":       st("eq", fontName="Tinos-Italic", fontSize=9, leading=10.5, alignment=TA_CENTER, spaceBefore=4, spaceAfter=4),
    "cap":      st("cap", fontSize=9, leading=10.5, alignment=TA_CENTER),
    "cell":     st("cell", fontSize=8, leading=9.5, alignment=TA_LEFT),
    "cellh":    st("cellh", fontName="Tinos-Bold", fontSize=8, leading=9.5, alignment=TA_LEFT),
    "ref":      st("ref", fontSize=9, leading=10.4, alignment=TA_LEFT,
                   leftIndent=18.1, firstLineIndent=-18.1, spaceAfter=3),
    "code":     st("code", alignment=TA_LEFT, fontName="Courier", fontSize=7.6,
                   leading=9.4, spaceBefore=3, spaceAfter=3),
    "figcap":   st("figcap", alignment=TA_CENTER, spaceBefore=2, spaceAfter=7,
                   fontSize=9, leading=10.8),
}

def esc(t):
    return t.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")

def inline(t):
    t = esc(t)
    t = re.sub(r"`([^`]+)`", r'<font face="Courier">\1</font>', t)
    t = re.sub(r"\*\*(.+?)\*\*", r"<b>\1</b>", t)
    # markdown links: [text](url) -> clickable anchor (reportlab supports <a>);
    # the URL may contain one level of balanced parentheses (e.g. IDOSI issue pages)
    t = re.sub(r"\[([^\]\s]+)\]\((https?://(?:[^()\s]|\([^()\s]*\))+)\)",
               r'<a href="\2">\1</a>', t)
    return t

# ---------------- parse the markdown ----------------
lines = open(SRC).read().split("\n")

title = lines[0].lstrip("# ").strip()

# author blocks (separated by blank lines) until first '## '
blocks, cur = [], []
for ln in lines[1:]:
    if ln.startswith("## "):
        break
    if ln.strip():
        cur.append(ln.strip())
    elif cur:
        blocks.append(cur)
        cur = []
if cur:
    blocks.append(cur)

authors = []
for b in blocks:
    name = b[0].strip("*")
    email = next((x for x in b if "@" in x), "")
    affil = [x for x in b[1:] if x != email]
    authors.append((name, affil, email))

def author_cell(author):
    name, affil, email = author
    out = [Paragraph(esc(name), S["aname"])]
    for a in affil:
        out.append(Paragraph(esc(a), S["aaffil"]))
    out.append(Paragraph(esc(email), S["amail"]))
    return out

author_tbl = Table([[author_cell(authors[0]), author_cell(authors[1])]],
                   colWidths=[TEXT_W / 2.0, TEXT_W / 2.0])
author_tbl.setStyle(TableStyle([
    ("VALIGN", (0, 0), (-1, -1), "TOP"),
    ("LEFTPADDING", (0, 0), (-1, -1), 0),
    ("RIGHTPADDING", (0, 0), (-1, -1), 0),
    ("TOPPADDING", (0, 0), (-1, -1), 0),
    ("BOTTOMPADDING", (0, 0), (-1, -1), 0),
]))

# head section flowables (full width): title + authors + abstract + keywords
head_flow = [Paragraph(esc(title), S["title"]), Spacer(0, 12), author_tbl, Spacer(0, 18)]

kw_h = abs_h = 0
for ln in lines:
    if ln.startswith("## Abstract—"):
        abs_para = Paragraph("<b>Abstract — </b>" + inline(ln[len("## Abstract—"):]), S["abstract"])
    elif ln.startswith("## Keywords—"):
        kw_para = Paragraph("<b>Keywords — </b><i>" + inline(ln[len("## Keywords—"):]) + "</i>", S["keywords" if "keywords" in S else "abstract"])

_, h1 = head_flow[0].wrap(TEXT_W, 1000)
_, h2 = author_tbl.wrap(TEXT_W, 1000)
_, h3 = abs_para.wrap(TEXT_W, 1000)
_, h4 = kw_para.wrap(TEXT_W, 1000)
HEAD_H = h1 + 12 + h2 + 18 + h3 + 8 + h4 + 10

# body flowables
story = [Paragraph(esc(title), S["title"]), Spacer(0, 12), author_tbl, Spacer(0, 18),
         abs_para, Spacer(0, 8), kw_para, Spacer(0, 10),
         NextPageTemplate("Later")]

EQ_RE = re.compile(r"\(\d\)\s*$")
i = 0
body_start = 0
for k, l in enumerate(lines):
    if l.startswith("## ") and not (l.startswith("## Abstract") or l.startswith("## Keywords")):
        body_start = k
        break
table_no = 0
pending_caption = None
pending_group = []
buf = []
in_table = False

def flush_table():
    global buf, in_table, table_no, pending_caption, pending_group
    rows = buf
    buf, in_table = [], False
    ncols = max(len(r) for r in rows)
    data = []
    for ri, row in enumerate(rows):
        row = row + [""] * (ncols - len(row))
        data.append([Paragraph(inline(c), S["cellh"] if ri == 0 else S["cell"]) for c in row])
    # column widths from content (header row measured in bold, like it renders)
    widths = [0.0] * ncols
    for ri, row in enumerate(rows):
        row = row + [""] * (ncols - len(row))
        fnt = "Tinos-Bold" if ri == 0 else "Tinos"
        for j, c in enumerate(row):
            widths[j] = max(widths[j], pdfmetrics.stringWidth(c.replace("**", ""), fnt, 8) + 12)
    scale = min(1.0, COL_W / sum(widths))
    widths = [w * scale for w in widths]
    t = Table(data, colWidths=widths, repeatRows=1, hAlign="CENTER")
    t.setStyle(TableStyle([
        ("GRID", (0, 0), (-1, -1), 0.5, black),
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("LEFTPADDING", (0, 0), (-1, -1), 4),
        ("RIGHTPADDING", (0, 0), (-1, -1), 4),
        ("TOPPADDING", (0, 0), (-1, -1), 3),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 3),
    ]))
    if pending_caption is not None:
        story.append(KeepTogether(pending_group + pending_caption + [Spacer(0, 4), t, Spacer(0, 6)]))
        pending_caption = None
        pending_group = []
    else:
        story.append(t)
        story.append(Spacer(0, 6))

def is_eq(ln):
    return bool(EQ_RE.search(ln)) and ("=" in ln or " → " in ln)

i = body_start
in_code = False
code_buf = []
while i < len(lines):
    ln = lines[i]
    stripped = ln.strip()

    # fenced code blocks (pseudocode)
    if stripped.startswith("```"):
        if in_code:
            in_code = False
            if pending_group:
                story.append(KeepTogether(pending_group)); pending_group = []
            code_text = "<br/>".join(esc(c) if c.strip() else "&nbsp;" for c in code_buf)
            story.append(Paragraph(code_text, S["code"]))
            story.append(Spacer(0, 4))
            code_buf = []
        else:
            in_code = True
            code_buf = []
        i += 1
        continue
    if in_code:
        code_buf.append(ln.rstrip())
        i += 1
        continue

    # image with caption: ![caption](path)
    if stripped.startswith("!["):
        m = re.match(r"!\[(.*?)\]\((.*?)\)", stripped)
        if m:
            cap, path = m.group(1), m.group(2)
            if not path.startswith("/"):
                path = os.path.join(os.path.dirname(SRC), path)
            if os.path.exists(path):
                iw, ih = PILImage.open(path).size
                h = COL_W * ih / float(iw)
                img = RLImage(path, width=COL_W, height=h)
                fl = [img, Paragraph(esc(cap), S["figcap"])]
                if pending_group:
                    story.append(KeepTogether(pending_group + fl)); pending_group = []
                else:
                    story.append(KeepTogether(fl))
            i += 1
            continue

    if stripped.startswith("|"):
        cells = [c.strip() for c in stripped.strip("|").split("|")]
        if all(re.fullmatch(r":?-{3,}:?", c) for c in cells):
            i += 1
            continue
        buf.append(cells)
        in_table = True
        i += 1
        continue
    elif in_table:
        flush_table()

    if not stripped or stripped.startswith("# ") or stripped.startswith("## Abstract") or stripped.startswith("## Keywords"):
        i += 1
        continue

    if stripped.startswith("## "):
        pending_group.append(Paragraph(esc(stripped[3:].upper()), S["sect"]))
    elif stripped.startswith("### "):
        pending_group.append(Paragraph(inline(stripped[4:]), S["sub"]))
    elif re.match(r"^## ", stripped):
        pass
    elif stripped.startswith("**TABLE"):
        cap = stripped.strip("*")
        parts = cap.split(" — ", 1)
        group = [Paragraph(esc(parts[0].strip()), S["cap"])]
        if len(parts) > 1:
            group.append(Paragraph(esc(parts[1].strip()), S["cap"]))
        pending_caption = group  # attach to the table that follows
    elif is_eq(stripped):
        # group consecutive equation lines
        eq_lines = [stripped]
        while i + 1 < len(lines) and is_eq(lines[i + 1].strip()):
            i += 1
            eq_lines.append(lines[i].strip())
        para = Paragraph("<br/>".join(esc(x) for x in eq_lines), S["eq"])
        if pending_group:
            story.append(KeepTogether(pending_group + [para]))
            pending_group = []
        else:
            story.append(para)
    elif re.match(r"^\d+\.\s", stripped):
        para = Paragraph(inline(stripped), S["num"])
        if pending_group:
            story.append(KeepTogether(pending_group + [para]))
            pending_group = []
        else:
            story.append(para)
    elif stripped.startswith("- "):
        para = Paragraph(inline(stripped[2:]), S["bullet"], bulletText="•")
        if pending_group:
            story.append(KeepTogether(pending_group + [para]))
            pending_group = []
        else:
            story.append(para)
    elif re.match(r"^\[\d+\]\s", stripped):
        para = Paragraph(inline(stripped), S["ref"])
        if pending_group:
            story.append(KeepTogether(pending_group + [para]))
            pending_group = []
        else:
            story.append(para)
    else:
        para = Paragraph(inline(stripped), S["body"])
        if pending_group:
            story.append(KeepTogether(pending_group + [para]))
            pending_group = []
        else:
            story.append(para)
    i += 1

if in_table and buf:
    flush_table()

# ---------------- document template ----------------
class Doc(BaseDocTemplate):
    pass

doc = Doc(OUT, pagesize=letter, leftMargin=M_SIDE, rightMargin=M_SIDE,
          topMargin=M_TOP, bottomMargin=M_BOT,
          title="BloodLink: A Full-Stack Role-Based Platform for Donor Matching and Emergency Blood Request Management",
          author="Gajula Siri Chandana; Sirasuvada Sravan Kumar")

col_h_first = AVAIL_H - HEAD_H
f_head = Frame(M_SIDE, PAGE_H - M_TOP - HEAD_H, TEXT_W, HEAD_H,
               leftPadding=0, rightPadding=0, topPadding=0, bottomPadding=0, showBoundary=0)
f_c1a = Frame(COL_X0[0], M_BOT, COL_W, col_h_first, leftPadding=0, rightPadding=0, topPadding=0, bottomPadding=0)
f_c2a = Frame(COL_X0[1], M_BOT, COL_W, col_h_first, leftPadding=0, rightPadding=0, topPadding=0, bottomPadding=0)
f_c1 = Frame(COL_X0[0], M_BOT, COL_W, AVAIL_H, leftPadding=0, rightPadding=0, topPadding=0, bottomPadding=0)
f_c2 = Frame(COL_X0[1], M_BOT, COL_W, AVAIL_H, leftPadding=0, rightPadding=0, topPadding=0, bottomPadding=0)

doc.addPageTemplates([
    PageTemplate(id="First", frames=[f_head, f_c1a, f_c2a]),
    PageTemplate(id="Later", frames=[f_c1, f_c2]),
])

doc.build(story)
print("saved", OUT)
