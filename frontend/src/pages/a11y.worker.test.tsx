/**
 * axe audits for the worker-facing reading/writing screens that do not need a
 * live backend: each page mounts with empty data and must still expose valid
 * landmarks, names, and roles.
 */
import type { ReactElement } from "react";
import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const mocks = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
  put: vi.fn(),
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
  apiErrorCode: () => "",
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
vi.mock("../services/offlineStorage", () => ({
  cacheGrievanceDraft: vi.fn(async () => {}),
  getCachedGrievanceDraft: vi.fn(async () => null),
  deleteCachedGrievanceDraft: vi.fn(async () => {}),
  addToSyncQueue: vi.fn(async () => {}),
  cacheChatMessage: vi.fn(async () => {}),
  getCachedChatMessages: vi.fn(async () => []),
  clearCachedChatMessages: vi.fn(async () => {}),
}));

import { axeViolations } from "../test/a11y";
import { AuthProvider } from "../store/AuthContext";
import { ThemeProvider } from "../store/ThemeContext";
import GrievanceListPage from "../pages/GrievanceListPage";
import GrievanceFormPage from "../pages/GrievanceFormPage";
import NotificationInboxPage from "../pages/NotificationInboxPage";
import WorkerRequestsPage from "../pages/WorkerRequestsPage";
import ChatbotPage from "../pages/ChatbotPage";
import ScamCheckerPage from "../pages/ScamCheckerPage";
import SettingsPage from "../pages/SettingsPage";
import ServiceDirectoryPage from "../pages/ServiceDirectoryPage";

beforeEach(() => {
  // jsdom has no scrolling; the chat log calls scrollTo after each message.
  Element.prototype.scrollTo = () => {};
  mocks.get.mockReset().mockImplementation((url: string) => {
    if (url === "/grievances") return Promise.resolve({ data: [] });
    if (url === "/notifications/my")
      return Promise.resolve({ data: { notifications: [], unread_count: 0 } });
    if (url === "/notifications/unread-count")
      return Promise.resolve({ data: { unread_count: 0 } });
    if (url === "/requests/nearby" || url === "/requests/accepted")
      return Promise.resolve({ data: { requests: [] } });
    if (url === "/chat/history") return Promise.resolve({ data: [] });
    return Promise.resolve({ data: {} });
  });
  mocks.post.mockReset().mockResolvedValue({ data: {} });
  mocks.put.mockReset().mockResolvedValue({ data: {} });
  mocks.patch.mockReset().mockResolvedValue({ data: {} });
  mocks.delete.mockReset().mockResolvedValue({ data: {} });
});

async function audit(ui: ReactElement) {
  const { container } = render(
    <MemoryRouter>
      <ThemeProvider>
        <AuthProvider>{ui}</AuthProvider>
      </ThemeProvider>
    </MemoryRouter>,
  );
  await waitFor(() => expect(container.innerHTML.length).toBeGreaterThan(100));
  expect(await axeViolations(container)).toEqual([]);
}

describe("axe: worker screens", () => {
  it("GrievanceListPage", () => audit(<GrievanceListPage />));
  it("GrievanceFormPage", () => audit(<GrievanceFormPage />));
  it("NotificationInboxPage", () => audit(<NotificationInboxPage />));
  it("WorkerRequestsPage", () => audit(<WorkerRequestsPage />));
  it("ChatbotPage", () => audit(<ChatbotPage />));
  it("ScamCheckerPage", () => audit(<ScamCheckerPage />));
  it("SettingsPage", () => audit(<SettingsPage />));
  it("ServiceDirectoryPage", () => audit(<ServiceDirectoryPage />));
});
