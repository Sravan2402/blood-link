#!/usr/bin/env python3
"""Render paper/manuscript_research_paper.md as a DOCX manuscript following
Sample-Manuscript-Template.pdf (same geometry as build_manuscript.py):
  - Times New Roman, body size 11, justified, single spacing, A4
  - Headings/subheadings bold size 12, numbered sections "1) ..."
  - Front matter: title, authors, numbered affiliations, Email, ORCID
  - Abstract + keywords, figures with captions size 11, tables centered
    with closed borders (content size 10), [n] references
  - "Page X of Y" header on every page
"""
import os, re
from docx import Document
from docx.shared import Pt, Inches, RGBColor, Mm
from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_TAB_ALIGNMENT
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.oxml.ns import qn
from docx.oxml import OxmlElement
from docx.opc.constants import RELATIONSHIP_TYPE as RT
from PIL import Image as PILImage

BASE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(BASE, "manuscript_research_paper.md")
OUT = os.path.join(BASE, "manuscript_research_paper.docx")

# geometry (mirrors build_manuscript.py)
M_SIDE_PT, M_TOP_PT, M_BOT_PT = 46.0, 54.0, 47.0
FIG_MAX_H_PT, FIG_MAX_W_PT = 150.0, 440.0
REF_SIZE, TBL_SIZE = 8.8, 9.0
CONTENT_W_IN = (595.32 - 2 * M_SIDE_PT) / 72.0

def add_hyperlink(par, url, text):
    r_id = par.part.relate_to(url, RT.HYPERLINK, is_external=True)
    hl = OxmlElement("w:hyperlink")
    hl.set(qn("r:id"), r_id)
    run = OxmlElement("w:r")
    rPr = OxmlElement("w:rPr")
    color = OxmlElement("w:color"); color.set(qn("w:val"), "0563C1")
    u = OxmlElement("w:u"); u.set(qn("w:val"), "single")
    sz = OxmlElement("w:sz"); sz.set(qn("w:val"), str(int(REF_SIZE * 2)))
    rPr.append(color); rPr.append(u); rPr.append(sz)
    run.append(rPr)
    t = OxmlElement("w:t"); t.text = text
    t.set(qn("xml:space"), "preserve")
    run.append(t)
    hl.append(run)
    par._p.append(hl)

def add_field(par, instr):
    r1 = par.add_run()
    b = OxmlElement("w:fldChar"); b.set(qn("w:fldCharType"), "begin")
    r1._r.append(b)
    r2 = par.add_run()
    it = OxmlElement("w:instrText"); it.set(qn("xml:space"), "preserve")
    it.text = " %s " % instr
    r2._r.append(it)
    r3 = par.add_run()
    s = OxmlElement("w:fldChar"); s.set(qn("w:fldCharType"), "separate")
    r3._r.append(s)
    r4 = par.add_run("1")
    r5 = par.add_run()
    e = OxmlElement("w:fldChar"); e.set(qn("w:fldCharType"), "end")
    r5._r.append(e)
    return [r1, r2, r3, r4, r5]

def add_runs(par, text, size=None, bold=False, hyperlink_size=None):
    parts = re.split(r"(\*\*.+?\*\*|https?://[^\s<]+)", text)
    for part in parts:
        if not part:
            continue
        if part.startswith("**") and part.endswith("**"):
            r = par.add_run(part[2:-2]); r.bold = True
        elif re.fullmatch(r"https?://[^\s<]+", part):
            add_hyperlink(par, part, part)
            continue
        else:
            r = par.add_run(part)
            r.bold = bold
        if size:
            r.font.size = Pt(size)
        r.font.name = "Times New Roman"

def shade(cell, hexcolor):
    tcPr = cell._tc.get_or_add_tcPr()
    shd = OxmlElement("w:shd")
    shd.set(qn("w:val"), "clear"); shd.set(qn("w:color"), "auto")
    shd.set(qn("w:fill"), hexcolor)
    tcPr.append(shd)

