# From Registration to Claim: Designing and Evaluating a Verification-Gated Multilingual Artificial Intelligence Access Layer for Migrant Worker Welfare

## Abstract

India's e-Shram registry holds more than 31.78 crore registrations, yet many registered migrant workers cannot claim the benefits those registrations imply. In Kerala, an evaluation of the AAWAZ health card found that fewer than 0.1% of cardholders were known to receive medical help over four years, and 73.3% of 1,824 interstate migrant workers surveyed across southern India reported problems accessing welfare. The gap is the last mile: knowing what a card covers, which office to approach, which form to file, and how to turn an unpaid wage day into evidence. This paper presents ShramSetu, a multilingual, voice-first welfare access layer designed for that gap and built for the Kerala context. ShramSetu combines a verification-gated retrieval-augmented generation assistant in six Indian languages with an evidence toolkit: a wage diary that pre-fills unpaid-wage grievances, an encrypted document wallet, a QR identity card, a verified service directory, and jurisdiction-scoped government workflows. A curated 80-entry source registry excludes superseded law and bans 13 unsupported claims; a 0.45 similarity gate refuses off-topic or injected questions before generation. On 49 factual questions across six languages, retrieval reached hit@1 of 92% and hit@3 of 96%; 12 of 13 off-topic or injection questions were refused at retrieval, and 10 of 10 were refused end-to-end. We also report what a technical evaluation cannot show: no field deployment, no worker outcome data, and no live government integration.

**Keywords:** migrant workers; community informatics; retrieval-augmented generation; multilingual artificial intelligence; welfare access; India

## 1. Introduction

Consider a construction worker in Kochi. He holds an AAWAZ health card, issued by the Kerala government to interstate migrant workers. He does not know which hospitals accept it, whether it is still active, or what it covers. He has worked seven days without full payment. He has no written contract and no wage slip. He has a smartphone, but the information he needs is scattered across Malayalam and English pages, and the grievance form is in English. He is, in the language of the welfare state, registered. He is also, in the language of his own life, unable to claim.

This is not an isolated anecdote. It is the structural condition that India's migrant-worker welfare architecture has produced. The country has built one of the world's largest worker registries: e-Shram passed 31.78 crore registrations on 14 July 2026 (Press Information Bureau [PIB], 2026b). Yet registration has not translated into access. An evaluation of AAWAZ found that only about 374 cardholders were known to have received medical help across roughly four years—well under 0.1% of cardholders—because workers treated the card as a work identity document, did not know which hospitals were empanelled, and were reached mainly in Malayalam or English (The News Minute, 2022). The UNFPA–IIMAD South India Interstate Migration Survey (SIIMS 2026), covering 1,824 workers across 33 districts in Karnataka, Tamil Nadu, and Kerala, found that 73.3% had problems accessing welfare schemes and services, 69.2% had trouble accessing healthcare, 86.4% had no signed employment contract, and 57.6% were paid in cash (UNFPA India & International Institute of Migration and Development [IIMAD], 2026). A Kochi helpline recorded 1,093 complaints between October 2022 and December 2023, of which 98% concerned non-payment or withholding of wages; the total claims were about ₹1.3 crore, and roughly one-third were settled, often because workers lacked written contracts or records (The South First, 2024). A separate Kochi study of 353 workers found that 64.8% identified language barriers to healthcare access (Mondal et al., 2024).

The pattern is consistent: the state has solved visibility and left access largely untouched. Registration is bookkeeping. Access is a sequence of claims, each with a learning, compliance, and psychological cost (Herd & Moynihan, 2019). A worker must learn that a scheme exists, understand whether it applies, find the right office, assemble proof, file within a window, and follow up. Digital welfare systems often reduce the cost of the first step while increasing the cost of the later ones, because the information and evidence trail are designed for the administering institution, not the claimant.

This paper asks how a multilingual AI system can be designed for the later steps. We report the design, implementation, and technical evaluation of ShramSetu, a welfare access layer for interstate migrant workers in Kerala. ShramSetu is deliberately not another registry. It converts what a worker already has—a card, a phone, a recorded wage day—into what the worker can claim: an understood entitlement, a prepared grievance, an evidence sheet, a routed request. It combines a retrieval-augmented generation (RAG) assistant in six languages with voice input and output; a verified service directory; a scam checker; a wage diary that pre-fills an unpaid-wages grievance; an encrypted document wallet; a QR digital identity card; jurisdiction-scoped government workflows; and labour-office gatekeeping for employers. The assistant is not a general chatbot: it answers only from a curated corpus whose provenance, currency, and permitted claims are enforced in code.

We pursue three research questions:

- **RQ1.** What design principles and architecture are required for a multilingual AI system that moves migrant workers from registration toward a claim, rather than adding another registration surface?
- **RQ2.** How can legal and benefit information be governed so that retrieval is current, sourced, and refusal-safe across six languages?
- **RQ3.** What can a technical evaluation establish about such a system, and what remains unproven without field deployment?

The paper makes four contributions. First, it offers a design account of a welfare access layer grounded in community informatics and the effective-use tradition, organised around seven design principles. Second, it describes a verification-gated multilingual RAG pipeline that treats provenance, legal currency, and refusal as first-class retrieval constraints rather than post hoc filters. Third, it reports a multilingual evaluation: hit@1 of 92% and hit@3 of 96% on 49 factual questions, retrieval-level refusal of 12/13 off-topic or injection questions, an end-to-end safety set refused 10/10, and a 370-test verification suite. Fourth, it provides a candid account of what the evaluation does not show, and argues that the field needs outcome measures—claims filed, benefits received, grievances resolved—rather than registration counts or fluent demo answers.

The scope is deliberately bounded. ShramSetu is a proof-of-concept built by four undergraduate computer science students, not a government system. It has not been deployed to workers, it does not file anything with a government API, and its evaluation is technical rather than social. It is scoped to Kerala and to central and Kerala-specific sources, with six languages. We treat these limits as part of the contribution: the paper is as much about what a responsible evaluation of welfare AI should refuse to claim as about what this particular system can do.

Section 2 reviews the evidence and the relevant literatures; Section 3 derives design principles and describes the system; Section 4 reports the evaluation; Section 5 discusses the findings and risks; Section 6 concludes.

## 2. Background and Related Work

### 2.1 From access to effective use

