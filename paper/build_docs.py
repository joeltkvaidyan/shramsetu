#!/usr/bin/env python3
"""Build the ShramSetu manuscript package.

Inputs
------
manuscript.md                         full manuscript body (Markdown, APA 7)
manuscript_ejisdc.md                    EJISDC main-text source (anonymous, EJISDC abstract, 6 keywords)
cover_letter_ejisdc.md                  cover letter for EJISDC
metadata.json                         title, authors, statements, EJISDC running title and bios
figures/*.png                         three figures
cover_letter_information_development.md

Outputs (in ./output)
---------------------
ShramSetu_Title_Page.docx
ShramSetu_Manuscript_Blinded.docx
ShramSetu_Manuscript_Full.docx
ShramSetu_Manuscript.pdf
ShramSetu_Cover_Letter_Information_Development.docx
ShramSetu_Cover_Letter_Information_Development.pdf

The DOCX files are the submission artefacts. The blinded manuscript contains
no author names, affiliations, acknowledgements, or repository URL. The title
page is a separate file, as required by double-anonymous journals.
"""

from __future__ import annotations

import html
import json
import re
from pathlib import Path

from docx import Document
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Inches, Pt, RGBColor
from PIL import Image
from xhtml2pdf import pisa

ROOT = Path(__file__).resolve().parent
OUT = ROOT / "output"
OUT.mkdir(exist_ok=True)

FONT = "Times New Roman"
MONO = "Consolas"


# ---------------------------------------------------------------------------
# Data loading and Markdown parsing
# ---------------------------------------------------------------------------

def load_metadata() -> dict:
    return json.loads((ROOT / "metadata.json").read_text(encoding="utf-8"))


def count_words(text: str) -> int:
    # Includes Latin, Devanagari, Bengali, Tamil, Telugu, Malayalam ranges.
    return len(
        re.findall(
            r"\b[\w\u0900-\u0DFF\u0B80-\u0BFF\u0C00-\u0C7F]+\b",
            text,
            flags=re.UNICODE,
        )
    )


def parse_table(rows: list[str]) -> list[list[str]]:
    parsed: list[list[str]] = []
    for row in rows:
        if re.fullmatch(r"\|[\s\-:|]+\|", row.strip()):
            continue
        cells = [c.strip() for c in row.strip().strip("|").split("|")]
        parsed.append(cells)
    return parsed


def is_special(line: str) -> bool:
    s = line.strip()
    return (
        s.startswith("## ")
        or s.startswith("### ")
        or s.startswith("|")
        or s.startswith("- ")
        or s.startswith("![")
        or s.startswith("**Table ")
        or bool(re.match(r"^\d+\.\s", s))
    )


def parse_blocks(lines: list[str]) -> list[dict]:
    blocks: list[dict] = []
    i = 0
    while i < len(lines):
        raw = lines[i]
        line = raw.rstrip()
        stripped = line.strip()

        if not stripped:
            i += 1
            continue

        if stripped.startswith("### "):
            blocks.append({"type": "h2", "text": stripped[4:].strip()})
            i += 1
            continue

        if stripped.startswith("## "):
            blocks.append({"type": "h1", "text": stripped[3:].strip()})
            i += 1
            continue

        if stripped.startswith("|"):
            table_rows: list[str] = []
            while i < len(lines) and lines[i].strip().startswith("|"):
                table_rows.append(lines[i].strip())
                i += 1
            blocks.append({"type": "table", "rows": parse_table(table_rows)})
            continue

        m = re.match(r"!\[([^\]]*)\]\(([^)]+)\)", stripped)
        if m:
            j = i + 1
            while j < len(lines) and not lines[j].strip():
                j += 1
            caption = ""
            if j < len(lines) and lines[j].strip().startswith("*Figure"):
                caption = lines[j].strip()
                j += 1
            blocks.append({"type": "figure", "alt": m.group(1), "path": m.group(2), "caption": caption})
            i = j
            continue

        if stripped.startswith("- "):
            items: list[str] = []
            while i < len(lines) and lines[i].strip().startswith("- "):
                items.append(lines[i].strip()[2:].strip())
                i += 1
            blocks.append({"type": "bullets", "items": items})
            continue

        if re.match(r"^\d+\.\s", stripped):
            items = []
            while i < len(lines) and re.match(r"^\d+\.\s", lines[i].strip()):
                items.append(lines[i].strip())
                i += 1
            blocks.append({"type": "numbered", "items": items})
            continue

        if stripped.startswith("**Table "):
            blocks.append({"type": "table_caption", "text": stripped})
            i += 1
            continue

        para = [stripped]
        i += 1
        while i < len(lines) and lines[i].strip() and not is_special(lines[i]):
            para.append(lines[i].strip())
            i += 1
        blocks.append({"type": "para", "text": " ".join(para)})

    return blocks


def load_manuscript() -> dict:
    meta = load_metadata()
    text = (ROOT / "manuscript.md").read_text(encoding="utf-8")
    lines = text.splitlines()

    def index_of(predicate, start=0):
        for idx in range(start, len(lines)):
            if predicate(lines[idx]):
                return idx
        raise ValueError("Section not found")

    abs_idx = index_of(lambda l: l.strip() == "## Abstract")
    kw_idx = index_of(lambda l: l.strip().startswith("**Keywords:**"), abs_idx)
    body_idx = index_of(lambda l: l.strip() == "## 1. Introduction", kw_idx)
    ref_idx = index_of(lambda l: l.strip() == "## References", body_idx)

    abstract = "\n".join(lines[abs_idx + 1 : kw_idx]).strip()
    keywords = lines[kw_idx].replace("**Keywords:**", "").strip()
    body_lines = lines[body_idx:ref_idx]
    body_text = "\n".join(body_lines)
    refs = [p.strip() for p in "\n".join(lines[ref_idx + 1 :]).split("\n\n") if p.strip()]

    return {
        "meta": meta,
        "title": meta["title"],
        "abstract": abstract,
        "keywords": keywords,
        "body_blocks": parse_blocks(body_lines),
        "body_text": body_text,
        "references": refs,
        "word_count": count_words(body_text),
    }


def load_sage_references() -> list[str]:
    text = (ROOT / "references_sage_harvard.md").read_text(encoding="utf-8")
    return [p.strip() for p in text.split("\n\n") if p.strip()]