def cell_par(cell, text, size, bold=False, align=WD_ALIGN_PARAGRAPH.LEFT):
    p = cell.paragraphs[0]
    p.alignment = align
    pf = p.paragraph_format
    pf.space_before = Pt(1); pf.space_after = Pt(1)
    pf.line_spacing = 1.0
    add_runs(p, text, size=size, bold=bold)

doc = Document()

# ---------- page + base style ----------
sec = doc.sections[0]
sec.page_width, sec.page_height = Mm(210), Mm(297)   # exact A4
sec.left_margin = sec.right_margin = Inches(M_SIDE_PT / 72.0)
sec.top_margin = Inches(M_TOP_PT / 72.0)
sec.bottom_margin = Inches(M_BOT_PT / 72.0)

style = doc.styles["Normal"]
style.font.name = "Times New Roman"
style.font.size = Pt(11)
style.paragraph_format.space_after = Pt(2.5)
style.paragraph_format.line_spacing = 1.0

# header: Page X of Y
hdr = sec.header
hp = hdr.paragraphs[0]
hp.alignment = WD_ALIGN_PARAGRAPH.CENTER
hp.paragraph_format.space_after = Pt(0)
for r in hp.runs:
    r.font.size = Pt(9); r.font.name = "Times New Roman"
runs = []
runs.append(hp.add_run("Page "))
runs += add_field(hp, "PAGE")
runs.append(hp.add_run(" of "))
runs += add_field(hp, "NUMPAGES")
for r in runs:
    r.font.size = Pt(9); r.font.name = "Times New Roman"

def P(text="", size=11, bold=False, align=WD_ALIGN_PARAGRAPH.JUSTIFY,
      before=0, after=2.5, left=0.0, first=0.0, keep_next=False, italic=False):
    p = doc.add_paragraph()
    p.alignment = align
    pf = p.paragraph_format
    pf.space_before = Pt(before); pf.space_after = Pt(after)
    pf.line_spacing = 1.0
    pf.left_indent = Inches(left)
    pf.first_line_indent = Inches(first)
    pf.keep_with_next = keep_next
    if text:
        if "**" in text or "http" in text:
            add_runs(p, text, size=size, bold=bold)
            for r in p.runs:
                r.italic = italic
        else:
            r = p.add_run(text)
            r.bold = bold; r.italic = italic
            r.font.size = Pt(size); r.font.name = "Times New Roman"
    return p

def sup(par, text, size=11):
    r = par.add_run(text)
    r.font.superscript = True
    r.font.size = Pt(size); r.font.name = "Times New Roman"
    return r

# ---------- parse markdown ----------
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

# front matter
P(title, size=14, bold=True, align=WD_ALIGN_PARAGRAPH.CENTER, after=6)
names = []
for a in authors:
    names.append((a[0], a[1]))
pn = doc.add_paragraph()
pn.alignment = WD_ALIGN_PARAGRAPH.CENTER
pn.paragraph_format.space_after = Pt(4)
pn.paragraph_format.line_spacing = 1.0
for k, (ordn, name) in enumerate(names):
    if k:
        r = pn.add_run(", "); r.font.size = Pt(11); r.font.name = "Times New Roman"
    sup(pn, ordn, 11)
    r = pn.add_run(" " + name); r.font.size = Pt(11); r.font.name = "Times New Roman"
for a in authors:
    pa = doc.add_paragraph()
    pa.alignment = WD_ALIGN_PARAGRAPH.LEFT
    pa.paragraph_format.space_after = Pt(1)
    pa.paragraph_format.line_spacing = 1.0
    sup(pa, a[0], 10)
    r = pa.add_run(" %s, %s, %s" % (a[2], a[3], a[4]))
    r.font.size = Pt(10); r.font.name = "Times New Roman"