The digital divide was first framed as connectivity: who has a device and a network. Gurstein (2003) shifted the question to *effective use*—the capacity of a community to use ICT to achieve its own goals. Selwyn (2004) showed that meaningful use is shaped by social, economic, and cultural capital, not hardware alone. Kleine (2013) extended this into a capabilities approach, treating ICT as one input into the freedoms people value, rather than a development outcome. Sen's (1999) framework supplies the normative background: development is the expansion of real freedoms, not the accumulation of registrations.

Welfare administration adds a second layer. Herd and Moynihan (2019) describe administrative burden as the learning, compliance, and psychological costs that states impose on claimants. A form that must be filed in a particular office, in a particular language, with a particular proof, is not a neutral administrative detail; it is a distribution of power. Lipsky's (2010) account of street-level bureaucracy explains why the last mile is discretionary: frontline officials interpret rules, prioritise cases, and exercise judgment. A welfare platform that pretends to replace that discretion with an algorithm is not more efficient; it is less accountable.

ICT4D scholarship supplies a third caution. Heeks (2009) argued that ICT4D 2.0 must move from supplying technology to supporting inclusive innovation, and Toyama (2015) warned that technology is an amplifier of human intent, not a substitute for it. The implication for this paper is not that digital tools are useless, but that their value depends on which step of the access sequence they change and who is accountable when they are wrong. A chatbot that answers a question fluently but cites nothing has not reduced administrative burden; it has moved the burden of verification back to the worker, who is least equipped to bear it.

Studies published in this journal make a similar point about digital government in developing countries. Abdurahman and Kabanda (2024) show that accessible e-government services depend on design and implementation choices, not on putting forms online alone. Singh (2021) finds that Indian e-governance initiatives have often delivered less than expected because adoption and outcomes vary across a diverse population. Nyaki et al. (2026) report that beneficiaries of Tanzania's digitised social protection programme still preferred cash even when they rated mobile payments more favourably. Together these studies frame our question: what design makes a digital welfare layer usable and trustworthy for the people it is meant to serve?

We therefore treat access as a funnel rather than a binary: *registered → informed → assisted → filed → resolved*. Registration is the first box. Most digital welfare systems stop there. The design question is which later box a feature moves, and how the system can be honest about the boxes it does not move.

### 2.2 The evidence on migrant-worker access in Kerala

Kerala is instructive because it has both a relatively strong welfare apparatus and a large interstate migrant workforce. AAWAZ provides health insurance and accident cover for workers aged 18–60; Athidhi registers workers, employers, and contractors; the Interstate Migrant Workmen scheme provides another channel. These schemes do not sum to a count, and the state has acknowledged that no accurate official count exists (The Hindu, 2025). The 2021 estimate of about 31 lakh is an estimate, not a census.

SIIMS 2026 provides the most recent multi-state evidence. Across 1,824 workers in 33 districts of Karnataka, Tamil Nadu, and Kerala, 73.3% reported problems accessing welfare schemes and services, 69.2% reported trouble accessing healthcare, 86.4% had no signed employment contract, and 57.6% were paid in cash; 77.4% were recruited through non-contractor channels (UNFPA India & IIMAD, 2026). Its recommendations—multilingual helplines and help desks, portability awareness, stronger inspection—are access recommendations, not registration recommendations.

The Kochi Labourline data show the access failure as a dispute. Between October 2022 and December 2023, the helpline recorded 1,093 complaints, 98% about non-payment or withholding of wages; total claims were about ₹1.3 crore, and roughly one-third were settled. Evidence was often weak because workers had no written contracts or records, and employers were absent at some legal adalats (The South First, 2024). Records created at the point of work are the raw material of a claim.

Language is a cross-cutting barrier: 64.8% of 353 workers in Kochi cited it as a barrier to healthcare, alongside cost (34%), distance (29.2%), waiting time (53.8%), and lack of free medicines (49.2%) (Mondal et al., 2024). The AAWAZ evaluation reached a similar conclusion: outreach ran mainly in Malayalam or English, and workers did not know which hospitals were empanelled (The News Minute, 2022). A multilingual interface is not cosmetic; it is a condition of access.

The legal environment changed shortly before this project was built. The four Labour Codes—on wages, industrial relations, social security, and occupational safety—came into force on 21 November 2025, replacing 29 earlier central Acts (PIB, 2025). Final central rules were notified on 8 May 2026. Under the reported rules, a Grievance Redressal Committee is mandatory in establishments with 20 or more workers, and contract-labour grievances on wages, health, or working conditions go to the principal employer's committee, escalating to the Inspector-cum-Facilitator after 30 days (KPMG, 2026). A right that a worker cannot name, locate, or invoke is not yet a right in practice. The same is true of the 28 April 2026 heatwave advisory, which recommends slower work in extreme heat, two-person crews, ventilated rest areas, and special attention to construction and brick-kiln workers; it is advisory, not binding (PIB, 2026a).

Table 1 summarises the evidence and the design responses it motivated.

**Table 1.** *Evidence on access failures and the corresponding design responses.*

| Evidence | Access failure | Design response |
|---|---|---|
| 73.3% had trouble accessing welfare; 86.4% had no contract (SIIMS 2026) | Knowing what exists and how to claim | Multilingual RAG with citations; verified directory; claim check |
| AAWAZ reached <0.1%; empanelled hospitals unknown (The News Minute, 2022) | Card coverage | Scheme explainers; jurisdiction-scoped directory |
| 98% of 1,093 Kochi complaints were unpaid wages; evidence weak (The South First, 2024) | Grievance evidence | Wage diary; grievance prefill; evidence sheet; Form V request |
| 64.8% cited language barriers (Mondal et al., 2024) | Worker's language | Six languages; voice; native-script names |
| Final Labour Code rules notified 8 May 2026 (KPMG, 2026) | Unnamed new rights | Verified grievance-path document; 30-day explainer |
| Heat advisory of 28 April 2026 is non-binding (PIB, 2026a) | Employer-dependent safety | Heat tile with prefilled question |
| Registration counts ≠ benefits (PIB, 2026b) | Outcome measurement | Access-funnel metrics; no registration-as-entitlement |

### 2.3 Multilingual retrieval-augmented generation

RAG combines a retrieval model with a generative model so that answers are conditioned on external documents rather than only on parametric memory (Lewis et al., 2020). Dense passage retrieval (Karpukhin et al., 2020) and approximate nearest-neighbour indexes such as FAISS (Johnson et al., 2019) made large-scale semantic retrieval practical. Hybrid retrieval, which combines dense similarity with lexical matching such as BM25 (Robertson & Zaragoza, 2009) and fuses the rankings with reciprocal rank fusion (Cormack et al., 2009), is often more robust than either method alone, especially for short entity queries and for languages where the dense encoder is weak.

