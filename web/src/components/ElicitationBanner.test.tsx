// @vitest-environment jsdom
/**
 * An MCP server's question in a session set to "Ask me" (ElicitationBanner):
 * Google's single multiple-choice form answers in one tap (accept with the
 * chosen value, "Don't allow" included); any other form shows its fields and
 * sends them once the required ones are filled; a URL question links the
 * page and is confirmed with Done; Decline refuses; the deadline is shown.
 * Every answer goes to the session as elicitation_response and leaves the
 * store. ws.ts and the store are mocked.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import "@testing-library/jest-dom";
import type { PendingElicitation } from "../store/permissions-slice.js";

const mocks = vi.hoisted(() => ({ send: vi.fn(), remove: vi.fn() }));
vi.mock("../ws.js", () => ({ sendToSession: mocks.send }));
vi.mock("../store.js", () => ({ useStore: (sel: (s: unknown) => unknown) => sel({ removeElicitation: mocks.remove }) }));

import { ElicitationBanner, elicitationFields } from "./ElicitationBanner.js";

const google: PendingElicitation = {
  request_id: "e1",
  server_name: "acme-gdrive",
  mode: "form",
  message: "This agent wants to read **Budget.xlsx** from an external user. Do you want to allow this?",
  requested_schema: { type: "object", properties: { approval_choice: { type: "string", title: "Allow?", enum: ["ALLOW_ONCE", "DENY_ONCE"], enumNames: ["Allow once", "Don't allow"] } }, required: ["approval_choice"] },
  property_order: ["approval_choice"],
  expires_at: new Date(2026, 11, 11, 14, 5).getTime(),
};

beforeEach(() => vi.clearAllMocks());

describe("ElicitationBanner", () => {
  it("answers Google's question in one tap, Don't allow included", () => {
    render(<ElicitationBanner sessionId="s1" request={google} />);
    expect(screen.getByText("acme-gdrive asks")).toBeInTheDocument();
    expect(screen.getByText(/Declined automatically at/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Don't allow" }));
    expect(mocks.send).toHaveBeenCalledWith("s1", { type: "elicitation_response", request_id: "e1", action: "accept", content: { approval_choice: "DENY_ONCE" } });
    expect(mocks.remove).toHaveBeenCalledWith("s1", "e1");
    fireEvent.click(screen.getByRole("button", { name: "Allow once" }));
    expect(mocks.send).toHaveBeenLastCalledWith("s1", { type: "elicitation_response", request_id: "e1", action: "accept", content: { approval_choice: "ALLOW_ONCE" } });
  });

  it("sends a form once its required fields are filled, and declines", () => {
    const form: PendingElicitation = {
      request_id: "e2", server_name: "tickets", mode: "form", message: "Which project?",
      requested_schema: { type: "object", properties: { project: { type: "string", title: "Project" }, urgent: { type: "boolean", title: "Urgent" }, size: { type: "integer", title: "Size" }, kind: { oneOf: [{ const: "bug", title: "Bug" }, { const: "task", title: "Task" }] } }, required: ["project"] },
    };
    render(<ElicitationBanner sessionId="s1" request={form} />);
    const send = screen.getByRole("button", { name: "Send" });
    expect(send).toBeDisabled();
    fireEvent.change(screen.getByLabelText("Project *"), { target: { value: "Website" } });
    fireEvent.click(screen.getByLabelText("Urgent"));
    fireEvent.change(screen.getByLabelText("Size"), { target: { value: "3" } });
    fireEvent.click(screen.getByLabelText("Task"));
    fireEvent.click(send);
    expect(mocks.send).toHaveBeenCalledWith("s1", { type: "elicitation_response", request_id: "e2", action: "accept", content: { project: "Website", urgent: true, size: 3, kind: "task" } });
    fireEvent.click(screen.getByRole("button", { name: "Decline" }));
    expect(mocks.send).toHaveBeenLastCalledWith("s1", { type: "elicitation_response", request_id: "e2", action: "decline" });
  });

  it("links a URL question and confirms it with Done", () => {
    render(<ElicitationBanner sessionId="s1" request={{ request_id: "e3", server_name: "billing", mode: "url", message: "Sign in", url: "https://example.com/sign-in" }} />);
    expect(screen.getByRole("link", { name: /example\.com\/sign-in/ })).toHaveAttribute("href", "https://example.com/sign-in");
    fireEvent.click(screen.getByRole("button", { name: "Done" }));
    expect(mocks.send).toHaveBeenCalledWith("s1", { type: "elicitation_response", request_id: "e3", action: "accept" });
  });

  it("orders fields as the server listed them", () => {
    const fields = elicitationFields({ properties: { b: { type: "string" }, a: { type: "string" } }, required: ["a"] }, ["a"]);
    expect(fields.map((f) => [f.name, f.required])).toEqual([["a", true], ["b", false]]);
    expect(elicitationFields(undefined)).toEqual([]);
  });

  it("passes axe accessibility scan", async () => {
    const { axe } = await import("vitest-axe");
    const { container } = render(<ElicitationBanner sessionId="s1" request={google} />);
    expect(await axe(container)).toHaveNoViolations();
  });
});
