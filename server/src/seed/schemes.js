import {
  SchemeCategory,
  GovernmentScheme,
  SchemeEligibilityRule,
  OfficialSchemeLink,
} from "../models/Scheme.js";

/**
 * Seed data for the Government Welfare Hub.
 *
 * Every scheme below is taken from the verified knowledge-base documents in
 * ai-service/rag/sample_docs and docs/verified-sources.json. No benefit
 * amount, eligibility age or premium is invented here. Where the verified
 * source is uncertain (AAWAZ enrolment closed in 2022; Roshni is a district
 * programme that runs through schools), the scheme carries a plain-language
 * `verification_note` and `capped_at_possible` so the checker never presents
 * it as a confirmed entitlement.
 *
 * Integration honesty: no public application API exists for any of these
 * schemes (see excluded_claims in docs/verified-sources.json). Every scheme is
 * marked `no_public_api` and links out to the official portal.
 */

export const SCHEME_CATEGORIES = [
  { slug: "registration_identity", name: "Registration & Identity", description: "Worker registration, ID and national worker database.", icon: "IdCard", order: 1 },
  { slug: "health", name: "Health", description: "Health cover, hospitalisation and medical support.", icon: "HeartPulse", order: 2 },
  { slug: "insurance_pension", name: "Insurance & Pension", description: "Accident cover, life cover and old-age pension.", icon: "ShieldCheck", order: 3 },
  { slug: "food_security", name: "Food Security", description: "Ration card portability and food grain entitlements.", icon: "UtensilsCrossed", order: 4 },
  { slug: "employment_skills", name: "Employment & Skills", description: "Job search, career services and skill training.", icon: "Briefcase", order: 5 },
  { slug: "housing", name: "Housing", description: "Housing assistance for eligible families.", icon: "Home", order: 6 },
  { slug: "digital_documents", name: "Digital Documents & Services", description: "Digital document wallet and one-stop government services.", icon: "FolderCheck", order: 7 },
  { slug: "education", name: "Education Support", description: "School support for children of migrant workers.", icon: "GraduationCap", order: 8 },
  { slug: "worker_support", name: "Worker Support & Facilitation", description: "Help centres and facilitation services for migrant workers.", icon: "HandHeart", order: 9 },
];

const VERIFIED = new Date("2026-11-03T00:00:00.000Z");
const VERIFIED_TODAY = new Date("2026-12-18T00:00:00.000Z");
const NO_API_NOTE =
  "No public application API is available. ShramSetu gives you the official portal link and a checklist. You submit the application on the official portal yourself.";