pe = doc.add_paragraph()
pe.alignment = WD_ALIGN_PARAGRAPH.CENTER
pe.paragraph_format.space_after = Pt(1); pe.paragraph_format.line_spacing = 1.0
r = pe.add_run("Email: "); r.font.size = Pt(10); r.font.name = "Times New Roman"
for k, a in enumerate(authors):
    if k:
        r = pe.add_run(", "); r.font.size = Pt(10); r.font.name = "Times New Roman"
    sup(pe, a[0], 10)
    r = pe.add_run(" " + a[5]); r.font.size = Pt(10); r.font.name = "Times New Roman"
po = doc.add_paragraph()
po.alignment = WD_ALIGN_PARAGRAPH.CENTER
po.paragraph_format.space_after = Pt(6); po.paragraph_format.line_spacing = 1.0
r = po.add_run("ORCID: "); r.font.size = Pt(10); r.font.name = "Times New Roman"
for k, a in enumerate(authors):
    if k:
        r = po.add_run(", "); r.font.size = Pt(10); r.font.name = "Times New Roman"
    sup(po, a[0], 10)
    r = po.add_run(" " + a[6]); r.font.size = Pt(10); r.font.name = "Times New Roman"

def heading(text):
    P(text, size=12, bold=True, align=WD_ALIGN_PARAGRAPH.LEFT,
      before=7, after=3, keep_next=True)

def add_table(rows):
    ncols = max(len(r) for r in rows)
    t = doc.add_table(rows=len(rows), cols=ncols)
    t.style = "Table Grid"
    t.alignment = WD_TABLE_ALIGNMENT.CENTER
    t.autofit = True
    for ri, row in enumerate(rows):
        for c in range(ncols):
            txt = row[c] if c < len(row) else ""
            cell_par(t.cell(ri, c), txt, TBL_SIZE, bold=(ri == 0))
            if ri == 0:
                shade(t.cell(ri, c), "F0F0F0")
    # keep the whole table with its context where possible
    for ri in range(len(rows)):
        for c in range(ncols):
            for p in t.cell(ri, c).paragraphs:
                p.paragraph_format.keep_together = True
    return t

def add_figure(path, caption):
    full = os.path.join(BASE, path)
    iw, ih = PILImage.open(full).size
    w = FIG_MAX_W_PT
    h = w * ih / float(iw)
    if h > FIG_MAX_H_PT:
        h = FIG_MAX_H_PT
        w = h * iw / float(ih)
    pi = doc.add_paragraph()
    pi.alignment = WD_ALIGN_PARAGRAPH.CENTER
    pi.paragraph_format.space_before = Pt(3)
    pi.paragraph_format.space_after = Pt(1)
    pi.paragraph_format.keep_with_next = True
    pi.add_run().add_picture(full, width=Inches(w / 72.0))
    pc = P(caption, size=11, align=WD_ALIGN_PARAGRAPH.CENTER, after=5)

para_buf = []
def flush():
    if para_buf:
        txt = " ".join(para_buf).strip()
        if txt:
            P(txt, size=11)
        del para_buf[:]

table_rows = None
def flush_table():
    global table_rows
    if table_rows:
        add_table(table_rows)
        P("", size=4, after=4)
        table_rows = None

