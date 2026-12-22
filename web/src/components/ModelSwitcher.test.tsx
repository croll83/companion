// @vitest-environment jsdom
import { fireEvent, render, screen } from "@testing-library/react";
import "@testing-library/jest-dom";

const mockSendToSession = vi.fn();

const mockGetBackendModels = vi.fn();
vi.mock("../api.js", () => ({
  api: { getBackendModels: (...args: unknown[]) => mockGetBackendModels(...args) },
}));

vi.mock("../ws.js", () => ({
  sendToSession: (...args: unknown[]) => mockSendToSession(...args),
}));

interface MockStoreState {
  sdkSessions: { sessionId: string; model?: string; backendType?: string; cwd: string; local?: Record<string, unknown> }[];
  cliConnected: Map<string, boolean>;
  sessions: Map<string, { model?: string; backend_type?: string }>;
}

let storeState: MockStoreState;

function resetStore(overrides: Partial<MockStoreState> = {}) {
  storeState = {
    sdkSessions: [
      { sessionId: "s1", model: "claude-opus-4-6", backendType: "claude", cwd: "/repo" },
    ],
    cliConnected: new Map([["s1", true]]),
    sessions: new Map([["s1", { model: "claude-opus-4-6" }]]),
    ...overrides,
  };
}

// Track setSdkSessions calls for optimistic update verification
const mockSetSdkSessions = vi.fn();

vi.mock("../store.js", () => ({
  useStore: Object.assign(
    (selector: (s: MockStoreState) => unknown) => selector(storeState),
    {
      getState: () => ({
        ...storeState,
        setSdkSessions: mockSetSdkSessions,
      }),
    },
  ),
}));

import { ModelSwitcher } from "./ModelSwitcher.js";

beforeEach(() => {
  vi.clearAllMocks();
  resetStore();
});

