import mongoose from "mongoose";

const { Schema } = mongoose;

/**
 * Government welfare scheme hub — data layer.
 *
 * Collections (named to match the welfare-hub design):
 *   scheme_categories              grouping used by the hub filters
 *   government_schemes             one row per scheme, with verified copy
 *   scheme_eligibility_rules       declarative rules the checker evaluates
 *   worker_scheme_recommendations  last eligibility result per worker/scheme
 *   worker_saved_schemes           schemes a worker bookmarked
 *   scheme_applications            worker-managed application progress
 *   scheme_status_history          status trail for each application
 *   scheme_documents               official uploaded documents / links
 *   official_scheme_links          portal, guideline and helpline links
 *   scheme_information_updates     admin change log for scheme records
 *   scheme_assistance_requests     worker help requests answered by officials
 *
 * Honesty rules baked into the schema:
 *   - No Aadhaar number, bank credential or other identifier is stored here.
 *     The eligibility answers hold only age, category, income band and
 *     yes/no flags plus state names.
 *   - `integration_status` states whether an official API exists. Every scheme
 *     shipped today is `no_public_api`, because no public API exists.
 *   - `last_verified_at` is shown in the UI next to every scheme.
 */

const SchemeCategorySchema = new Schema(
  {
    slug: { type: String, required: true, unique: true, trim: true, lowercase: true },
    name: { type: String, required: true, trim: true, maxlength: 80 },
    description: { type: String, default: "", trim: true, maxlength: 300 },
    icon: { type: String, default: "Landmark" },
    order: { type: Number, default: 0 },
    is_active: { type: Boolean, default: true },
  },
  { timestamps: true, collection: "scheme_categories" },
);

export const SCHEME_LEVELS = ["central", "kerala"];
export const INTEGRATION_STATUSES = ["no_public_api", "official_portal_redirect", "api_available"];

const GovernmentSchemeSchema = new Schema(
  {
    slug: { type: String, required: true, unique: true, trim: true, lowercase: true },
    name: { type: String, required: true, trim: true, maxlength: 160 },
    short_name: { type: String, default: "", trim: true, maxlength: 80 },
    level: { type: String, enum: SCHEME_LEVELS, required: true, index: true },
    department: { type: String, required: true, trim: true, maxlength: 200 },
    category_slug: { type: String, required: true, index: true },
    description: { type: String, required: true, trim: true, maxlength: 4000 },
    benefits: { type: [String], default: [] },
    eligibility_summary: { type: String, default: "", trim: true, maxlength: 2000 },
    age_min: { type: Number, default: null },
    age_max: { type: Number, default: null },
    income_max_monthly: { type: Number, default: null },
    required_documents: { type: [String], default: [] },
    application_steps: { type: [String], default: [] },
    official_website: { type: String, default: null, trim: true },
    helpline: { type: String, default: null, trim: true, maxlength: 200 },
    last_verified_at: { type: Date, default: null },
    // Plain-language honesty note shown in the UI, e.g. AAWAZ enrolment status.
    verification_note: { type: String, default: null, trim: true, maxlength: 1000 },
    integration_status: {
      type: String,
      enum: INTEGRATION_STATUSES,
      default: "no_public_api",
    },
    integration_note: { type: String, default: null, trim: true, maxlength: 500 },
    // True when the scheme is known to be uncertain or closed, so the checker
    // never shows "appears eligible" for it.
    capped_at_possible: { type: Boolean, default: false },
    is_active: { type: Boolean, default: true, index: true },
    created_by: { type: Schema.Types.ObjectId, ref: "User", default: null },
    updated_by: { type: Schema.Types.ObjectId, ref: "User", default: null },
  },
  { timestamps: true, collection: "government_schemes" },
);

// ── Eligibility rules ────────────────────────────────────────────────
export const RULE_FIELDS = [
  "age",
  "employment_category",
  "monthly_income",
  "residence_state",
  "home_state",
  "has_ration_card",
  "is_nfsa_beneficiary",
  "enrolled_epfo_esic",
  "has_bank_account",
  "owns_pucca_house",
  "has_children_in_school",
  "is_bpl_or_priority",
  "has_aadhaar",
  "is_indian_resident",
];
export const RULE_OPERATORS = ["eq", "neq", "gte", "lte", "gt", "lt", "in", "not_in"];

