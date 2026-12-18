# Free publication paths for the ShramSetu paper

**Checked December 2026. Re-check every fee and policy before submitting; journals change their rules.**

The paper is a complete draft, not a submitted or published article. This guide explains the realistic no-fee paths, the files to use, and the one policy problem that decides the order of the list.

## The short answer

1. **For a peer-reviewed journal with no fee and a policy that permits the current AI-assisted draft: submit to *Information Development* (Sage).** Use the `*_InformationDevelopment` files. Fill in the email and date first. The subscription route is free to authors; open access is optional and paid.
2. **For diamond open access and the best mission fit: *Journal of Community Informatics* (JoCI).** The APA files fit its format, but **do not submit them as-is**. JoCI limits AI use to language correction. The authors must rewrite the manuscript in their own words first.
3. **For a citable public record now: post a preprint on TechRxiv or SSRN.** Free, DOI, no endorsement. It is not peer review.
4. **JOSS is not ready yet.** It needs an OSI license and a software-paper format; the repository currently has no LICENSE file.

## Cost comparison

| Venue | Submit fee | Publish fee | Read access | AI policy | Fit for this paper |
|---|---:|---:|---|---|---|
| *Information Development* (Sage) | $0 | $0 on the subscription route; optional OA fee | Paywalled unless OA is purchased | Generative AI allowed with disclosure | Strong: information systems and development |
| *Journal of Community Informatics* (JoCI) | $0 | $0 | Diamond open access | AI only for language correction | Excellent, but requires a human rewrite |
| JOSS | $0 | $0 | Open access | Disclosure expected | Software paper, not a full study; license needed |
| TechRxiv | $0 | $0 | Open preprint | Disclose | Immediate, citable, not peer reviewed |
| SSRN | $0 | $0 | Open preprint | Disclose | Immediate, citable, not peer reviewed |
| arXiv | $0 | $0 | Open preprint | Disclose | Endorsement required for a first submission |

**“Free” means different things.** JoCI is free to read and free to publish. *Information Development* is free to publish on the subscription route but paywalled to read; the optional open-access fee is not required. Preprints are free to post and free to read.

---

## Path A — *Information Development* (recommended for speed and policy compatibility)

**Why this one:** It is a peer-reviewed Sage journal with an impact factor of 2.9, a scope that covers information systems and development, no submission or publication fee on the subscription route, and an AI policy that permits generative-AI use with disclosure. The current manuscript was drafted with an AI writing assistant; this is the venue where that disclosure is straightforward.

**The trade-offs:** The reported acceptance rate is about 2.2%, and the journal uses Sage Harvard references and a 150-word abstract. Both have already been prepared. The journal is double-anonymized, so upload the blinded manuscript and the separate title page.

### Files to upload

| Portal field | File |
|---|---|
| Title page | `output/ShramSetu_Title_Page_InformationDevelopment.docx` |
| Blinded manuscript | `output/ShramSetu_Manuscript_Blinded_InformationDevelopment.docx` |
| Cover letter | `output/ShramSetu_Cover_Letter_Information_Development.docx` (or the PDF) |

Do **not** upload `ShramSetu_Manuscript_InformationDevelopment.pdf` as the manuscript; it is a reading copy with author names on the title page. The blinded DOCX is the submission file.

### Steps

1. **Fill the placeholders.** Replace `[email address]` in the title page and cover letter. Replace `[Date]` in the cover letter. Add ORCID iDs if the portal asks for them.
2. **Create a Sage account and an ORCID iD** if you do not have them. The corresponding author needs a working email; the other authors will receive confirmation requests.
3. Open the journal's author-instructions page: <https://journals.sagepub.com/author-instructions/IDV>. Use the **Submit Manuscript** button there rather than guessing a portal URL.
4. Choose **Original Research** as the article type.
5. Upload the title page, blinded manuscript, and cover letter.
6. Enter the metadata:
   - **Title:** From Registration to Claim: Designing and Evaluating a Verification-Gated Multilingual AI Access Layer for Migrant Worker Welfare
   - **Abstract:** paste the 144-word abstract from `abstract_150.md`.
   - **Keywords:** migrant workers; community informatics; retrieval-augmented generation; multilingual AI; welfare access; effective use; India; labour rights
   - **Authors:** all four, with the Department of Computer Science and Engineering, College of Engineering Chengannur, Chengannur, Kerala 689121, India.
   - **Corresponding author:** Joel TK Vaidyan, with the email you filled in.
   - **Funding:** This research received no external funding.
   - **Conflicts of interest:** The authors declare no conflicts of interest.
   - **Ethics:** The study did not involve human participants; the evaluation used authored questions and synthetic test data.
   - **AI disclosure:** paste the statement from `metadata.json` (`ai_disclosure`).
   - **Data availability:** the repository URL for the title page/metadata; the blinded manuscript withholds it.
