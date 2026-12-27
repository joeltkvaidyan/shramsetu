#!/usr/bin/env python3
"""Validate the generated ShramSetu manuscript package."""

from __future__ import annotations

import json
import re
from pathlib import Path

import pymupdf
from docx import Document

ROOT = Path(__file__).resolve().parent
OUT = ROOT / "output"

AUTHORS = [
    "Fadhl Mohammed Nalakath",
    "Hasibul Ansari",
    "Joel TK Vaidyan",
    "Madhav Rammohan",
]
IDENTIFIERS = [
    "Fadhl",
    "Hasibul",
    "Joel",
    "Madhav",
    "Chengannur",
    "Simi",
    "Geetha",
    "Suvarna",
    "joeltkvaidyan",
    "Nalakath",
    "Ansari",
    "Rammohan",
    "Vaidyan",
]

failures: list[str] = []


def check(condition: bool, message: str) -> None:
    status = "OK  " if condition else "FAIL"
    print(f"[{status}] {message}")
    if not condition:
        failures.append(message)


def docx_text(path: Path) -> str:
    doc = Document(path)
    return "\n".join(p.text for p in doc.paragraphs)


def pdf_text(path: Path) -> str:
    with pymupdf.open(path) as doc:
        return " ".join(" ".join(page.get_text() for page in doc).split())


def has_word(text: str, word: str) -> bool:
    return bool(re.search(r"\b" + re.escape(word) + r"\b", text, flags=re.I))


print("== DOCX structure ==")
for name in [
    "ShramSetu_Title_Page.docx",
    "ShramSetu_Manuscript_Blinded.docx",
    "ShramSetu_Manuscript_Full.docx",
    "ShramSetu_Title_Page_InformationDevelopment.docx",
    "ShramSetu_Manuscript_Blinded_InformationDevelopment.docx",
    "ShramSetu_Manuscript_Full_InformationDevelopment.docx",
    "ShramSetu_Cover_Letter_Information_Development.docx",
    "ShramSetu_Title_Page_EJISDC.docx",
    "ShramSetu_Manuscript_Blinded_EJISDC.docx",
    "ShramSetu_Manuscript_Full_EJISDC.docx",
    "ShramSetu_Cover_Letter_EJISDC.docx",
]:
    path = OUT / name
    check(path.exists(), f"{name} exists")
    if not path.exists():
        continue
    doc = Document(path)
    print(
        f"       {len(doc.paragraphs)} paragraphs, {len(doc.tables)} tables, "
        f"{len(doc.inline_shapes)} figures"
    )

print("\n== Anonymity ==")
for name in [
    "ShramSetu_Manuscript_Blinded.docx",
    "ShramSetu_Manuscript_Blinded_InformationDevelopment.docx",
    "ShramSetu_Manuscript_Blinded_EJISDC.docx",
]:
    path = OUT / name
    users = [p.text for p in Document(path).paragraphs]
    text = "\n".join(users)
    hits = [word for word in IDENTIFIERS if has_word(text, word)]
    check(not hits, f"{name} contains no author identifiers (found: {hits or 'none'})")
    check(
        "github.com" not in text and "joeltkvaidyan" not in text,
        f"{name} contains no repository URL",
    )
    check(
        "Removed for anonymous review" in text,
        f"{name} replaces the acknowledgements with an anonymity note",
    )

print("\n== Full and title page ==")
for name in ["ShramSetu_Manuscript_Full.docx", "ShramSetu_Title_Page.docx"]:
    text = docx_text(OUT / name)
    missing = [a for a in AUTHORS if a not in text]
    check(not missing, f"{name} contains all author names (missing: {missing or 'none'})")
    check("github.com" in text, f"{name} contains the repository URL")

id_title = docx_text(OUT / "ShramSetu_Title_Page_InformationDevelopment.docx")
check("Information Development" in id_title, "ID title page names Information Development")
check("[email address]" in id_title, "ID title page has an email placeholder")

