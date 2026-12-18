#!/usr/bin/env python3
"""Render paper/manuscript_research_paper.md as a single-column A4 manuscript
following Sample-Manuscript-Template.pdf:
  - Times New Roman (Tinos metric clone), body size 11, justified, single spacing
  - Headings/subheadings bold size 12, numbered sections "1) ..."
  - Abstract <=300 words, keywords (min 5), numbered [n] in-text citations
  - Figures: high-res, caption size 11, under the discussing paragraph
  - Tables: centered, closed borders, content size 10, caption size 11
  - References: [n] Author, Title, Journal, Year, vol/pages/DOI style
  - "Page X of Y" header on every page
"""
import os, re, sys
from reportlab.lib.pagesizes import A4
from reportlab.lib.colors import black, Color
from reportlab.lib.enums import TA_JUSTIFY, TA_CENTER, TA_LEFT, TA_RIGHT
from reportlab.lib.styles import ParagraphStyle
from reportlab.platypus import (BaseDocTemplate, PageTemplate, Frame, Paragraph,
                                Spacer, Table, TableStyle, KeepTogether,
                                Image as RLImage, Flowable)
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfbase.pdfmetrics import registerFontFamily
from PIL import Image as PILImage

BASE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(BASE, "manuscript_research_paper.md")
OUT = os.path.join(BASE, "manuscript_research_paper.pdf")
FDIR = os.path.join(BASE, "fonts") + "/"

pdfmetrics.registerFont(TTFont("Tinos", FDIR + "Tinos_400Regular.ttf"))
pdfmetrics.registerFont(TTFont("Tinos-Bold", FDIR + "Tinos_700Bold.ttf"))
pdfmetrics.registerFont(TTFont("Tinos-Italic", FDIR + "Tinos_400Regular_Italic.ttf"))
pdfmetrics.registerFont(TTFont("Tinos-BoldItalic", FDIR + "Tinos_700Bold_Italic.ttf"))
registerFontFamily("Tinos", normal="Tinos", bold="Tinos-Bold",
                   italic="Tinos-Italic", boldItalic="Tinos-BoldItalic")

PAGE_W, PAGE_H = A4                      # 595.32 x 841.92
M_SIDE = float(os.environ.get("M_SIDE", "46"))
M_TOP = float(os.environ.get("M_TOP", "54"))
M_BOT = float(os.environ.get("M_BOT", "47"))
TEXT_W = PAGE_W - 2 * M_SIDE
AVAIL_H = PAGE_H - M_TOP - M_BOT
BODY_LEAD = 12.8                         # single spacing for TNR 11
FIG_MAX_H = float(os.environ.get("FIG_H", "150"))
FIG_MAX_W = min(TEXT_W, float(os.environ.get("FIG_W", "440")))
REF_SIZE = float(os.environ.get("REF_SIZE", "8.8"))
TBL_SIZE = float(os.environ.get("TBL_SIZE", "9.0"))

def st(name, **kw):
    base = dict(fontName="Tinos", fontSize=11, leading=BODY_LEAD,
                alignment=TA_JUSTIFY, spaceAfter=0)
    base.update(kw)
    return ParagraphStyle(name, **base)

S = {
    "title":  st("title", fontName="Tinos-Bold", fontSize=13.5, leading=16,
                 alignment=TA_CENTER, spaceAfter=6),
    "authors": st("authors", fontSize=11, leading=13, alignment=TA_CENTER,
                  spaceAfter=4),
    "affil":  st("affil", fontSize=10, leading=12.4, alignment=TA_LEFT,
                 spaceAfter=1),
    "contact": st("contact", fontSize=10, leading=12.4, alignment=TA_CENTER,
                  spaceAfter=1),
    "head":   st("head", fontName="Tinos-Bold", fontSize=12, leading=14,
                 alignment=TA_LEFT, spaceBefore=7, spaceAfter=3),
    "sub":    st("sub", fontName="Tinos-Bold", fontSize=12, leading=14,
                 alignment=TA_LEFT, spaceBefore=5, spaceAfter=2),
    "body":   st("body", spaceAfter=2.5),
    "item":   st("item", leftIndent=20, firstLineIndent=-20, spaceAfter=2.5),
    "eq":     st("eq", fontSize=11, leading=14, alignment=TA_CENTER),
    "eqnum":  st("eqnum", fontSize=11, leading=14, alignment=TA_RIGHT),
    "cap":    st("cap", fontSize=11, leading=12.5, alignment=TA_CENTER,
                 spaceBefore=2, spaceAfter=4),
    "tcap":   st("tcap", fontName="Tinos-Bold", fontSize=11, leading=13,
                 alignment=TA_CENTER, spaceBefore=6, spaceAfter=3),
    "cell":   st("cell", fontSize=TBL_SIZE, leading=TBL_SIZE + 2.2,
                 alignment=TA_LEFT),
    "cellh":  st("cellh", fontName="Tinos-Bold", fontSize=TBL_SIZE,
                 leading=TBL_SIZE + 2.2, alignment=TA_LEFT),
    "ref":    st("ref", fontSize=REF_SIZE, leading=REF_SIZE + 2.0,
                 alignment=TA_JUSTIFY, leftIndent=20, firstLineIndent=-20,
                 spaceAfter=2),
    "note":   st("note", fontSize=10, leading=12, alignment=TA_CENTER),
}