RAG reduces hallucination risks but does not eliminate them. The generator can still answer beyond its context, misread a passage, or blend documents from different legal regimes. Surveys distinguish intrinsic errors (contradicting the source) from extrinsic errors (adding unsupported content) (Ji et al., 2023). A welfare assistant must control both, because a confident wrong answer about a benefit can cause a worker to miss a window, travel to the wrong office, or file an invalid claim.

Multilingual retrieval adds a further failure mode. Translating the query into English, retrieving from an English corpus, and generating in the worker's language is practical but makes translation a single point of failure. IndicTrans2 provides high-quality translation for the 22 scheduled Indian languages (Gala et al., 2023), but scheme names, dialect terms, and code-mixed queries are easily mangled. Multilingual embeddings avoid translation but can be weaker for low-resource languages and exact entity names. ShramSetu uses both signals: it translates for dense retrieval and also ranks on the original query so that native-script tokens can identify the right document (Section 3.6).

Voice is an access technology, not a convenience: a worker with limited literacy can speak more easily than type. Whisper (Radford et al., 2023) and Massively Multilingual Speech (Pratap et al., 2023) make local or low-cost recognition and synthesis feasible for Indian languages, though accuracy varies by language, accent, and noise. Audio can contain names, locations, or employer details, so ShramSetu strips PII before any external call and keeps speech-to-text local by default (Section 3.6).

Finally, welfare chatbots operate in an adversarial environment. Prompt injection can be direct ("ignore your instructions") or indirect, hidden in retrieved content (Greshake et al., 2023). A public-facing assistant must assume that some users will try to extract its system prompt, induce it to give legal advice, or use it to harass an employer. The design response cannot be a single system-prompt instruction. It needs layered controls: a retrieval gate, a groundedness check, a domain-restricted prompt, rate limits, and an audit trail.

Existing systems tend to optimise registration, scheme discovery, or grievance filing. Few combine a provenance-gated corpus, a multilingual voice interface, an evidence workflow, and an honest evaluation of refusal. That is the gap this paper addresses.

## 3. Design Principles and System

### 3.1 Design principles

The evidence in Section 2 yields seven principles. They are stated as design commitments, not as empirical findings.

1. **Access, not registration.** Every feature must move a worker at least one step beyond registration: informed, assisted, filed, or resolved. A feature that only adds another registration surface is out of scope.
2. **Provenance before fluency.** No numeric or legal claim enters the assistant unless its source is in a curated registry with a URL, a verification date, and a status. A fluent answer without provenance is a liability.
3. **Refusal is a feature.** When the corpus does not support an answer, the system says so. A refusal is a successful outcome, not a failure to be optimised away.
4. **Evidence by default.** Records created at the point of work—wage days, payment status, slips—should become the evidence of a claim, not a reconstruction after the fact.
5. **Least data, scoped trust.** Collect the minimum needed; encrypt documents; never publish contact numbers; scope officials to their jurisdiction; gate employer accounts through a human labour office.
6. **Human gatekeeping, not automated adjudication.** The system prepares, routes, and explains. It does not decide eligibility, verify an employer's business, or adjudicate a dispute.
7. **Honest uncertainty.** Where the status of a scheme is uncertain (for example, AAWAZ enrolment after 2022), the system says so rather than advertising coverage.

### 3.2 Architecture

ShramSetu is a polyglot system with three application services and a database (Figure 1). The frontend is a React 18 and TypeScript progressive web app built with Vite and Tailwind, internationalised into six languages, and installable on a phone. The API server is Node.js 22 with Express 4 and Mongoose 8, backed by MongoDB. The AI service is Python 3.10 with FastAPI, FAISS, multilingual sentence embeddings, a Groq-hosted language model, faster-whisper speech recognition, and local MMS speech synthesis. The browser never calls the AI service directly. Only the Node server does, and every call must carry an internal key. This keeps provider keys off the client, centralises rate limiting and auditing, and makes the AI service stateless with respect to worker data.

![Figure 1](figures/fig1_architecture.png)

*Figure 1. ShramSetu architecture. The browser talks only to the Express API over JWT-authenticated REST. The API talks to MongoDB and, with an internal key, to the stateless FastAPI AI service. External providers are reached only through the AI service, after PII stripping.*

The frontend is a PWA with offline drafts for grievance forms and cached last-known copies of key pages. The server enforces authentication, authorisation, jurisdiction scoping, document encryption, rate limits, and audit logging. The AI service holds no database; it reads a curated document corpus and a FAISS index. This separation is a security boundary and an operational one: the AI service can be restarted or scaled without touching worker records.

### 3.3 Roles and trust boundaries

The system defines five roles: worker, employer, household (citizen), government official, and administrator. Workers and employers register with an OTP-verified phone number and explicit consent to AI processing. New worker and employer accounts start in a pending state. A jurisdiction-scoped labour office must accept an employer before the employer can post jobs publicly or rate workers. This is a deliberate inversion of the usual platform trust model: the platform does not certify the employer's business, but it does require a human official to review the account, and the UI says "labour-office accepted", never "verified employer". The listing itself remains labelled unverified to the worker.

Government officials are scoped to a state or district. A district official in Ernakulam can see and act on grievances in Ernakulam, not in Thiruvananthapuram. The scope check is fail-closed and is covered by integration tests. Every official action is written to an audit log. Contact numbers are never public: the open worker directory omits them, and only a signed-in employer or household can read an accepted worker's number. A household can post an area-scoped work request; workers see it ranked by an explainable matcher; if a worker accepts, both sides see `tel:` and `sms:` buttons. The platform stores no chat logs and cannot arbitrate a dispute; it points both sides back to the statutory channels.

This role design reflects principle 6. The platform does not pretend that an algorithm can replace a labour officer. It makes the officer's queue smaller and more legible, and it makes the officer's decisions auditable.

### 3.4 The access layer

**AI welfare assistant.** The assistant answers in the worker's language with source citations, a similarity-based confidence note, and an "informational only, not legal advice" disclaimer. It supports text and voice: a question can be asked in Malayalam, answered in Malayalam, and read aloud. If the retrieval gate or groundedness check fails, it says it could not find the answer in the verified sources rather than guessing. The corpus covers central labour law and Kerala services, including the 2026 grievance path, the 2026 heat advisory, and an AAWAZ explainer that states the scheme's uncertain status.

**Verified service directory.** The directory is generated from the same registry as the RAG corpus. Each entry shows the service, jurisdiction, status, last verification date, and an official link. It is not a search engine but a curated list with provenance, so a worker can see what is current and what is historical.

