#!/usr/bin/env python3
"""Build an IEEE-style two-column DOCX from the BloodLink paper markdown."""
import re
from docx import Document
from docx.shared import Pt, Inches, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.enum.section import WD_SECTION
from docx.oxml.ns import qn
from docx.oxml import OxmlElement
from docx.opc.constants import RELATIONSHIP_TYPE as RT


def add_hyperlink(par, url, text):
    """Append a clickable external hyperlink run to a paragraph."""
    r_id = par.part.relate_to(url, RT.HYPERLINK, is_external=True)
    hl = OxmlElement("w:hyperlink")
    hl.set(qn("r:id"), r_id)
    run = OxmlElement("w:r")
    rPr = OxmlElement("w:rPr")
    color = OxmlElement("w:color")
    color.set(qn("w:val"), "0563C1")
    rPr.append(color)
    u = OxmlElement("w:u")
    u.set(qn("w:val"), "single")
    rPr.append(u)
    run.append(rPr)
    t = OxmlElement("w:t")
    t.text = text
    t.set(qn("xml:space"), "preserve")
    run.append(t)
    hl.append(run)
    par._p.append(hl)

SRC = "/home/user/blood-link/paper/BloodLink_IEEE_Paper_Completed.md"
OUT = "/home/user/blood-link/paper/BloodLink_IEEE_Paper_Completed.docx"

doc = Document()

# ---------- page + base style ----------
sec = doc.sections[0]
sec.page_width, sec.page_height = Inches(8.5), Inches(11)
sec.top_margin = sec.bottom_margin = Inches(0.75)
sec.left_margin = sec.right_margin = Inches(0.62)

style = doc.styles["Normal"]
style.font.name = "Times New Roman"
style.font.size = Pt(10)
style.paragraph_format.space_after = Pt(4)
style.paragraph_format.line_spacing = 1.0

def set_columns(section, num):
    sectPr = section._sectPr
    cols = sectPr.find(qn("w:cols"))
    if cols is None:
        cols = OxmlElement("w:cols")
        sectPr.append(cols)
    cols.set(qn("w:num"), str(num))
    cols.set(qn("w:space"), "240")

def add_runs(par, text, base_bold=False, base_italic=False):
    """Handle **bold**, `code`, and [text](url) inline markers."""
    parts = re.split(r"(\*\*.+?\*\*|`[^`]+`|\[[^\]\s]+\]\(https?://(?:[^()\s]|\([^()\s]*\))+\))", text)
    for part in parts:
        if not part:
            continue
        m = re.fullmatch(r"\[([^\]\s]+)\]\((https?://(?:[^()\s]|\([^()\s]*\))+)\)", part)
        if m:
            add_hyperlink(par, m.group(2), m.group(1))
        elif part.startswith("**") and part.endswith("**"):
            r = par.add_run(part[2:-2])
            r.bold = True
        elif part.startswith("`") and part.endswith("`") and len(part) > 2:
            r = par.add_run(part[1:-1])
            r.font.name = "Courier New"
            r.font.size = Pt(9)
        else:
            r = par.add_run(part)
            r.bold = base_bold
            r.italic = base_italic

# ---------- title block (single column) ----------
lines = open(SRC).read().split("\n")

# Title: first line starting with '# '
idx = 0
title = lines[0].lstrip("# ").strip()
p = doc.add_paragraph()
p.alignment = WD_ALIGN_PARAGRAPH.CENTER
r = p.add_run(title)
r.bold = True
r.font.size = Pt(18)
idx = 1

# Authors: the two bold name blocks
while idx < len(lines) and not lines[idx].startswith("## "):
    ln = lines[idx].strip()
    if ln.startswith("**") and ln.endswith("**"):
        p = doc.add_paragraph()
        p.alignment = WD_ALIGN_PARAGRAPH.CENTER
        p.paragraph_format.space_after = Pt(2)
        r = p.add_run(ln.strip("*"))
        r.bold = True
        r.font.size = Pt(11)
    elif ln and not ln.startswith("#"):
        p = doc.add_paragraph()
        p.alignment = WD_ALIGN_PARAGRAPH.CENTER
        p.paragraph_format.space_after = Pt(2)
        r = p.add_run(ln)
        r.italic = True
        r.font.size = Pt(10)
    idx += 1

# ---------- switch to two columns for body ----------
new_sec = doc.add_section(WD_SECTION.CONTINUOUS)
set_columns(new_sec, 2)

def add_table(rows):
    """rows: list of cell-strings, first row = header."""
    ncols = max(len(r) for r in rows)
    table = doc.add_table(rows=len(rows), cols=ncols)
    table.style = "Table Grid"
    for i, row in enumerate(rows):
        for j in range(ncols):
            cell = table.cell(i, j)
            cell.text = ""
            par = cell.paragraphs[0]
            txt = row[j] if j < len(row) else ""
            r = par.add_run(txt.replace("**", ""))
            r.font.size = Pt(8.5)
            if i == 0:
                r.bold = True
    return table