const SchemeEligibilityRuleSchema = new Schema(
  {
    scheme_id: { type: Schema.Types.ObjectId, ref: "GovernmentScheme", required: true, index: true },
    field: { type: String, required: true, enum: RULE_FIELDS },
    operator: { type: String, required: true, enum: RULE_OPERATORS },
    value: { type: Schema.Types.Mixed, required: true },
    // `all` rules must each pass. Consecutive `any` rules form one OR group:
    // at least one must pass (used for PM-JAY: age 70+ OR deprivation criteria).
    logic: { type: String, enum: ["all", "any"], default: "all" },
    // required=true: a missing answer means "more information required".
    // Conditional rules only downgrade to "possibly eligible, verification required".
    required: { type: Boolean, default: true },
    severity: { type: String, enum: ["required", "conditional"], default: "required" },
    explanation: { type: String, default: "", trim: true, maxlength: 400 },
    order: { type: Number, default: 0 },
    is_active: { type: Boolean, default: true },
  },
  { timestamps: true, collection: "scheme_eligibility_rules" },
);
SchemeEligibilityRuleSchema.index({ scheme_id: 1, order: 1 });

// ── Eligibility results saved per worker ─────────────────────────────
export const ELIGIBILITY_STATUSES = [
  "eligible",
  "possibly_eligible",
  "not_eligible",
  "more_info",
];

const WorkerSchemeRecommendationSchema = new Schema(
  {
    worker_id: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    scheme_id: { type: Schema.Types.ObjectId, ref: "GovernmentScheme", required: true, index: true },
    status: { type: String, enum: ELIGIBILITY_STATUSES, required: true },
    reasons: { type: [String], default: [] },
    warnings: { type: [String], default: [] },
    // Only the answers needed for assessment. No Aadhaar number, no bank data.
    answers: { type: Schema.Types.Mixed, default: {} },
    generated_at: { type: Date, default: Date.now },
  },
  { timestamps: true, collection: "worker_scheme_recommendations" },
);
WorkerSchemeRecommendationSchema.index({ worker_id: 1, scheme_id: 1 }, { unique: true });

// A worker can bookmark a scheme independently of any eligibility check.
const WorkerSavedSchemeSchema = new Schema(
  {
    worker_id: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    scheme_id: { type: Schema.Types.ObjectId, ref: "GovernmentScheme", required: true, index: true },
  },
  { timestamps: true, collection: "worker_saved_schemes" },
);
WorkerSavedSchemeSchema.index({ worker_id: 1, scheme_id: 1 }, { unique: true });

export const WorkerSavedScheme = mongoose.model("WorkerSavedScheme", WorkerSavedSchemeSchema);

// ── Worker-managed application tracker ───────────────────────────────
export const APPLICATION_STATUSES = [
  "not_started",
  "preparing_documents",
  "ready_to_apply",
  "applied_on_portal",
  "under_verification",
  "approved",
  "rejected",
  "on_hold",
];

const SchemeApplicationSchema = new Schema(
  {
    worker_id: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    scheme_id: { type: Schema.Types.ObjectId, ref: "GovernmentScheme", required: true, index: true },
    // Every status here is entered by the WORKER (or an assisting official).
    // ShramSetu never submits an application to a government portal and never
    // sets a status on the worker's behalf.
    status: { type: String, enum: APPLICATION_STATUSES, default: "not_started" },
    current_step: { type: Number, default: 0, min: 0 },
    checklist: [
      {
        _id: false,
        item: { type: String, required: true },
        done: { type: Boolean, default: false },
      },
    ],
    reference_number: { type: String, default: null, trim: true, maxlength: 80 },
    applied_on: { type: Date, default: null },
    worker_notes: { type: String, default: null, trim: true, maxlength: 1000 },
  },
  { timestamps: true, collection: "scheme_applications" },
);
SchemeApplicationSchema.index({ worker_id: 1, scheme_id: 1 }, { unique: true });

const SchemeStatusHistorySchema = new Schema(
  {
    application_id: { type: Schema.Types.ObjectId, ref: "SchemeApplication", required: true, index: true },
    worker_id: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    scheme_id: { type: Schema.Types.ObjectId, ref: "GovernmentScheme", required: true },
    status: { type: String, enum: APPLICATION_STATUSES, required: true },
    note: { type: String, default: null, trim: true, maxlength: 500 },
    changed_by: { type: Schema.Types.ObjectId, ref: "User", default: null },
    changed_by_role: { type: String, enum: ["worker", "government"], default: "worker" },
  },
  { timestamps: true, collection: "scheme_status_history" },
);
SchemeStatusHistorySchema.index({ application_id: 1, createdAt: -1 });

