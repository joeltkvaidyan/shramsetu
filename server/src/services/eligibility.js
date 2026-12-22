/**
 * Eligibility engine.
 *
 * Compares a worker's answers with the verified scheme rules stored in
 * `scheme_eligibility_rules` and returns one of four honest outcomes:
 *   eligible           all rules pass (shown as "Appears eligible")
 *   possibly_eligible  passes the checked rules but needs verification
 *                      (a conditional rule failed, an optional answer is
 *                      missing, or the scheme itself is marked uncertain)
 *   not_eligible       a required rule clearly fails
 *   more_info          a required answer is missing
 *
 * The engine NEVER guarantees approval. Every result is an indication only;
 * the final decision always belongs to the government department.
 *
 * No Aadhaar number, bank credential or other identifier is accepted here.
 * Only age, employment category, monthly income and yes/no facts are read.
 */

export const EMPLOYMENT_CATEGORIES = [
  "construction",
  "domestic_work",
  "textile_garment",
  "agriculture",
  "driver_transport",
  "hospitality",
  "factory_worker",
  "security_guard",
  "street_vendor",
  "gig_platform",
  "formal_salaried",
  "other",
];

export const BOOLEAN_FIELDS = [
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

export const STRING_FIELDS = ["residence_state", "home_state"];

const BOOL_SET = new Set(BOOLEAN_FIELDS);

/**
 * Validate and normalise questionnaire input. Returns `{ ok, answers, errors }`.
 * Unknown keys are dropped, so a caller can never store extra personal data.
 */
export function normaliseAnswers(raw) {
  const input = raw && typeof raw === "object" ? raw : {};
  const answers = {};
  const errors = [];

  if (input.age !== undefined && input.age !== null && input.age !== "") {
    const age = Number(input.age);
    if (!Number.isFinite(age) || age < 0 || age > 120 || !Number.isInteger(age)) {
      errors.push("age must be a whole number between 0 and 120");
    } else {
      answers.age = age;
    }
  }
  if (input.monthly_income !== undefined && input.monthly_income !== null && input.monthly_income !== "") {
    const income = Number(input.monthly_income);
    if (!Number.isFinite(income) || income < 0 || income > 10_000_000) {
      errors.push("monthly_income must be a number between 0 and 10000000");
    } else {
      answers.monthly_income = income;
    }
  }
  if (input.employment_category !== undefined && input.employment_category !== null && input.employment_category !== "") {
    if (!EMPLOYMENT_CATEGORIES.includes(input.employment_category)) {
      errors.push("employment_category is not valid");
    } else {
      answers.employment_category = input.employment_category;
    }
  }
  for (const field of STRING_FIELDS) {
    const v = input[field];
    if (v === undefined || v === null || v === "") continue;
    if (typeof v !== "string" || v.length > 80) {
      errors.push(`${field} must be text up to 80 characters`);
    } else {
      answers[field] = v.trim();
    }
  }
  for (const field of BOOLEAN_FIELDS) {
    const v = input[field];
    if (v === undefined || v === null || v === "") continue;
    if (typeof v !== "boolean") {
      errors.push(`${field} must be true or false`);
    } else {
      answers[field] = v;
    }
  }
  return { ok: errors.length === 0, answers, errors };
}

function sameValue(a, b) {
  if (typeof b === "boolean") return a === b;
  if (typeof b === "number") return Number(a) === b;
  return String(a).trim().toLowerCase() === String(b).trim().toLowerCase();
}

/** Returns "pass" | "fail" | "unknown" for one rule. */
export function evaluateRule(rule, answers) {
  const actual = answers[rule.field];
  if (actual === undefined || actual === null || actual === "") return "unknown";
  const expected = rule.value;
  switch (rule.operator) {
    case "eq":
      return sameValue(actual, expected) ? "pass" : "fail";
    case "neq":
      return sameValue(actual, expected) ? "fail" : "pass";
    case "gte":
      return Number(actual) >= Number(expected) ? "pass" : "fail";
    case "lte":
      return Number(actual) <= Number(expected) ? "pass" : "fail";
    case "gt":
      return Number(actual) > Number(expected) ? "pass" : "fail";
    case "lt":
      return Number(actual) < Number(expected) ? "pass" : "fail";
    case "in":
      return Array.isArray(expected) &&
        expected.some((v) => sameValue(actual, v))
        ? "pass"
        : "fail";
    case "not_in":
      return Array.isArray(expected) &&
        !expected.some((v) => sameValue(actual, v))
        ? "pass"
        : "fail";
    default:
      return "unknown";
  }
}

/** Group rules into predicates: each `all` rule alone, consecutive `any` rules together. */
function groupRules(rules) {
  const groups = [];
  let currentAny = null;
  for (const rule of [...rules].sort((a, b) => (a.order ?? 0) - (b.order ?? 0))) {
    if (rule.logic === "any") {
      if (!currentAny) {
        currentAny = { mode: "any", rules: [] };
        groups.push(currentAny);
      }
      currentAny.rules.push(rule);
    } else {
      currentAny = null;
      groups.push({ mode: "all", rules: [rule] });
    }
  }
  return groups;
}

/**
 * Evaluate one scheme.
 * @returns {{ status, label, reasons: string[], warnings: string[] }}
 */
export function evaluateScheme(scheme, rules, answers) {
  const activeRules = (rules || []).filter((r) => r.is_active !== false);
  const reasons = [];
  const warnings = [];

  if (!activeRules.length) {
    return finish(scheme, "eligible", reasons, warnings);
  }

  const groups = groupRules(activeRules);
  const passReasons = [];
  const failReasons = [];
  let hardFail = false;
  let softFail = false;
  let missingRequired = false;
  let missingOptional = false;

  const labelFor = (rule) =>
    rule.explanation ||
    `Rule on ${String(rule.field).replace(/_/g, " ")} not confirmed`;

  for (const group of groups) {
    const results = group.rules.map((rule) => ({ rule, outcome: evaluateRule(rule, answers) }));
    const anyPass = results.some((r) => r.outcome === "pass");
    const allFail = results.every((r) => r.outcome === "fail");
    const unknown = results.filter((r) => r.outcome === "unknown");

    let groupOutcome;
    if (group.mode === "any") {
      groupOutcome = anyPass ? "pass" : allFail ? "fail" : "unknown";
    } else {
      const r = results[0];
      groupOutcome = r.outcome;
    }

    if (groupOutcome === "pass") {
      const passed = results.filter((r) => r.outcome === "pass");
      for (const p of passed) passReasons.push(labelFor(p.rule));
      continue;
    }

    if (groupOutcome === "fail") {
      const failed = results.filter((r) => r.outcome === "fail");
      for (const f of failed) failReasons.push(labelFor(f.rule));
      const conditionalOnly = failed.every(
        (f) => f.rule.severity === "conditional" || f.rule.required === false,
      );
      if (conditionalOnly) {
        softFail = true;
        // Tell the worker which condition needs checking; without this the
        // "possibly eligible" result arrives with no explanation.
        for (const f of failed) warnings.push(`Needs verification: ${labelFor(f.rule)}`);
      } else {
        hardFail = true;
      }
      continue;
    }

    // Unknown: one or more answers are missing.
    const requiredMissing = unknown.filter(
      (u) => u.rule.required !== false && u.rule.severity !== "conditional",
    );
    if (requiredMissing.length) {
      missingRequired = true;
      for (const m of requiredMissing) {
        warnings.push(`More information needed: ${labelFor(m.rule)}`);
      }
    } else {
      missingOptional = true;
      for (const m of unknown) {
        warnings.push(`Needs verification: ${labelFor(m.rule)}`);
      }
    }
  }

  if (hardFail) {
    reasons.push(...failReasons);
    return finish(scheme, "not_eligible", reasons, warnings);
  }
  if (missingRequired) {
    reasons.push(...passReasons);
    return finish(scheme, "more_info", reasons, warnings);
  }

  reasons.push(...passReasons);
  const possible =
    softFail || missingOptional || Boolean(scheme.capped_at_possible);
  return finish(scheme, possible ? "possibly_eligible" : "eligible", reasons, warnings);
}

const STATUS_LABELS = {
  eligible: "Appears eligible",
  possibly_eligible: "Possibly eligible – verification required",
  not_eligible: "Not eligible under the available rules",
  more_info: "More information required",
};

function finish(scheme, status, reasons, warnings) {
  if (status === "eligible" && scheme.capped_at_possible) status = "possibly_eligible";
  const uniqueReasons = [...new Set(reasons)].slice(0, 6);
  const uniqueWarnings = [...new Set(warnings)];
  if (scheme.verification_note) uniqueWarnings.unshift(scheme.verification_note);
  if (scheme.capped_at_possible && status !== "not_eligible" && !scheme.verification_note) {
    uniqueWarnings.unshift("Verify the current status with the department before you rely on this scheme.");
  }
  if (!uniqueReasons.length && status !== "not_eligible") {
    uniqueReasons.push(scheme.eligibility_summary || "No specific eligibility rule is listed for this scheme.");
  }
  return {
    status,
    label: STATUS_LABELS[status],
    reasons: uniqueReasons,
    warnings: uniqueWarnings,
  };
}

export const ELIGIBILITY_PRIORITY = {
  eligible: 0,
  possibly_eligible: 1,
  more_info: 2,
  not_eligible: 3,
};