# ---------- body ----------
i = idx
table_buf = []
in_table = False
in_code = False
code_buf = []

while i < len(lines):
    ln = lines[i]
    stripped = ln.strip()

    # ---- fenced code blocks (pseudocode) ----
    if stripped.startswith("```"):
        if in_code:
            in_code = False
            p = doc.add_paragraph()
            p.paragraph_format.space_before = Pt(4)
            p.paragraph_format.space_after = Pt(4)
            p.paragraph_format.left_indent = Inches(0.1)
            for n, cl in enumerate(code_buf):
                if n:
                    p.add_run().add_break()
                r = p.add_run(cl if cl.strip() else " ")
                r.font.name = "Courier New"
                r.font.size = Pt(7.5)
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

    # ---- images with caption ----
    if stripped.startswith("!["):
        m = re.match(r"!\[(.*?)\]\((.*?)\)", stripped)
        if m:
            cap, path = m.group(1), m.group(2)
            import os as _os
            if not _os.path.isabs(path):
                path = _os.path.join(_os.path.dirname(_os.path.abspath(SRC)), path)
            if _os.path.exists(path):
                ip = doc.add_paragraph()
                ip.alignment = WD_ALIGN_PARAGRAPH.CENTER
                ip.add_run().add_picture(path, width=Inches(3.4))
                cp = doc.add_paragraph()
                cp.alignment = WD_ALIGN_PARAGRAPH.CENTER
                cp.paragraph_format.space_after = Pt(8)
                r = cp.add_run(cap)
                r.font.size = Pt(9)
                r.italic = True
        i += 1
        continue

    # ---- tables ----
    if stripped.startswith("|"):
        cells = [c.strip() for c in stripped.strip("|").split("|")]
        if all(re.fullmatch(r":?-{3,}:?", c) for c in cells):
            i += 1
            continue  # separator row
        table_buf.append(cells)
        in_table = True
        i += 1
        continue
    elif in_table:
        add_table(table_buf)
        doc.add_paragraph().paragraph_format.space_after = Pt(2)
        table_buf, in_table = [], False
        # fall through to process current line normally

    if not stripped or stripped.startswith("# "):
        i += 1
        continue

    if stripped.startswith("## Abstract"):
        body = stripped[len("## Abstract"):].lstrip("—- ").strip()
        p = doc.add_paragraph()
        p.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY
        r = p.add_run("Abstract — ")
        r.bold = True
        add_runs(p, body)
    elif stripped.startswith("## Keywords"):
        body = stripped[len("## Keywords"):].lstrip("—- ").strip()
        p = doc.add_paragraph()
        r = p.add_run("Keywords — ")
        r.bold = True
        r2 = p.add_run(body)
        r2.italic = True
        r2.font.size = Pt(9)
    elif stripped.startswith("## "):
        heading = stripped.lstrip("# ").strip()
        p = doc.add_paragraph()
        p.alignment = WD_ALIGN_PARAGRAPH.CENTER
        p.paragraph_format.space_before = Pt(10)
        p.paragraph_format.space_after = Pt(4)
        r = p.add_run(heading)
        r.bold = True
        r.font.size = Pt(10)
        r.font.all_caps = True
    elif stripped.startswith("### "):
        heading = stripped.lstrip("# ").strip()
        p = doc.add_paragraph()
        p.paragraph_format.space_before = Pt(8)
        p.paragraph_format.space_after = Pt(3)
        r = p.add_run(heading)
        r.bold = True
        r.italic = True
        r.font.size = Pt(10)
    elif stripped.startswith("- "):
        p = doc.add_paragraph(style="List Bullet")
        p.paragraph_format.space_after = Pt(2)
        add_runs(p, stripped[2:])
        for r in p.runs:
            r.font.size = Pt(9)
    elif re.match(r"^\[\d+\]", stripped):
        p = doc.add_paragraph()
        p.paragraph_format.space_after = Pt(3)
        p.paragraph_format.left_indent = Inches(0.18)
        p.paragraph_format.first_line_indent = Inches(-0.18)
        add_runs(p, stripped)
    elif stripped.startswith("**Abstract"):
        p = doc.add_paragraph()
        add_runs(p, stripped, base_bold=True, base_italic=True)
    elif stripped.startswith("**Keywords"):
        p = doc.add_paragraph()
        add_runs(p, stripped, base_bold=True, base_italic=True)
    elif stripped.startswith("**TABLE"):
        p = doc.add_paragraph()
        p.alignment = WD_ALIGN_PARAGRAPH.CENTER
        p.paragraph_format.space_before = Pt(6)
        add_runs(p, stripped, base_bold=True)
        for r in p.runs:
            r.font.size = Pt(9)
    else:
        p = doc.add_paragraph()
        p.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY
        p.paragraph_format.first_line_indent = Inches(0.16)
        add_runs(p, stripped)
    i += 1

if in_table and table_buf:
    add_table(table_buf)

doc.save(OUT)
print("saved", OUT)