7. **Confirm the fee screen says $0.** The subscription route is free. Do not select Sage Choice/open access unless you are willing to pay the optional fee.
8. Submit and save the confirmation. The journal reports about 34 days to a first decision and 94 days to acceptance; those are typical figures, not promises.

### If it is rejected

Use the reviews. The paper is strongest as a design-and-evaluation study, not as an impact study. If the reviews ask for field data, that is a new project, not a revision you can fake. You can then:

- post a preprint with the revised version;
- rewrite for JoCI if you want diamond OA;
- try a development-informatics or labour-studies venue that does not charge authors.

---

## Path B — *Journal of Community Informatics* (best mission fit, but the AI policy blocks this draft)

**Why this one:** JoCI is diamond open access, has no author fees, and is the closest fit to the paper's argument about effective use, community informatics, and marginalised workers. Its format is already matched by the generic APA files: 8,000 words, APA 7, a 200–300-word abstract, double-anonymous review.

**The blocker:** JoCI's editorial policy limits authors' use of AI technologies in preparing manuscripts to **correcting language to improve clarity**. The current manuscript was drafted with an AI writing assistant. Submitting it as-is would not comply with that policy.

> The journal “limits the authors' use of AI technologies in preparing their manuscripts to correcting language to improve clarity.” Check the current wording at <https://openjournals.uwaterloo.ca/index.php/JoCI/about/editorialPolicies>.

### What a compliant rewrite requires

1. **Rewrite the text in your own words.** Every author should read the whole paper and rewrite the sections they own. Do not use an AI tool to paraphrase it; that is still AI preparation, not language correction.
2. **Verify every number and reference.** The evaluation numbers, the legal dates, the scheme names, and the URLs must be checked by a human against the cited source.
3. **Use AI only for grammar and clarity, if at all.** If you use a grammar checker, say so. Do not use it to generate or restructure arguments.
4. **Change the disclosure.** In `metadata.json`, replace the current AI disclosure with a language-only statement, for example: “The authors used an AI tool only to check language and clarity. The authors wrote, verified, and take full responsibility for all content. The AI is not an author.” Rebuild the DOCX, or edit the statement directly in the title page and manuscript.
5. **Adapt the cover letter.** Use `cover_letter_information_development.md` as a template, change the journal name and editor, and replace the AI-drafting paragraph with the language-only statement. Do not submit the current cover letter to JoCI.
6. **Submit the APA files:**
   - `output/ShramSetu_Title_Page.docx`
   - `output/ShramSetu_Manuscript_Blinded.docx`
   - a JoCI-specific cover letter
   - the abstract and keywords from the manuscript.

### JoCI submission steps

1. Create an account at <https://openjournals.uwaterloo.ca/index.php/JoCI>.
2. Read the current submissions page: <https://openjournals.uwaterloo.ca/index.php/JoCI/about/submissions>.
3. Upload the title page and blinded manuscript as separate files.
4. Enter the metadata; keep the manuscript file free of names, the college, the repository URL, and the acknowledgements.
5. Submit and save the confirmation.

**If you cannot do the rewrite, do not submit to JoCI.** Use *Information Development* or a preprint instead. A policy violation is worse than a slower path.

---

## Path C — Preprint now (free, citable, not peer reviewed)