export const SCHEMES = [
  {
    slug: "e-shram",
    name: "e-Shram — National Database of Unorganised Workers",
    short_name: "e-Shram",
    level: "central",
    department: "Ministry of Labour and Employment, Government of India",
    category_slug: "registration_identity",
    description:
      "e-Shram is the National Database of Unorganised Workers (NDUW). Workers register once and get a 12-digit Universal Account Number (UAN) card that is valid across India. Since 21 October 2024 the portal also hosts a One-Stop-Solution scheme tracker for central welfare schemes. Registration does not automatically enrol you in any benefit scheme.",
    benefits: [
      "12-digit Universal Account Number (UAN) valid across India.",
      "Portable record if you move to another state for work.",
      "Self-declared employment history that you can show to employers or government offices.",
      "One-Stop-Solution tracker on the portal for central welfare schemes (it does not enrol you automatically).",
      "Registration is free. Accident insurance is NOT included automatically.",
    ],
    eligibility_summary:
      "Any home-based, self-employed or wage worker in the unorganised sector aged 16 years or above who is not a member of EPFO or ESIC. There is no income limit.",
    age_min: 16,
    age_max: null,
    income_max_monthly: null,
    required_documents: [
      "Aadhaar number",
      "Mobile number linked to Aadhaar (or Aadhaar OTP / biometric authentication at a CSC)",
      "Bank account details for benefit transfer",
    ],
    application_steps: [
      "Open eshram.gov.in or install the e-Shram mobile app, or visit the nearest Common Service Centre (CSC) with your Aadhaar and bank details.",
      "Enter your Aadhaar-linked mobile number and verify the OTP.",
      "Complete your worker details: occupation, education, skills and address.",
      "Add bank account details for direct benefit transfer.",
      "Submit the form and download your e-Shram UAN card.",
      "If you need help, call the e-Shram helpline 14434.",
    ],
    official_website: "https://eshram.gov.in/",
    helpline: "e-Shram helpline: 14434 (toll-free)",
    last_verified_at: VERIFIED,
    rules: [
      { field: "age", operator: "gte", value: 16, explanation: "e-Shram is open to workers aged 16 years or above." },
      { field: "enrolled_epfo_esic", operator: "eq", value: false, explanation: "Workers who are members of EPFO or ESIC cannot register on e-Shram." },
    ],
    links: [
      { label: "e-Shram official portal", url: "https://eshram.gov.in/", kind: "portal", is_primary: true },
      { label: "e-Shram FAQs", url: "https://eshram.gov.in/faqs", kind: "guideline" },
    ],
  },
  {
    slug: "onorc",
    name: "One Nation One Ration Card (ONORC)",
    short_name: "ONORC",
    level: "central",
    department: "Ministry of Consumer Affairs, Food and Public Distribution, Government of India",
    category_slug: "food_security",
    description:
      "ONORC lets a family that already holds a National Food Security Act (NFSA) ration card draw its entitled food grains from any Fair Price Shop in India. The entitlement follows the worker to the work state and is adjusted against the home-state entitlement, so you cannot draw more than your total entitlement.",
    benefits: [
      "Draw your NFSA food grains from any Fair Price Shop in the state where you work.",
      "Work with Aadhaar authentication (fingerprint or iris scan) at the Fair Price Shop.",
      "Same NFSA entitlement: 5 kg food grain per person per month (AAY families: 35 kg per month).",
      "Under PMGKAY the regular NFSA quota is free for five years from 1 January 2024.",
    ],
    eligibility_summary:
      "Any household that is a beneficiary under the National Food Security Act (AAY or Priority Household) with a ration card linked to the Aadhaar of family members. ONORC does not create a new ration card.",
    age_min: null,
    age_max: null,
    income_max_monthly: null,
    required_documents: [
      "Existing ration card from your home state (AAY or Priority Household)",
      "Aadhaar card of family members, seeded with the ration card",
    ],
    application_steps: [
      "Check that your ration card is linked with the Aadhaar of your family members through your state PDS portal or a Common Service Centre.",
      "Carry your ration card and Aadhaar when you visit a Fair Price Shop in the state where you work.",
      "Ask the Fair Price Shop for ration under ONORC portability and complete Aadhaar authentication.",
      "Check that the quantity is entered against your home-state entitlement.",
      "For problems, call the PDS helpline 1967 or Anna Sahayata 14457.",
    ],
    official_website: "https://dfpd.gov.in",
    helpline: "PDS helpline: 1967 · Anna Sahayata: 14457",
    last_verified_at: VERIFIED,
    rules: [
      { field: "is_nfsa_beneficiary", operator: "eq", value: true, explanation: "ONORC is for households that already have an NFSA ration-card entitlement." },
      { field: "has_ration_card", operator: "eq", value: true, explanation: "You need an existing ration card linked with Aadhaar." },
    ],
    links: [
      { label: "Department of Food and Public Distribution", url: "https://dfpd.gov.in", kind: "portal", is_primary: true },
    ],
  },
  {
    slug: "ayushman-bharat-pmjay",
    name: "Ayushman Bharat PM-JAY — Health Insurance",
    short_name: "Ayushman Bharat PM-JAY",
    level: "central",
    department: "Ministry of Health and Family Welfare, Government of India",
    category_slug: "health",
    description:
      "Ayushman Bharat PM-JAY gives eligible families health cover of up to Rs 5 lakh per family per year for secondary and tertiary hospitalisation at empanelled public and private hospitals. Since 29 October 2024, all citizens aged 70 years and above are covered regardless of income (Ayushman Vay Vandana).",
    benefits: [
      "Up to Rs 5 lakh per family per year for hospitalisation at empanelled hospitals.",
      "Cashless treatment with no upfront payment at empanelled hospitals.",
      "Covers pre- and post-hospitalisation expenses as per the scheme rules.",
      "Citizens aged 70 and above are covered regardless of income (Ayushman Vay Vandana).",
    ],
    eligibility_summary:
      "Families that meet the Government of India deprivation and occupational criteria (for example BPL / Priority Household categories), and all citizens aged 70 years and above regardless of income.",
    age_min: null,
    age_max: null,
    income_max_monthly: null,
    required_documents: [
      "Ayushman card (downloadable from the official portal)",
      "Aadhaar card or another government-issued photo ID for identity verification",
    ],
    application_steps: [
      "Check your family's eligibility on pmjay.gov.in or at a Common Service Centre.",
      "Visit an empanelled hospital or the help desk to verify your eligibility.",
      "Get your Ayushman card issued and keep it on your phone.",
      "Show the card at any empanelled hospital to get cashless treatment.",
      "Find empanelled hospitals at hospitals.pmjay.gov.in. Helpline: 14555 or 1800-111-565.",
    ],
    official_website: "https://pmjay.gov.in",
    helpline: "PM-JAY helpline: 14555 / 1800-111-565",
    last_verified_at: VERIFIED,
    rules: [
      { field: "age", operator: "gte", value: 70, logic: "any", required: true, explanation: "All citizens aged 70 years and above are covered regardless of income (Ayushman Vay Vandana)." },
      { field: "is_bpl_or_priority", operator: "eq", value: true, logic: "any", required: true, explanation: "Families in the BPL / Priority Household categories can be eligible under the scheme criteria." },
    ],
    links: [
      { label: "PM-JAY official portal", url: "https://pmjay.gov.in", kind: "portal", is_primary: true },
      { label: "Find an empanelled hospital", url: "https://hospitals.pmjay.gov.in", kind: "helpline" },
    ],
  },
  {
    slug: "pm-sym",
    name: "Pradhan Mantri Shram Yogi Maandhan (PM-SYM) — Pension",
    short_name: "PM-SYM",
    level: "central",
    department: "Ministry of Labour and Employment, Government of India",
    category_slug: "insurance_pension",
    description:
      "PM-SYM is a voluntary and contributory pension scheme for unorganised workers such as street vendors, rickshaw pullers, domestic workers and other self-employed workers with monthly income up to Rs 15,000. You contribute every month and the Central Government contributes an equal amount. From age 60 you receive an assured monthly pension of Rs 3,000.",
    benefits: [
      "Assured monthly pension of Rs 3,000 after the age of 60.",
      "The Central Government contributes the same amount as you each month.",
      "Family pension: after the subscriber's death, the spouse receives 50% of the pension (Rs 1,500 per month).",
      "Monthly contribution depends on your age at entry (Rs 55 at age 18 up to Rs 200 at age 40).",
      "Can be continued after you move to another state.",
    ],
    eligibility_summary:
      "Unorganised workers or self-employed persons aged 18 to 40 years with monthly income up to Rs 15,000 who are not members of EPFO or ESIC.",
    age_min: 18,
    age_max: 40,
    income_max_monthly: 15000,
    required_documents: [
      "Aadhaar card",
      "Savings bank account or Jan Dhan account details",
      "Mobile number linked to Aadhaar",
    ],
    application_steps: [
      "Visit the nearest Common Service Centre (CSC) or enrol through the e-Shram portal or maandhan.in.",
      "Fill the enrolment form with Aadhaar and bank account details.",
      "Choose your monthly contribution based on your age at entry.",
      "Pay the first contribution.",
      "Keep the scheme certificate and continue the monthly contribution.",
    ],
    official_website: "https://maandhan.in",
    helpline: "e-Shram helpline: 14434 · Enrolment through Common Service Centres",
    last_verified_at: VERIFIED,
    rules: [
      { field: "age", operator: "gte", value: 18, explanation: "Entry age must be 18 years or above." },
      { field: "age", operator: "lte", value: 40, explanation: "Entry age must be 40 years or below." },
      { field: "monthly_income", operator: "lte", value: 15000, explanation: "PM-SYM is for workers with monthly income up to Rs 15,000." },
      { field: "enrolled_epfo_esic", operator: "eq", value: false, explanation: "Members of EPFO or ESIC are not eligible for PM-SYM." },
    ],
    links: [
      { label: "Maandhan official portal", url: "https://maandhan.in", kind: "portal", is_primary: true },
      { label: "e-Shram portal", url: "https://eshram.gov.in/", kind: "guideline" },
    ],
  },
  {
    slug: "pmsby",
    name: "Pradhan Mantri Suraksha Bima Yojana (PMSBY) — Accident Insurance",
    short_name: "PMSBY",
    level: "central",
    department: "Department of Financial Services, Ministry of Finance, Government of India",
    category_slug: "insurance_pension",
    description:
      "PMSBY is a government-backed accident insurance scheme open to any Indian resident aged 18 to 70 years with a bank account. The premium is about Rs 20 per year and is auto-debited from the linked bank account. It covers accidental death, full disability and partial disability. It does NOT cover illness, natural death or disability from disease.",
    benefits: [
      "Rs 2 lakh for accidental death.",
      "Rs 2 lakh for full and irrecoverable loss of both eyes, both hands or both feet, or loss of one eye and one hand or foot.",
      "Rs 1 lakh for loss of use of one eye, one hand or one foot.",
      "Premium of about Rs 20 per year, auto-debited from the bank account.",
    ],
    eligibility_summary:
      "Any Indian resident aged 18 to 70 years with a savings bank account and an Aadhaar-linked mobile number.",
    age_min: 18,
    age_max: 70,
    income_max_monthly: null,
    required_documents: [
      "Savings bank account with Aadhaar-linked mobile number",
      "Aadhaar card for KYC at the bank",
      "Enrolment form from your bank",
    ],
    application_steps: [
      "Visit your bank branch or use net banking / mobile banking.",
      "Fill the one-page PMSBY enrolment form and give consent for auto-debit.",
      "Give your nomination details.",
      "The premium is debited from your account each year during the enrolment window.",
      "To claim, contact the bank branch with the claim form, death or disability certificate and FIR / post-mortem report where applicable.",
    ],
    official_website: "https://jansuraksha.gov.in",
    helpline: "Your bank branch · jansuraksha.gov.in",
    last_verified_at: VERIFIED,
    rules: [
      { field: "age", operator: "gte", value: 18, explanation: "PMSBY is for residents aged 18 years or above." },
      { field: "age", operator: "lte", value: 70, explanation: "PMSBY is for residents up to 70 years of age." },
      { field: "has_bank_account", operator: "eq", value: true, explanation: "You need a savings bank account for the premium auto-debit and the claim." },
    ],
    links: [
      { label: "Jan Suraksha portal", url: "https://jansuraksha.gov.in", kind: "portal", is_primary: true },
    ],
  },
  {
    slug: "pmjjby",
    name: "Pradhan Mantri Jeevan Jyoti Bima Yojana (PMJJBY) — Life Insurance",
    short_name: "PMJJBY",
    level: "central",
    department: "Department of Financial Services, Ministry of Finance, Government of India",
    category_slug: "insurance_pension",
    description:
      "PMJJBY is a one-year term life insurance scheme that renews every year. It gives a life cover of Rs 2 lakh to your nominee on death from any cause, at a premium of Rs 436 per year. The premium is auto-debited from your savings bank account each year from 1 June.",
    benefits: [
      "Rs 2 lakh life cover paid to the nominee for death from any reason.",
      "Premium of Rs 436 per year, auto-debited from the savings bank account.",
      "Cover can be held at the same time as PMSBY — the two are separate schemes.",
      "Nominee can be a family member living in your home state.",
    ],
    eligibility_summary:
      "Any individual aged 18 to 50 years with a savings bank account who gives consent for auto-debit of the premium.",
    age_min: 18,
    age_max: 50,
    income_max_monthly: null,
    required_documents: [
      "Savings bank account",
      "Aadhaar card for KYC at the bank",
      "Enrolment form and nomination details",
    ],
    application_steps: [
      "Visit your bank branch or use net banking / mobile banking.",
      "Fill the PMJJBY enrolment form, add your nominee and give consent for auto-debit.",
      "Keep enough balance in the account before the annual debit date.",
      "To claim, the nominee contacts the bank with the death certificate and claim form.",
      "The bank forwards the claim to the insurance company for settlement.",
    ],
    official_website: "https://www.jeevanjyotibima.gov.in",
    helpline: "Your bank branch · jansuraksha.gov.in",
    last_verified_at: VERIFIED,
    rules: [
      { field: "age", operator: "gte", value: 18, explanation: "PMJJBY is for individuals aged 18 years or above." },
      { field: "age", operator: "lte", value: 50, explanation: "PMJJBY is for individuals up to 50 years of age." },
      { field: "has_bank_account", operator: "eq", value: true, explanation: "You need a savings bank account for the premium auto-debit and the claim." },
    ],
    links: [
      { label: "PMJJBY official site", url: "https://www.jeevanjyotibima.gov.in", kind: "portal", is_primary: true },
      { label: "Jan Suraksha portal", url: "https://jansuraksha.gov.in", kind: "guideline" },
    ],
  },
  {
    slug: "esi",
    name: "Employees' State Insurance (ESI)",
    short_name: "ESI",
    level: "central",
    department: "Employees' State Insurance Corporation, Ministry of Labour and Employment, Government of India",
    category_slug: "health",
    description:
      "ESI is a social security scheme for workers in factories and establishments with 10 or more employees. The employer and the employee both contribute. Insured workers and their families get free medical treatment at ESI hospitals and dispensaries, plus sickness, maternity, disability and dependants' benefits. The ESI number is portable across India.",
    benefits: [
      "Free medical treatment for the insured worker and family at ESI hospitals and dispensaries.",
      "Sickness benefit: 70% of average daily wages for up to 91 days, when medically certified.",
      "Maternity benefit: 100% of average daily wages for 26 weeks (up to 30 weeks for certain categories).",
      "Disablement benefit: 70% to 90% of average daily wages depending on the disability.",
      "Dependants' benefit: 70% of average daily wages to dependants in case of death due to employment injury.",
    ],
    eligibility_summary:
      "Employees working in a factory or establishment with 10 or more employees, earning up to Rs 21,000 per month (Rs 25,000 for persons with disabilities). The employer registers the employee.",
    age_min: null,
    age_max: null,
    income_max_monthly: 21000,
    required_documents: [
      "Aadhaar card",
      "Bank account details",
      "Appointment or employment details from the employer",
      "Passport-size photograph",
    ],
    application_steps: [
      "Ask your employer whether your establishment is covered under ESI and get registered as an employee.",
      "The employer registers you and generates your ESI insurance number.",
      "Download your ESI Pehchan card from esic.gov.in.",
      "Use the ESI hospital or dispensary near you for treatment.",
      "Check your contribution and status on the ESIC portal.",
    ],
    official_website: "https://esic.gov.in",
    helpline: "Check esic.gov.in for your regional ESIC office",
    last_verified_at: VERIFIED,
    rules: [
      { field: "monthly_income", operator: "lte", value: 21000, explanation: "ESI covers employees earning up to Rs 21,000 per month (Rs 25,000 for persons with disabilities)." },
      { field: "employment_category", operator: "in", value: ["factory_worker", "formal_salaried", "hospitality", "security_guard", "textile_garment"], severity: "conditional", required: false, explanation: "ESI applies to employees in a factory or establishment with 10 or more employees. Check whether your workplace is covered." },
    ],
    links: [
      { label: "ESIC official portal", url: "https://esic.gov.in", kind: "portal", is_primary: true },
      { label: "ESIC contribution rates", url: "https://esic.gov.in/contribution", kind: "guideline" },
    ],
  },
  {
    slug: "ncs",
    name: "National Career Service (NCS)",
    short_name: "National Career Service",
    level: "central",
    department: "Ministry of Labour and Employment, Government of India",
    category_slug: "employment_skills",
    description:
      "National Career Service is a free digital platform that connects job seekers with employers across India. It replaces the old employment exchange with online registration, job matching, career counselling and job fair alerts.",
    benefits: [
      "Free online registration for job seekers.",
      "Job matching based on your skills, location and preferences.",
      "Direct contact with registered employers.",
      "Career counselling, resume builder and job fair alerts.",
    ],
    eligibility_summary: "Open to all job seekers. Registration is free.",
    age_min: null,
    age_max: null,
    income_max_monthly: null,
    required_documents: [
      "Aadhaar card",
      "Mobile number and email",
      "Educational and skill certificates (if any)",
      "Resume or CV",
    ],
    application_steps: [
      "Visit ncs.gov.in and create a free job seeker account.",
      "Complete your profile with skills, experience and preferred location.",
      "Search and apply for jobs listed on the portal.",
      "Attend job fairs and career counselling sessions announced on the portal.",
      "For help, call the NCS helpline 1514.",
    ],
    official_website: "https://www.ncs.gov.in",
    helpline: "NCS helpline: 1514 (toll-free)",
    last_verified_at: VERIFIED,
    rules: [],
    links: [
      { label: "NCS official portal", url: "https://www.ncs.gov.in", kind: "portal", is_primary: true },
      { label: "NCS FAQs", url: "https://ncs.gov.in/faq", kind: "guideline" },
    ],
  },
  {
    slug: "skill-india",
    name: "Skill India Digital Hub — PMKVY Skill Training",
    short_name: "Skill India",
    level: "central",
    department: "Ministry of Skill Development and Entrepreneurship, Government of India",
    category_slug: "employment_skills",
    description:
      "Skill India runs the Pradhan Mantri Kaushal Vikas Yojana (PMKVY), which offers free skill training in job roles such as construction, hospitality, manufacturing and services. Training is given at Skill India Centres and empanelled training partners. On passing the assessment you receive an NSDC-certified skill certificate.",
    benefits: [
      "Free structured skill training (short courses) in many job roles.",
      "NSDC-certified skill certificate recognised across India.",
      "Recognition of Prior Learning (RPL) certification for workers who already have skills.",
      "Placement assistance through training partners.",
    ],
    eligibility_summary:
      "Open to candidates seeking skill training, including migrant workers. Stipends and specific course eligibility depend on the current PMKVY guidelines.",
    age_min: null,
    age_max: null,
    income_max_monthly: null,
    required_documents: [
      "Aadhaar card",
      "Bank account details",
      "Educational certificates (if any)",
    ],
    application_steps: [
      "Visit skillindiadigital.gov.in or the nearest Skill India Centre or Common Service Centre.",
      "Choose a training programme and job role near your location.",
      "Register with your Aadhaar and bank account details.",
      "Attend the training and appear for the assessment.",
      "Collect your NSDC certificate on passing and ask about placement support.",
    ],
    official_website: "https://www.skillindiadigital.gov.in",
    helpline: "Grievance and course support: skillindiadigital.gov.in",
    last_verified_at: VERIFIED,
    rules: [],
    links: [
      { label: "Skill India Digital Hub", url: "https://www.skillindiadigital.gov.in", kind: "portal", is_primary: true },
      { label: "PMKVY guidelines (MSDE)", url: "https://www.msde.gov.in/static/uploads/2024/02/PMKVY-4.0-Guidelines_final-copy.pdf", kind: "guideline" },
    ],
  },
  {
    slug: "pmay",
    name: "Pradhan Mantri Awas Yojana (PMAY-U / PMAY-G) — Housing",
    short_name: "PMAY",
    level: "central",
    department: "Ministry of Housing and Urban Affairs / Ministry of Rural Development, Government of India",
    category_slug: "housing",
    description:
      "Pradhan Mantri Awas Yojana aims to provide pucca houses with basic amenities to eligible families. PMAY-Urban (PMAY-U) and PMAY-Gramin (PMAY-G) have different eligibility lists and application portals. Check the current phase and rules on the official portal.",
    benefits: [
      "Financial assistance for building or buying a house for eligible families.",
      "Interest subsidy on home loans under the Credit Linked Subsidy Scheme for eligible applicants.",
      "Direct Benefit Transfer to the beneficiary's bank account.",
    ],
    eligibility_summary:
      "Families that do not own a pucca house anywhere in India and meet the PMAY-U or PMAY-G eligibility list (for example the SECC list for PMAY-G). Rules differ by scheme and phase.",
    age_min: null,
    age_max: null,
    income_max_monthly: null,
    required_documents: [
      "Aadhaar card of all family members",
      "Income certificate from the Tehsildar or SDM",
      "Bank account details",
      "BPL certificate or ration card",
      "Land ownership documents (if you own land)",
      "Affidavit that the family does not own a pucca house",
    ],
    application_steps: [
      "Visit pmaymis.gov.in (Urban) or pmayg.nic.in (Rural), or go to the nearest Common Service Centre.",
      "Fill the application with your family and income details.",
      "Submit Aadhaar, income certificate and bank details.",
      "Wait for verification against the official list and approval.",
      "Construction or purchase support begins only after approval.",
    ],
    official_website: "https://pmaymis.gov.in",
    helpline: "Confirm the current helpline on pmaymis.gov.in (Urban) or pmayg.nic.in (Rural)",
    last_verified_at: VERIFIED,
    rules: [
      { field: "owns_pucca_house", operator: "eq", value: false, explanation: "PMAY is for families that do not own a pucca house anywhere in India." },
    ],
    links: [
      { label: "PMAY-Urban portal", url: "https://pmaymis.gov.in", kind: "portal", is_primary: true },
      { label: "PMAY-Gramin portal", url: "https://pmayg.nic.in", kind: "portal" },
    ],
  },
  {
    slug: "digilocker",
    name: "DigiLocker — Digital Document Wallet",
    short_name: "DigiLocker",
    level: "central",
    department: "Ministry of Electronics and Information Technology (MeitY), Government of India",
    category_slug: "digital_documents",
    description:
      "DigiLocker is a secure digital document wallet run by MeitY under the Digital India programme. You can fetch authentic documents issued by government departments and institutions, store them on your phone and share them with your consent. Issued documents in DigiLocker are treated at par with the physical originals under the Digital Locker Rules.",
    benefits: [
      "Store and carry authentic government documents on your phone.",
      "Issued documents are at par with physical originals under Rule 9A of the Digital Locker Rules, 2016.",
      "Share documents only with your explicit consent; sharing activity is logged.",
      "Useful for showing ID and certificates without carrying paper copies.",
    ],
    eligibility_summary:
      "Open to Indian residents. You need a mobile number or Aadhaar for sign-up and identity verification.",
    age_min: null,
    age_max: null,
    income_max_monthly: null,
    required_documents: [
      "Mobile number or Aadhaar for sign-up",
      "Aadhaar for identity verification (eKYC)",
    ],
    application_steps: [
      "Download the DigiLocker app or open digilocker.gov.in.",
      "Register with your mobile number or Aadhaar and complete OTP verification.",
      "Complete your identity verification.",
      "Fetch your documents from the issuing department.",
      "Share a document only when you choose to, after reviewing the requester and purpose.",
    ],
    official_website: "https://www.digilocker.gov.in",
    helpline: "Help and FAQs: digilocker.gov.in",
    last_verified_at: VERIFIED_TODAY,
    rules: [],
    links: [
      { label: "DigiLocker official portal", url: "https://www.digilocker.gov.in", kind: "portal", is_primary: true },
      { label: "DigiLocker FAQs", url: "https://www.digilocker.gov.in/web/about/faq", kind: "guideline" },
    ],
  },
  {
    slug: "umang",
    name: "UMANG — One App, Many Government Services",
    short_name: "UMANG",
    level: "central",
    department: "National e-Governance Division (NeGD), Ministry of Electronics and Information Technology, Government of India",
    category_slug: "digital_documents",
    description:
      "UMANG (Unified Mobile Application for New-age Governance) is a single gateway to central and state government services through a mobile app, website, chatbot and voice bot. You can access scheme information, application status and DigiLocker documents in one place.",
    benefits: [
      "One place for central and state government services and scheme information.",
      "Access DigiLocker documents from inside UMANG.",
      "Check application status, bills and transactions.",
      "Support through chatbot, voice bot and helpline 10505 (10 AM to 6 PM).",
    ],
    eligibility_summary: "Open to all citizens. Register with your mobile number and OTP.",
    age_min: null,
    age_max: null,
    income_max_monthly: null,
    required_documents: ["Mobile number for OTP registration"],
    application_steps: [
      "Open umang.gov.in or install the UMANG app.",
      "Register with your mobile number and verify the OTP.",
      "Set an MPIN to secure your account.",
      "Choose the government service or scheme you need.",
      "For help, call 10505 or use the live chat in the app.",
    ],
    official_website: "https://web.umang.gov.in/landing/",
    helpline: "UMANG support: 10505 (10 AM to 6 PM)",
    last_verified_at: VERIFIED_TODAY,
    rules: [],
    links: [
      { label: "UMANG official portal", url: "https://web.umang.gov.in/landing/", kind: "portal", is_primary: true },
      { label: "UMANG FAQs", url: "https://web.umang.gov.in/help/faqs/list?index=1", kind: "guideline" },
    ],
  },
  {
    slug: "aawaz",
    name: "AAWAZ — Migrant Worker Health and Insurance Support",
    short_name: "AAWAZ",
    level: "kerala",
    department: "Kerala Department of Labour and Skills (DOLS) / Awaaz Health Insurance Society",
    category_slug: "health",
    description:
      "AAWAZ was a health-insurance package launched in 2016 by Kerala's Department of Labour and Skills for inter-state migrant workers in Kerala. Enrolment was free and was done through DOLS facilitation centres with a biometric identity card. IMPORTANT: Reporting indicates that enrolment closed in 2022 and the scheme has been largely non-functional in recent years. Confirm your cover with the Kerala Labour Department before relying on an AAWAZ card for hospital treatment.",
    benefits: [
      "During the documented period: cashless medical treatment worth Rs 15,000 per year.",
      "During the documented period: Rs 2 lakh cover for accidental death.",
      "Reported scope: interstate migrant workers aged 18–60 working in Kerala.",
      "These figures describe the scheme during its documented period. They are NOT confirmation that any amount is payable today.",
    ],
    eligibility_summary:
      "Reported scope: inter-state migrant workers aged 18 to 60 working in Kerala. The scheme's current status is uncertain and enrolment is reported closed since 2022. Verification with the Kerala Labour Department is required.",
    age_min: 18,
    age_max: 60,
    income_max_monthly: null,
    required_documents: [
      "Existing AAWAZ card (if you have one)",
      "Aadhaar card or photo ID",
      "Proof that you work in Kerala (for example employer letter or ATHIDHI registration)",
    ],
    application_steps: [
      "Treat an old AAWAZ card as a possible insurance record, not as proof of current cover.",
      "Call the Kerala Labour Call Centre 1800 42555 214 or visit a labour facilitation centre and ask about the current status of AAWAZ.",
      "Ask for the current list of empanelled hospitals and the claim steps in your own language.",
      "If AAWAZ cover cannot be confirmed, ask about e-Shram, PM-JAY or the Kerala Building and Other Construction Workers Welfare Board (KBOCWWB) benefits instead.",
    ],
    official_website: "https://lc.kerala.gov.in",
    helpline: "Kerala Labour Call Centre: 1800 42555 214 · Citizen Call Centre: 155300",
    last_verified_at: VERIFIED,
    verification_note:
      "Uncertain current status. Reporting indicates enrolment closed in 2022 and the scheme was largely non-functional in recent years. The 2026 status is not confirmed. Confirm with the Kerala Labour Department before relying on AAWAZ for treatment or a claim.",
    capped_at_possible: true,
    rules: [
      { field: "residence_state", operator: "eq", value: "Kerala", explanation: "AAWAZ was for workers working in Kerala." },
      { field: "age", operator: "gte", value: 18, explanation: "Reported age range for AAWAZ was 18 to 60 years." },
      { field: "age", operator: "lte", value: 60, explanation: "Reported age range for AAWAZ was 18 to 60 years." },
      { field: "home_state", operator: "neq", value: "Kerala", severity: "conditional", required: false, explanation: "AAWAZ was for workers from other states working in Kerala." },
    ],
    links: [
      { label: "Kerala Labour Commissionerate", url: "https://lc.kerala.gov.in", kind: "portal", is_primary: true },
    ],
  },
  {
    slug: "roshni",
    name: "Roshni Project — Education Support for Migrant Workers' Children",
    short_name: "Roshni Project",
    level: "kerala",
    department: "District Administration, Ernakulam, with the Education Department, District Panchayat and NGOs",
    category_slug: "education",
    description:
      "Roshni is a programme for the education of children of migrant workers, started by the Ernakulam district administration in October 2017. Trained volunteers give migrant children extra morning classes to build Malayalam, English and Hindi skills, with a breakfast component. The programme has been extended to more schools and other districts. Support is arranged through the school your child attends.",
    benefits: [
      "Extra language and learning support in government and aided schools through trained multilingual volunteers.",
      "Morning classes and a breakfast component at participating schools.",
      "An additional learning package, not a separate school system.",
      "Help for migrant children to stay in school and reduce dropout.",
    ],
    eligibility_summary:
      "Children of migrant workers enrolled in participating government or government-aided schools. Roshni is delivered at school level and varies by district and school. Ask your child's school head whether the programme is active there.",
    age_min: null,
    age_max: null,
    income_max_monthly: null,
    required_documents: [
      "Child's school enrolment details",
      "Aadhaar card of the child (required for enrolment in school)",
      "Parent's ID and proof of work or residence in Kerala",
    ],
    application_steps: [
      "Visit the government or government-aided school near your home and ask about Roshni.",
      "Meet the school head and share that you are a migrant worker with a child of school-going age.",
      "Complete the school enrolment process if your child is not yet enrolled.",
      "Ask how the Roshni language and breakfast support is given at that school.",
      "For district-level queries, contact the Ernakulam District Education Office (see ernakulam.nic.in).",
    ],
    official_website: "https://ernakulam.nic.in/en/roshini",
    helpline: "Your child's school head · Ernakulam District Education Office (ernakulam.nic.in)",
    last_verified_at: VERIFIED_TODAY,
    verification_note:
      "Roshni is delivered school by school and district by district. The school decides what support is available. ShramSetu cannot confirm that a particular school is running the programme.",
    capped_at_possible: true,
    rules: [
      { field: "residence_state", operator: "eq", value: "Kerala", explanation: "Roshni runs in Kerala schools." },
      { field: "has_children_in_school", operator: "eq", value: true, explanation: "Roshni supports children of migrant workers who are in school (or ready to enrol)." },
      { field: "home_state", operator: "neq", value: "Kerala", severity: "conditional", required: false, explanation: "Roshni is aimed at children of migrant workers from other states." },
    ],
    links: [
      { label: "Roshni — Ernakulam district page", url: "https://ernakulam.nic.in/en/roshini", kind: "portal", is_primary: true },
    ],
  },
  {
    slug: "shramik-bandhu",
    name: "Shramik Bandhu — Migrant Worker Facilitation Centres",
    short_name: "Shramik Bandhu",
    level: "kerala",
    department: "Kerala Department of Labour and Skills (Labour Commissionerate)",
    category_slug: "worker_support",
    description:
      "Shramik Bandhu is a network of facilitation centres for migrant workers opened by the Kerala Labour Department. The first centres were opened in Thiruvananthapuram, Ernakulam and Kozhikode (2019). Workers can visit a centre for help with registration, government scheme guidance and complaints about work or wages. Ask at a centre or call the Kerala Labour Call Centre for the centre nearest to you.",
    benefits: [
      "One place for information about government schemes and services for migrant workers.",
      "Help with worker registration and documents.",
      "Guidance for complaints about employers or working conditions.",
      "Help finding government and welfare services in your language.",
    ],
    eligibility_summary:
      "Open to migrant workers in Kerala. You can visit any Shramik Bandhu facilitation centre or call the Kerala Labour Call Centre to find the nearest centre.",
    age_min: null,
    age_max: null,
    income_max_monthly: null,
    required_documents: [
      "Aadhaar card or another photo ID",
      "Worker registration card or ATHIDHI registration details (if available)",
    ],
    application_steps: [
      "Call the Kerala Labour Call Centre 1800 42555 214 or the Citizen Call Centre 155300 and ask for the nearest Shramik Bandhu facilitation centre.",
      "Visit the centre with your photo ID and registration details.",
      "Explain the help you need: registration, scheme guidance or a complaint.",
      "Follow the steps the centre staff give you and keep a copy of any receipt.",
      "For complaints about work, you can also use ShramSetu grievance filing.",
    ],
    official_website: "https://lc.kerala.gov.in/en/know-your-service",
    helpline: "Kerala Labour Call Centre: 1800 42555 214 · Citizen Call Centre: 155300",
    last_verified_at: VERIFIED_TODAY,
    verification_note:
      "Centre locations and opening hours can change. Call the Kerala Labour Call Centre before travelling.",
    rules: [
      { field: "residence_state", operator: "eq", value: "Kerala", explanation: "Shramik Bandhu centres serve migrant workers in Kerala." },
    ],
    links: [
      { label: "Kerala Labour Commissionerate — Know your service", url: "https://lc.kerala.gov.in/en/know-your-service", kind: "portal", is_primary: true },
    ],
  },
];

