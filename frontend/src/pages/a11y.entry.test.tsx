/**
 * Accessibility gate for the screens a worker meets before and around the
 * data-heavy flows. Each page is rendered with the same providers the app uses
 * (router + i18n) and audited with axe; a new unlabelled control or a broken
 * landmark fails here instead of in production.
 */
import type { ReactElement } from "react";
import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const mocks = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
  patch: vi.fn(),
  delete: vi.fn(),
  t: (key: string, opts?: string | { defaultValue?: string; count?: number }) => {
    if (typeof opts === "string") return opts;
    if (opts && typeof opts === "object") {
      const template = opts.defaultValue ?? key;
      return template.replace(/\{\{count\}\}/g, String(opts.count ?? ""));
    }
    return key;
  },
}));

vi.mock("../api/client", () => ({
  api: mocks,
  apiErrorMessage: (_err: unknown, fallback: string) => fallback,
  apiErrorDetail: () => "",
  httpStatus: () => 0,
  isNetworkFailure: () => false,
}));

vi.mock("react-i18next", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react-i18next")>();
  return {
    ...actual,
    useTranslation: () => ({
      t: mocks.t,
      i18n: { language: "en", changeLanguage: vi.fn() },
    }),
  };
});

vi.mock("../components/VoiceRecorder", () => ({ VoiceRecorder: () => null }));

import { axeViolations } from "../test/a11y";
import { AuthProvider } from "../store/AuthContext";
import LanguageSelectPage from "../pages/LanguageSelectPage";
import StakeholderSelectPage from "../pages/StakeholderSelectPage";
import WorkerLoginPage from "../pages/WorkerLoginPage";
import EmployerLoginPage from "../pages/EmployerLoginPage";
import CitizenLoginPage from "../pages/CitizenLoginPage";
import GovernmentLoginPage from "../pages/GovernmentLoginPage";
import AccountRecoveryPage from "../pages/AccountRecoveryPage";

beforeEach(() => {
  mocks.get.mockReset().mockResolvedValue({ data: {} });
  mocks.post.mockReset().mockResolvedValue({ data: {} });
  mocks.patch.mockReset().mockResolvedValue({ data: {} });
  mocks.delete.mockReset().mockResolvedValue({ data: {} });
});

async function audit(ui: ReactElement) {
  const { container } = render(
    <MemoryRouter>
      <AuthProvider>{ui}</AuthProvider>
    </MemoryRouter>,
  );
  await waitFor(() => expect(container.innerHTML.length).toBeGreaterThan(100));
  expect(await axeViolations(container)).toEqual([]);
}

describe("axe: entry and identity screens", () => {
  it("LanguageSelectPage", () => audit(<LanguageSelectPage />));
  it("StakeholderSelectPage", () => audit(<StakeholderSelectPage />));
  it("WorkerLoginPage", () => audit(<WorkerLoginPage />));
  it("EmployerLoginPage", () => audit(<EmployerLoginPage />));
  it("CitizenLoginPage", () => audit(<CitizenLoginPage />));
  it("GovernmentLoginPage", () => audit(<GovernmentLoginPage />));
  it("AccountRecoveryPage", () => audit(<AccountRecoveryPage />));
});