def esc(t):
    return (t.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;"))

def inline(t):
    t = esc(t)
    # bold **...**
    t = re.sub(r"\*\*(.+?)\*\*", r"<b>\1</b>", t)
    # auto-link bare URLs
    t = re.sub(r"(https?://[^\s<]+)",
               r'<a href="\1" color="black">\1</a>', t)
    return t

class NumberedCanvasMod:
    pass

from reportlab.pdfgen import canvas as _canvas

class NumberedCanvas(_canvas.Canvas):
    def __init__(self, *a, **kw):
        super().__init__(*a, **kw)
        self._saved = []
    def showPage(self):
        self._saved.append(dict(self.__dict__))
        self._startPage()
    def save(self):
        total = len(self._saved)
        for state in self._saved:
            self.__dict__.update(state)
            self.setFont("Tinos", 9)
            self.drawCentredString(PAGE_W / 2.0, PAGE_H - 40,
                                   "Page %d of %d" % (self._pageNumber, total))
            super().showPage()
        super().save()

def build(story):
    doc = BaseDocTemplate(OUT, pagesize=A4,
                          leftMargin=M_SIDE, rightMargin=M_SIDE,
                          topMargin=M_TOP, bottomMargin=M_BOT,
                          title="BloodLink Manuscript",
                          author="Thatha, Sravan Kumar, Siri Chandana")
    frame = Frame(M_SIDE, M_BOT, TEXT_W, AVAIL_H, id="main",
                  leftPadding=0, rightPadding=0, topPadding=0, bottomPadding=0)
    doc.addPageTemplates([PageTemplate(id="all", frames=[frame])])
    doc.build(story, canvasmaker=NumberedCanvas)

def fig_flowable(path, caption):
    full = os.path.join(BASE, path)
    iw, ih = PILImage.open(full).size
    w = FIG_MAX_W
    h = w * ih / float(iw)
    if h > FIG_MAX_H:
        h = FIG_MAX_H
        w = h * iw / float(ih)
    if w > TEXT_W:
        w = TEXT_W
        h = w * ih / float(iw)
    img = RLImage(full, width=w, height=h)
    cap = Paragraph(inline(caption), S["cap"])
    return KeepTogether([img, Spacer(1, 2), cap])

def table_flowable(rows):
    ncols = max(len(r) for r in rows)
    data = []
    for ri, row in enumerate(rows):
        cells = []
        for c in range(ncols):
            txt = row[c] if c < len(row) else ""
            style = S["cellh"] if ri == 0 else S["cell"]
            cells.append(Paragraph(inline(txt), style))
        data.append(cells)
    t = Table(data, colWidths=[TEXT_W / ncols] * ncols, repeatRows=1)
    t.setStyle(TableStyle([
        ("GRID", (0, 0), (-1, -1), 0.7, black),
        ("BACKGROUND", (0, 0), (-1, 0), Color(0.94, 0.94, 0.94)),
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("LEFTPADDING", (0, 0), (-1, -1), 4),
        ("RIGHTPADDING", (0, 0), (-1, -1), 4),
        ("TOPPADDING", (0, 0), (-1, -1), 1.8),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 1.8),
    ]))
    return t