describe("ModelSwitcher", () => {
  it("renders current model icon and label", () => {
    render(<ModelSwitcher sessionId="s1" />);
    // Opus label with version
    expect(screen.getByText("Opus 4.6")).toBeInTheDocument();
    expect(screen.getByLabelText("Switch model")).toBeInTheDocument();
  });

  it("opens dropdown on click and shows all Claude models", () => {
    render(<ModelSwitcher sessionId="s1" />);
    fireEvent.click(screen.getByLabelText("Switch model"));

    // Claude lineup: Fable 5.2, Opus 5.6, Opus 5.5, Opus 4.8, Opus 4.6,
    // Sonnet 5.6, Sonnet 5.5, Haiku 5.5. The 5.5 models stay next to the 5.6
    // ones that replaced them, so a session can be moved back if needed.
    // Fable 5.2 replaced 5.1, which is no longer offered for new switches.
    // Of the older families only Opus 4.8 and 4.6 stay; Opus 5, Sonnet 5 and
    // Haiku 4.5 were superseded and must not be offered for new switches.
    // Match exact labels because /Opus/ alone matches multiple entries.
    expect(screen.getByRole("option", { name: /Fable 5\.2/ })).toBeInTheDocument();
    expect(screen.queryByRole("option", { name: /Fable 5\.1/ })).not.toBeInTheDocument();
    expect(screen.getByRole("option", { name: /Opus 5\.6/ })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: /Opus 5\.5/ })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: /Opus 4\.8/ })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: /Opus 4\.6/ })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: /Sonnet 5\.6/ })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: /Sonnet 5\.5/ })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: /Haiku 5\.5/ })).toBeInTheDocument();
    expect(screen.queryByRole("option", { name: /Opus 5(?!\.)/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("option", { name: /Sonnet 5(?!\.)/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("option", { name: /Haiku 4\.5/ })).not.toBeInTheDocument();
    expect(screen.getAllByRole("option").filter((o) => /Fable|Opus|Sonnet|Haiku/.test(o.textContent ?? ""))).toHaveLength(8);
  });

  it("marks the current model as selected", () => {
    render(<ModelSwitcher sessionId="s1" />);
    fireEvent.click(screen.getByLabelText("Switch model"));

    const opusOption = screen.getByRole("option", { name: /Opus 4\.6/ });
    expect(opusOption).toHaveAttribute("aria-selected", "true");

    const sonnetOption = screen.getByRole("option", { name: /Sonnet 5\.5/ });
    expect(sonnetOption).toHaveAttribute("aria-selected", "false");

    // The newly added Opus 5.6 is not the active one in this fixture.
    const opus56 = screen.getByRole("option", { name: /Opus 5\.6/ });
    expect(opus56).toHaveAttribute("aria-selected", "false");
  });

  it("sends set_model via WebSocket on selection", () => {
    render(<ModelSwitcher sessionId="s1" />);
    fireEvent.click(screen.getByLabelText("Switch model"));
    fireEvent.click(screen.getByRole("option", { name: /Haiku 5\.5/ }));

    expect(mockSendToSession).toHaveBeenCalledWith("s1", {
      type: "set_model",
      model: "claude-haiku-5-5",
    });
  });

  it("optimistically updates the store after selection", () => {
    render(<ModelSwitcher sessionId="s1" />);
    fireEvent.click(screen.getByLabelText("Switch model"));
    fireEvent.click(screen.getByRole("option", { name: /Sonnet 5\.6/ }));

    expect(mockSetSdkSessions).toHaveBeenCalledOnce();
    const updatedSessions = mockSetSdkSessions.mock.calls[0][0];
    expect(updatedSessions[0].model).toBe("claude-sonnet-5-6");
  });

  it("does not send when selecting the already-active model", () => {
    render(<ModelSwitcher sessionId="s1" />);
    fireEvent.click(screen.getByLabelText("Switch model"));
    fireEvent.click(screen.getByRole("option", { name: /Opus 4\.6/ }));

    // Same model — no WS message, no store update
    expect(mockSendToSession).not.toHaveBeenCalled();
    expect(mockSetSdkSessions).not.toHaveBeenCalled();
  });

  it("closes dropdown on Escape key", () => {
    render(<ModelSwitcher sessionId="s1" />);
    fireEvent.click(screen.getByLabelText("Switch model"));
    expect(screen.getByRole("listbox")).toBeInTheDocument();

    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
  });

  it("closes dropdown on click outside", () => {
    render(<ModelSwitcher sessionId="s1" />);
    fireEvent.click(screen.getByLabelText("Switch model"));
    expect(screen.getByRole("listbox")).toBeInTheDocument();

    // Click outside the component
    fireEvent.mouseDown(document.body);
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
  });

  // Codex used to be hidden here on the claim that it could not switch model;
  // it switches by relaunching on the resumed thread, like Claude.
  it("offers Codex's own catalogue and switches model", async () => {
    mockGetBackendModels.mockResolvedValue([
      { value: "gpt-6-astra", label: "GPT-6-Astra" },
      { value: "gpt-6-sol", label: "GPT-6-Sol" },
      { value: "gpt-6-luna", label: "GPT-6-Luna" },
    ]);
    resetStore({
      sdkSessions: [
        { sessionId: "s1", model: "gpt-6-astra", backendType: "codex", cwd: "/repo" },
      ],
    });
    render(<ModelSwitcher sessionId="s1" />);
    fireEvent.click(screen.getByLabelText("Switch model"));

    fireEvent.click(await screen.findByRole("option", { name: /GPT-6-Luna/ }));

    expect(mockGetBackendModels).toHaveBeenCalledWith("codex");
    expect(mockSendToSession).toHaveBeenCalledWith("s1", { type: "set_model", model: "gpt-6-luna" });
  });

  it("falls back to the static Codex list when the catalogue cannot be fetched", () => {
    mockGetBackendModels.mockRejectedValue(new Error("offline"));
    resetStore({
      sdkSessions: [
        { sessionId: "s1", model: "gpt-6-astra", backendType: "codex", cwd: "/repo" },
      ],
    });
    render(<ModelSwitcher sessionId="s1" />);
    fireEvent.click(screen.getByLabelText("Switch model"));
    expect(screen.getByRole("option", { name: /GPT-6.1-Sol/ })).toBeInTheDocument();
  });

  it("is hidden when CLI is not connected", () => {
    // Can't switch model without a live CLI connection
    resetStore({ cliConnected: new Map([["s1", false]]) });
    const { container } = render(<ModelSwitcher sessionId="s1" />);
    expect(container.innerHTML).toBe("");
  });

  it("is hidden when session has no model set", () => {
    resetStore({
      sdkSessions: [{ sessionId: "s1", backendType: "claude", cwd: "/repo" }],
      sessions: new Map([["s1", {}]]),
    });
    const { container } = render(<ModelSwitcher sessionId="s1" />);
    expect(container.innerHTML).toBe("");
  });

  it("shows raw model string for unrecognized models", () => {
    // Custom/unknown model — should still render with a fallback
    resetStore({
      sdkSessions: [
        { sessionId: "s1", model: "claude-custom-model", backendType: "claude", cwd: "/repo" },
      ],
      sessions: new Map([["s1", { model: "claude-custom-model" }]]),
    });
    render(<ModelSwitcher sessionId="s1" />);
    expect(screen.getByText("claude-custom-model")).toBeInTheDocument();
  });

  it("passes axe accessibility checks", async () => {
    const { axe } = await import("vitest-axe");
    render(<ModelSwitcher sessionId="s1" />);
    const results = await axe(document.body);
    expect(results).toHaveNoViolations();
  });

  it("passes axe checks with dropdown open", async () => {
    // Scope axe to the component container to avoid the "region" landmark rule
    // which fires because the component renders outside a <main>/<header> in isolation.
    const { axe } = await import("vitest-axe");
    const { container } = render(<ModelSwitcher sessionId="s1" />);
    fireEvent.click(screen.getByLabelText("Switch model"));
    const results = await axe(container);
    expect(results).toHaveNoViolations();
  });
});

// A local session keeps its model: a Claude model would move the conversation off the provider.
describe("ModelSwitcher on a local provider", () => {
  it("is hidden", () => {
    resetStore({
      sdkSessions: [{ sessionId: "s1", model: "my-model", backendType: "claude", cwd: "/repo", local: { provider: "lab", model: "my-model", providerName: "Lab", effortLevels: [] } }],
      sessions: new Map([["s1", { model: "my-model" }]]),
    });
    const { container } = render(<ModelSwitcher sessionId="s1" />);
    expect(container).toBeEmptyDOMElement();
  });
});