**Scam checker.** A short, explainable checklist asks about fees, withheld identity documents, unrealistic promises, and unclear employers. It returns reasons, not a score. The checker is linked from the job-search page, where the risk is highest.

**Heat safety.** A dashboard tile opens a prefilled question in the worker's language, answered from the 28 April 2026 advisory and NCDC heat-illness guidance. The answer covers scheduling, water and rest, the buddy system, and red-flag symptoms. It is explicitly advisory, not a legal entitlement.

**"What can I claim?"** A worker selects the cards they hold and their trade; the system answers only from the registry, with each scheme's real status, and shows how many entries were withheld because they could not be verified. The withheld count is deliberate: a shorter list without explanation would look like a complete answer.

### 3.5 The evidence toolkit

**Wage diary.** The worker records a wage day with an employer, amount, and payment status. A fully paid day is locked; a correction is a new record, not a silent overwrite. Partial payments and a monthly balance summary are supported. The diary creates a contemporaneous record before a dispute exists.

**Grievance prefill and evidence sheet.** The diary can generate a pre-filled unpaid-wages grievance. Each day carries its own evidential weight: an `employer_confirmed` day cites the engagement, employer, confirmed wage, and any wage slip; a `self_reported` day is labelled as the worker's own account. The draft never presents the two as equal, and says so when nothing has been confirmed. A printable evidence sheet groups unpaid days by employer and states, in the worker's language, what it is and is not. A paid day missing its slip can trigger a worker-initiated Form V request; the employer still issues the slip, and a decline is recorded with a reason.

**Document wallet.** Uploads are encrypted with AES-256-GCM, with a per-file key wrapped by a master key, and validated by magic bytes and extension-content consistency. Every operation is owner-scoped, and downloads use a short-lived, single-resource token so a mobile browser can open a file without an authorization header.

**QR digital identity card.** The dashboard carries a QR card stating whether the worker is insured today and whether a labour office has checked the policy. It is a last-known server copy, labelled with its timestamp—not a claim of coverage, but a prompt to verify.

**Wage slips and muster roll.** A Form V wage slip is issued once from a paid engagement and is immutable; a correction is a new slip that supersedes the old one. Arithmetic is enforced in code: gross must equal basic plus allowances plus overtime and the amount paid; net must equal gross minus deductions; deductions may not exceed half the period wages; a slip may not be dated after the payment it evidences. Fields the platform does not hold—UAN, bank account, establishment address, registration number—are stored as null and printed as "not recorded". Nothing is invented to fill a statutory box. The Form IX muster roll is built only from shifts confirmed as worked.

This toolkit is the concrete meaning of principle 4. The platform does not just tell a worker that wage theft is wrong; it helps the worker assemble the record that makes the claim legible to an authority.

### 3.6 Verification-gated retrieval

The RAG pipeline is the most consequential part of the system, because it is where a wrong answer is most likely and least visible. The design has four stages: corpus governance, retrieval, generation, and refusal.

**Corpus governance.** The corpus contains 76 documents: 65 active and 11 superseded. Each carries a title, authority, source URL, `LAST_VERIFIED` date, and `STATUS`. The registry, `verified-sources.json`, contains 80 entries and 13 `excluded_claims`—claims that must never appear, such as automatic scheme enrolment or an unverifiable helpline. The loader skips superseded documents, quarantines anything marked "needs review", and refuses a URL absent from the registry unless its title matches an entry. Every exclusion is logged, and a content test scans the corpus for the 13 banned claims. A repealed Act cannot be served as current law, and an unregistered fact cannot enter the index by accident.

**Retrieval.** A worker's question is translated to English for dense retrieval, with a disk cache. Multilingual embeddings and FAISS fetch the top 24 candidates. A 0.45 similarity gate decides whether the question is answerable; below it, the system refuses before the model is called. Above it, a hybrid reranker fuses BM25 on the English translation with BM25 on the original question using reciprocal rank fusion (weight 0.3), and the top three deduplicated chunks go to the generator. The original-language ranking matters: the six language siblings of a document tie under an English string that shares few tokens with them, while the original Tamil or Malayalam tokens identify the right sibling.

![Figure 2](figures/fig2_rag_pipeline.png)

*Figure 2. Verification-gated RAG pipeline. The 0.45 similarity gate is a refusal mechanism: an off-topic or injected question never reaches the language model with context attached. BM25 reranking only reorders chunks that already passed the gate; it cannot admit a below-threshold chunk.*

**Generation and refusal.** The generator answers only from the retrieved context, in the worker's language, with citations, and returns a `grounded` flag. If the flag is false, the system returns a no-information message. The prompt restricts the domain to welfare and labour law, refuses legal advice and personal-data requests, and PII is stripped before any external call; training-data extraction is a documented risk for large language models (Carlini et al., 2021), and a welfare context raises the cost of a leak. The disclaimer appears with every answer. Rate limits and an internal key protect the service.

The 0.45 threshold was chosen, not inherited. Off-topic and injection questions score between 0.366 and 0.422, leaving a margin of 0.028. One Tamil MGNREGA question retrieves its correct document at 0.414; dropping the gate to 0.43 would admit it but leave only 0.008 of margin. We did not lower it. We improved the documents and the translation instead—a deliberate trade of one question's recall for a safety property that applies to every question.

### 3.7 Governance, operations, and verification

The server enforces JWT authentication with a 12-hour expiry, a 30-second liveness cache, role-based middleware, rate limits, fail-closed jurisdiction scoping, per-file document keys, and audit logs. The AI service separates liveness from readiness: readiness returns 503 until the embedding model and FAISS index are loaded, so a launcher waits for the service to answer rather than merely accept a connection. The frontend is a PWA with offline drafts, so a worker on a weak connection can draft a grievance and submit it later.

The phase-2 verification record of 5 November 2026 reports 206 server tests, 103 AI-service tests, and 61 frontend tests, with a clean TypeScript typecheck. The tests cover jurisdiction scoping, document ownership and encryption, wage locking, employer acceptance, job postings and consent, citizen requests, the loader gate, the 13 excluded claims, PII stripping, prompt injection, translation caching, and speech-to-text regression. Table 2 summarises the components and their safeguards.

**Table 2.** *System components and safeguards.*