def load_ejisdc_manuscript() -> dict:
    """Load the EJISDC main-text source.

    EJISDC wants one anonymous main-text file containing the title, abstract,
    keywords, body and references. manuscript_ejisdc.md is written in that
    shape, so there is no author block to strip.
    """
    meta = load_metadata()
    text = (ROOT / "manuscript_ejisdc.md").read_text(encoding="utf-8")
    lines = text.splitlines()

    def index_of(predicate, start=0):
        for idx in range(start, len(lines)):
            if predicate(lines[idx]):
                return idx
        raise ValueError("Section not found")

    title = lines[0].lstrip("# ").strip()
    abs_idx = index_of(lambda l: l.strip() == "## Abstract")
    kw_idx = index_of(lambda l: l.strip().startswith("**Keywords:**"), abs_idx)
    body_idx = index_of(lambda l: l.strip() == "## 1. Introduction", kw_idx)
    ref_idx = index_of(lambda l: l.strip() == "## References", body_idx)

    abstract = "\n".join(lines[abs_idx + 1 : kw_idx]).strip()
    keywords = lines[kw_idx].replace("**Keywords:**", "").strip()
    body_lines = lines[body_idx:ref_idx]
    body_text = "\n".join(body_lines)
    refs = [p.strip() for p in "\n".join(lines[ref_idx + 1 :]).split("\n\n") if p.strip()]

    return {
        "meta": meta,
        "title": title,
        "abstract": abstract,
        "keywords": keywords,
        "body_blocks": parse_blocks(body_lines),
        "body_text": body_text,
        "references": refs,
        "word_count": count_words(body_text),
        "abstract_words": len(abstract.split()),
    }


def sage_variant(data: dict) -> dict:
    """Return a copy of the manuscript adapted to Sage Harvard conventions."""
    import copy

    d = copy.deepcopy(data)
    d["abstract"] = d["meta"]["abstract_150"]
    d["references"] = load_sage_references()
    d["meta"]["target_journal"] = "Information Development"

    def fix(text: str) -> str:
        return text.replace(" & ", " and ")

    for block in d["body_blocks"]:
        if "text" in block:
            block["text"] = fix(block["text"])
        if "items" in block:
            block["items"] = [fix(i) for i in block["items"]]
        if "rows" in block:
            block["rows"] = [[fix(c) for c in row] for row in block["rows"]]
        if "caption" in block:
            block["caption"] = fix(block["caption"])
    return d


def save_docx(doc, path: Path) -> Path:
    """Save a DOCX file. If it is open in Word, write a sibling copy instead."""
    try:
        doc.save(path)
    except PermissionError:
        alt = path.with_name(path.stem + "_new" + path.suffix)
        doc.save(alt)
        print(f"WARNING: {path.name} is open in another app; wrote {alt.name} instead")
        return alt
    return path


# ---------------------------------------------------------------------------
# DOCX helpers
# ---------------------------------------------------------------------------

TOKEN_RE = re.compile(r"(\*\*.+?\*\*|\*[^*]+?\*|`[^`]+?`)")


def set_run_font(run, size=12, font=FONT):
    run.font.name = font
    run.font.size = Pt(size)
    rpr = run._element.get_or_add_rPr()
    rfonts = rpr.find(qn("w:rFonts"))
    if rfonts is None:
        rfonts = OxmlElement("w:rFonts")
        rpr.append(rfonts)
    rfonts.set(qn("w:ascii"), font)
    rfonts.set(qn("w:hAnsi"), font)
    rfonts.set(qn("w:eastAsia"), font)
    rfonts.set(qn("w:cs"), font)


def add_runs(paragraph, text: str, size=12, font=FONT, color=None):
    for part in TOKEN_RE.split(text):
        if not part:
            continue
        is_code = False
        if part.startswith("**") and part.endswith("**") and len(part) > 4:
            run = paragraph.add_run(part[2:-2])
            run.bold = True
        elif part.startswith("*") and part.endswith("*") and len(part) > 2:
            run = paragraph.add_run(part[1:-1])
            run.italic = True
        elif part.startswith("`") and part.endswith("`") and len(part) > 2:
            run = paragraph.add_run(part[1:-1])
            is_code = True
        else:
            run = paragraph.add_run(part)
        set_run_font(run, size=size - 0.5 if is_code else size, font=MONO if is_code else font)
        if color:
            run.font.color.rgb = RGBColor(*color)
    return paragraph


def fmt_para(
    paragraph,
    *,
    first_indent=False,
    line=2.0,
    before=0,
    after=0,
    align=WD_ALIGN_PARAGRAPH.LEFT,
    keep=False,
):
    pf = paragraph.paragraph_format
    pf.line_spacing = line
    pf.space_before = Pt(before)
    pf.space_after = Pt(after)
    pf.first_line_indent = Inches(0.5) if first_indent else Inches(0)
    pf.keep_with_next = keep
    paragraph.alignment = align
    return paragraph


def add_h1(doc, text, page_break=False):
    if page_break:
        doc.add_page_break()
    p = doc.add_paragraph()
    fmt_para(p, line=1.15, before=18, after=6, align=WD_ALIGN_PARAGRAPH.CENTER, keep=True)
    r = p.add_run(text)
    r.bold = True
    set_run_font(r, 12)
    return p


def add_h2(doc, text):
    p = doc.add_paragraph()
    fmt_para(p, line=1.15, before=12, after=4, align=WD_ALIGN_PARAGRAPH.LEFT, keep=True)
    r = p.add_run(text)
    r.bold = True
    set_run_font(r, 12)
    return p


def add_para(doc, text, *, first_indent=True, line=2.0, before=0, after=0,
             align=WD_ALIGN_PARAGRAPH.LEFT, size=12, keep=False):
    p = doc.add_paragraph()
    fmt_para(p, first_indent=first_indent, line=line, before=before, after=after,
             align=align, keep=keep)
    add_runs(p, text, size=size)
    return p


def add_bullets(doc, items):
    for item in items:
        p = doc.add_paragraph()
        fmt_para(p, first_indent=False, line=2.0, before=0, after=0)
        p.paragraph_format.left_indent = Inches(0.5)
        p.paragraph_format.first_line_indent = Inches(-0.25)
        r = p.add_run("\u2022\t")
        set_run_font(r, 12)
        add_runs(p, item, size=12)


def add_numbered(doc, items):
    for item in items:
        p = doc.add_paragraph()
        fmt_para(p, first_indent=False, line=2.0, before=0, after=0)
        p.paragraph_format.left_indent = Inches(0.5)
        p.paragraph_format.first_line_indent = Inches(-0.25)
        add_runs(p, item, size=12)


