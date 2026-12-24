/**
 * Scheme admin desk: the two actions an official takes here must reach the
 * right endpoint and show the result — confirming a verification date and
 * sending an official note back to the worker.
 */
import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const mocks = vi.hoisted(() => ({
  adminOverview: vi.fn(),
  adminListSchemes: vi.fn(),
  adminListAssistance: vi.fn(),
  adminListApplications: vi.fn(),
  adminUpdateAssistance: vi.fn(),
  adminUpdateVerification: vi.fn(),
  t: (
    key: string,
    opts?: string | { defaultValue?: string; count?: number; name?: string; date?: string },
  ) => {
    if (typeof opts === "string") return opts;
    if (opts && typeof opts === "object") {
      if (opts.defaultValue) return opts.defaultValue;
      if (opts.count !== undefined) return `${key} ${opts.count}`;
    }
    return key;
  },
}));

vi.mock("../../api/schemesClient", () => ({
  adminOverview: mocks.adminOverview,
  adminListSchemes: mocks.adminListSchemes,
  adminListAssistance: mocks.adminListAssistance,
  adminListApplications: mocks.adminListApplications,
  adminUpdateAssistance: mocks.adminUpdateAssistance,
  adminUpdateVerification: mocks.adminUpdateVerification,
}));

vi.mock("../../api/client", () => ({
  apiErrorMessage: (_err: unknown, fallback: string) => fallback,
}));

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: mocks.t, i18n: { language: "en" } }),
}));

import SchemeAdminPanel from "./SchemeAdminPanel";

const SCHEME = {
  id: "scheme-1",
  slug: "test-scheme",
  name: "Test Scheme",
  short_name: "Test",
  level: "central" as const,
  department: "Test Department",
  category_slug: "health",
  description: "A scheme for the test.",
  benefits: [],
  eligibility_summary: "",
  age_min: null,
  age_max: null,
  income_max_monthly: null,
  required_documents: [],
  application_steps: [],
  official_website: null,
  helpline: null,
  last_verified_at: "2026-12-01T00:00:00.000Z",
  verification_note: null,
  integration_status: "no_public_api",
  integration_note: null,
  capped_at_possible: false,
  is_active: true,
  rule_count: 2,
};

const REQUEST = {
  id: "req-1",
  scheme_name: "Test Scheme",
  message: "Please help with my ration card.",
  status: "open" as const,
  admin_note: null,
  created_at: "2026-12-20T00:00:00.000Z",
  worker: { full_name: "Anitha Worker", worker_id: "SS-910001" },
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.adminOverview.mockResolvedValue({
    totals: { schemes: 1, active_schemes: 1, applications: 0, open_assistance: 1 },
  });
  mocks.adminListSchemes.mockResolvedValue({ schemes: [SCHEME] });
  mocks.adminListAssistance.mockResolvedValue({ requests: [REQUEST] });
  mocks.adminListApplications.mockResolvedValue({ applications: [] });
  mocks.adminUpdateVerification.mockResolvedValue({
    scheme: { ...SCHEME, last_verified_at: "2026-12-23T00:00:00.000Z" },
  });
  mocks.adminUpdateAssistance.mockResolvedValue({
    request: { id: "req-1", status: "in_progress", admin_note: "Call the worker back." },
  });
});

describe("SchemeAdminPanel", () => {
  it("marks a scheme verified today and confirms it on screen", async () => {
    const user = userEvent.setup();
    render(<SchemeAdminPanel />);

    expect(await screen.findAllByText("Test Scheme")).not.toHaveLength(0);
    await user.click(screen.getByRole("button", { name: "schemes.admin.markVerified" }));

    await waitFor(() => expect(mocks.adminUpdateVerification).toHaveBeenCalledWith("scheme-1", {}));
    expect(await screen.findByRole("status")).toHaveTextContent("schemes.admin.verifySuccess");
  });

  it("saves an official note on an assistance request", async () => {
    const user = userEvent.setup();
    render(<SchemeAdminPanel />);

    const note = await screen.findByLabelText("schemes.admin.noteLabel");
    await user.type(note, "Call the worker back.");
    await user.click(screen.getByRole("button", { name: "schemes.admin.saveUpdate" }));

    await waitFor(() =>
      expect(mocks.adminUpdateAssistance).toHaveBeenCalledWith("req-1", {
        admin_note: "Call the worker back.",
      }),
    );
    expect(await screen.findByRole("status")).toHaveTextContent("schemes.admin.assistanceUpdated");
  });

  it("filters assistance requests by status with counts", async () => {
    mocks.adminListAssistance.mockResolvedValue({
      requests: [
        REQUEST,
        {
          ...REQUEST,
          id: "req-2",
          message: "My certificate was not accepted.",
          status: "resolved",
          preferred_language: "ml",
        },
      ],
    });
    const user = userEvent.setup();
    render(<SchemeAdminPanel />);

    expect(await screen.findByText("Please help with my ration card.")).toBeInTheDocument();
    expect(screen.getByText(/schemes\.admin\.preferredLanguage/)).toBeInTheDocument();

    const resolved = screen.getByRole("button", { name: /schemes\.assistanceStatus\.resolved/ });
    expect(resolved).toHaveTextContent("1");
    await user.click(resolved);
    expect(resolved).toHaveAttribute("aria-pressed", "true");
    expect(screen.queryByText("Please help with my ration card.")).not.toBeInTheDocument();
    expect(screen.getByText("My certificate was not accepted.")).toBeInTheDocument();
  });
});
