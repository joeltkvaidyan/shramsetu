/**
 * Welfare-scheme screens: the parts that keep the promise honest.
 *
 * The API client is mocked, so these tests describe the screens themselves:
 *   - eligibility statuses and the disclaimer come from the translation
 *     bundle, not from the English server strings;
 *   - warnings returned with a result are shown to the worker;
 *   - listing, saving and the shared quick navigation work.
 */
import type { ReactElement } from "react";
import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";

const mocks = vi.hoisted(() => ({
  listSchemes: vi.fn(),
  getCategories: vi.fn(),
  saveScheme: vi.fn(),
  unsaveScheme: vi.fn(),
  checkEligibility: vi.fn(),
  t: (key: string, opts?: string | { defaultValue?: string; count?: number }) => {
    if (typeof opts === "string") return key;
    if (opts && typeof opts === "object" && opts.defaultValue) return opts.defaultValue;
    return key;
  },
}));

vi.mock("../api/schemesClient", () => ({
  listSchemes: mocks.listSchemes,
  getCategories: mocks.getCategories,
  saveScheme: mocks.saveScheme,
  unsaveScheme: mocks.unsaveScheme,
  checkEligibility: mocks.checkEligibility,
}));

vi.mock("../api/client", () => ({
  api: {},
  apiErrorMessage: (_err: unknown, fallback: string) => fallback,
}));

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: mocks.t, i18n: { language: "en" } }),
}));

// Screen() asks whether a worker is signed in; in these tests nobody is.
vi.mock("../store/AuthContext", () => ({
  useOptionalAuth: () => null,
  useAuth: () => ({ worker: null }),
}));

import GovernmentSchemesPage from "./GovernmentSchemesPage";
import EligibilityCheckerPage from "./EligibilityCheckerPage";
import SchemeQuickNav from "../components/SchemeQuickNav";

const renderPage = (ui: ReactElement, path = "/worker/schemes") =>
  render(
    <MemoryRouter
      initialEntries={[path]}
      future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
    >
      {ui}
    </MemoryRouter>,
  );

const SCHEME = {
  id: "scheme-1",
  slug: "ayushman-bharat-pmjay",
  name: "Ayushman Bharat PM-JAY",
  short_name: "PM-JAY",
  level: "central" as const,
  department: "Ministry of Health and Family Welfare",
  category_slug: "health",
  description: "Health cover for eligible families.",
  benefits: ["Cashless hospital cover"],
  eligibility_summary: "Families covered under the scheme criteria.",
  age_min: null,
  age_max: null,
  income_max_monthly: null,
  required_documents: ["Aadhaar card"],
  application_steps: ["Visit the official portal"],
  official_website: "https://pmjay.gov.in",
  helpline: "14555",
  last_verified_at: "2026-12-01T00:00:00.000Z",
  verification_note: null,
  integration_status: "no_public_api",
  integration_note: null,
  capped_at_possible: false,
  is_active: true,
  saved: false,
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getCategories.mockResolvedValue([]);
});

describe("GovernmentSchemesPage", () => {
  it("lists schemes and saves one without leaving the list", async () => {
    mocks.listSchemes.mockResolvedValue([SCHEME]);
    mocks.saveScheme.mockResolvedValue(undefined);
    const user = userEvent.setup();

    renderPage(<GovernmentSchemesPage />);

    expect(await screen.findByText("Ayushman Bharat PM-JAY")).toBeInTheDocument();
    expect(screen.getByText("schemes.showingOne")).toBeInTheDocument();

    const save = screen.getByRole("button", { name: "schemes.save" });
    expect(save).toHaveAttribute("aria-pressed", "false");
    await user.click(save);

    await waitFor(() => expect(mocks.saveScheme).toHaveBeenCalledWith("scheme-1"));
    expect(screen.getByRole("button", { name: "schemes.unsave" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });

  it("shows an inline alert when saving fails", async () => {
    mocks.listSchemes.mockResolvedValue([SCHEME]);
    mocks.saveScheme.mockRejectedValue(new Error("offline"));
    const user = userEvent.setup();

    renderPage(<GovernmentSchemesPage />);
    await user.click(await screen.findByRole("button", { name: "schemes.save" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("schemes.saveFailed");
  });

  it("shows an error state with a way to retry when loading fails", async () => {
    mocks.listSchemes.mockRejectedValueOnce(new Error("down")).mockResolvedValueOnce([SCHEME]);
    const user = userEvent.setup();

    renderPage(<GovernmentSchemesPage />);
    expect(await screen.findByRole("alert")).toHaveTextContent("schemes.loadFailed");

    await user.click(screen.getByRole("button", { name: "common.retry" }));
    expect(await screen.findByText("Ayushman Bharat PM-JAY")).toBeInTheDocument();
  });
});

describe("EligibilityCheckerPage", () => {
  it("uses localized status labels and disclaimer, and shows warnings", async () => {
    mocks.checkEligibility.mockResolvedValue({
      checked_at: "2026-12-20T00:00:00.000Z",
      disclaimer: "SERVER ENGLISH DISCLAIMER",
      results: [
        {
          scheme_id: "scheme-1",
          slug: "ayushman-bharat-pmjay",
          name: "Ayushman Bharat PM-JAY",
          short_name: "PM-JAY",
          level: "central",
          category_slug: "health",
          status: "possibly_eligible",
          status_label: "Possibly eligible – verification required",
          reasons: ["Age 18 or older"],
          warnings: ["Needs verification: Ration card is needed"],
          last_verified_at: null,
        },
      ],
    });
    const user = userEvent.setup();

    renderPage(<EligibilityCheckerPage />, "/worker/eligibility");
    await user.click(screen.getByRole("button", { name: "schemes.check" }));

    expect(await screen.findByText("Ayushman Bharat PM-JAY")).toBeInTheDocument();
    expect(screen.getByText("schemes.status.possibly_eligible")).toBeInTheDocument();
    expect(screen.queryByText("Possibly eligible – verification required")).not.toBeInTheDocument();
    expect(screen.getByText("schemes.disclaimer")).toBeInTheDocument();
    expect(screen.queryByText("SERVER ENGLISH DISCLAIMER")).not.toBeInTheDocument();
    expect(screen.getByText("Needs verification: Ration card is needed")).toBeInTheDocument();
  });

  it("shows an inline alert instead of results when the check fails", async () => {
    mocks.checkEligibility.mockRejectedValue(new Error("offline"));
    const user = userEvent.setup();

    renderPage(<EligibilityCheckerPage />, "/worker/eligibility");
    await user.click(screen.getByRole("button", { name: "schemes.check" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("schemes.checkFailed");
  });
});

describe("SchemeQuickNav", () => {
  it("marks the current page and links all three scheme screens", () => {
    renderPage(<SchemeQuickNav />, "/worker/eligibility");

    const nav = screen.getByRole("navigation", { name: "schemes.navAria" });
    const links = screen.getAllByRole("link");
    expect(links.map((l) => l.getAttribute("href"))).toEqual([
      "/worker/schemes",
      "/worker/eligibility",
      "/worker/scheme-assistance",
    ]);
    expect(nav).toBeInTheDocument();
    expect(links[1]).toHaveAttribute("aria-current", "page");
    expect(links[0]).not.toHaveAttribute("aria-current");
  });
});
