import axios, { type AxiosInstance } from "axios";
import { API_BASE_URL, attachSession } from "./session";

// session exports attachSession and API_BASE_URL; re-import api for workers.
import { api } from "./client";

const govApi: AxiosInstance = attachSession(axios.create({ baseURL: API_BASE_URL }));

// ── Types ────────────────────────────────────────────────────────────

export interface SchemeCategory {
  slug: string;
  name: string;
  description?: string;
  icon?: string;
}

export interface Scheme {
  id: string;
  slug: string;
  name: string;
  short_name: string;
  level: "central" | "kerala";
  department: string;
  category_slug: string;
  description: string;
  benefits: string[];
  eligibility_summary: string;
  age_min: number | null;
  age_max: number | null;
  income_max_monthly: number | null;
  required_documents: string[];
  application_steps: string[];
  official_website: string | null;
  helpline: string | null;
  last_verified_at: string | null;
  verification_note: string | null;
  integration_status: string;
  integration_note: string | null;
  capped_at_possible: boolean;
  is_active: boolean;
  saved?: boolean;
  recommendation?: {
    status: string;
    reasons: string[];
    warnings: string[];
    generated_at: string;
  };
  application?: {
    id: string;
    status: string;
    current_step: number;
    checklist: { item: string; done: boolean }[];
    reference_number: string | null;
    applied_on: string | null;
    worker_notes: string | null;
    updated_at: string;
  };
}

export interface SchemeRule {
  id?: string;
  field: string;
  operator: string;
  value: string | number | boolean | string[];
  logic: "all" | "any";
  required: boolean;
  severity: "required" | "conditional";
  explanation: string;
  order?: number;
  is_active?: boolean;
}

export interface SchemeLink {
  id: string;
  label: string;
  url: string;
  kind: string;
  is_primary: boolean;
  order: number;
}

export interface SchemeDocument {
  id: string;
  title: string;
  kind: string;
  url: string | null;
  has_file: boolean;
  original_filename: string | null;
  content_type: string | null;
  size_bytes: number | null;
  created_at: string;
  is_active?: boolean;
}

export interface EligibilityResult {
  scheme_id: string;
  slug: string;
  name: string;
  short_name: string;
  level: string;
  category_slug: string;
  status: string;
  status_label: string;
  reasons: string[];
  warnings: string[];
  last_verified_at: string | null;
}

export interface EligibilityResponse {
  checked_at: string;
  disclaimer: string;
  results: EligibilityResult[];
}

export interface Application {
  id: string;
  scheme_id: string;
  status: string;
  current_step: number;
  checklist: { item: string; done: boolean }[];
  reference_number: string | null;
  applied_on: string | null;
  worker_notes: string | null;
  created_at: string;
  updated_at: string;
  scheme?: {
    id: string;
    slug: string;
    name: string;
    short_name: string;
    level: string;
    official_website: string | null;
    helpline: string | null;
    last_verified_at: string | null;
    integration_status: string;
    integration_note: string | null;
    application_steps: string[];
    required_documents: string[];
  };
}

export interface AssistanceRequest {
  id: string;
  scheme_id: string;
  scheme_name?: string;
  scheme_slug?: string | null;
  message: string;
  status: string;
  admin_note: string | null;
  created_at: string;
  handled_at: string | null;
}

// ── Worker endpoints ─────────────────────────────────────────────────

export async function getCategories(): Promise<SchemeCategory[]> {
  const { data } = await api.get("/schemes/categories");
  return data.categories || [];
}

export async function listSchemes(params?: {
  search?: string;
  level?: string;
  category?: string;
}): Promise<Scheme[]> {
  const { data } = await api.get("/schemes", { params });
  return data.schemes || [];
}

export async function getScheme(slug: string): Promise<{
  scheme: Scheme;
  rules: SchemeRule[];
  links: SchemeLink[];
  documents: SchemeDocument[];
}> {
  const { data } = await api.get(`/schemes/${slug}`);
  return data;
}

export async function saveScheme(id: string): Promise<void> {
  await api.post(`/schemes/${id}/save`);
}

export async function unsaveScheme(id: string): Promise<void> {
  await api.delete(`/schemes/${id}/save`);
}

export async function checkEligibility(
  answers: Record<string, unknown>,
): Promise<EligibilityResponse> {
  const { data } = await api.post("/schemes/eligibility", { answers });
  return data;
}

export async function startApplication(schemeId: string): Promise<Application> {
  const { data } = await api.post("/schemes/applications", { scheme_id: schemeId });
  return data.application;
}

export async function updateApplication(
  id: string,
  body: Partial<Application> & { status?: string; note?: string },
): Promise<Application> {
  const { data } = await api.patch(`/schemes/applications/${id}`, body);
  return data.application;
}

export async function listAssistance(): Promise<AssistanceRequest[]> {
  const { data } = await api.get("/schemes/assistance/mine");
  return data.requests || [];
}

export async function createAssistance(
  schemeId: string,
  message: string,
  lang = "en",
): Promise<AssistanceRequest> {
  const { data } = await api.post("/schemes/assistance", {
    scheme_id: schemeId,
    message,
    preferred_language: lang,
  });
  return data.request;
}

// ── Admin endpoints ──────────────────────────────────────────────────

export async function adminOverview() {
  const { data } = await govApi.get("/schemes/admin/overview");
  return data;
}

export async function adminListSchemes() {
  const { data } = await govApi.get("/schemes/admin/schemes");
  return data;
}

export async function adminListAssistance(status?: string) {
  const { data } = await govApi.get("/schemes/admin/assistance", {
    params: status ? { status } : {},
  });
  return data;
}

export async function adminUpdateAssistance(
  id: string,
  body: { status?: string; admin_note?: string },
) {
  const { data } = await govApi.patch(`/schemes/admin/assistance/${id}`, body);
  return data;
}

export async function adminListApplications() {
  const { data } = await govApi.get("/schemes/admin/applications");
  return data;
}

export async function adminUpdateVerification(
  id: string,
  body: { verification_date?: string; verification_note?: string },
) {
  const { data } = await govApi.patch(`/schemes/admin/schemes/${id}/verification`, body);
  return data;
}