def add_table_caption(doc, text):
    p = doc.add_paragraph()
    fmt_para(p, first_indent=False, line=1.0, before=6, after=4, keep=True)
    add_runs(p, text, size=10)


def add_table(doc, rows):
    if not rows:
        return
    cols = max(len(r) for r in rows)
    table = doc.add_table(rows=len(rows), cols=cols)
    table.style = "Table Grid"
    table.alignment = WD_TABLE_ALIGNMENT.CENTER
    table.autofit = True

    for i, row in enumerate(rows):
        for j in range(cols):
            cell = table.cell(i, j)
            cell.text = ""
            p = cell.paragraphs[0]
            fmt_para(p, first_indent=False, line=1.0, before=0, after=0)
            text = row[j] if j < len(row) else ""
            add_runs(p, text, size=9)
            if i == 0:
                for run in p.runs:
                    run.bold = True
            # Keep the whole table on one page with its caption.
            if i < len(rows) - 1:
                p.paragraph_format.keep_with_next = True

    # Repeat the header row and keep rows together.
    for ri, row in enumerate(table.rows):
        tr_pr = row._tr.get_or_add_trPr()
        cant_split = OxmlElement("w:cantSplit")
        tr_pr.append(cant_split)
        if ri == 0:
            tbl_header = OxmlElement("w:tblHeader")
            tbl_header.set(qn("w:val"), "true")
            tr_pr.append(tbl_header)

    spacer = doc.add_paragraph()
    fmt_para(spacer, first_indent=False, line=1.0, before=0, after=4)
    return table


def add_figure(doc, path, caption):
    img_path = ROOT / path
    if not img_path.exists():
        raise FileNotFoundError(img_path)
    with Image.open(img_path) as im:
        w, h = im.size
    max_w, max_h = 6.5, 7.0
    width = min(max_w, max_h * w / h)

    p = doc.add_paragraph()
    fmt_para(p, line=1.0, before=6, after=2, align=WD_ALIGN_PARAGRAPH.CENTER, keep=True)
    p.add_run().add_picture(str(img_path), width=Inches(width))

    if caption:
        cp = doc.add_paragraph()
        fmt_para(cp, first_indent=False, line=1.0, before=2, after=12, align=WD_ALIGN_PARAGRAPH.LEFT)
        m = re.match(r"\*Figure (\d+)\.\s*(.*)\*$", caption)
        if m:
            r1 = cp.add_run(f"Figure {m.group(1)}.")
            r1.bold = True
            set_run_font(r1, 10)
            r2 = cp.add_run(" " + m.group(2))
            r2.italic = True
            set_run_font(r2, 10)
        else:
            add_runs(cp, caption, size=10)


def add_references(doc, refs):
    add_h1(doc, "References", page_break=True)
    for ref in refs:
        p = doc.add_paragraph()
        fmt_para(p, first_indent=False, line=2.0, before=0, after=0)
        p.paragraph_format.left_indent = Inches(0.5)
        p.paragraph_format.first_line_indent = Inches(-0.5)
        add_runs(p, ref, size=12)


def add_field(paragraph, instr: str):
    run = paragraph.add_run()
    r = run._r
    fld_begin = OxmlElement("w:fldChar")
    fld_begin.set(qn("w:fldCharType"), "begin")
    instr_el = OxmlElement("w:instrText")
    instr_el.set(qn("xml:space"), "preserve")
    instr_el.text = instr
    fld_sep = OxmlElement("w:fldChar")
    fld_sep.set(qn("w:fldCharType"), "separate")
    fld_end = OxmlElement("w:fldChar")
    fld_end.set(qn("w:fldCharType"), "end")
    r.append(fld_begin)
    r.append(instr_el)
    r.append(fld_sep)
    r.append(fld_end)


def add_page_numbers(doc):
    section = doc.sections[0]
    section.footer.is_linked_to_previous = False
    p = section.footer.paragraphs[0]
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p.paragraph_format.space_before = Pt(0)
    p.paragraph_format.space_after = Pt(0)
    r = p.add_run("Page ")
    set_run_font(r, 10)
    add_field(p, "PAGE")
    r = p.add_run(" of ")
    set_run_font(r, 10)
    add_field(p, "NUMPAGES")
    for run in p.runs:
        set_run_font(run, 10)


def setup_document(author="Anonymous") -> Document:
    doc = Document()
    section = doc.sections[0]
    section.page_width = Inches(8.5)
    section.page_height = Inches(11)
    section.top_margin = Inches(1)
    section.bottom_margin = Inches(1)
    section.left_margin = Inches(1)
    section.right_margin = Inches(1)

    style = doc.styles["Normal"]
    style.font.name = FONT
    style.font.size = Pt(12)
    style.paragraph_format.line_spacing = 2.0
    style.paragraph_format.space_before = Pt(0)
    style.paragraph_format.space_after = Pt(0)

    doc.core_properties.author = author
    doc.core_properties.last_modified_by = author
    doc.core_properties.title = ""
    doc.core_properties.comments = ""

    add_page_numbers(doc)
    return doc


def add_title(doc, text, size=14):
    p = doc.add_paragraph()
    fmt_para(p, line=1.15, before=0, after=12, align=WD_ALIGN_PARAGRAPH.CENTER)
    r = p.add_run(text)
    r.bold = True
    set_run_font(r, size)
    return p


def add_abstract(doc, abstract, keywords):
    add_h1(doc, "Abstract")
    add_para(doc, abstract, first_indent=False, line=2.0, before=0, after=0)
    p = doc.add_paragraph()
    fmt_para(p, first_indent=False, line=2.0, before=0, after=0)
    r = p.add_run("Keywords: ")
    r.italic = True
    set_run_font(r, 12)
    add_runs(p, keywords, size=12)


def add_label_para(doc, label, text, *, size=11, line=1.15, before=0, after=6):
    p = doc.add_paragraph()
    fmt_para(p, first_indent=False, line=line, before=before, after=after)
    r = p.add_run(label)
    r.bold = True
    set_run_font(r, size)
    add_runs(p, " " + text, size=size)
    return p


