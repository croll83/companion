// @vitest-environment jsdom
/**
 * The app-wide Codex CLI notice: after an automatic update (info, with the
 * count of new protocol methods), after a failed update, or when a newer CLI
 * is out and Companion will not install it (npm install or auto-update off).
 * Nothing when all is current. Dismissed per notice (a later one shows again).
 */
import { beforeEach, describe, expect, it } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import "@testing-library/jest-dom";
import type { CodexCliView } from "../api.js";
import { CODEX_CLI_NOTICE_KEY, CodexCliNotice, codexCliNotice } from "./CodexCliNotice.js";

const base: CodexCliView = {
  installed: "0.176.0", latest: "0.176.0", updateAvailable: false, canUpdate: true, manualCommand: "codex update",
  autoUpdate: true, checking: false, updating: false, news: null,
};
const updated: CodexCliView = {
  ...base,
  lastUpdate: { at: 100, from: "0.175.0", to: "0.176.0", ok: true },
  news: { version: "0.176.0", since: "0.175.0", notifications: ["a"], requests: [], clientRequests: ["b", "c"] },
};

beforeEach(() => localStorage.clear());

describe("CodexCliNotice", () => {
  it("picks the right notice", () => {
    expect(codexCliNotice(base)).toBeNull();
    expect(codexCliNotice(updated)).toMatchObject({ id: "updated:100", tone: "info", title: "Codex CLI updated to 0.176.0" });
    expect(codexCliNotice(updated)?.text).toContain("3 new protocol methods");
    expect(codexCliNotice({ ...base, lastUpdate: { at: 5, from: "1", to: "1", ok: false, error: "boom" } })).toMatchObject({ id: "failed:5", tone: "warning" });
    expect(codexCliNotice({ ...base, installed: "0.175.0", updateAvailable: true, canUpdate: false, manualCommand: "npm i" })?.text).toContain("Run npm i.");
    expect(codexCliNotice({ ...base, installed: "0.175.0", updateAvailable: true, autoUpdate: false })?.text).toContain("Settings → Updates");
    // Auto-update on and possible: no nagging, the daily check will do it.
    expect(codexCliNotice({ ...base, installed: "0.175.0", updateAvailable: true })).toBeNull();
    expect(codexCliNotice({ ...base, lastUpdate: { at: 7, from: "0.176.0", to: "0.176.0", ok: true } })).toBeNull();
  });

  it("renders the update notice and stays dismissed for it", async () => {
    const { unmount } = render(<CodexCliNotice fetcher={async () => updated} />);
    expect(await screen.findByRole("status")).toHaveTextContent("Codex CLI updated to 0.176.0");
    fireEvent.click(screen.getByRole("button", { name: "Dismiss Codex CLI notice" }));
    expect(screen.queryByRole("status")).toBeNull();
    expect(localStorage.getItem(CODEX_CLI_NOTICE_KEY)).toBe("updated:100");
    unmount();
    render(<CodexCliNotice fetcher={async () => updated} />);
    await new Promise((r) => setTimeout(r, 0));
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("renders nothing when the check fails", async () => {
    const { container } = render(<CodexCliNotice fetcher={async () => { throw new Error("x"); }} />);
    await new Promise((r) => setTimeout(r, 0));
    expect(container).toBeEmptyDOMElement();
  });

  it("passes axe accessibility scan", async () => {
    const { axe } = await import("vitest-axe");
    const { container } = render(<CodexCliNotice fetcher={async () => ({ ...base, lastUpdate: { at: 9, from: "1", to: "1", ok: false, error: "x" } })} />);
    await screen.findByRole("alert");
    expect(await axe(container)).toHaveNoViolations();
  });
});
