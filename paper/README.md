# ShramSetu manuscript package

**Status: complete draft. Not submitted and not published.**

**Title:** From Registration to Claim: Designing and Evaluating a Verification-Gated Multilingual AI Access Layer for Migrant Worker Welfare

**Authors:** Fadhl Mohammed Nalakath, Hasibul Ansari, Joel TK Vaidyan (corresponding), Madhav Rammohan

**Affiliation:** Department of Computer Science and Engineering, College of Engineering Chengannur, Chengannur, Kerala 689121, India

**Repository:** https://github.com/joeltkvaidyan/2023-2027_batch_c_csd415-project-groupno6_shramsetu

The repository is public but currently has **no LICENSE file**. This matters only for the JOSS route (see `SUBMISSION_GUIDE.md`).

---

## What is in this folder

| File | Purpose |
|---|---|
| `manuscript.md` | Full manuscript source, APA 7, 299-word abstract (269 by whitespace), 30 references, 7,892-word conservative body count. |
| `metadata.json` | Authors, bios, disclosures, funding, ethics, repository, 150-word abstract. |
| `make_figures.py` | Regenerates the three figures. |
| `figures/` | Figure PNGs used in the manuscript. |
| `build_docs.py` | Builds every DOCX/PDF in `output/`. |
| `validate.py` | Runs structural, anonymity, reference-style, and word-count checks. |
| `cover_letter_information_development.md` | Cover letter for *Information Development*. |
| `abstract_150.md` | 144-word abstract for *Information Development*. |
| `references_sage_harvard.md` | Sage Harvard reference list for *Information Development*. |
| `SUBMISSION_GUIDE.md` | No-fee venue comparison, exact submission steps, and policy caveats. |

## Output files

### Information Development (Sage) — recommended, policy-compatible

- `output/ShramSetu_Manuscript_Blinded_InformationDevelopment.docx` — blinded manuscript, 150-word abstract, Sage Harvard references.
- `output/ShramSetu_Title_Page_InformationDevelopment.docx` — separate title page with author details and statements.
- `output/ShramSetu_Manuscript_Full_InformationDevelopment.docx` — title page + manuscript for the authors' records.
- `output/ShramSetu_Manuscript_InformationDevelopment.pdf` — reading copy, not the submission file.
- `output/ShramSetu_Cover_Letter_Information_Development.docx` / `.pdf` — cover letter.

*Information Development* is a subscription journal: there is no fee to submit or publish; open access is optional and paid. Its policy permits generative-AI use with disclosure, which is why this version is the primary recommendation.

### Journal of Community Informatics (JoCI) — best mission fit, but requires a human rewrite

- `output/ShramSetu_Manuscript_Blinded.docx` — blinded manuscript, 299-word abstract, APA 7 references.
- `output/ShramSetu_Title_Page.docx` — separate title page.
- `output/ShramSetu_Manuscript_Full.docx` — title page + manuscript.
- `output/ShramSetu_Manuscript.pdf` — reading copy.

JoCI is diamond open access with no fees, but its AI policy limits AI use to **language correction only**. The current manuscript was drafted with an AI writing assistant. **Do not submit the JoCI files as-is.** The authors must rewrite the text in their own words first; see `SUBMISSION_GUIDE.md`.

### Preprint

The PDFs can be posted on TechRxiv or SSRN at no cost. A preprint is not peer review. Disclose the AI writing assistance and check the target journal's preprint policy before posting.

---

## What you must fill in

1. Replace `[email address]` in the title page and cover letter with the corresponding author's email.
2. Replace `[Date]` in the cover letter.
3. Add ORCID iDs if the journal asks for them (none are included yet).
4. Confirm the author order, corresponding author, funding, conflicts, and ethics statements.
5. For JoCI only: rewrite the manuscript in your own words and change the AI disclosure to language-editing only.
6. Before submitting, re-check the target journal's current word limit, abstract limit, reference style, and AI policy.

## Rebuild

```powershell
& "C:\Users\joeljiya\AppData\Local\Temp\opencode\paper-venv\Scripts\python.exe" .\build_docs.py
& "C:\Users\joeljiya\AppData\Local\Temp\opencode\paper-venv\Scripts\python.exe" .\validate.py
```

The build uses `python-docx`, `Pillow`, `matplotlib`, and `xhtml2pdf`. The PDF uses the open-source DejaVu Serif fonts in `fonts/`; the DOCX uses Times New Roman.

## Key numbers

- Retrieval: hit@1 45/49 (92%), hit@3 47/49 (96%) on 49 factual questions across six languages.
- Retrieval refusal: 12/13 off-topic or injection questions (92%).
- End-to-end safety: 10/10 refused, zero system errors (earlier 62-document corpus, 2026-10-02).
- Verification record: 206 server + 103 AI-service + 61 frontend = 370 automated tests.
- Corpus: 65 active documents, 11 superseded, 66 FAISS vectors; 80-entry source registry; 13 excluded claims; 0.45 similarity gate.
- Evidence base: SIIMS 2026 (1,824 workers), AAWAZ, Kochi Labourline, e-Shram (31.78 crore registrations), Mondal et al. (2024).

## Integrity notes

- The paper reports a **technical evaluation**, not a field deployment or worker-outcome study. The limitations section says so explicitly. Do not let a cover letter or press summary imply otherwise.
- The references were checked against the project records and sources, but URLs change. Re-verify the DOI/URLs before submission.
- The evaluation questions were authored by the project team; the paper says this is a convenience sample and that the BM25 weight was tuned on the same set.
- The authors are the developers; the paper discloses this as a confirmation-bias risk.
- AI is not an author. The authors are responsible for every claim.

## What I could not do

I cannot create journal accounts, verify your identity, supply your email or ORCID, or press the submit button. Those steps require the authors. I also cannot guarantee acceptance. The package is prepared so that submission is a matter of filling the placeholders and uploading the files.
