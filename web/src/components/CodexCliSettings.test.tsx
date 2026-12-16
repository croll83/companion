// @vitest-environment jsdom
/**
 * Settings → Updates → Codex CLI: shows installed and latest version, flips
 * the auto-update switch, runs "Check now" and "Update to X", says what to
 * run for a non-standalone install, shows the last update (ok or failed) and
 * lists what the installed CLI offers that Companion does not use yet. The
 * API is mocked.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import type { CodexCliView } from "../api.js";

const base: CodexCliView = {
  installed: "0.175.0", latest: "0.176.0", updateAvailable: true, canUpdate: true, manualCommand: "codex update",
  autoUpdate: true, checking: false, updating: false,
  lastCheck: { at: Date.UTC(2026, 11, 10, 9), latest: "0.176.0" },
  news: { version: "0.175.0", since: "0.161.0", notifications: ["thread/readState/changed"], requests: [], clientRequests: ["thread/sample", "thread/prediction/request"] },
};
const mockApi = vi.hoisted(() => ({ getCodexCli: vi.fn(), setCodexAutoUpdate: vi.fn(), checkCodexCli: vi.fn(), updateCodexCli: vi.fn() }));
vi.mock("../api.js", () => ({ api: mockApi }));

import { CodexCliSettings } from "./CodexCliSettings.js";

beforeEach(() => {
  vi.clearAllMocks();
  mockApi.getCodexCli.mockResolvedValue(base);
});

describe("CodexCliSettings", () => {
  it("renders versions and the news of the installed CLI", async () => {
    render(<CodexCliSettings />);
    expect(await screen.findByText("0.175.0")).toBeInTheDocument();
    expect(screen.getByText("0.176.0")).toBeInTheDocument();
    expect(screen.getByText("New in Codex 0.175.0 since 0.161.0, the version Companion was built against (3)")).toBeInTheDocument();
    expect(screen.getByText("thread/prediction/request")).toBeInTheDocument();
  });

  it("flips auto-update, checks and updates", async () => {
    mockApi.setCodexAutoUpdate.mockResolvedValue({ ...base, autoUpdate: false });
    mockApi.checkCodexCli.mockResolvedValue(base);
    mockApi.updateCodexCli.mockResolvedValue({ ...base, installed: "0.176.0", updateAvailable: false, lastUpdate: { at: Date.UTC(2026, 11, 10, 10), from: "0.175.0", to: "0.176.0", ok: true } });
    render(<CodexCliSettings />);
    fireEvent.click(await screen.findByLabelText("Update the Codex CLI automatically"));
    await waitFor(() => expect(mockApi.setCodexAutoUpdate).toHaveBeenCalledWith(false));
    fireEvent.click(screen.getByRole("button", { name: "Check now" }));
    await waitFor(() => expect(mockApi.checkCodexCli).toHaveBeenCalled());
    fireEvent.click(await screen.findByRole("button", { name: "Update to 0.176.0" }));
    expect(await screen.findByText(/Updated 0.175.0 → 0.176.0/)).toBeInTheDocument();
  });

  it("says what to run for a non-standalone install, and shows a failed update and check", async () => {
    mockApi.getCodexCli.mockResolvedValue({
      ...base, canUpdate: false, manualCommand: "npm install -g @openai/codex@latest", news: { ...base.news!, notifications: [], clientRequests: [] },
      lastCheck: { at: 1, latest: "0.176.0", error: "ENOTFOUND" },
      lastUpdate: { at: 2, from: "0.175.0", to: "0.175.0", ok: false, error: "download failed" },
    });
    render(<CodexCliSettings />);
    expect(await screen.findByText("npm install -g @openai/codex@latest")).toBeInTheDocument();
    expect(screen.getByLabelText("Update the Codex CLI automatically")).toBeDisabled();
    expect(screen.queryByRole("button", { name: /Update to/ })).toBeNull();
    expect(screen.getByText(/Update failed .*download failed/)).toBeInTheDocument();
    expect(screen.getByText("Last check failed: ENOTFOUND")).toBeInTheDocument();
    expect(screen.getByText("Nothing new in Codex 0.175.0 since 0.161.0, the version Companion was built against")).toBeInTheDocument();
  });

  it("says when Companion went back to the previous version, and when the start check failed", async () => {
    mockApi.getCodexCli.mockResolvedValue({ ...base, lastUpdate: { at: 2, from: "0.175.0", to: "0.175.0", ok: false, refused: "0.176.0", error: "unknown field" } });
    const { unmount } = render(<CodexCliSettings />);
    expect(await screen.findByText(/0\.176\.0 did not start with Companion .*back to 0\.175\.0\. Codex said: unknown field/)).toBeInTheDocument();
    unmount();
    mockApi.getCodexCli.mockResolvedValue({ ...base, lastUpdate: { at: 2, from: "0.174.0", to: "0.175.0", ok: true, error: "no node" } });
    render(<CodexCliSettings />);
    expect(await screen.findByText(/Updated 0\.174\.0 → 0\.175\.0 .*start check failed: no node/)).toBeInTheDocument();
  });

  it("shows load and action errors", async () => {
    mockApi.getCodexCli.mockRejectedValueOnce(new Error("boom"));
    const { unmount } = render(<CodexCliSettings />);
    expect(await screen.findByRole("alert")).toHaveTextContent("boom");
    unmount();
    mockApi.checkCodexCli.mockRejectedValueOnce(new Error("offline"));
    render(<CodexCliSettings />);
    fireEvent.click(await screen.findByRole("button", { name: "Check now" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("offline");
  });

  it("passes axe accessibility scan", async () => {
    const { axe } = await import("vitest-axe");
    const { container } = render(<CodexCliSettings />);
    await screen.findByText("0.175.0");
    expect(await axe(container)).toHaveNoViolations();
  });
});
