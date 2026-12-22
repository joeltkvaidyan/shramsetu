/**
 * "What can I claim?" matching.
 *
 * The AAWAZ case (~0.07% of cardholders ever benefited) was not a registration
 * problem; it was a knowing problem. This matcher answers only from the
 * verified registry, and only entries whose status is still current:
 *
 *   - `verified` and `uncertain` may be shown, with the uncertainty carried
 *     into the UI rather than flattened;
 *   - `superseded` and `unverified` are never returned, and are counted so the
 *     screen can say how many were withheld instead of quietly shrinking.
 *
 * An entry the registry does not contain cannot be returned. There is no
 * fallback list in this file that could invent a scheme.
 */

export interface RegistryEntry {
  id: string;
  category: string;
  jurisdiction: string;
  title: string;
  status: string;
  verified_at: string;
  notes: string;
  url: string;
}

export type ClaimCard = "eshram" | "aawaz" | "athidhi" | "ration";
export type WorkType = "construction" | "domestic" | "hospitality" | "agriculture" | "other";

export const CLAIM_CARDS: ClaimCard[] = ["eshram", "aawaz", "athidhi", "ration"];
export const WORK_TYPES: WorkType[] = [
  "construction",
  "domestic",
  "hospitality",
  "agriculture",
  "other",
];

const CARD_KEYWORDS: Record<ClaimCard, string[]> = {
  eshram: ["eshram"],
  aawaz: ["aawaz"],
  athidhi: ["athidhi"],
  ration: ["onorc", "nfsa", "pmgkay", "ration"],
};

const WORK_KEYWORDS: Record<WorkType, string[]> = {
  construction: ["bocw", "construction"],
  domestic: ["domestic"],
  hospitality: ["hotel", "hospitality", "restaurant"],
  agriculture: ["agriculture", "farm"],
  other: [],
};

/**
 * Useful whatever cards or trade the worker has: the wage-claim route, the
 * employer's burden of proof, the wage-slip provision, and the 2026 grievance
 * path. Each still has to exist in the registry to be returned.
 */
const ALWAYS_KEYWORDS = ["kcw-s45", "kcw-s50", "kcw-s59", "labour-codes"];

const SHOWABLE = new Set(["verified", "uncertain"]);

export interface ClaimMatch {
  matches: RegistryEntry[];
  /** Entries withheld because the registry marks them unverified/superseded. */
  withheld: number;
}

export function matchClaims(
  entries: RegistryEntry[],
  {
    cards = [],
    workType = "other",
    limit = 12,
  }: { cards?: ClaimCard[]; workType?: WorkType; limit?: number },
): ClaimMatch {
  const keywords = new Set<string>([
    ...ALWAYS_KEYWORDS,
    ...cards.flatMap((card) => CARD_KEYWORDS[card] ?? []),
    ...(WORK_KEYWORDS[workType] ?? []),
  ]);

  const current = entries.filter((entry) => SHOWABLE.has(entry.status));
  const haystack = (entry: RegistryEntry) => `${entry.id} ${entry.title}`.toLowerCase();
  const matches = current
    .filter((entry) => [...keywords].some((keyword) => haystack(entry).includes(keyword)))
    .slice(0, limit);

  return { matches, withheld: entries.length - current.length };
}
