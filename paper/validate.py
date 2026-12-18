#!/usr/bin/env python3
"""Validate the generated ShramSetu manuscript package."""

from __future__ import annotations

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

print("\n== Result ==")
if failures:
    print(f"{len(failures)} check(s) failed:")
    for failure in failures:
        print(f" - {failure}")
    raise SystemExit(1)
print("All checks passed.")