print("\n== PDFs ==")
for name, journal_marker in [
    ("ShramSetu_Manuscript.pdf", "Manuscript prepared for peer review"),
    ("ShramSetu_Manuscript_InformationDevelopment.pdf", "Information Development"),
    ("ShramSetu_Manuscript_EJISDC.pdf", "The Electronic Journal of Information Systems in Developing Countries"),
]:
    path = OUT / name
    check(path.exists(), f"{name} exists")
    text = pdf_text(path)
    with pymupdf.open(path) as doc:
        print(f"       {len(doc)} pages")
    check(journal_marker in text, f"{name} contains '{journal_marker}'")
    check("Removed for anonymous review" not in text, f"{name} has no leftover anonymity note")
    check("Refusal n" in text and "Unans. n" in text, f"{name} uses the revised Table 3 headers")
    check("References" in text, f"{name} contains a References section")

apa_text = pdf_text(OUT / "ShramSetu_Manuscript.pdf")
check("Raffel, C. (2021)" in apa_text, "APA PDF uses APA reference punctuation")
check("Herd & Moynihan" in apa_text, "APA PDF keeps APA ampersand citations")

id_text = pdf_text(OUT / "ShramSetu_Manuscript_InformationDevelopment.pdf")
check("Raffel, C. (2021) 'Extracting training data" in id_text, "ID PDF uses Sage Harvard references")
check("Herd and Moynihan" in id_text, "ID PDF uses Sage Harvard 'and' citations")
check("Herd & Moynihan" not in id_text, "ID PDF has no APA ampersand citations")

print("\n== Cover letter ==")
cover = pdf_text(OUT / "ShramSetu_Cover_Letter_Information_Development.pdf")
check("Information Development" in cover, "cover letter names Information Development")
check("Autónoma" in cover, "cover letter preserves the editor's accented affiliation")
check("AI writing assistant" in cover, "cover letter includes the AI-use disclosure")
with pymupdf.open(OUT / "ShramSetu_Cover_Letter_Information_Development.pdf") as doc:
    print(f"       {len(doc)} pages")

print("\n== EJISDC package ==")
meta = json.loads((ROOT / "metadata.json").read_text(encoding="utf-8"))
check(len(meta["ejisdc_running_title"]) < 45, "EJISDC running title is fewer than 45 characters")
check(
    "Artificial Intelligence" in meta["ejisdc_title"] and " AI " not in meta["ejisdc_title"],
    "EJISDC title spells out abbreviations",
)
for name, bio in meta["ejisdc_bios"].items():
    bio_words = len(bio.split())
    check(
        95 <= bio_words <= 200,
        f"EJISDC biography for {name} is 100-200 words ({bio_words} words)",
    )

ej_title = docx_text(OUT / "ShramSetu_Title_Page_EJISDC.docx")
missing = [a for a in AUTHORS if a not in ej_title]
check(not missing, f"EJISDC title page contains all author names (missing: {missing or 'none'})")
check("github.com" in ej_title, "EJISDC title page contains the repository URL")
check(
    "The Electronic Journal of Information Systems in Developing Countries" in ej_title,
    "EJISDC title page names the journal",
)
check("Running title: From Registration to Claim" in ej_title, "EJISDC title page has the running title")
check(
    "[ORCID iD]" in ej_title and "[email address]" in ej_title,
    "EJISDC title page has ORCID and email placeholders",
)

ej_blinded = docx_text(OUT / "ShramSetu_Manuscript_Blinded_EJISDC.docx")
check("Nyaki et al. (2026)" in ej_blinded, "EJISDC main text cites an EJISDC article")
check(
    "Use of generative artificial intelligence in this research." in ej_blinded,
    "EJISDC main text declares generative-AI use in the Methods",
)
check("Our epistemological stance" in ej_blinded, "EJISDC main text states the epistemological stance")

cover = pdf_text(OUT / "ShramSetu_Cover_Letter_EJISDC.pdf")
check(
    "The Electronic Journal of Information Systems in Developing Countries" in cover,
    "EJISDC cover letter names the journal",
)
check(
    "Silvia Masiero" in cover and "Richard Heeks" in cover,
    "EJISDC cover letter suggests a senior editor and reviewers",
)
check("generative AI" in cover, "EJISDC cover letter declares generative-AI use")
with pymupdf.open(OUT / "ShramSetu_Cover_Letter_EJISDC.pdf") as doc:
    print(f"       {len(doc)} pages")

ej_pdf = pdf_text(OUT / "ShramSetu_Manuscript_EJISDC.pdf")
check(
    "Abdurahman, S., & Kabanda, S. (2024)" in ej_pdf,
    "EJISDC PDF includes the EJISDC references",
)
check("Nyaki, E., Nystrand, M. J., & Mwinuka, L. (2026)" in ej_pdf, "EJISDC PDF includes Nyaki et al. (2026)")
check("Singh, U. (2021)" in ej_pdf, "EJISDC PDF includes Singh (2021)")

