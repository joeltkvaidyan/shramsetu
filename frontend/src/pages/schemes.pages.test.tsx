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
import { MemoryRouter, Route, Routes } from "react-router-dom";

const mocks = vi.hoisted(() => ({
  listSchemes: vi.fn(),
  getCategories: vi.fn(),
  saveScheme: vi.fn(),
  unsaveScheme: vi.fn(),
  getScheme: vi.fn(),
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
  getScheme: mocks.getScheme,
  startApplication: vi.fn(),
  updateApplication: vi.fn(),
  createAssistance: vi.fn(),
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
import SchemeDetailPage from "./SchemeDetailPage";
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
  mocks.saveScheme.mockResolvedValue(undefined);
  mocks.unsaveScheme.mockResolvedValue(undefined);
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

  it("filters to saved schemes only and clears the filter", async () => {
    const savedScheme = {
      ...SCHEME,
      id: "scheme-2",
      slug: "e-shram",
      name: "e-Shram",
      saved: true,
    };
    mocks.listSchemes.mockResolvedValue([SCHEME, savedScheme]);
    const user = userEvent.setup();

    renderPage(<GovernmentSchemesPage />);
    expect(await screen.findByText("e-Shram")).toBeInTheDocument();
    expect(screen.getByText("Ayushman Bharat PM-JAY")).toBeInTheDocument();

    const savedOnly = screen.getByRole("button", { name: "schemes.savedOnly" });
    await user.click(savedOnly);
    expect(savedOnly).toHaveAttribute("aria-pressed", "true");
    expect(screen.queryByText("Ayushman Bharat PM-JAY")).not.toBeInTheDocument();
    expect(screen.getByText("e-Shram")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "schemes.clearFilters" }));
    expect(await screen.findByText("Ayushman Bharat PM-JAY")).toBeInTheDocument();
  });

  it("reloads the list as soon as a dropdown filter changes", async () => {
    mocks.listSchemes.mockResolvedValue([SCHEME]);
    const user = userEvent.setup();

    renderPage(<GovernmentSchemesPage />);
    await screen.findByText("Ayushman Bharat PM-JAY");

    await user.selectOptions(screen.getByLabelText("schemes.levelLabel"), "kerala");
    await waitFor(() =>
      expect(mocks.listSchemes).toHaveBeenLastCalledWith({
        search: undefined,
        level: "kerala",
        category: undefined,
      }),
    );
  });
});

describe("SchemeDetailPage", () => {
  it("shows the helpline, the verification note and the print action", async () => {
    mocks.getScheme.mockResolvedValue({
      scheme: {
        ...SCHEME,
        eligibility_summary: "Families covered under the scheme criteria.",
        helpline: "PM-JAY helpline: 14555",
        verification_note: "Enrolment status is being checked with the department.",
      },
      rules: [],
      links: [],
      documents: [],
    });
    const user = userEvent.setup();

    render(
      <MemoryRouter
        initialEntries={["/worker/schemes/ayushman-bharat-pmjay"]}
        future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
      >
        <Routes>
          <Route path="/worker/schemes/:slug" element={<SchemeDetailPage />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(await screen.findByText("Ayushman Bharat PM-JAY")).toBeInTheDocument();
    expect(screen.getByText(/Enrolment status is being checked/)).toBeInTheDocument();
    expect(screen.getByText(/PM-JAY helpline:/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "14555" })).toHaveAttribute("href", "tel:14555");
    expect(screen.getByRole("button", { name: "schemes.print" })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "schemes.save" }));
    await waitFor(() => expect(mocks.saveScheme).toHaveBeenCalledWith("scheme-1"));
    expect(screen.getByRole("button", { name: "schemes.unsave" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });

  it("shows the saved eligibility result and makes the helpline tappable", async () => {
    mocks.getScheme.mockResolvedValue({
      scheme: {
        ...SCHEME,
        recommendation: {
          status: "possibly_eligible",
          reasons: ["Age 18 or older"],
          warnings: ["Ration card is needed"],
          generated_at: "2026-12-20T00:00:00.000Z",
        },
      },
      rules: [],
      links: [],
      documents: [],
    });

    render(
      <MemoryRouter
        initialEntries={["/worker/schemes/ayushman-bharat-pmjay"]}
        future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
      >
        <Routes>
          <Route path="/worker/schemes/:slug" element={<SchemeDetailPage />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(await screen.findByText("schemes.yourEligibility")).toBeInTheDocument();
    expect(screen.getByText("Age 18 or older")).toBeInTheDocument();
    expect(screen.getByText("Ration card is needed")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /14555/ })).toHaveAttribute("href", "tel:14555");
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

  it("filters the returned schemes by status", async () => {
    const base = {
      short_name: "Scheme",
      level: "central",
      category_slug: "health",
      status_label: "status",
      reasons: [],
      warnings: [],
      last_verified_at: null,
    };
    mocks.checkEligibility.mockResolvedValue({
      checked_at: "2026-12-20T00:00:00.000Z",
      disclaimer: "",
      results: [
        {
          ...base,
          scheme_id: "scheme-a",
          slug: "alpha",
          name: "Scheme Alpha",
          status: "eligible",
        },
        {
          ...base,
          scheme_id: "scheme-b",
          slug: "beta",
          name: "Scheme Beta",
          status: "not_eligible",
        },
      ],
    });
    const user = userEvent.setup();

    renderPage(<EligibilityCheckerPage />, "/worker/eligibility");
    await user.click(screen.getByRole("button", { name: "schemes.check" }));

    expect(await screen.findByText("Scheme Alpha")).toBeInTheDocument();
    expect(screen.getByText("Scheme Beta")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /schemes\.statusShort\.not_eligible/ }));
    expect(screen.queryByText("Scheme Alpha")).not.toBeInTheDocument();
    expect(screen.getByText("Scheme Beta")).toBeInTheDocument();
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