def add_title_page_content(doc, meta, word_count):
    add_title(doc, meta["title"], size=16)
    p = doc.add_paragraph()
    fmt_para(p, line=1.15, before=0, after=4, align=WD_ALIGN_PARAGRAPH.CENTER)
    r = p.add_run(meta.get("manuscript_type", "Original research article"))
    r.italic = True
    set_run_font(r, 11)

    p = doc.add_paragraph()
    fmt_para(p, line=1.15, before=0, after=18, align=WD_ALIGN_PARAGRAPH.CENTER)
    r = p.add_run(meta.get("target_journal", "Manuscript prepared for peer review"))
    set_run_font(r, 11)

    p = doc.add_paragraph()
    fmt_para(p, line=1.15, before=0, after=4, align=WD_ALIGN_PARAGRAPH.CENTER)
    authors = meta["authors"]
    for idx, author in enumerate(authors):
        if idx:
            r = p.add_run(", ")
            set_run_font(r, 12)
        r = p.add_run(author["name"])
        set_run_font(r, 12)
        sup = p.add_run("1")
        sup.font.superscript = True
        set_run_font(sup, 9)

    p = doc.add_paragraph()
    fmt_para(p, line=1.15, before=0, after=18, align=WD_ALIGN_PARAGRAPH.CENTER)
    r = p.add_run(
        "1 " + meta["department"] + ", " + meta["college"] + ", " + meta["address"]
    )
    r.italic = True
    set_run_font(r, 11)

    add_label_para(doc, "Corresponding author:", meta["corresponding_author"], size=11)
    add_label_para(
        doc,
        "Address:",
        meta["department"] + ", " + meta["college"] + ", " + meta["address"],
        size=11,
        after=2,
    )
    add_label_para(doc, "Email:", "[email address]", size=11, after=10)
    add_label_para(
        doc,
        "Word count:",
        f"{word_count:,} words (body, including tables; excluding abstract and references).",
        size=11,
    )
    add_label_para(doc, "Keywords:", ", ".join(meta["keywords"]), size=11, after=12)

    p = doc.add_paragraph()
    fmt_para(p, first_indent=False, line=1.15, before=6, after=4)
    r = p.add_run("Author biographies")
    r.bold = True
    set_run_font(r, 12)
    for author in authors:
        add_para(doc, author["bio"], first_indent=False, line=1.15, before=0, after=6, size=11)

    add_label_para(doc, "Author contributions:", meta["author_contributions"], size=11, before=4)
    add_label_para(doc, "Acknowledgements:", meta["acknowledgements"], size=11)
    add_label_para(doc, "Funding:", meta["funding"], size=11)
    add_label_para(doc, "Conflicts of interest:", meta["conflicts"], size=11)
    add_label_para(doc, "Ethics:", meta["ethics"], size=11)
    add_label_para(doc, "AI use disclosure:", meta["ai_disclosure"], size=11)
    add_label_para(doc, "Data and code availability:", meta["data_availability"], size=11)
    add_label_para(doc, "Repository:", meta["repository"], size=11, after=10)

    p = doc.add_paragraph()
    fmt_para(p, first_indent=False, line=1.15, before=6, after=0)
    r = p.add_run(
        "The manuscript file is anonymised for double-anonymous review. "
        "This title page is not sent to reviewers."
    )
    r.italic = True
    set_run_font(r, 10)


def build_title_page(data, suffix: str = ""):
    doc = setup_document(author=data["meta"]["corresponding_author"])
    add_title_page_content(doc, data["meta"], data["word_count"])
    path = OUT / f"ShramSetu_Title_Page{suffix}.docx"
    return save_docx(doc, path)


def add_body_blocks(doc, blocks, *, blinded=False):
    for block in blocks:
        kind = block["type"]
        if kind == "h1":
            add_h1(doc, block["text"])
        elif kind == "h2":
            add_h2(doc, block["text"])
        elif kind == "para":
            text = block["text"]
            if blinded and text.startswith("**Acknowledgements.**"):
                text = "**Acknowledgements.** Removed for anonymous review."
            add_para(doc, text, first_indent=True, line=2.0, before=0, after=0)
        elif kind == "bullets":
            add_bullets(doc, block["items"])
        elif kind == "numbered":
            add_numbered(doc, block["items"])
        elif kind == "table_caption":
            add_table_caption(doc, block["text"])
        elif kind == "table":
            add_table(doc, block["rows"])
        elif kind == "figure":
            add_figure(doc, block["path"], block["caption"])
        else:
            raise ValueError(f"Unknown block type: {kind}")


def build_manuscript(data, *, blinded: bool, suffix: str = ""):
    author = "Anonymous" if blinded else data["meta"]["corresponding_author"]
    doc = setup_document(author=author)
    add_title(doc, data["title"], size=14)
    add_abstract(doc, data["abstract"], data["keywords"])
    doc.add_page_break()
    add_body_blocks(doc, data["body_blocks"], blinded=blinded)
    add_references(doc, data["references"])
    label = "Blinded" if blinded else "Full"
    path = OUT / f"ShramSetu_Manuscript_{label}{suffix}.docx"
    return save_docx(doc, path)


def build_full_with_title_page(data, suffix: str = ""):
    """A convenience copy for the authors: title page, manuscript, references."""
    doc = setup_document(author=data["meta"]["corresponding_author"])
    add_title_page_content(doc, data["meta"], data["word_count"])
    doc.add_page_break()
    add_title(doc, data["title"], size=14)
    add_abstract(doc, data["abstract"], data["keywords"])
    doc.add_page_break()
    add_body_blocks(doc, data["body_blocks"], blinded=False)
    add_references(doc, data["references"])
    path = OUT / f"ShramSetu_Manuscript_Full{suffix}.docx"
    return save_docx(doc, path)


# ---------------------------------------------------------------------------
# HTML / PDF helpers
# ---------------------------------------------------------------------------

def inline_html(text: str) -> str:
    out = []
    for part in TOKEN_RE.split(text):
        if not part:
            continue
        if part.startswith("**") and part.endswith("**") and len(part) > 4:
            out.append(f"<strong>{html.escape(part[2:-2])}</strong>")
        elif part.startswith("*") and part.endswith("*") and len(part) > 2:
            out.append(f"<em>{html.escape(part[1:-1])}</em>")
        elif part.startswith("`") and part.endswith("`") and len(part) > 2:
            out.append(f"<code>{html.escape(part[1:-1])}</code>")
        else:
            out.append(html.escape(part))
    return "".join(out)


def strip_number(text: str) -> str:
    return re.sub(r"^\d+\.\s*", "", text)