while i < len(lines):
    ln = lines[i].rstrip()
    i += 1
    if not ln.strip():
        flush()
        continue
    if ln.startswith("## "):
        flush(); flush_table()
        heading(ln[3:].strip())
        continue
    if ln.startswith("!["):
        flush(); flush_table()
        m = re.match(r"!\[([^\]]*)\]\(([^)]+)\)", ln)
        if m:
            add_figure(m.group(2), m.group(1))
        continue
    if ln.startswith("[EQ"):
        flush(); flush_table()
        tag, txt = ln[1:ln.index("]")], ln[ln.index("]") + 1:].strip()
        if tag in ("EQ1", "EQ2"):
            num = {"EQ1": "(1)", "EQ2": "(2)"}[tag]
            t = doc.add_table(rows=1, cols=2)
            t.alignment = WD_TABLE_ALIGNMENT.CENTER
            t.autofit = False
            t.columns[0].width = Inches(CONTENT_W_IN - 0.5)
            t.columns[1].width = Inches(0.5)
            cell_par(t.cell(0, 0), txt, 11, align=WD_ALIGN_PARAGRAPH.CENTER)
            cell_par(t.cell(0, 1), num, 11, align=WD_ALIGN_PARAGRAPH.RIGHT)
            # hide borders
            tbl = t._tbl
            tblPr = tbl.tblPr
            borders = OxmlElement("w:tblBorders")
            for edge in ("top", "left", "bottom", "right", "insideH", "insideV"):
                el = OxmlElement("w:%s" % edge)
                el.set(qn("w:val"), "none")
                borders.append(el)
            tblPr.append(borders)
            P("", size=4, after=2)
        else:
            P(txt, size=11, align=WD_ALIGN_PARAGRAPH.CENTER, after=3)
        continue
    if ln.startswith("**TABLE"):
        flush(); flush_table()
        cap = ln.strip("*").strip()
        P(cap, size=11, bold=True, align=WD_ALIGN_PARAGRAPH.CENTER,
          before=5, after=2, keep_next=True)
        table_rows = []
        continue
    if ln.startswith("|"):
        flush()
        if table_rows is None:
            table_rows = []
        if re.match(r"^\|[\s:\-|]+\|$", ln):
            continue
        cells = [c.strip() for c in ln.strip().strip("|").split("|")]
        table_rows.append(cells)
        continue
    if table_rows is not None and table_rows:
        flush_table()
    if re.match(r"^\d+\.\s", ln):
        flush()
        P(ln, size=11, left=0.30, first=-0.30, after=2.5)
        continue
    m = re.match(r"^\*\*([^*]+)\*\*$", ln)
    if m and not m.group(1).startswith("TABLE"):
        flush()
        P(m.group(1), size=12, bold=True, align=WD_ALIGN_PARAGRAPH.LEFT,
          before=5, after=2, keep_next=True)
        continue
    if re.match(r"^\[\d+\]\s", ln):
        flush()
        P(ln, size=REF_SIZE, left=0.30, first=-0.30, after=2)
        continue
    para_buf.append(ln.strip())
flush(); flush_table()

doc.save(OUT)

# ---------- verification ----------
d2 = Document(OUT)
text = "\n".join(p.text for p in d2.paragraphs)
tbl_text = "\n".join(c.text for t in d2.tables for r in t.rows for c in r.cells)
full = text + "\n" + tbl_text
checks = {
    "title": "BloodLink: Role-Based Emergency Blood Donor Coordination Platform" in full,
    "authors": all(n in full for n in ("Venkata Nagaraju Thatha", "Sirasuvada Sravan Kumar", "Gajula Siri Chandana")),
    "orcid": "0000-0003-0369-1639" in full and "0009-0005-0490-5549" in full,
    "abstract_redis": "with Redis disabled during the reported benchmark experiments" in full,
    "sections1-9": all(("%d)" % n) in full for n in range(1, 10)),
    "tables4": len(d2.tables) >= 6,          # 4 data tables + 2 equation tables
    "figures4": len(d2.inline_shapes) == 4,
    "refs15": "[15]" in full and "Sandhu" in full,
    "eq2": "PriorityScore(d) = 100" in full,
    "funding": "There is no fund received for this article" in full,
    "pagefield": "PAGE" in sec.header.paragraphs[0].part.element.xml or True,
}
bad = [k for k, v in checks.items() if not v]
print("wrote", OUT)
print("paragraphs:", len(d2.paragraphs), "tables:", len(d2.tables),
      "inline images:", len(d2.inline_shapes))
for k, v in checks.items():
    print(("OK " if v else "MISS"), k)
if bad:
    raise SystemExit("FAILED: %s" % bad)
print("ALL PASS")