A preprint gives the work a DOI and a public record while a journal decision is pending. It is not a substitute for peer review, and it should not be described as “published in a journal.”

### TechRxiv

1. Create an IEEE account and go to <https://www.techrxiv.org>.
2. Upload `output/ShramSetu_Manuscript.pdf` (or the *Information Development* PDF; both are reading copies with author names).
3. Choose the closest category (computer science / AI and society / information systems).
4. Add the title, abstract, keywords, and authors.
5. Choose a license. CC BY 4.0 is the usual choice for maximum reuse; check the journal's preprint policy first.
6. Disclose the AI writing assistance in the comments or the AI-use field.
7. Submit for moderation. TechRxiv assigns a DOI.

### SSRN

1. Create an account at <https://www.ssrn.com>.
2. Upload the PDF and choose an information systems or development network.
3. Add the abstract and keywords; disclose AI assistance.
4. SSRN assigns a DOI after review.

### arXiv

arXiv is free, but a first submission to cs.CY usually needs an endorsement. If you have an endorser, use the arXiv metadata and the `cs.CY` category; otherwise, TechRxiv is the faster route. See <https://info.arxiv.org/help/endorsement.html>.

**Before posting:** check the target journal's preprint policy. Most journals allow preprints; a few do not. If you are submitting to *Information Development*, check its policy before posting.

---

## Path D — JOSS (not ready)

JOSS publishes **software papers**, not full research articles (<https://joss.readthedocs.io/en/latest/submitting.html>). It is free and open access, but the project must meet its submission requirements:

- an OSI-approved license (the repository currently has **no LICENSE file**; a raw `LICENSE` request returns 404);
- a public repository with at least six months of public history;
- tests, documentation, and an obvious research/software contribution;
- a short paper focused on the software, not the welfare argument.

If you want this route later, add an MIT or Apache-2.0 license, confirm the six-month history, and write a JOSS-specific software paper. It would not replace the current manuscript; it would be a companion publication.

---

## Ruled out (checked December 2026)

| Venue | Why it is not in the list |
|---|---|
| *First Monday* | Ceased publication in May 2026. |
| *Information Technology for Development* (ITID) | Submissions paused when checked; re-check before relying on it. |
| arXiv (first submission) | Endorsement required; use TechRxiv instead. |
| Paid open-access journals | Not needed; the no-fee routes above are credible. |
| Predatory “international” journals | Avoid. Check DOAJ (<https://doaj.org>) and Think.Check.Submit (<https://thinkchecksubmit.org>). |

---

## Placeholders and final checklist

### Fill before submitting

- [ ] `[email address]` in `ShramSetu_Title_Page_InformationDevelopment.docx` and the cover letter.
- [ ] `[Date]` in the cover letter.
- [ ] ORCID iDs, if the portal requires them.
- [ ] Confirm the author order and the corresponding author.
- [ ] Confirm funding, conflicts, and ethics statements.
- [ ] For JoCI: rewrite the text and change the AI disclosure to language-only.
- [ ] Re-check the target journal's current word limit, abstract limit, reference style, and AI policy.

### Submit

- [ ] Choose **one** journal. Do not submit to two journals at once.
- [ ] Upload the title page, blinded manuscript, and cover letter.
- [ ] Confirm the fee screen says $0 for the route you chose.
- [ ] Save the confirmation email and manuscript ID.
- [ ] If you post a preprint, check the journal's preprint policy first.

### Never do this

- Do not claim the system has been field-deployed; it has not.
- Do not claim worker outcomes; the evaluation measures the artefact.
- Do not list the AI as an author.
- Do not submit the AI-drafted text to JoCI and describe AI as language-only.
- Do not pay a “fast-track” fee to an unknown journal.

---

## What I could and could not do

I could draft the manuscript, build the blinded and title-page files, convert the references, generate the figures, and prepare the cover letter. I could not create your journal accounts, verify your identity, supply your email or ORCID, or press submit. Those steps require the authors. I also cannot guarantee acceptance; the reported acceptance rate at *Information Development* is about 2.2%, and JoCI's review is competitive.

The package is ready for the human steps.