/**
 * Idempotent seed: create categories, schemes, rules and links on first run.
 * Existing scheme records are NOT overwritten, so edits made by a scheme
 * administrator survive a re-seed. Missing rules or links are filled in.
 */
export async function seedSchemes() {
  for (const c of SCHEME_CATEGORIES) {
    await SchemeCategory.updateOne({ slug: c.slug }, { $setOnInsert: c }, { upsert: true });
  }

  let created = 0;
  for (const s of SCHEMES) {
    const { rules = [], links = [], ...fields } = s;
    let scheme = await GovernmentScheme.findOne({ slug: s.slug });
    if (!scheme) {
      scheme = await GovernmentScheme.create({ ...fields, integration_status: "no_public_api", integration_note: NO_API_NOTE });
      created += 1;
    }
    if ((await SchemeEligibilityRule.countDocuments({ scheme_id: scheme._id })) === 0 && rules.length) {
      await SchemeEligibilityRule.insertMany(
        rules.map((r, i) => ({ ...r, scheme_id: scheme._id, order: i })),
      );
    }
    if ((await OfficialSchemeLink.countDocuments({ scheme_id: scheme._id })) === 0 && links.length) {
      await OfficialSchemeLink.insertMany(
        links.map((l, i) => ({ ...l, scheme_id: scheme._id, order: i })),
      );
    }
  }
  console.log(`[seed] schemes ready: ${SCHEMES.length} schemes (${created} created)`);
}
