// @vitest-environment jsdom
/**
 * Settings → Router MCP: shows the endpoint's mode, caller name, address and
 * token (masked until asked), copies the address and token, regenerates the
 * token only after an explicit confirm, saves the caller name only when it
 * changed, and reports load, save and copy errors in an alert. The API is
 * mocked; the clipboard is stubbed per test.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import type { RouterMcpView } from "../api.js";

const base: RouterMcpView = { mode: "read", caller: "Jarvis", token: "tok-secret-123", url: "http://127.0.0.1:3456/mcp/router" };
const mockApi = vi.hoisted(() => ({ getRouterMcp: vi.fn(), setRouterMcp: vi.fn(), regenerateRouterMcpToken: vi.fn() }));
vi.mock("../api.js", () => ({ api: mockApi }));

import { RouterMcpSettings } from "./RouterMcpSettings.js";

const writeText = vi.fn();

beforeEach(() => {
  vi.clearAllMocks();
  mockApi.getRouterMcp.mockResolvedValue(base);
  writeText.mockResolvedValue(undefined);
  Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
});

afterEach(() => {
  vi.useRealTimers();
});

describe("RouterMcpSettings", () => {
  // Before the view arrives there is a loading line; then the mode, caller,
  // address and the client snippet (with the token as a secret reference,
  // never the token itself) are shown.
  it("renders loading, then the mode, caller, address and client snippet", async () => {
    render(<RouterMcpSettings />);
    expect(screen.getByText("Loading…")).toBeInTheDocument();
    expect(await screen.findByText(base.url)).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: /Read only/ })).toBeChecked();
    expect(screen.getByRole("radio", { name: /^Off/ })).not.toBeChecked();
    expect(screen.getByLabelText("Caller name")).toHaveValue("Jarvis");
    const snippet = screen.getByText(/mcp_servers:/);
    expect(snippet.textContent).toContain(`url: ${base.url}`);
    expect(snippet.textContent).toContain("${COMPANION_ROUTER_TOKEN}");
    expect(snippet.textContent).not.toContain(base.token);
  });

  it("passes axe accessibility scan", async () => {
    const { axe } = await import("vitest-axe");
    const { container } = render(<RouterMcpSettings />);
    await screen.findByText(base.url);
    expect(await axe(container)).toHaveNoViolations();
  });

  // Full access lets the caller run commands on this host (sessions run tools
  // without asking): since 8601cdb the Full mode hint says so, and still says
  // that nothing is ever deleted or archived.
  it("warns in the Full mode hint that the caller can run commands", async () => {
    render(<RouterMcpSettings />);
    const full = await screen.findByRole("radio", { name: /^Full/ });
    const label = full.closest("label")!;
    expect(label).toHaveTextContent(/lets the caller run commands on this host/);
    expect(label).toHaveTextContent(/Never deletes or archives/);
  });

  // A failed load has no view to show: the error alone, as an alert.
  it("shows a load error in an alert", async () => {
    mockApi.getRouterMcp.mockRejectedValue(new Error("router config unreadable"));
    render(<RouterMcpSettings />);
    expect(await screen.findByRole("alert")).toHaveTextContent("router config unreadable");
    expect(screen.queryByText("Loading…")).not.toBeInTheDocument();
  });

  // Non-Error rejections are stringified rather than lost.
  it("shows a non-Error load failure as text", async () => {
    mockApi.getRouterMcp.mockRejectedValue("boom");
    render(<RouterMcpSettings />);
    expect(await screen.findByRole("alert")).toHaveTextContent("boom");
  });

  // Picking a mode saves it at once and the returned view becomes the state.
  it("saves the picked mode", async () => {
    mockApi.setRouterMcp.mockResolvedValue({ ...base, mode: "full" });
    render(<RouterMcpSettings />);
    fireEvent.click(await screen.findByRole("radio", { name: /^Full/ }));
    await waitFor(() => expect(mockApi.setRouterMcp).toHaveBeenCalledWith({ mode: "full" }));
    await waitFor(() => expect(screen.getByRole("radio", { name: /^Full/ })).toBeChecked());
  });

  // A failed save keeps the old view and tells why, in an alert.
  it("shows a save error and keeps the previous mode", async () => {
    mockApi.setRouterMcp.mockRejectedValue(new Error("save failed"));
    render(<RouterMcpSettings />);
    fireEvent.click(await screen.findByRole("radio", { name: /^Off/ }));
    expect(await screen.findByRole("alert")).toHaveTextContent("save failed");
    expect(screen.getByRole("radio", { name: /Read only/ })).toBeChecked();
  });

  // The token is a secret: masked until "Show", and masked again on "Hide".
  // Since 8601cdb the buttons carry aria-labels naming what they act on
  // ("Show router token" / "Hide router token"), while the visible text stays
  // "Show" / "Hide".
  it("hides the token until asked, then shows and hides it", async () => {
    render(<RouterMcpSettings />);
    const token = await screen.findByLabelText("Router token");
    expect(token).toHaveTextContent("•".repeat(24));
    expect(screen.queryByText(base.token)).not.toBeInTheDocument();
    const show = screen.getByRole("button", { name: "Show router token" });
    expect(show).toHaveTextContent("Show");
    fireEvent.click(show);
    expect(token).toHaveTextContent(base.token);
    const hide = screen.getByRole("button", { name: "Hide router token" });
    expect(hide).toHaveTextContent("Hide");
    fireEvent.click(hide);
    expect(token).toHaveTextContent("•".repeat(24));
    expect(screen.getByRole("button", { name: "Show router token" })).toBeInTheDocument();
  });

  // Each Copy button copies its own value (the token even while masked)
  // and says "Copied" for a moment. Since 8601cdb the two buttons have distinct
  // accessible names ("Copy router address" / "Copy router token"), and the
  // name switches to "Copied router …" with the visible text.
  it("copies the address and the token", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    render(<RouterMcpSettings />);
    await screen.findByText(base.url);
    const copyUrl = screen.getByRole("button", { name: "Copy router address" });
    const copyToken = screen.getByRole("button", { name: "Copy router token" });
    expect(copyUrl).toHaveTextContent("Copy");
    expect(copyToken).toHaveTextContent("Copy");

    await act(async () => { fireEvent.click(copyUrl); });
    expect(writeText).toHaveBeenLastCalledWith(base.url);
    expect(screen.getByRole("button", { name: "Copied router address" })).toHaveTextContent("Copied");

    await act(async () => { fireEvent.click(copyToken); });
    expect(writeText).toHaveBeenLastCalledWith(base.token);
    expect(screen.getByRole("button", { name: "Copied router token" })).toHaveTextContent("Copied");

    // The label goes back to "Copy" after the feedback delay.
    await act(async () => { vi.advanceTimersByTime(1600); });
    expect(screen.getByRole("button", { name: "Copy router address" })).toHaveTextContent("Copy");
    expect(screen.getByRole("button", { name: "Copy router token" })).toHaveTextContent("Copy");
    expect(screen.queryByRole("button", { name: /^Copied/ })).not.toBeInTheDocument();
  });

  // A refused clipboard (no permission, insecure context) is explained.
  it("reports a failed copy", async () => {
    writeText.mockRejectedValue(new Error("denied"));
    render(<RouterMcpSettings />);
    await screen.findByText(base.url);
    fireEvent.click(screen.getByRole("button", { name: "Copy router address" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Copy failed");
  });

  // Regenerating breaks the caller's current token, so it needs a confirm:
  // Cancel backs out without a call, Confirm calls and shows the new token.
  it("regenerates the token only after a confirm", async () => {
    mockApi.regenerateRouterMcpToken.mockResolvedValue({ ...base, token: "tok-new-456" });
    render(<RouterMcpSettings />);
    fireEvent.click(await screen.findByRole("button", { name: "Regenerate router token" }));
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(mockApi.regenerateRouterMcpToken).not.toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: /^Confirm/ })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Regenerate router token" }));
    fireEvent.click(screen.getByRole("button", { name: /^Confirm: the old token stops working/ }));
    await waitFor(() => expect(mockApi.regenerateRouterMcpToken).toHaveBeenCalledTimes(1));
    fireEvent.click(screen.getByRole("button", { name: "Show router token" }));
    expect(await screen.findByText("tok-new-456")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Regenerate router token" })).toHaveTextContent("Regenerate");
  });

  // Save stays disabled while the name is unchanged or blank, and sends the
  // trimmed name once it differs from the saved one.
  it("enables caller save only for a changed, non-blank name", async () => {
    mockApi.setRouterMcp.mockResolvedValue({ ...base, caller: "Hermes" });
    render(<RouterMcpSettings />);
    const input = await screen.findByLabelText("Caller name");
    // Accessible name since 8601cdb: "Save caller name" (visible text "Save").
    const save = screen.getByRole("button", { name: "Save caller name" });
    expect(save).toHaveTextContent("Save");
    expect(save).toBeDisabled();

    fireEvent.change(input, { target: { value: "   " } });
    expect(save).toBeDisabled();
    fireEvent.change(input, { target: { value: " Jarvis " } });
    expect(save).toBeDisabled();

    fireEvent.change(input, { target: { value: "  Hermes " } });
    expect(save).toBeEnabled();
    fireEvent.click(save);
    await waitFor(() => expect(mockApi.setRouterMcp).toHaveBeenCalledWith({ caller: "Hermes" }));
    // The saved name is now the view's: the hint uses it and Save is off again.
    expect(await screen.findByText(/\[message from Hermes, sent to this session/)).toBeInTheDocument();
    fireEvent.change(input, { target: { value: "Hermes" } });
    expect(save).toBeDisabled();
  });
});