def blocks_to_html(blocks, *, blinded=False):
    out = []
    for block in blocks:
        kind = block["type"]
        if kind == "h1":
            out.append(f"<h1>{inline_html(block['text'])}</h1>")
        elif kind == "h2":
            out.append(f"<h2>{inline_html(block['text'])}</h2>")
        elif kind == "para":
            text = block["text"]
            if blinded and text.startswith("**Acknowledgements.**"):
                text = "**Acknowledgements.** Removed for anonymous review."
            out.append(f'<p class="first">{inline_html(text)}</p>')
        elif kind == "bullets":
            items = "".join(f"<li>{inline_html(i)}</li>" for i in block["items"])
            out.append(f"<ul>{items}</ul>")
        elif kind == "numbered":
            items = "".join(
                f"<li>{inline_html(strip_number(i))}</li>"
                for i in block["items"]
            )
            out.append(f"<ol>{items}</ol>")
        elif kind == "table_caption":
            out.append(f'<p class="table-caption">{inline_html(block["text"])}</p>')
        elif kind == "table":
            rows = block["rows"]
            if not rows:
                continue
            header = "".join(f"<th>{inline_html(c)}</th>" for c in rows[0])
            body = "".join(
                "<tr>" + "".join(f"<td>{inline_html(c)}</td>" for c in row) + "</tr>"
                for row in rows[1:]
            )
            out.append(f"<table><thead><tr>{header}</tr></thead><tbody>{body}</tbody></table>")
        elif kind == "figure":
            caption = block["caption"]
            m = re.match(r"\*Figure (\d+)\.\s*(.*)\*$", caption)
            if m:
                cap = (
                    f"<strong>Figure {m.group(1)}.</strong> "
                    f"<em>{html.escape(m.group(2))}</em>"
                )
            else:
                cap = inline_html(caption)
            # Size the image explicitly: xhtml2pdf otherwise uses the bitmap's
            # 72-dpi size, which prints the figures too small.
            with Image.open(ROOT / block["path"]) as im:
                w, h = im.size
            width = min(6.3, 7.0 * w / h)
            out.append(
                f'<div class="figure"><img src="{html.escape(block["path"])}" '
                f'style="width: {width:.2f}in" />'
                f'<p class="caption">{cap}</p></div>'
            )
        else:
            raise ValueError(kind)
    return "\n".join(out)


def title_page_html(data):
    meta = data["meta"]
    authors = "".join(
        f"{html.escape(a['name'])}<sup>1</sup>" + (", " if i < len(meta["authors"]) - 1 else "")
        for i, a in enumerate(meta["authors"])
    )
    bios = "".join(
        f"<p class='small'>{html.escape(a['bio'])}</p>" for a in meta["authors"]
    )
    return f"""
    <div class="titlepage">
      <h1 class="doctitle">{html.escape(meta['title'])}</h1>
      <p class="center"><em>{html.escape(meta.get('manuscript_type', 'Original research article'))}</em></p>
      <p class="center">{html.escape(meta.get('target_journal', 'Manuscript prepared for peer review'))}</p>
      <p class="center authors">{authors}</p>
      <p class="center small"><em>1 {html.escape(meta['department'])}, {html.escape(meta['college'])}, {html.escape(meta['address'])}</em></p>

      <p><strong>Corresponding author:</strong> {html.escape(meta['corresponding_author'])}</p>
      <p><strong>Address:</strong> {html.escape(meta['department'])}, {html.escape(meta['college'])}, {html.escape(meta['address'])}</p>
      <p><strong>Email:</strong> [email address]</p>
      <p><strong>Word count:</strong> {data['word_count']:,} words (body, including tables; excluding abstract and references).</p>
      <p><strong>Keywords:</strong> {html.escape(', '.join(meta['keywords']))}</p>

      <h2>Author biographies</h2>
      {bios}

      <p><strong>Author contributions:</strong> {html.escape(meta['author_contributions'])}</p>
      <p><strong>Acknowledgements:</strong> {html.escape(meta['acknowledgements'])}</p>
      <p><strong>Funding:</strong> {html.escape(meta['funding'])}</p>
      <p><strong>Conflicts of interest:</strong> {html.escape(meta['conflicts'])}</p>
      <p><strong>Ethics:</strong> {html.escape(meta['ethics'])}</p>
      <p><strong>AI use disclosure:</strong> {html.escape(meta['ai_disclosure'])}</p>
      <p><strong>Data and code availability:</strong> {html.escape(meta['data_availability'])}</p>
      <p><strong>Repository:</strong> {html.escape(meta['repository'])}</p>
      <p class="small"><em>The manuscript file is anonymised for double-anonymous review. This title page is not sent to reviewers.</em></p>
    </div>
    """


PDF_CSS = """
@font-face { font-family: "Manuscript"; src: url("fonts/DejaVuSerif.ttf"); }
@font-face { font-family: "Manuscript"; font-weight: bold; src: url("fonts/DejaVuSerif-Bold.ttf"); }
@font-face { font-family: "Manuscript"; font-style: italic; src: url("fonts/DejaVuSerif-Italic.ttf"); }
@font-face { font-family: "Manuscript"; font-weight: bold; font-style: italic; src: url("fonts/DejaVuSerif-BoldItalic.ttf"); }
@page {
  size: letter;
  margin: 1in 1in 0.95in 1in;
  @frame footer {
    -pdf-frame-content: footerContent;
    bottom: 0.40in;
    margin-left: 1in;
    margin-right: 1in;
    height: 0.30in;
  }
}
body { font-family: "Manuscript", "Times New Roman", serif; font-size: 11pt; line-height: 1.45; color: #111; }
h1 { font-size: 13pt; text-align: center; margin: 18pt 0 6pt 0; page-break-after: avoid; }
h2 { font-size: 12pt; text-align: left; margin: 14pt 0 4pt 0; page-break-after: avoid; }
p { margin: 0 0 8pt 0; text-align: left; }
p.first { text-indent: 0.5in; }
p.center { text-align: center; }
p.small { font-size: 10pt; }
p.authors { font-size: 12pt; }
p.table-caption { font-size: 9.5pt; margin: 8pt 0 4pt 0; page-break-after: avoid; }
p.caption { font-size: 9.5pt; text-align: left; margin: 4pt 0 12pt 0; }
p.ref { text-indent: -0.5in; margin-left: 0.5in; margin-bottom: 8pt; overflow-wrap: break-word; }
h1.doctitle { font-size: 16pt; text-align: center; margin-top: 0; }
ul, ol { margin: 0 0 8pt 0.35in; padding-left: 0.25in; }
li { margin-bottom: 4pt; }
table { width: 100%; border-collapse: collapse; font-size: 8.5pt; margin: 4pt 0 12pt 0; page-break-inside: avoid; }
th, td { border: 0.5pt solid #888; padding: 3pt 4pt; vertical-align: top; text-align: left; }
th { background: #eeeeee; font-weight: bold; }
.figure { text-align: center; page-break-inside: avoid; margin: 8pt 0 4pt 0; }
.figure img { max-width: 100%; }
.titlepage { page-break-after: always; }
.titlepage p { font-size: 10pt; margin: 0 0 4pt 0; page-break-inside: avoid; }
.titlepage h1.doctitle { font-size: 15pt; margin: 0 0 6pt 0; }
.titlepage h2 { font-size: 11pt; margin: 8pt 0 3pt 0; }
.titlepage p.small { font-size: 9pt; }
.titlepage p.authors { font-size: 11pt; }
.pagebreak { page-break-before: always; }
#footerContent { text-align: center; font-size: 9pt; color: #555; }
code { font-family: "Courier New", monospace; font-size: 10pt; }
"""