// ── Official documents and links ─────────────────────────────────────
const SchemeDocumentSchema = new Schema(
  {
    scheme_id: { type: Schema.Types.ObjectId, ref: "GovernmentScheme", required: true, index: true },
    title: { type: String, required: true, trim: true, maxlength: 200 },
    kind: { type: String, enum: ["guideline", "notification", "form", "other"], default: "guideline" },
    url: { type: String, default: null, trim: true, maxlength: 500 },
    stored_name: { type: String, default: null },
    original_filename: { type: String, default: null },
    content_type: { type: String, default: null },
    size_bytes: { type: Number, default: null },
    uploaded_by: { type: Schema.Types.ObjectId, ref: "User", default: null },
    is_active: { type: Boolean, default: true },
  },
  { timestamps: true, collection: "scheme_documents" },
);

const OfficialSchemeLinkSchema = new Schema(
  {
    scheme_id: { type: Schema.Types.ObjectId, ref: "GovernmentScheme", required: true, index: true },
    label: { type: String, required: true, trim: true, maxlength: 120 },
    url: { type: String, required: true, trim: true, maxlength: 500 },
    kind: { type: String, enum: ["portal", "guideline", "helpline", "document"], default: "portal" },
    is_primary: { type: Boolean, default: false },
    order: { type: Number, default: 0 },
  },
  { timestamps: true, collection: "official_scheme_links" },
);

// ── Admin change log (in addition to the tamper-evident audit chain) ─
const SchemeInformationUpdateSchema = new Schema(
  {
    scheme_id: { type: Schema.Types.ObjectId, ref: "GovernmentScheme", index: true },
    changed_by: { type: Schema.Types.ObjectId, ref: "User", default: null },
    changed_by_name: { type: String, default: null },
    change_type: {
      type: String,
      enum: [
        "created",
        "updated",
        "eligibility_updated",
        "document_added",
        "document_removed",
        "link_added",
        "link_removed",
        "status_changed",
        "verification_updated",
      ],
      required: true,
    },
    summary: { type: String, required: true, trim: true, maxlength: 500 },
    before: { type: Schema.Types.Mixed, default: null },
    after: { type: Schema.Types.Mixed, default: null },
  },
  { timestamps: true, collection: "scheme_information_updates" },
);
SchemeInformationUpdateSchema.index({ scheme_id: 1, createdAt: -1 });

// ── Assistance requests ──────────────────────────────────────────────
const SchemeAssistanceRequestSchema = new Schema(
  {
    worker_id: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    scheme_id: { type: Schema.Types.ObjectId, ref: "GovernmentScheme", required: true, index: true },
    application_id: { type: Schema.Types.ObjectId, ref: "SchemeApplication", default: null },
    message: { type: String, required: true, trim: true, maxlength: 1000 },
    preferred_language: { type: String, default: "en", maxlength: 8 },
    status: { type: String, enum: ["open", "in_progress", "resolved"], default: "open", index: true },
    admin_note: { type: String, default: null, trim: true, maxlength: 1000 },
    handled_by: { type: Schema.Types.ObjectId, ref: "User", default: null },
    handled_at: { type: Date, default: null },
  },
  { timestamps: true, collection: "scheme_assistance_requests" },
);
SchemeAssistanceRequestSchema.index({ worker_id: 1, createdAt: -1 });

export const SchemeCategory = mongoose.model("SchemeCategory", SchemeCategorySchema);
export const GovernmentScheme = mongoose.model("GovernmentScheme", GovernmentSchemeSchema);
export const SchemeEligibilityRule = mongoose.model(
  "SchemeEligibilityRule",
  SchemeEligibilityRuleSchema,
);
export const WorkerSchemeRecommendation = mongoose.model(
  "WorkerSchemeRecommendation",
  WorkerSchemeRecommendationSchema,
);
export const SchemeApplication = mongoose.model("SchemeApplication", SchemeApplicationSchema);
export const SchemeStatusHistory = mongoose.model(
  "SchemeStatusHistory",
  SchemeStatusHistorySchema,
);
export const SchemeDocument = mongoose.model("SchemeDocument", SchemeDocumentSchema);
export const OfficialSchemeLink = mongoose.model("OfficialSchemeLink", OfficialSchemeLinkSchema);
export const SchemeInformationUpdate = mongoose.model(
  "SchemeInformationUpdate",
  SchemeInformationUpdateSchema,
);
export const SchemeAssistanceRequest = mongoose.model(
  "SchemeAssistanceRequest",
  SchemeAssistanceRequestSchema,
);