print("\n== EJISDC PDF title page and blinded copy ==")
ej_title_pdf = OUT / "ShramSetu_Title_Page_EJISDC.pdf"
check(ej_title_pdf.exists(), "ShramSetu_Title_Page_EJISDC.pdf exists")
if ej_title_pdf.exists():
    ttext = pdf_text(ej_title_pdf)
    with pymupdf.open(ej_title_pdf) as doc:
        print(f"       {len(doc)} pages")
        check(len(doc) < 4, "EJISDC title page PDF fits in 3 pages")
    check("From Registration to Claim" in ttext, "EJISDC title page PDF has the running title")
    check("Author biographies" in ttext, "EJISDC title page PDF has the biographies")

ej_blind_pdf = OUT / "ShramSetu_Manuscript_Blinded_EJISDC.pdf"
check(ej_blind_pdf.exists(), "ShramSetu_Manuscript_Blinded_EJISDC.pdf exists")
if ej_blind_pdf.exists():
    btext = pdf_text(ej_blind_pdf)
    check("Removed for anonymous review" in btext, "blinded EJISDC PDF has the anonymity note")
    leaked = [w for w in IDENTIFIERS if has_word(btext, w)]
    check(not leaked, f"blinded EJISDC PDF has no author identifiers (found: {leaked or 'none'})")
    check("github.com" not in btext, "blinded EJISDC PDF has no repository URL")

print("\n== Downloadable full paper ==")
for name in ["ShramSetu_Research_Paper_Full.pdf", "ShramSetu_Research_Paper_Full.docx"]:
    check((OUT / name).exists(), f"{name} exists")
full_text = pdf_text(OUT / "ShramSetu_Research_Paper_Full.pdf")
for marker in [
    "From Registration to Claim",
    "Abstract",
    "1. Introduction",
    "Figure 1.",
    "Figure 2.",
    "Figure 3.",
    "Table 5.",
    "References",
]:
    check(marker in full_text, f"full paper PDF contains {marker}")
check(
    full_text == ej_pdf,
    "full paper PDF is the same document as the EJISDC reading copy",
)

print("\n== Word counts ==")
manuscript = (ROOT / "manuscript.md").read_text(encoding="utf-8")
body = manuscript.split("## 1. Introduction", 1)[1].split("## References", 1)[0]
body_words = len(re.findall(r"\b[\w\u0900-\u0DFF]+", body))
abstract = manuscript.split("## Abstract", 1)[1].split("**Keywords:**", 1)[0]
abstract_words = len(abstract.split())
print(f"       Body: {body_words:,} words; abstract: {abstract_words} words")
check(body_words <= 8000, "body is within the JoCI 8,000-word limit")
check(200 <= abstract_words <= 300, "abstract is within the JoCI 200-300-word range")
id_abstract = (ROOT / "abstract_150.md").read_text(encoding="utf-8").split("\n\n")[1]
check(len(id_abstract.split()) <= 150, "ID abstract is within 150 words")

ej_text = (ROOT / "manuscript_ejisdc.md").read_text(encoding="utf-8")
ej_abstract = ej_text.split("## Abstract", 1)[1].split("**Keywords:**", 1)[0].strip()
ej_kw = ej_text.split("**Keywords:**", 1)[1].split("\n", 1)[0].strip()
ej_kw_count = len([k for k in ej_kw.split(";") if k.strip()])
ej_body = ej_text.split("## 1. Introduction", 1)[1].split("## References", 1)[0]
ej_body_words = len(re.findall(r"\b[\w\u0900-\u0DFF]+\b", ej_body))
print(
    f"       EJISDC: abstract {len(ej_abstract.split())} words; keywords {ej_kw_count}; "
    f"body {ej_body_words:,} words"
)
check(len(ej_abstract.split()) <= 250, "EJISDC abstract is within 250 words")
check(4 <= ej_kw_count <= 6, "EJISDC keywords are within 4-6")
check(ej_body_words <= 10000, "EJISDC main text is within the 10,000-word limit")

print("\n== Result ==")
if failures:
    print(f"{len(failures)} check(s) failed:")
    for failure in failures:
        print(f" - {failure}")
    raise SystemExit(1)
print("All checks passed.")