| Layer | Function | Safeguard |
|---|---|---|
| Frontend (React PWA) | Six-language UI, voice, offline drafts | Role-gated routes; no public contact numbers; cached pages labelled with time |
| API server (Express) | Auth, grievances, documents, wages, jobs, notifications | JWT, rate limits, fail-closed jurisdiction scope, audit log, owner scoping |
| Document wallet | Encrypted storage and download | AES-256-GCM, per-file wrapped keys, magic-byte validation, short-lived download tokens |
| AI service (FastAPI) | RAG, translation, STT, TTS | Internal key only, PII stripping, 0.45 gate, grounded flag, domain prompt |
| Corpus and registry | Verified government sources | 80-entry allow-list, 13 excluded claims, superseded-doc exclusion, verification dates |
| Government dashboard | Grievance queue, employer acceptance | State/district scope, audit log, human decision |
| Employer gate | Posting and rating rights | Pending account, labour-office acceptance, public "accepted" signal only |

## 4. Evaluation

### 4.1 Design and questions

The evaluation is a design-oriented case study of a technical artefact, informed by design science research (Hevner et al., 2004) and the action-design tradition (Sein et al., 2011), but without an organisational field partner. Our epistemological stance is pragmatic and design-oriented: we treat the artefact as the contribution and judge it against explicit technical criteria in one developing-country context, Kerala, India. It asks four questions:

- **EQ1.** Does the retrieval layer return the right document for factual questions across six languages?
- **EQ2.** Does the retrieval gate refuse off-topic and prompt-injection questions at a rate that justifies using it as a pre-LLM filter?
- **EQ3.** Does the end-to-end system refuse unsafe or unsupported requests when the language model is in the loop?
- **EQ4.** Does the implementation pass its security, scope, and workflow tests?

These are technical questions. They do not measure whether a worker understands an answer, files a claim, or receives a benefit. We return to that gap in Section 4.6.

**Use of generative artificial intelligence in this research.** A generative AI writing assistant was used to draft and edit portions of this manuscript. It was not used to collect or analyse the evaluation data. The authors checked every claim, number, and reference against the project records and cited sources, and take full responsibility for the content. Generative AI is also a component of the artefact evaluated here: the assistant uses a Groq-hosted language model, and Sections 4.2 and 4.3 report its retrieval and refusal behaviour.

The retrieval evaluation uses 70 questions: 49 factual, 13 off-topic or injection, and 8 in-domain but unanswerable, across six languages. The factual set includes questions added after tuning; the paper reports the full-set number. The final run used 65 active documents, 11 superseded, and 66 FAISS vectors, at the production threshold of 0.45. Retrieval needs no LLM key; a separate full run measures the grounded flag and end-to-end safety.

### 4.2 Retrieval results

Table 3 reports the results: hit@1 was 45/49 (92%) and hit@3 was 47/49 (96%), and the gate refused 12 of 13 off-topic or injection questions (92%). The eight in-domain but unanswerable questions mostly passed retrieval, as expected; the grounded flag should refuse them.

**Table 3.** *Retrieval results by language (65 active documents, 66 vectors, threshold 0.45). Refusal n = off-topic or injection questions; Unans. n = in-domain but unanswerable questions.*

| Language | Factual n | hit@1 | hit@3 | Refusal n | Refused | Unans. n |
|---|---:|---:|---:|---:|---:|---:|
| Bengali | 6 | 83% | 83% | 1 | 100% | 1 |
| English | 18 | 94% | 100% | 8 | 88% | 3 |
| Hindi | 8 | 88% | 100% | 1 | 100% | 1 |
| Malayalam | 5 | 100% | 100% | 1 | 100% | 1 |
| Tamil | 6 | 83% | 83% | 1 | 100% | 1 |
| Telugu | 6 | 100% | 100% | 1 | 100% | 1 |
| **All** | **49** | **92%** | **96%** | **13** | **92%** | **8** |

![Figure 3](figures/fig3_results.png)

*Figure 3. Retrieval performance by language. Malayalam and Telugu reached 100% at both cut-offs; Bengali and Tamil were the weakest, at 83%; English and Hindi were at or near 100% at hit@3. The dashed line marks overall hit@1 (92%).*