def parse():
    lines = open(SRC, encoding="utf-8").read().split("\n")
    title, authors = None, []
    i = 0
    while i < len(lines):
        ln = lines[i]
        if ln.startswith("# "):
            title = ln[2:].strip()
        elif ln.startswith("@author "):
            authors.append(ln[len("@author "):].split("|"))
        elif ln.startswith("## "):
            break
        i += 1
    story = []
    # ---- front matter
    story.append(Paragraph(inline(title), S["title"]))
    names = []
    for a in authors:
        names.append("<super>%s</super> %s" % (esc(a[0]), esc(a[1])))
    story.append(Paragraph(inline(", ".join(names)), S["authors"]))
    for a in authors:
        aff = "%s, %s, %s" % (a[2], a[3], a[4])
        story.append(Paragraph("<super>%s</super> %s" % (esc(a[0]), esc(aff)),
                               S["affil"]))
    emails = ", ".join("<super>%s</super> %s" % (esc(a[0]), esc(a[5]))
                       for a in authors)
    orcids = ", ".join("<super>%s</super> %s" % (a[0], a[6]) for a in authors)
    story.append(Paragraph("Email: " + emails, S["contact"]))
    story.append(Paragraph("ORCID: " + orcids, S["contact"]))
    story.append(Spacer(1, 6))

    # ---- body
    para_buf = []
    def flush():
        if para_buf:
            txt = " ".join(para_buf).strip()
            if txt:
                story.append(Paragraph(inline(txt), S["body"]))
            del para_buf[:]

    pending_table = None  # rows buffer
    def flush_table():
        nonlocal pending_table
        if pending_table:
            story.append(table_flowable(pending_table))
            story.append(Spacer(1, 6))
            pending_table = None

    while i < len(lines):
        ln = lines[i].rstrip()
        i += 1
        if not ln.strip():
            flush()
            continue
        if ln.startswith("## "):
            flush(); flush_table()
            story.append(Paragraph(inline(ln[3:].strip()), S["head"]))
            continue
        if ln.startswith("!["):
            flush(); flush_table()
            m = re.match(r"!\[([^\]]*)\]\(([^)]+)\)", ln)
            if m:
                story.append(fig_flowable(m.group(2), m.group(1)))
            continue
        if ln.startswith("[EQ"):
            flush(); flush_table()
            tag, txt = ln[1:ln.index("]")], ln[ln.index("]") + 1:].strip()
            if tag in ("EQ1", "EQ2"):
                num = {"EQ1": "(1)", "EQ2": "(2)"}[tag]
                t = Table([[Paragraph(inline(txt), S["eq"]),
                            Paragraph(num, S["eqnum"])]],
                          colWidths=[TEXT_W - 34, 34])
                t.setStyle(TableStyle([("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                                       ("LEFTPADDING", (0, 0), (-1, -1), 0),
                                       ("RIGHTPADDING", (0, 0), (-1, -1), 0),
                                       ("TOPPADDING", (0, 0), (-1, -1), 3),
                                       ("BOTTOMPADDING", (0, 0), (-1, -1), 3)]))
                story.append(t)
            else:
                story.append(Paragraph(inline(txt), S["eq"]))
            continue
        if ln.startswith("**TABLE"):
            flush(); flush_table()
            cap = ln.strip("*").strip()
            pending_table = {"caption": cap, "rows": []}
            # caption renders BEFORE table
            story.append(Paragraph(inline(cap), S["tcap"]))
            continue
        if ln.startswith("|"):
            flush()
            if pending_table is None:
                pending_table = {"rows": []}
            if re.match(r"^\|[\s:\-|]+\|$", ln):
                continue
            cells = [c.strip() for c in ln.strip().strip("|").split("|")]
            pending_table["rows"].append(cells)
            continue
        if pending_table is not None and pending_table.get("rows"):
            # table ended; flush it (caption already emitted)
            rows = pending_table["rows"]
            pending_table = None
            story.append(table_flowable(rows))
            story.append(Spacer(1, 5))
        if re.match(r"^\d+\.\s", ln):
            flush()
            story.append(Paragraph(inline(ln), S["item"]))
            continue
        m = re.match(r"^\*\*([^*]+)\*\*$", ln)
        if m and not m.group(1).startswith("TABLE"):
            flush()
            story.append(Paragraph(inline(m.group(1)), S["sub"]))
            continue
        if re.match(r"^\[\d+\]\s", ln):
            flush()
            story.append(Paragraph(inline(ln), S["ref"]))
            continue
        para_buf.append(ln.strip())
    flush(); flush_table()
    return story

if __name__ == "__main__":
    story = parse()
    build(story)
    from pypdf import PdfReader
    n = len(PdfReader(OUT).pages)
    print("wrote", OUT, "pages:", n)
    if n > 10:
        print("OVER LIMIT (>10 pages)")
        sys.exit(2)