def build_pdf(data, suffix: str = ""):
    body_html = blocks_to_html(data["body_blocks"], blinded=False)
    refs_html = "".join(f'<p class="ref">{inline_html(r)}</p>' for r in data["references"])
    document_html = f"""<!DOCTYPE html>
<html><head><meta charset="utf-8"><style>{PDF_CSS}</style></head>
<body>
{title_page_html(data)}
<h1>{html.escape(data['title'])}</h1>
<h1>Abstract</h1>
<p>{html.escape(data['abstract'])}</p>
<p><em>Keywords:</em> {html.escape(data['keywords'])}</p>
<div class="pagebreak"></div>
{body_html}
<h1 class="pagebreak">References</h1>
{refs_html}
<div id="footerContent">Page <pdf:pagenumber> of <pdf:pagecount></div>
</body></html>"""

    def link_callback(uri, rel):
        if uri.startswith("figures/"):
            return str(ROOT / uri)
        return uri

    pdf_path = OUT / f"ShramSetu_Manuscript{suffix}.pdf"
    with open(pdf_path, "wb") as fh:
        status = pisa.CreatePDF(
            src=document_html,
            dest=fh,
            encoding="utf-8",
            link_callback=link_callback,
        )
    if status.err:
        raise RuntimeError(f"PDF generation reported {status.err} error(s)")
    return pdf_path


# ---------------------------------------------------------------------------
# Cover letter
# ---------------------------------------------------------------------------

def parse_letter_blocks(path: Path):
    text = path.read_text(encoding="utf-8")
    blocks = []
    for chunk in re.split(r"\n\s*\n", text):
        chunk = chunk.strip()
        if not chunk:
            continue
        if chunk.startswith("# "):
            blocks.append({"type": "title", "text": chunk[2:].strip()})
        elif chunk.startswith("## "):
            blocks.append({"type": "h2", "text": chunk[3:].strip()})
        else:
            blocks.append({"type": "para", "text": chunk})
    return blocks


def add_letter_block(doc, block):
    if block["type"] == "title":
        return
    p = doc.add_paragraph()
    if block["type"] == "h2":
        fmt_para(p, first_indent=False, line=1.1, before=8, after=4)
        r = p.add_run(block["text"])
        r.bold = True
        set_run_font(r, 10.5)
        return
    fmt_para(p, first_indent=False, line=1.1, before=0, after=6)
    lines = block["text"].splitlines()
    for idx, line in enumerate(lines):
        if idx:
            p.add_run().add_break()
        add_runs(p, line, size=10.5)


def build_cover_letter_docx(
    md_name: str = "cover_letter_information_development.md",
    out_name: str = "ShramSetu_Cover_Letter_Information_Development.docx",
):
    doc = Document()
    section = doc.sections[0]
    section.top_margin = section.bottom_margin = Inches(0.85)
    section.left_margin = section.right_margin = Inches(1)
    style = doc.styles["Normal"]
    style.font.name = FONT
    style.font.size = Pt(10.5)
    style.paragraph_format.line_spacing = 1.1
    style.paragraph_format.space_after = Pt(0)
    doc.core_properties.author = "ShramSetu authors"
    doc.core_properties.title = "Cover letter"

    blocks = parse_letter_blocks(ROOT / md_name)
    for block in blocks:
        add_letter_block(doc, block)

    path = OUT / out_name
    return save_docx(doc, path)


def build_cover_letter_pdf(
    md_name: str = "cover_letter_information_development.md",
    out_name: str = "ShramSetu_Cover_Letter_Information_Development.pdf",
):
    blocks = parse_letter_blocks(ROOT / md_name)
    parts = []
    for block in blocks:
        if block["type"] == "title":
            continue
        if block["type"] == "h2":
            parts.append(f"<h2>{html.escape(block['text'])}</h2>")
        else:
            text = "<br/>".join(
                inline_html(line) for line in block["text"].splitlines()
            )
            parts.append(f"<p>{text}</p>")
    letter_html = f"""<!DOCTYPE html>
<html><head><meta charset="utf-8"><style>
@page {{ size: letter; margin: 0.85in 1in; }}
body {{ font-family: "Times New Roman", "Liberation Serif", serif; font-size: 10.5pt; line-height: 1.2; color: #111; }}
p {{ margin: 0 0 7pt 0; }}
h2 {{ font-size: 10.5pt; margin: 10pt 0 4pt 0; }}
</style></head><body>
{''.join(parts)}
</body></html>"""
    path = OUT / out_name
    with open(path, "wb") as fh:
        status = pisa.CreatePDF(src=letter_html, dest=fh, encoding="utf-8")
    if status.err:
        raise RuntimeError(f"Cover letter PDF reported {status.err} error(s)")
    return path


# ---------------------------------------------------------------------------
# EJISDC (Wiley) variant
# ---------------------------------------------------------------------------