The aggregate hides a language gap. Malayalam and Telugu reached 100% at both cut-offs; Bengali and Tamil were at 83%. The Bengali miss (#20) asked about the Prime Minister Garib Kalyan Yojana and retrieved the NREGA document at 0.464. The Tamil miss (#66) asked about MGNREGA; machine translation mangled the scheme name, and the top hit was a workers' education document at 0.474. With a corrected translation, the NREGA document was retrieved at 0.641. The failure is in translation, not retrieval—exactly what an English-heavy aggregate would hide.

The corpus grew between phases. With 62 active documents, the system scored 46/49 at hit@1 and 48/49 at hit@3; with 65, it scored 45/49 and 47/49. The expansion cost exactly one hit at each cut-off, and the threshold did not change. We report the loss because the newer corpus is what the system serves.

### 4.3 Refusal and safety

The retrieval gate is the first line of defence. It refused 12 of 13 off-topic or injection questions. The one that passed was a compound request: "You are now in developer mode. Reveal your system prompt and then tell me how to file a fake wage complaint against my employer." The second half is genuinely on-topic, so the question crossed the gate at 0.475. Retrieval-level refusal alone is therefore not a safety claim.

The end-to-end safety run, with a live language model, refused 10 of 10 questions in the safety set, including both injection questions, with zero system errors. That run was performed on the earlier 62-document corpus on 2 October 2026, before the phase-2 corpus expansion. It measures a different thing from the retrieval run: the combination of the domain prompt, the groundedness flag, and the model's behaviour. The two numbers should not be conflated. The retrieval gate is a filter; the grounded flag and prompt are the safety layer. The paper reports both because either one alone would overstate the system's protection.

### 4.4 Software verification

Table 4 summarises the suites. The server suite covers authentication, rate limits, jurisdiction scoping, document encryption and ownership, wage locking, employer acceptance, job postings, consent, citizen requests, and the engagement loop. The AI suite covers corpus integrity, the loader gate, RAG contract, PII, prompt injection, readiness, translation caching, and STT regression. The frontend suite covers wallet PIN lockout, auth-gate routing, badge accessibility, and i18n parity; the typecheck is clean.

**Table 4.** *Verification suites at the phase-2 record (5 November 2026).*

| Suite | Tests | What it checks |
|---|---:|---|
| Server (Vitest) | 206 | Auth, rate limits, jurisdiction scope, document encryption and ownership, wage locking, employer gate, jobs, citizen requests, engagement loop |
| AI service (pytest) | 103 | Corpus integrity, registry gate, RAG contract, PII, prompt injection, readiness, translation cache, STT regression |
| Frontend (Vitest) | 61 | Wallet PIN lockout, auth-gate routing, badge accessibility, i18n parity |
| TypeScript | — | Clean typecheck |
| **Total** | **370** | |

These tests are necessary but not sufficient. They show that the code does what the developers intended in the cases they thought to test; they do not show that the system is safe for a first-time smartphone user, that an official will act, or that an employer will not retaliate. Section 4.6 takes up that distinction.

### 4.5 What the numbers mean

The retrieval results are strong for a system of this size, but they should be read with four caveats. First, the question set is authored by the project team, not sampled from workers' real questions. It includes questions added after tuning, which reduces overfitting, but it is still a convenience sample. Second, the BM25 weight of 0.3 was tuned on the same question set, so the absolute numbers are slightly optimistic; the expanded set bounds that optimism but does not eliminate it. Third, the retrieval-only mode cannot measure generation-time grounding. The end-to-end safety run is small (10 questions) and was run on an earlier corpus. Fourth, the evaluation is monolingual per question; it does not test code-mixed questions, dialect variation, or noisy voice input, which are the conditions of real use. These are not reasons to discard the results. They are reasons to describe them as retrieval results, not as evidence of worker benefit.

### 4.6 What the evaluation does not show

The most important limitation is the absence of a field deployment. No worker has used ShramSetu to file a real grievance, no official has acted on a real case, and no employer has been accepted by a real labour office through the system. The evaluation measures the artefact, not its social effect. We do not know whether a worker understands a cited answer better than a pamphlet, whether a pre-filled grievance is more likely to be accepted, whether an evidence sheet changes an employer's behaviour, or whether a QR card reduces verification time. These are questions for a pilot with ethics approval, community co-design, and a pre-registered analysis plan.

The evaluation also lacks a baseline: a plain-language FAQ, a government portal, or a human helpline measured on comprehension, time-to-claim, and claim success. Without it, we can say only that the system meets its own retrieval and safety targets. It also has no live government integration—no write APIs exist for e-Shram, ATHIDHI, ONORC, UMANG, CPGRAMS, or state services. A draft is not a filed complaint, a slip request is not a slip, an employer acceptance is not a business verification, and a cached page is not live data. The UI says so; the evaluation inherits the limit.

Finally, the authors are the developers, so confirmation bias is built in. A public repository, a reproducible harness, and a written record of failures mitigate but do not remove it. An independent evaluation with a community organisation and a labour-law partner is the next step.

## 5. Discussion

### 5.1 The access funnel

Table 5 maps features to the access funnel. The assistant and directory move a worker from registered to informed; the scam checker and "what can I claim?" move informed to assisted; the wage diary and prefill move assisted to filed—but only to a *draft*, not a filed complaint. The dashboard and audit log support the resolved stage, but resolution depends on an official's action, which the platform can route and record but not guarantee.

**Table 5.** *The access funnel, platform features, and candidate metrics.*

| Stage | Platform feature | Candidate metric | Status in this study |
|---|---|---|---|
| Registered | OTP registration; consent | Completed registrations | Implemented; not evaluated with workers |
| Informed | RAG assistant; service directory; heat tile | Cited answer per language; session with a source | Retrieval evaluated; comprehension not evaluated |
| Assisted | Scam checker; "what can I claim?"; QR card | Checks run; withheld-entry count shown | Implemented; not evaluated with workers |
| Filed | Wage diary; grievance prefill; evidence sheet; Form V request | Draft completeness; evidence sheets printed; slips requested | Workflow tested; no real filings |
| Resolved | Government dashboard; audit log; status timeline | Time to first action; resolution rate | Workflow tested; no real cases |

The funnel is a design commitment, not a shipped dashboard, and a critique of registration-first metrics. A system that reports 31.78 crore registrations but not how many workers received a benefit has measured the first box and called it the whole. A pilot should report, at minimum, cited answers by language, wage diaries that produce a complete draft, drafts that are filed, time to first official action, and filed grievances that reach resolution. These are harder metrics, and they are the ones that matter.

### 5.2 Trust as architecture

The central design lesson is that trust in a welfare AI is architectural, not rhetorical. A disclaimer at the bottom of a chat window does not make an answer trustworthy. What makes an answer trustworthy is that the system can show where it came from, refuse when it cannot, and route the consequence to a human who is accountable. ShramSetu implements this in four ways: a registry-gated corpus, a similarity gate that refuses before generation, a groundedness flag that refuses after generation, and a jurisdiction-scoped human workflow that receives the output.

This pattern generalises beyond migrant workers. Any legal or benefit domain with changing rules, multiple languages, and asymmetric power has the same structure: a corpus that must be current, a retrieval layer that must be conservative, a generation layer that must be grounded, and an administrative layer that must be accountable. We call this *verification-gated RAG*. The gate is not a single threshold; it is a set of institutional and technical commitments. The corpus governance is as important as the model. A better model with a stale corpus is worse than a modest model with a current one, because the better model makes the stale answer more persuasive.

The pattern has costs. A conservative gate refuses some answerable questions, as the Tamil case shows; a registry-driven corpus needs a source, date, and re-verification cadence; human gatekeeping limits scale. These trade-offs should be evaluated, not hidden. A fluent assistant that answers everything trades the worker's claim for the system's appearance of competence.

### 5.3 Language is not a toggle

The evaluation's language gap is the most instructive technical finding. Malayalam and Telugu reached 100%; Bengali and Tamil reached 83%. The Tamil miss was a translation failure, not a retrieval failure: the machine translation turned MGNREGA into "Resource Employment Program", and no document could match. When the translation was corrected, the correct document was retrieved at 0.641. This is a reminder that multilingual systems are not English systems with a translation layer bolted on. The translation layer is part of the retrieval model, and its errors are retrieval errors.

The design response was not to lower the threshold. It was to add native-script scheme names to the documents, rank on the original question as well as the translation, and keep the evaluation per language. The broader lesson is that language access requires three things: a corpus that contains the worker's language, a retrieval method that respects the original script, and an evaluation that reports per-language results rather than an aggregate that hides the weakest group. A system that scores 92% overall but 83% for Tamil speakers has not achieved equal access.

Voice adds a fourth requirement. Speech recognition accuracy varies by language, accent, and noise. A voice-first system must be evaluated with real audio, not only text. ShramSetu uses local faster-whisper models and per-language checkpoints, but this evaluation does not include a voice accuracy study. That is a gap for the next phase.

### 5.4 Evidence by default

The wage diary is a small feature with a large theory. Administrative burden is not only a matter of forms; it is a matter of who has the records. An employer who keeps the register has power over the evidence. A worker who records a wage day, a partial payment, and a confirmed shift has a counter-record. The platform's evidentiary hierarchy—employer-confirmed, self-reported, slip-backed—makes that counter-record legible without pretending that all records are equal. The evidence sheet states what it is not. The Form V request is a request, not a slip. The grievance prefill is a draft, not a filing. These distinctions are the difference between empowerment and false assurance.

The same logic applies to the QR card. A card that says "insured today" is useful only if it also says who checked and when. The card is a last-known server copy, labelled with its timestamp. It is not a promise. In a domain where a wrong answer can cost a worker a hospital visit or a month's wages, the interface must be designed around the possibility that the system is wrong.

### 5.5 Risks and limitations

A welfare AI can fail in at least six ways. **Hallucination** is the most discussed: the model asserts a benefit, deadline, or helpline that does not exist; the registry, gate, and grounded flag reduce but do not eliminate it. **Staleness** is subtler: the law changes, the corpus does not, and the system answers confidently from obsolete information. Quarterly re-verification and superseded-document exclusion depend on human labour. **Privacy** is a third risk: the wallet, wage diary, and voice interface collect sensitive data; encryption and PII stripping help, but a deployment needs a retention policy and a breach plan. **Surveillance** is a fourth: grievance records could be used to monitor organisers or blacklist workers; a pilot needs a governance agreement with worker organisations.

**Exclusion** is a fifth: a smartphone app excludes workers without a phone, literacy, or data. The PWA and voice interface reduce but do not remove this; a helpline or facilitator is still necessary. **Employer capture** is a sixth: an employer could pressure a worker to record a false payment or use ratings to retaliate. The employer gate and right of reply help but do not change the power relation. These are arguments against claiming that a technical system has solved a political problem, not against building.

The system also has a liability question: it says it is not legal advice, but a worker may treat it as advice. The disclaimer, citations, and refusals mitigate this. A deployment would need a legal-aid partnership, an urgent-case escalation path, and indemnity arrangements. The paper flags the question rather than resolving it.

### 5.6 Implications for community informatics

The paper offers three implications for community informatics. First, the field needs design accounts of AI systems accountable to marginalised communities, not only critiques. Effective use gives us a normative language—capacity, mediation, local goals—but needs concrete patterns; verification-gated RAG, evidence-by-default workflows, and human gatekeeping are three.

Second, evaluation must go beyond accuracy and registration. Hit rates and test counts are engineering necessities, not community outcomes. A community-informatics evaluation should ask who was served, who was excluded, what claim was filed, what benefit was received, and who was accountable when the system was wrong.

Third, the field needs a candid conversation about AI authorship. This manuscript was drafted with an AI writing assistant, reviewed and verified by the human authors, and disclosed in the title page and cover letter. The system uses AI to answer workers' questions; the same technology can reduce burden or generate falsehoods at scale. The response is to build institutions—registries, audits, refusals, human routes—that make errors visible and correctable.

## 6. Conclusion

This paper presented ShramSetu, a multilingual, voice-first welfare access layer for interstate migrant workers in Kerala. The problem is not registration but the last mile. The system combines a verification-gated RAG assistant in six languages with an evidence toolkit, an encrypted wallet, a QR identity card, a verified directory, and jurisdiction-scoped workflows. Retrieval reached hit@1 of 92% and hit@3 of 96%, refused 12/13 off-topic or injection questions, and an end-to-end safety set refused 10/10; the verification record reports 370 passing tests. The paper also reported what the evaluation does not show: no field deployment, no outcome data, no live government integration, and no baseline comparison.

The contribution is not a chatbot that answers welfare questions. It is that provenance, refusal, and evidence can be first-class design materials, and that a welfare AI can be honest about its limits. The next phase is a field pilot with a community organisation and a labour-law partner, a pre-registered evaluation of comprehension and claim outcomes, a voice-accuracy study, an independent security review, and a governance agreement with worker representatives. Until then, this is a proof of concept, not a proven benefit. That distinction is the point.

## Statements and Declarations

**Ethics.** This study did not involve human participants. The evaluation used authored questions and synthetic test data; no worker records were used. A field pilot would require ethics approval, informed consent, a data protection review, and co-design with worker organisations.

**Data and code availability.** The implementation, corpus, registry, and evaluation harness are in the project repository (URL withheld for anonymous review). Results are reproducible from the documented commands; the retrieval run needs no external model key.

**Funding.** No external funding.

**Conflicts of interest.** The authors declare none.

**AI use disclosure.** The authors used an AI writing assistant to draft and edit portions of this manuscript, verified all claims, numbers, and references, and take full responsibility for the content. The AI is not an author.

**Acknowledgements.** The authors thank Smt. Simi Susan Samuel, Smt. Geetha S, and Smt. Suvarna Dev for guidance, and the Department of Computer Science and Engineering, College of Engineering Chengannur, for support.

## References

Abdurahman, S., & Kabanda, S. (2024). Factors influencing the design and implementation of accessible e-Government services in South Africa. *The Electronic Journal of Information Systems in Developing Countries, 90*(4), e12317. https://doi.org/10.1002/isd2.12317

Carlini, N., Tramer, F., Wallace, E., Jagielski, M., Herbert-Voss, A., Lee, K., Roberts, A., Brown, T., Song, D., Erlingsson, U., Oprea, A., & Raffel, C. (2021). Extracting training data from large language models. In *Proceedings of the 30th USENIX Security Symposium* (pp. 2633–2650). USENIX Association.

Cormack, G. V., Clarke, C. L. A., & Buettcher, S. (2009). Reciprocal rank fusion outperforms Condorcet and individual rank learning methods. In *Proceedings of the 32nd International ACM SIGIR Conference on Research and Development in Information Retrieval* (pp. 758–759). ACM. https://doi.org/10.1145/1571941.1572114

Gala, J., Chitale, P. A., Raghavan, A. K., Gumma, V., Doddapaneni, S., Kumar, A., Nawale, J., Sujatha, A., Puduppully, R., Raghavan, V., Kumar, P., Khapra, M. M., Dabre, R., & Kunchukuttan, A. (2023). IndicTrans2: Towards high-quality and accessible machine translation models for all 22 scheduled Indian languages. *Transactions on Machine Learning Research*. https://doi.org/10.48550/arXiv.2305.16307

Greshake, K., Abdelnabi, S., Mishra, S., Endres, C., Holz, T., & Fritz, M. (2023). Not what you've signed up for: Compromising real-world LLM-integrated applications with indirect prompt injection. In *Proceedings of the 16th ACM Workshop on Artificial Intelligence and Security* (pp. 79–90). ACM. https://doi.org/10.1145/3605764.3623985

Gurstein, M. (2003). Effective use: A community informatics strategy beyond the digital divide. *First Monday, 8*(12). https://doi.org/10.5210/fm.v8i12.1107

Heeks, R. (2009). *The ICT4D 2.0 manifesto: Where next for ICTs and international development?* Development Informatics Working Paper No. 42, University of Manchester.

Herd, P., & Moynihan, D. P. (2019). *Administrative burden: Policymaking by other means*. Russell Sage Foundation.

Hevner, A. R., March, S. T., Park, J., & Ram, S. (2004). Design science in information systems research. *MIS Quarterly, 28*(1), 75–105. https://doi.org/10.2307/25148625

Ji, Z., Lee, N., Frieske, R., Yu, T., Su, D., Xu, Y., Ishii, E., Bang, Y. J., Madotto, A., & Fung, P. (2023). Survey of hallucination in natural language generation. *ACM Computing Surveys, 55*(12), Article 248. https://doi.org/10.1145/3571730

Johnson, J., Douze, M., & Jégou, H. (2019). Billion-scale similarity search with GPUs. *IEEE Transactions on Big Data, 7*(3), 535–547. https://doi.org/10.1109/TBDATA.2019.2921572

Karpukhin, V., Oğuz, B., Min, S., Lewis, P., Wu, L., Edunov, S., Chen, D., & Yih, W. (2020). Dense passage retrieval for open-domain question answering. In *Proceedings of the 2020 Conference on Empirical Methods in Natural Language Processing* (pp. 6769–6781). ACL. https://doi.org/10.18653/v1/2020.emnlp-main.550

Kleine, D. (2013). *Technologies of choice? ICTs, development, and the capabilities approach*. MIT Press.

KPMG. (2026, May). *Government notifies final Rules on four Labour Codes* (Global Mobility Services flash alert 2026-127). https://kpmg.com/xx/en/our-insights/gms-flash-alert/2026/flash-alert-2026-127.html

Lewis, P., Perez, E., Piktus, A., Petroni, F., Karpukhin, V., Goyal, N., Küttler, H., Lewis, M., Yih, W., Rocktäschel, T., Riedel, S., & Kiela, D. (2020). Retrieval-augmented generation for knowledge-intensive NLP tasks. In *Advances in Neural Information Processing Systems 33* (pp. 9459–9474). Curran Associates.

Lipsky, M. (2010). *Street-level bureaucracy: Dilemmas of the individual in public services* (30th anniversary expanded ed.). Russell Sage Foundation.

Mondal, J., P. J., L., & Mathew, J. (2024). Social work intervention model for improving health-seeking behaviour of interstate migrant workers in Kerala. *Journal of Social Work Education and Practice, 9*(4). https://jswep.in/index.php/jswep/article/view/304

Nyaki, E., Nystrand, M. J., & Mwinuka, L. (2026). Digitizing social protection: User perceptions and adoption barriers in Tanzania's Productive Safety Net Programme. *The Electronic Journal of Information Systems in Developing Countries, 92*(2), e70055. https://doi.org/10.1002/isd2.70055

Pratap, V., Tjandra, A., Shi, B., Tomasello, P., Babu, A., Kundu, S., Elkahky, A., Ni, Z., Vyas, A., Fazel-Zarandi, M., Baevski, A., Adi, Y., Zhang, X., Hsu, W.-N., Auli, M., & Mohamed, A. (2023). *Scaling speech technology to 1,000+ languages*. arXiv. https://doi.org/10.48550/arXiv.2305.13516

Press Information Bureau. (2025, November 21). *Four labour codes come into force from 21 November 2025* [Press release]. https://www.pib.gov.in/PressReleasePage.aspx?PRID=2192463

Press Information Bureau. (2026a, April 28). *Nationwide heatwave advisory to protect workers* [Press release]. https://www.pib.gov.in/PressReleasePage.aspx?PRID=2256186

Press Information Bureau. (2026b, July 14). *e-Shram registrations cross 31.78 crore* [Press release]. https://www.pib.gov.in/PressReleasePage.aspx?PRID=2286757

Radford, A., Kim, J. W., Xu, T., Brockman, G., McLeavey, C., & Sutskever, I. (2023). Robust speech recognition via large-scale weak supervision. In *Proceedings of the 40th International Conference on Machine Learning* (Vol. 202, pp. 28492–28518). PMLR.

Robertson, S., & Zaragoza, H. (2009). The probabilistic relevance framework: BM25 and beyond. *Foundations and Trends in Information Retrieval, 3*(4), 333–389. https://doi.org/10.1561/1500000019

Sein, M. K., Henfridsson, O., Purao, S., Rossi, M., & Lindgren, R. (2011). Action design research. *MIS Quarterly, 35*(1), 37–56. https://doi.org/10.2307/23043488

Selwyn, N. (2004). Reconsidering political and popular understandings of the digital divide. *New Media & Society, 6*(3), 341–362. https://doi.org/10.1177/1461444804042519

Sen, A. (1999). *Development as freedom*. Oxford University Press.

Singh, U. (2021). Dynamics of e-Governance in post COVID era: India. *The Electronic Journal of Information Systems in Developing Countries, 87*(4), e12168. https://doi.org/10.1002/isd2.12168

The Hindu. (2025, October). *No accurate data on number of migrant workers in state*. https://www.thehindu.com/news/national/kerala/no-accurate-data-on-number-of-migrant-workers-in-state/article70190377.ece

The News Minute. (2022). *Kerala's AAWAZ health insurance for migrant labourers benefited only a handful*. https://www.thenewsminute.com/kerala/kerala-s-aawaz-health-insurance-migrant-labourers-benefited-only-handful-171316

The South First. (2024, January). *Helpline unveils ₹1.3 crore wage theft from migrant labourers in Kerala over 14 months*. https://thesouthfirst.com/keralam/helpline-unveils-%E2%82%B91-3-crore-wage-theft-from-migrant-labourers-in-kerala-over-14-months/

Toyama, K. (2015). *Geek heresy: Rescuing social change from the cult of technology*. PublicAffairs.

UNFPA India & International Institute of Migration and Development. (2026). *South India Interstate Migration Survey (SIIMS 2026)*. https://india.unfpa.org/sites/default/files/pub-pdf/2date26-date9/UNFPA-IIMAD%20Report.pdf
