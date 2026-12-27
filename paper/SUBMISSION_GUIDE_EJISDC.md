# How to publish the ShramSetu paper in *The Electronic Journal of Information Systems in Developing Countries* (EJISDC)

**Checked 27 December 2026. Re-check every rule and fee on the journal website before submitting; journals change their rules.**

This guide has three parts: what the journal asks for, how this package meets each rule, and the exact steps to submit. The EJISDC version is built from `manuscript_ejisdc.md`, which is adapted from your existing `manuscript.md`.

---

## 1. The journal in brief

| Item | Detail |
|---|---|
| Journal | *The Electronic Journal of Information Systems in Developing Countries* (EJISDC), published by Wiley |
| Online ISSN | 1681-4835 |
| Editor-in-Chief | Dr Hameed Chughtai, Lancaster University Management School, UK |
| Scope | Design, development, implementation, management, and evaluation of information systems in the Global South. All papers must explicitly engage a developing-country context. |
| Article type for this paper | **Research Article** (max. 10,000 words of main text, excluding references and appendices) |
| Review | Double-anonymous; typically one Senior Editor, an Associate Editor, and 2–3 reviewers |
| Publishing model | Hybrid: subscription route is free to publish; open access is optional and paid |
| Open access fee (APC) | 3,960 USD / 2,670 GBP / 3,320 EUR if you choose open access (per Wiley's funded-access page) |
| Submission portal | Wiley Authors: <https://authors.wiley.com/journal/ISD2> |
| Author guidelines | <https://onlinelibrary.wiley.com/page/journal/16814835/homepage/forauthors.html> |
| ORCID | Required for the submitting author |
| Reported metrics | Acceptance rate about 12%; impact factor about 1.6 (Wiley journal finder) |

### Why this journal fits your project

- It is an online ("electronic") journal whose entire mission is information systems in developing countries. Your paper is about Kerala, India, throughout.
- It accepts design-and-evaluation papers, not only field studies. Your paper states clearly that it is a technical evaluation with no field deployment.
- It uses APA author-date references, the same style as your current `manuscript.md`.
- Its AI policy allows generative-AI use if it is disclosed in detail. Your paper already discloses it.

### Fees: choose the free route

Publishing on the subscription route costs **0 USD** and is free to read for subscribers. Open access is optional. **Do not select the open-access option** at the fee screen unless your institution pays the APC. Confirm that the fee screen says 0 USD.

---

## 2. What EJISDC asks for, and how this package meets it

| EJISDC requirement | Rule in the guidelines | How the EJISDC package meets it |
|---|---|---|
| Article length | Research Article: normally no more than 10,000 words of main text (excluding references and appendices) | Main text is 8,116 words, including tables and the statements section |
| Title | Short, informative, major keywords, no abbreviations | "From Registration to Claim: Designing and Evaluating a Verification-Gated Multilingual Artificial Intelligence Access Layer for Migrant Worker Welfare" ("AI" is spelled out) |
| Running title | Fewer than 45 characters | "From Registration to Claim" (25 characters) |
| Abstract | No more than 250 words | 227 words |
| Keywords | 4 to 6 | 6: migrant workers; community informatics; retrieval-augmented generation; multilingual artificial intelligence; welfare access; India |
| References | APA author-date, alphabetical at the end | APA 7 list, 33 entries, three of them from EJISDC itself |
| Developing-country context | Must explicitly reference one or more developing-country contexts | Kerala, India, throughout the introduction, background, design, and discussion |
| Theory | Research Articles must reference theory | Effective use (Gurstein, 2003), capabilities (Kleine, 2013; Sen, 1999), administrative burden (Herd & Moynihan, 2019), ICT4D 2.0 (Heeks, 2009), design science (Hevner et al., 2004; Sein et al., 2011), RAG (Lewis et al., 2020) |
| Epistemological stance | Researchers should specify it | Stated in Section 4.1: pragmatic, design-oriented stance |
| Separate files | Title page and main text file are uploaded separately; tables and figures go inside the main text for review | `ShramSetu_Title_Page_EJISDC.docx` and `ShramSetu_Manuscript_Blinded_EJISDC.docx` |
| Anonymity | Main text file must not identify the authors | Blinded file has no names, affiliation, repository URL, or named acknowledgements |
| Title page content | Title, running title, authors, affiliations, acknowledgements, biography of 100–200 words per author | All on the EJISDC title page, plus statements |
| Cover letter | Mandatory: relevance to the journal, generative-AI use, key contributions, suggested senior editor and reviewers | `cover_letter_ejisdc.md` covers all four points |
| AI use | Must be described in detail in the Methods or Acknowledgements section | Section 4.1 has a subsection, "Use of generative artificial intelligence in this research" |
| Data availability | A data availability statement is required | In the statements section (blinded text says the repository URL is withheld for review; the title page gives the URL) |
| ORCID | Required for the submitting author | Placeholder `[ORCID iD]` on the title page and cover letter; create one at <https://orcid.org> if needed |

### Template analysis: what one main-text file must contain

The EJISDC main text file is one Word document in this order:

1. Title (no author details)
2. Abstract (250 words or fewer)
3. Keywords (4–6)
4. Main body: introduction, background, design, evaluation, discussion, conclusion, and the statements section
5. References (APA, alphabetical)
6. Tables and figure legends inside the text, not as separate files

The title page is a separate file and is not sent to reviewers.

---

## 3. What changed from the *Information Development* version

The EJISDC build is a new source file, `manuscript_ejisdc.md`. Your Information Development and JoCI files are unchanged.

1. **Title spelled out.** "AI" became "Artificial Intelligence", because EJISDC asks for titles without abbreviations.
2. **New abstract.** 227 words (EJISDC limit 250; the Information Development abstract was 144 words for a 150-word limit).
3. **Six keywords** (EJISDC limit 4–6), replacing the eight keywords in the other versions.
4. **No author block in the main text file.** The EJISDC main text file is anonymous by design.
5. **Three EJISDC citations added** in Section 2.1 (Abdurahman & Kabanda, 2024; Singh, 2021; Nyaki et al., 2026), with a paragraph that links the paper to work already published in the journal. They are in the reference list.
6. **Epistemological stance added** in Section 4.1: pragmatic and design-oriented, in one developing-country context.
7. **Generative-AI use described in the Methods section** (Section 4.1), as the AI policy requires, in addition to the statements section.
8. **Title page rebuilt in EJISDC format**: running title, author biographies of about 100 words each, and statements.

The reference style stays APA 7. The guidelines text still names the 6th edition; the format (author-date in text, alphabetical list, DOI links) is the same for your entries. Keep APA 7.

---

## 4. Files to upload

Rebuild the package first (see `README.md`), then upload:

| Portal field | File in `paper/output/` |
|---|---|
| Title page | `ShramSetu_Title_Page_EJISDC.docx` (PDF copy: `ShramSetu_Title_Page_EJISDC.pdf`) |
| Main text file (anonymised) | `ShramSetu_Manuscript_Blinded_EJISDC.docx` |
| Cover letter | `ShramSetu_Cover_Letter_EJISDC.docx` (or the PDF) |

Do **not** upload `ShramSetu_Manuscript_EJISDC.pdf` or `ShramSetu_Manuscript_Full_EJISDC.docx`: they carry author names. They are reading copies for the authors.

---

## 5. Step-by-step submission

1. **Fill the placeholders.**
   - `[email address]` on the title page and cover letter: the corresponding author's email.
   - `[Date]` in the cover letter.
   - `[ORCID iD]`: the submitting author's ORCID iD (free at <https://orcid.org>). EJISDC requires it at submission.
2. **Check the author biographies.** The four biographies in `metadata.json` (`ejisdc_bios`) are drafts. Each author should edit their own biography and confirm the graduation year.
3. **Confirm the reviewer suggestions.** The cover letter names a handling Senior Editor and three possible reviewers. All authors must agree to these names. None is a collaborator; remove any name you are not comfortable suggesting.
4. **Open the submission portal.** Go to <https://authors.wiley.com/journal/ISD2> and create or sign in to a Wiley Authors account. Using the "Submit an article" button on the journal's author-guidelines page takes you to the same portal.
5. **Choose the article type:** Research Article. Do not select a special issue unless your paper fits a current call for papers.
6. **Upload the three files:** title page, anonymised main text, cover letter.
7. **Enter the metadata:**
   - Title: the spelled-out title from `metadata.json` (`ejisdc_title`).
   - Abstract: paste the 227-word abstract from `abstract_ejisdc.md`.
   - Keywords: the six keywords from `abstract_ejisdc.md`.
   - Authors: all four, in the order Fadhl Mohammed Nalakath, Hasibul Ansari, Joel TK Vaidyan (corresponding), Madhav Rammohan, with the affiliation "Department of Computer Science and Engineering, College of Engineering Chengannur, Chengannur, Kerala 689121, India".
   - Funding: no external funding.
   - Conflict of interest: none declared.
   - Data availability: the public repository URL on the title page.
8. **Check the open-access choice.** Select the subscription route. Confirm the fee screen says 0 USD. Do not pay any fee.
9. **Suggest editors and reviewers** in the fields the portal provides, using the names and reasons from the cover letter.
10. **Submit and save the confirmation email** and the manuscript number.

---

## 6. Policy notes and cautions

- **Preprints.** The guidelines text says the journal will consider articles previously posted on non-commercial preprint servers, but Wiley's journal-finder page lists "Does not accept" for preprints. The two statements conflict. **Do not post a preprint before you submit.** If you want to post one, ask the editorial office first.
- **AI use.** Generative-AI use is allowed when it is described in detail in the Methods or Acknowledgements section. The paper and cover letter already do this. Never list the AI as an author.
- **Author contribution to review.** EJISDC expects authors of submitted papers to act as volunteer reviewers in turn. The cover letter offers this.
- **Do not overclaim.** The paper reports a technical evaluation, not a field trial. Do not let any cover letter, email, or press note say that workers have used the system or that benefits were received.
- **One journal at a time.** Do not submit to EJISDC and Information Development at the same time.
- **Plagiarism check.** Wiley runs iThenticate on submissions. The text is original, so no problem is expected.

---

## 7. Final checklist

- [ ] `[email address]` filled on the title page and cover letter.
- [ ] `[Date]` filled in the cover letter.
- [ ] ORCID iD added for the submitting author.
- [ ] Biographies checked and confirmed by each author.
- [ ] Reviewer suggestions agreed by all authors.
- [ ] Files rebuilt with the command in `README.md`.
- [ ] `validate.py` reports all checks passed.
- [ ] Portal upload: title page, blinded main text, cover letter.
- [ ] Metadata: title, abstract, keywords, authors, affiliation, statements.
- [ ] Fee screen shows 0 USD (subscription route).
- [ ] Confirmation email and manuscript number saved.

---

## 8. If EJISDC does not accept the paper

- **Use the reviews.** The paper is strongest as a design-and-evaluation study, not as an impact study. If reviewers ask for field data, that is a new project; do not fake it.
- **Fall back to the Information Development package** in `paper/output/` (see `SUBMISSION_GUIDE.md`). It is free to publish on the subscription route and permits disclosed AI use.
- **Journal of Community Informatics** is diamond open access and the best mission fit, but only after a human rewrite, because JoCI limits AI use to language correction.
- **A preprint** on TechRxiv or SSRN gives a citable DOI at no cost. It is not peer review.

---

## Sources checked on 27 December 2026

- EJISDC author guidelines: <https://onlinelibrary.wiley.com/page/journal/16814835/homepage/forauthors.html>
- EJISDC open-access fees: <https://onlinelibrary.wiley.com/page/journal/16814835/homepage/fundedaccess.html>
- EJISDC editorial board: <https://onlinelibrary.wiley.com/page/journal/16814835/homepage/EditorialBoard.html>
- Wiley journal finder page (metrics, review model): <https://www.wiley.com/en-hk/journal-finder/journal/isd2>
- EJISDC articles cited: Singh (2021) <https://doi.org/10.1002/isd2.12168>; Abdurahman & Kabanda (2024) <https://doi.org/10.1002/isd2.12317>; Nyaki et al. (2026) <https://doi.org/10.1002/isd2.70055>

## What I could not do

I cannot create the Wiley Authors account, verify your identity, supply your email or ORCID, or press submit. I cannot guarantee acceptance. The package is prepared so that submission means filling the placeholders, checking the rebuilt files, and uploading them.