def add_ejisdc_title_page_content(doc, meta, data):
    add_title(doc, meta["ejisdc_title"], size=16)

    p = doc.add_paragraph()
    fmt_para(p, line=1.15, before=0, after=4, align=WD_ALIGN_PARAGRAPH.CENTER)
    r = p.add_run(f"{meta['ejisdc_article_type']} for {meta['ejisdc_journal']}")
    r.italic = True
    set_run_font(r, 11)

    add_label_para(doc, "Running title:", meta["ejisdc_running_title"], size=11, after=12)

    p = doc.add_paragraph()
    fmt_para(p, line=1.15, before=0, after=4, align=WD_ALIGN_PARAGRAPH.CENTER)
    for idx, author in enumerate(meta["authors"]):
        if idx:
            r = p.add_run(", ")
            set_run_font(r, 12)
        r = p.add_run(author["name"])
        set_run_font(r, 12)
        sup = p.add_run("1")
        sup.font.superscript = True
        set_run_font(sup, 9)

    affiliation = meta["department"] + ", " + meta["college"] + ", " + meta["address"]
    p = doc.add_paragraph()
    fmt_para(p, line=1.15, before=0, after=16, align=WD_ALIGN_PARAGRAPH.CENTER)
    r = p.add_run("1 " + affiliation)
    r.italic = True
    set_run_font(r, 11)

    add_label_para(doc, "Corresponding author:", meta["corresponding_author"], size=11)
    add_label_para(doc, "Address:", affiliation, size=11, after=2)
    add_label_para(doc, "Email:", "[email address]", size=11, after=2)
    add_label_para(doc, "ORCID iD:", "[ORCID iD] (required for the submitting author)", size=11, after=10)
    add_label_para(
        doc,
        "Article statistics:",
        f"{data['word_count']:,} words of main text (limit 10,000; excluding references); "
        f"abstract {data['abstract_words']} words (limit 250); "
        f"{len(meta['ejisdc_keywords'])} keywords (limit 4-6).",
        size=11,
    )
    add_label_para(doc, "Keywords:", ", ".join(meta["ejisdc_keywords"]), size=11, after=12)

    p = doc.add_paragraph()
    fmt_para(p, first_indent=False, line=1.15, before=6, after=4)
    r = p.add_run("Author biographies")
    r.bold = True
    set_run_font(r, 12)
    for author in meta["authors"]:
        bio = meta["ejisdc_bios"][author["name"]]
        para = doc.add_paragraph()
        fmt_para(para, first_indent=False, line=1.15, before=0, after=6)
        rn = para.add_run(author["name"] + ". ")
        rn.bold = True
        set_run_font(rn, 11)
        add_runs(para, bio, size=11)

    add_label_para(doc, "Author contributions:", meta["author_contributions"], size=11, before=4)
    add_label_para(doc, "Acknowledgements:", meta["acknowledgements"], size=11)
    add_label_para(doc, "Funding:", meta["funding"], size=11)
    add_label_para(doc, "Conflict of interest:", meta["conflicts"], size=11)
    add_label_para(doc, "Ethics:", meta["ethics"], size=11)
    add_label_para(doc, "Use of generative artificial intelligence:", meta["ai_disclosure"], size=11)
    add_label_para(doc, "Data and code availability:", meta["data_availability"], size=11)
    add_label_para(doc, "Repository:", meta["repository"], size=11, after=10)

    p = doc.add_paragraph()
    fmt_para(p, first_indent=False, line=1.15, before=6, after=0)
    r = p.add_run(
        "The main text file is anonymised for double-anonymous review. "
        "This title page is not sent to reviewers."
    )
    r.italic = True
    set_run_font(r, 10)


def build_ejisdc_title_page(data):
    doc = setup_document(author=data["meta"]["corresponding_author"])
    add_ejisdc_title_page_content(doc, data["meta"], data)
    path = OUT / "ShramSetu_Title_Page_EJISDC.docx"
    return save_docx(doc, path)


def build_ejisdc_manuscript(data, *, blinded=True):
    doc = setup_document(author="Anonymous" if blinded else data["meta"]["corresponding_author"])
    add_title(doc, data["title"], size=14)
    add_abstract(doc, data["abstract"], data["keywords"])
    doc.add_page_break()
    add_body_blocks(doc, data["body_blocks"], blinded=blinded)
    add_references(doc, data["references"])
    label = "Blinded" if blinded else "Full"
    path = OUT / f"ShramSetu_Manuscript_{label}_EJISDC.docx"
    return save_docx(doc, path)


def build_ejisdc_full(data):
    doc = setup_document(author=data["meta"]["corresponding_author"])
    add_ejisdc_title_page_content(doc, data["meta"], data)
    doc.add_page_break()
    add_title(doc, data["title"], size=14)
    add_abstract(doc, data["abstract"], data["keywords"])
    doc.add_page_break()
    add_body_blocks(doc, data["body_blocks"], blinded=False)
    add_references(doc, data["references"])
    path = OUT / "ShramSetu_Manuscript_Full_EJISDC.docx"
    return save_docx(doc, path)


def ejisdc_title_page_html(data):
    meta = data["meta"]
    authors = "".join(
        f"{html.escape(a['name'])}<sup>1</sup>" + (", " if i < len(meta["authors"]) - 1 else "")
        for i, a in enumerate(meta["authors"])
    )
    bios = "".join(
        f"<p class='small'><strong>{html.escape(a['name'])}.</strong> "
        f"{html.escape(meta['ejisdc_bios'][a['name']])}</p>"
        for a in meta["authors"]
    )
    affiliation = f"{meta['department']}, {meta['college']}, {meta['address']}"
    return f"""
    <div class="titlepage">
      <h1 class="doctitle">{html.escape(meta['ejisdc_title'])}</h1>
      <p class="center"><em>{html.escape(meta['ejisdc_article_type'])} for {html.escape(meta['ejisdc_journal'])}</em></p>
      <p><strong>Running title:</strong> {html.escape(meta['ejisdc_running_title'])}</p>
      <p class="center authors">{authors}</p>
      <p class="center small"><em>1 {html.escape(affiliation)}</em></p>
      <p><strong>Corresponding author:</strong> {html.escape(meta['corresponding_author'])}</p>
      <p><strong>Address:</strong> {html.escape(affiliation)}</p>
      <p><strong>Email:</strong> [email address]</p>
      <p><strong>ORCID iD:</strong> [ORCID iD] (required for the submitting author)</p>
      <p><strong>Article statistics:</strong> {data['word_count']:,} words of main text (limit 10,000; excluding references); abstract {data['abstract_words']} words (limit 250); {len(meta['ejisdc_keywords'])} keywords (limit 4-6).</p>
      <p><strong>Keywords:</strong> {html.escape(', '.join(meta['ejisdc_keywords']))}</p>
      <h2>Author biographies</h2>
      {bios}
      <p><strong>Author contributions:</strong> {html.escape(meta['author_contributions'])}</p>
      <p><strong>Acknowledgements:</strong> {html.escape(meta['acknowledgements'])}</p>
      <p><strong>Funding:</strong> {html.escape(meta['funding'])}</p>
      <p><strong>Conflict of interest:</strong> {html.escape(meta['conflicts'])}</p>
      <p><strong>Ethics:</strong> {html.escape(meta['ethics'])}</p>
      <p><strong>Use of generative artificial intelligence:</strong> {html.escape(meta['ai_disclosure'])}</p>
      <p><strong>Data and code availability:</strong> {html.escape(meta['data_availability'])}</p>
      <p><strong>Repository:</strong> {html.escape(meta['repository'])}</p>
      <p class="small"><em>The main text file is anonymised for double-anonymous review. This title page is not sent to reviewers.</em></p>
    </div>
    """


