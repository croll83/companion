// @vitest-environment jsdom
/**
 * "When the server asks" in an MCP server's details (Domains): shows the
 * domain's choice or GLOBAL's (labelled "As in GLOBAL (...)", or "Default"
 * on GLOBAL), saves one field at a time as {mcpElicitation: {server: {field}}}
 * with "" sent as null (back to GLOBAL's), reloads, and shows a refused save.
 * The API is mocked.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import type { DomainSummary } from "../api.js";

const mockApi = vi.hoisted(() => ({ updateDomain: vi.fn() }));
vi.mock("../api.js", () => ({ api: mockApi }));

import { McpElicitationSettings } from "./McpElicitationSettings.js";

const domain = { slug: "acme", name: "Acme", mcpElicitation: { "acme-gdrive": { agent: "reject" } } } as unknown as DomainSummary;
const global = { slug: "global", name: "GLOBAL", mcpElicitation: { "acme-gdrive": { interactive: "ask" } } } as unknown as DomainSummary;

beforeEach(() => {
  vi.clearAllMocks();
  mockApi.updateDomain.mockResolvedValue(domain);
});

describe("McpElicitationSettings", () => {
  it("shows the domain's choice and GLOBAL's as the inherited one", () => {
    render(<McpElicitationSettings domain={domain} global={global} server="acme-gdrive" onSaved={() => {}} />);
    const interactive = screen.getByLabelText("Sessions you use") as HTMLSelectElement;
    expect(interactive.value).toBe("");
    expect(screen.getByRole("option", { name: "As in GLOBAL (Ask me)" })).toBeInTheDocument();
    expect((screen.getByLabelText("Unattended agent runs") as HTMLSelectElement).value).toBe("reject");
  });

  it("saves one field, sends null to go back to GLOBAL's, and reloads", async () => {
    const onSaved = vi.fn();
    render(<McpElicitationSettings domain={domain} global={global} server="acme-gdrive" onSaved={onSaved} />);
    fireEvent.change(screen.getByLabelText("Sessions you use"), { target: { value: "approve" } });
    await waitFor(() => expect(mockApi.updateDomain).toHaveBeenCalledWith("acme", { mcpElicitation: { "acme-gdrive": { interactive: "approve" } } }));
    fireEvent.change(screen.getByLabelText("Unattended agent runs"), { target: { value: "" } });
    await waitFor(() => expect(mockApi.updateDomain).toHaveBeenLastCalledWith("acme", { mcpElicitation: { "acme-gdrive": { agent: null } } }));
    expect(onSaved).toHaveBeenCalledTimes(2);
  });

  it("labels the defaults on GLOBAL and shows a refused save", async () => {
    mockApi.updateDomain.mockImplementation(async () => { throw new Error("mcpElicitation x: bad"); });
    render(<McpElicitationSettings domain={global} server="claude.ai Gmail" onSaved={() => {}} />);
    expect(screen.getByRole("option", { name: "Default (Approve automatically)" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "Default (Accept everything)" })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Sessions you use"), { target: { value: "ask" } });
    expect(await screen.findByRole("alert")).toHaveTextContent("bad");
  });

  it("passes axe accessibility scan", async () => {
    const { axe } = await import("vitest-axe");
    const { container } = render(<McpElicitationSettings domain={domain} global={global} server="acme-gdrive" onSaved={() => {}} />);
    expect(await axe(container)).toHaveNoViolations();
  });
});