def build_ejisdc_title_page_pdf(data):
    page_html = ejisdc_title_page_html(data).replace(
        'class="titlepage"', 'class="titlepage standalone"'
    )
    document_html = f"""<!DOCTYPE html>
<html><head><meta charset="utf-8"><style>{PDF_CSS}
.titlepage.standalone {{ page-break-after: auto; }}
</style></head>
<body>
{page_html}
<div id="footerContent">Page <pdf:pagenumber> of <pdf:pagecount></div>
</body></html>"""
    path = OUT / "ShramSetu_Title_Page_EJISDC.pdf"
    with open(path, "wb") as fh:
        status = pisa.CreatePDF(src=document_html, dest=fh, encoding="utf-8")
    if status.err:
        raise RuntimeError(f"Title page PDF reported {status.err} error(s)")
    return path


def build_ejisdc_pdf(data, *, blinded=False):
    body_html = blocks_to_html(data["body_blocks"], blinded=blinded)
    refs_html = "".join(f'<p class="ref">{inline_html(r)}</p>' for r in data["references"])
    front_html = "" if blinded else ejisdc_title_page_html(data)
    document_html = f"""<!DOCTYPE html>
<html><head><meta charset="utf-8"><style>{PDF_CSS}</style></head>
<body>
{front_html}
<h1>{html.escape(data['title'])}</h1>
<h1>Abstract</h1>
<p>{html.escape(data['abstract'])}</p>
<p><em>Keywords:</em> {html.escape(data['keywords'])}</p>
<div class="pagebreak"></div>
{body_html}
<h1 class="pagebreak">References</h1>
{refs_html}
<div id="footerContent">Page <pdf:pagenumber> of <pdf:pagecount></div>
</body></html>"""

    def link_callback(uri, rel):
        if uri.startswith("figures/"):
            return str(ROOT / uri)
        return uri

    pdf_path = OUT / (
        "ShramSetu_Manuscript_Blinded_EJISDC.pdf"
        if blinded
        else "ShramSetu_Manuscript_EJISDC.pdf"
    )
    with open(pdf_path, "wb") as fh:
        status = pisa.CreatePDF(
            src=document_html,
            dest=fh,
            encoding="utf-8",
            link_callback=link_callback,
        )
    if status.err:
        raise RuntimeError(f"PDF generation reported {status.err} error(s)")
    return pdf_path


# ---------------------------------------------------------------------------
# Main
# ---------------------------------------------------------------------------

def main():
    data = load_manuscript()
    id_data = sage_variant(data)
    print(f"Title: {data['title']}")
    print(f"Body word count (incl. tables): {data['word_count']:,}")
    print(f"Abstract word count: {count_words(data['abstract'])}")
    print(f"ID abstract word count: {len(id_data['abstract'].split())}")
    print(f"References: {len(data['references'])} (APA); {len(id_data['references'])} (Sage Harvard)")

    outputs = []
    outputs.append(build_title_page(data))
    outputs.append(build_manuscript(data, blinded=True))
    outputs.append(build_full_with_title_page(data))
    outputs.append(build_pdf(data))
    outputs.append(build_title_page(id_data, suffix="_InformationDevelopment"))
    outputs.append(build_manuscript(id_data, blinded=True, suffix="_InformationDevelopment"))
    outputs.append(build_full_with_title_page(id_data, suffix="_InformationDevelopment"))
    outputs.append(build_pdf(id_data, suffix="_InformationDevelopment"))
    outputs.append(build_cover_letter_docx())
    outputs.append(build_cover_letter_pdf())

    ej = load_ejisdc_manuscript()
    print(
        f"\nEJISDC: title {len(ej['title'])} chars; abstract {ej['abstract_words']} words; "
        f"keywords {len([k for k in ej['keywords'].split(';') if k.strip()])}; "
        f"main text {ej['word_count']:,} words; references {len(ej['references'])}"
    )
    outputs.append(build_ejisdc_title_page(ej))
    outputs.append(build_ejisdc_title_page_pdf(ej))
    outputs.append(build_ejisdc_manuscript(ej, blinded=True))
    outputs.append(build_ejisdc_pdf(ej, blinded=True))
    outputs.append(build_ejisdc_full(ej))
    ejisdc_pdf = build_ejisdc_pdf(ej)
    outputs.append(ejisdc_pdf)
    outputs.append(
        build_cover_letter_docx("cover_letter_ejisdc.md", "ShramSetu_Cover_Letter_EJISDC.docx")
    )
    outputs.append(
        build_cover_letter_pdf("cover_letter_ejisdc.md", "ShramSetu_Cover_Letter_EJISDC.pdf")
    )

    # One clearly named file pair that readers can open or download: the full
    # EJISDC paper (title page, abstract, body, figures, tables, references).
    import shutil

    full_pdf = OUT / "ShramSetu_Research_Paper_Full.pdf"
    shutil.copyfile(ejisdc_pdf, full_pdf)
    outputs.append(full_pdf)
    full_docx = OUT / "ShramSetu_Research_Paper_Full.docx"
    full_docx_src = OUT / "ShramSetu_Manuscript_Full_EJISDC.docx"
    if not full_docx_src.exists():
        full_docx_src = OUT / "ShramSetu_Manuscript_Full_EJISDC_new.docx"
    shutil.copyfile(full_docx_src, full_docx)
    outputs.append(full_docx)

    for path in outputs:
        print(f"Wrote {path.relative_to(ROOT)} ({path.stat().st_size:,} bytes)")


if __name__ == "__main__":
    main()
