// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { SessionState } from "../../server/session-types.js";

// Polyfill scrollIntoView for jsdom
Element.prototype.scrollIntoView = vi.fn();

const mockSendToSession = vi.fn();
const mockListPrompts = vi.fn();
const mockCreatePrompt = vi.fn();

// Build a controllable mock store state
let mockStoreState: Record<string, unknown> = {};
const mockAddSideQuestion = vi.fn();

const mockReadFileAsBase64 = vi.fn();

// readAttachments (scaling images down) is tested in utils/image.test.ts; here it
// only filters and reads through the mocked reader, and can be held to test
// the "Preparing images" state.
const attachmentGate = vi.hoisted(() => ({ wait: null as Promise<void> | null }));
vi.mock("../utils/image.js", () => ({
  readFileAsBase64: (...args: unknown[]) => mockReadFileAsBase64(...args),
  readAttachments: async (files: File[], opts: { fallbackName?: (f: File) => string } = {}) => {
    if (attachmentGate.wait) await attachmentGate.wait;
    const attachments: { name: string; base64: string; mediaType: string }[] = [];
    const rejected: string[] = [];
    for (const f of files) {
      if (f.name.startsWith("huge")) { rejected.push(`${f.name} (too large)`); continue; }
      const { base64, mediaType } = await mockReadFileAsBase64(f);
      attachments.push({ name: f.name || opts.fallbackName?.(f) || "file", base64, mediaType });
    }
    return { attachments, rejected };
  },
  attachmentsBytes: () => 0,
}));

vi.mock("../ws.js", () => ({
  sendToSession: (...args: unknown[]) => mockSendToSession(...args),
  createClientMessageId: () => "test-client-msg-id",
}));

vi.mock("../api.js", () => ({
  api: {
    gitPull: vi.fn().mockResolvedValue({ success: true, output: "", git_ahead: 0, git_behind: 0 }),
    listPrompts: (...args: unknown[]) => mockListPrompts(...args),
    createPrompt: (...args: unknown[]) => mockCreatePrompt(...args),
  },
}));

// Mock useStore as a function that takes a selector
const mockAppendMessage = vi.fn();
const mockUpdateSession = vi.fn();
const mockSetPreviousPermissionMode = vi.fn();
const mockClearPromptSuggestions = vi.fn();
const mockClearQuotes = vi.fn();

vi.mock("../store.js", () => {
  // Create a mock store function that acts like zustand's useStore
  const useStore = (selector: (state: Record<string, unknown>) => unknown) => {
    return selector(mockStoreState);
  };
  // Add getState for imperative access (used by Composer for appendMessage)
  useStore.getState = () => mockStoreState;
  return { useStore };
});

import { Composer } from "./Composer.js";

function makeSession(overrides: Partial<SessionState> = {}): SessionState {
  return {
    session_id: "s1",
    model: "claude-sonnet-4-6",
    cwd: "/test",
    tools: [],
    permissionMode: "acceptEdits",
    claude_code_version: "1.0",
    mcp_servers: [],
    agents: [],
    slash_commands: [],
    skills: [],
    total_cost_usd: 0,
    num_turns: 0,
    context_used_percent: 0,
    is_compacting: false,
    git_branch: "",
    is_worktree: false,
    repo_root: "",
    git_ahead: 0,
    git_behind: 0,
    total_lines_added: 0,
    total_lines_removed: 0,
    ...overrides,
  };
}

function setupMockStore(overrides: {
  isConnected?: boolean;
  sessionStatus?: "idle" | "running" | "compacting" | null;
  session?: Partial<SessionState>;
} = {}) {
  const {
    isConnected = true,
    sessionStatus = "idle",
    session = {},
  } = overrides;

  const sessionsMap = new Map<string, SessionState>();
  sessionsMap.set("s1", makeSession(session));

  const cliConnectedMap = new Map<string, boolean>();
  cliConnectedMap.set("s1", isConnected);

  const sessionStatusMap = new Map<string, "idle" | "running" | "compacting" | null>();
  sessionStatusMap.set("s1", sessionStatus);

  const previousPermissionModeMap = new Map<string, string>();
  previousPermissionModeMap.set("s1", "acceptEdits");

  mockStoreState = {
    sessions: sessionsMap,
    cliConnected: cliConnectedMap,
    sessionStatus: sessionStatusMap,
    previousPermissionMode: previousPermissionModeMap,
    sdkSessions: [{ sessionId: "s1", model: "claude-sonnet-4-6", backendType: "claude", cwd: "/test" }],
    sessionNames: new Map<string, string>(),
    appendMessage: mockAppendMessage,
    updateSession: mockUpdateSession,
    setPreviousPermissionMode: mockSetPreviousPermissionMode,
    setSdkSessions: vi.fn(),
    promptSuggestions: new Map<string, string[]>(),
    clearPromptSuggestions: mockClearPromptSuggestions,
    sideQuestions: new Map(),
    addSideQuestion: mockAddSideQuestion,
    clearSideQuestions: vi.fn(),
    quoteDrafts: new Map<string, string[]>(),
    clearQuotes: mockClearQuotes,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  mockListPrompts.mockResolvedValue([]);
  mockCreatePrompt.mockResolvedValue({
    id: "p-new",
    name: "New Prompt",
    content: "Text",
    scope: "project",
    createdAt: Date.now(),
    updatedAt: Date.now(),
  });
  setupMockStore();
});

// ─── Basic rendering ────────────────────────────────────────────────────────

describe("Composer basic rendering", () => {
  it("renders textarea and send button", () => {
    const { container } = render(<Composer sessionId="s1" />);
    const textarea = container.querySelector("textarea");
    expect(textarea).toBeTruthy();
    // Send button (the round one with the arrow SVG) - identified by title
    const sendBtn = screen.getAllByTitle("Send message")[0];
    expect(sendBtn).toBeTruthy();
  });
});

// ─── Side questions ("/btw") ─────────────────────────────────────────────────

describe("Composer side questions", () => {
  // "/btw <q>" is asked aside: a side_question to the session, nothing appended
  // to the conversation; answered ones go along as history for follow-ups.
  it("sends /btw as a side question, not as a message", () => {
    (mockStoreState.sideQuestions as Map<string, unknown>).set("s1", [
      { id: "old", question: "Prima?", answer: "Sì", status: "done" },
      { id: "err", question: "Rotta?", answer: "", status: "error", error: "x" },
    ]);
    setupMockStoreKeep();
    const { container } = render(<Composer sessionId="s1" />);
    const textarea = container.querySelector("textarea")!;
    fireEvent.change(textarea, { target: { value: "/btw che colore?" } });
    fireEvent.click(screen.getAllByTitle(/Send message|Add to what/)[0]);
    expect(mockAddSideQuestion).toHaveBeenCalledWith("s1", expect.any(String), "che colore?");
    expect(mockSendToSession).toHaveBeenCalledWith("s1", {
      type: "side_question",
      request_id: expect.any(String),
      question: "che colore?",
      history: [{ question: "Prima?", response: "Sì" }],
    });
    expect(mockAppendMessage).not.toHaveBeenCalled();
    expect(textarea.value).toBe("");
  });

  // The btw button opens the side question panel with its own field (it used
  // to only prefix the main field, mixing the two conversations); an empty
  // "/btw" in the main field opens it too.
  it("opens the side question panel from the btw button and asks from its field", () => {
    const { container } = render(<Composer sessionId="s1" />);
    const textarea = container.querySelector("textarea")!;
    fireEvent.change(textarea, { target: { value: "bozza principale" } });
    const btw = screen.getAllByRole("button", { name: "Side question" })[0];
    expect(btw.getAttribute("aria-pressed")).toBe("false");
    fireEvent.click(btw);
    expect(btw.getAttribute("aria-pressed")).toBe("true");
    const field = screen.getByLabelText("Side question", { selector: "input" });
    fireEvent.change(field, { target: { value: "quanto manca?" } });
    fireEvent.click(screen.getByRole("button", { name: "Ask" }));
    expect(mockSendToSession).toHaveBeenCalledWith("s1", { type: "side_question", request_id: expect.any(String), question: "quanto manca?" });
    // The main draft is untouched.
    expect(textarea.value).toBe("bozza principale");
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(screen.queryByLabelText("Side question", { selector: "input" })).toBeNull();
  });

  it("opens the panel on an empty /btw without sending anything", () => {
    const { container } = render(<Composer sessionId="s1" />);
    const textarea = container.querySelector("textarea")!;
    fireEvent.change(textarea, { target: { value: "/btw   " } });
    fireEvent.click(screen.getAllByTitle(/Send message|Add to what/)[0]);
    expect(mockSendToSession).not.toHaveBeenCalled();
    expect(screen.getByLabelText("Side question", { selector: "input" })).toBeTruthy();
    expect(textarea.value).toBe("");
  });

  // On a phone the + to attach sits in the action row with send (it used to
  // be pushed off a narrow screen by the toolbar).
  it("puts the mobile + in the action row, next to send", () => {
    render(<Composer sessionId="s1" />);
    const plus = screen.getAllByTitle("Attach files")[0];
    const send = screen.getAllByTitle(/Send message/)[0];
    expect(plus.parentElement).toBe(send.parentElement);
  });
});

/** The store mock keeps the side questions set on it before render. */
function setupMockStoreKeep() {
  const kept = mockStoreState.sideQuestions;
  setupMockStore();
  mockStoreState.sideQuestions = kept;
}

// ─── Send button disabled state ──────────────────────────────────────────────

describe("Composer send button state", () => {
  it("send button is disabled when text is empty", () => {
    render(<Composer sessionId="s1" />);
    const sendBtn = screen.getAllByTitle("Send message")[0];
    expect(sendBtn.hasAttribute("disabled")).toBe(true);
  });

  it("send button is disabled when CLI is not connected", () => {
    setupMockStore({ isConnected: false });
    render(<Composer sessionId="s1" />);
    const sendBtn = screen.getAllByTitle("Send message")[0];
    expect(sendBtn.hasAttribute("disabled")).toBe(true);
  });

  it("typing text enables the send button", async () => {
    const { container } = render(<Composer sessionId="s1" />);
    const textarea = container.querySelector("textarea")!;

    fireEvent.change(textarea, { target: { value: "Hello world" } });

    const sendBtn = screen.getAllByTitle("Send message")[0];
    expect(sendBtn.hasAttribute("disabled")).toBe(false);
  });
});

// ─── Sending messages ────────────────────────────────────────────────────────

describe("Composer sending messages", () => {
  it("pressing Enter sends the message via sendToSession", () => {
    const { container } = render(<Composer sessionId="s1" />);
    const textarea = container.querySelector("textarea")!;

    fireEvent.change(textarea, { target: { value: "test message" } });
    fireEvent.keyDown(textarea, { key: "Enter", shiftKey: false });

    expect(mockSendToSession).toHaveBeenCalledWith("s1", expect.objectContaining({
      type: "user_message",
      content: "test message",
      session_id: "s1",
    }));
  });

  it("pressing Shift+Enter does NOT send the message", () => {
    const { container } = render(<Composer sessionId="s1" />);
    const textarea = container.querySelector("textarea")!;

    fireEvent.change(textarea, { target: { value: "line 1" } });
    fireEvent.keyDown(textarea, { key: "Enter", shiftKey: true });

    expect(mockSendToSession).not.toHaveBeenCalled();
  });

  it("clicking the send button sends the message", () => {
    const { container } = render(<Composer sessionId="s1" />);
    const textarea = container.querySelector("textarea")!;

    fireEvent.change(textarea, { target: { value: "click send" } });
    fireEvent.click(screen.getAllByTitle("Send message")[0]);

    expect(mockSendToSession).toHaveBeenCalledWith("s1", expect.objectContaining({
      type: "user_message",
      content: "click send",
    }));
  });

  it("textarea is cleared after sending", () => {
    const { container } = render(<Composer sessionId="s1" />);
    const textarea = container.querySelector("textarea")! as HTMLTextAreaElement;

    fireEvent.change(textarea, { target: { value: "to be cleared" } });
    fireEvent.keyDown(textarea, { key: "Enter", shiftKey: false });

    expect(textarea.value).toBe("");
  });
});

describe("Composer prompt suggestion chips", () => {
  it("renders suggestion chips when prompt suggestions exist", () => {
    setupMockStore();
    (mockStoreState.promptSuggestions as Map<string, string[]>).set("s1", [
      "Explain this stack trace",
      "Draft a fix plan",
    ]);

    render(<Composer sessionId="s1" />);

    expect(screen.getByText("Explain this stack trace")).toBeTruthy();
    expect(screen.getByText("Draft a fix plan")).toBeTruthy();
  });

  it("clicking a suggestion sends it, appends an optimistic message, and clears suggestions", () => {
    setupMockStore();
    (mockStoreState.promptSuggestions as Map<string, string[]>).set("s1", [
      "Explain this stack trace",
    ]);

    render(<Composer sessionId="s1" />);
    fireEvent.click(screen.getByText("Explain this stack trace"));

    expect(mockSendToSession).toHaveBeenCalledWith("s1", {
      type: "user_message",
      content: "Explain this stack trace",
      session_id: "s1",
      client_msg_id: "test-client-msg-id",
    });
    expect(mockAppendMessage).toHaveBeenCalledWith(
      "s1",
      expect.objectContaining({
        id: "test-client-msg-id",
        role: "user",
        content: "Explain this stack trace",
      }),
    );
    expect(mockClearPromptSuggestions).toHaveBeenCalledWith("s1");
  });

  it("does not render suggestion chips when prompt suggestions are empty", () => {
    render(<Composer sessionId="s1" />);

    expect(screen.queryByText("Explain this stack trace")).toBeNull();
    expect(screen.queryByText("Draft a fix plan")).toBeNull();
  });

  it("does not send a suggestion when the composer is unavailable", () => {
    setupMockStore({ isConnected: false });
    (mockStoreState.promptSuggestions as Map<string, string[]>).set("s1", [
      "Explain this stack trace",
    ]);

    render(<Composer sessionId="s1" />);
    const chip = screen.getByText("Explain this stack trace") as HTMLButtonElement;

    expect(chip.disabled).toBe(true);
    fireEvent.click(chip);

    expect(mockSendToSession).not.toHaveBeenCalled();
    expect(mockAppendMessage).not.toHaveBeenCalled();
    expect(mockClearPromptSuggestions).not.toHaveBeenCalled();
  });
});

// ─── Plan mode toggle ────────────────────────────────────────────────────────

describe("Composer plan mode toggle", () => {
  it("pressing Shift+Tab toggles plan mode", () => {
    const { container } = render(<Composer sessionId="s1" />);
    const textarea = container.querySelector("textarea")!;

    fireEvent.keyDown(textarea, { key: "Tab", shiftKey: true });

    // Should call sendToSession to set plan mode
    expect(mockSendToSession).toHaveBeenCalledWith("s1", {
      type: "set_permission_mode",
      mode: "plan",
    });
  });
});

// ─── Interrupt button ────────────────────────────────────────────────────────

describe("Composer interrupt button", () => {
  it("keeps the send button next to stop while the session is running", () => {
    // On a phone Enter only inserts a newline, so a send button that vanished
    // behind stop left no way to steer mid-turn. Both must be there.
    setupMockStore({ sessionStatus: "running" });
    render(<Composer sessionId="s1" />);

    expect(screen.getAllByTitle("Stop generation")[0]).toBeTruthy();
    // Claude steers like Codex: the message joins the running turn.
    expect(screen.getAllByTitle("Add to what it's doing now")[0]).toBeTruthy();
  });

  it("sends a message while running, which is how mobile steers", () => {
    setupMockStore({ sessionStatus: "running" });
    render(<Composer sessionId="s1" />);

    const textarea = screen.getByLabelText("Message input");
    fireEvent.change(textarea, { target: { value: "also check the logs" } });
    fireEvent.click(screen.getAllByTitle("Add to what it's doing now")[0]);

    expect(mockSendToSession).toHaveBeenCalledWith(
      "s1",
      expect.objectContaining({ type: "user_message", content: "also check the logs" }),
    );
  });

  it("interrupt button sends interrupt message", () => {
    setupMockStore({ sessionStatus: "running" });
    render(<Composer sessionId="s1" />);

    fireEvent.click(screen.getAllByTitle("Stop generation")[0]);

    expect(mockSendToSession).toHaveBeenCalledWith("s1", { type: "interrupt" });
  });

  it("send button appears when session is idle", () => {
    setupMockStore({ sessionStatus: "idle" });
    render(<Composer sessionId="s1" />);

    expect(screen.getAllByTitle("Send message")[0]).toBeTruthy();
    expect(screen.queryAllByTitle("Stop generation")).toHaveLength(0);
  });
});

// ─── Slash menu ──────────────────────────────────────────────────────────────

describe("Composer slash menu", () => {
  it("slash menu opens when typing /", () => {
    setupMockStore({
      session: {
        slash_commands: ["help", "clear"],
        skills: ["commit"],
      },
    });
    const { container } = render(<Composer sessionId="s1" />);
    const textarea = container.querySelector("textarea")!;

    fireEvent.change(textarea, { target: { value: "/" } });

    // Commands should appear in the menu
    expect(screen.getByText("/help")).toBeTruthy();
    expect(screen.getByText("/clear")).toBeTruthy();
    expect(screen.getByText("/commit")).toBeTruthy();
  });

  it("slash commands are filtered as user types", () => {
    setupMockStore({
      session: {
        slash_commands: ["help", "clear"],
        skills: ["commit"],
      },
    });
    const { container } = render(<Composer sessionId="s1" />);
    const textarea = container.querySelector("textarea")!;

    fireEvent.change(textarea, { target: { value: "/cl" } });

    expect(screen.getByText("/clear")).toBeTruthy();
    expect(screen.queryByText("/help")).toBeNull();
    // "commit" does not match "cl" so it should not appear either
    expect(screen.queryByText("/commit")).toBeNull();
  });

  it("slash menu does not open when there are no commands", () => {
    setupMockStore({
      session: {
        slash_commands: [],
        skills: [],
      },
    });
    const { container } = render(<Composer sessionId="s1" />);
    const textarea = container.querySelector("textarea")!;

    fireEvent.change(textarea, { target: { value: "/" } });

    // No command items should appear
    expect(screen.queryByText("/help")).toBeNull();
  });

  // The CLI reports each skill in slash_commands AND in skills: the menu used
  // to list it twice. A skill must appear once, labelled as a skill.
  it("lists a skill reported in both slash_commands and skills only once", () => {
    setupMockStore({
      session: {
        slash_commands: ["help", "commit", "commit"],
        skills: ["commit"],
      },
    });
    const { container } = render(<Composer sessionId="s1" />);
    const textarea = container.querySelector("textarea")!;

    fireEvent.change(textarea, { target: { value: "/" } });

    expect(screen.getAllByText("/commit")).toHaveLength(1);
    expect(screen.getAllByText("skill")).toHaveLength(1);
    expect(screen.getAllByText("command")).toHaveLength(1);
  });

  it("slash menu shows command types", () => {
    setupMockStore({
      session: {
        slash_commands: ["help"],
        skills: ["commit"],
      },
    });
    const { container } = render(<Composer sessionId="s1" />);
    const textarea = container.querySelector("textarea")!;

    fireEvent.change(textarea, { target: { value: "/" } });

    // Each command should display its type
    expect(screen.getByText("command")).toBeTruthy();
    expect(screen.getByText("skill")).toBeTruthy();
  });
});

// ─── Disabled state ──────────────────────────────────────────────────────────

describe("Composer disabled state", () => {
  // Behaviour change (review finding on Task B #5): the textarea used to be
  // disabled while the CLI was disconnected, which made "Save as prompt"
  // unusable in a session opened disconnected. It now stays editable, and
  // what the old test protected (nothing reaches a disconnected CLI) is
  // asserted instead: Enter does not send and the text is kept.
  it("textarea stays editable when CLI is not connected, but Enter does not send", () => {
    setupMockStore({ isConnected: false });
    const { container } = render(<Composer sessionId="s1" />);
    const textarea = container.querySelector("textarea")! as HTMLTextAreaElement;

    expect(textarea.disabled).toBe(false);
    fireEvent.change(textarea, { target: { value: "draft" } });
    fireEvent.keyDown(textarea, { key: "Enter" });
    expect(mockSendToSession).not.toHaveBeenCalled();
    expect(textarea.value).toBe("draft");
  });

  it("textarea shows correct placeholder when connected", () => {
    setupMockStore({ isConnected: true });
    const { container } = render(<Composer sessionId="s1" />);
    const textarea = container.querySelector("textarea")! as HTMLTextAreaElement;

    expect(textarea.placeholder).toContain("Type a message");
  });

  it("textarea shows waiting placeholder when not connected", () => {
    setupMockStore({ isConnected: false });
    const { container } = render(<Composer sessionId="s1" />);
    const textarea = container.querySelector("textarea")! as HTMLTextAreaElement;

    expect(textarea.placeholder).toContain("Waiting for CLI connection");
  });
});

describe("Composer @ prompts menu", () => {
  it("opens @ menu and inserts selected prompt with Enter", async () => {
    // Validates keyboard insertion from @ suggestions without sending the message.
    // Enter picks a prompt only after an explicit choice, so the user arrows
    // onto the item first (a bare partial match + Enter now sends, see below).
    mockListPrompts.mockResolvedValue([
      {
        id: "p1",
        name: "review-pr",
        content: "Review this PR and list risks.",
        scope: "global",
        createdAt: Date.now(),
        updatedAt: Date.now(),
      },
    ]);
    const { container } = render(<Composer sessionId="s1" />);
    const textarea = container.querySelector("textarea")!;

    fireEvent.change(textarea, { target: { value: "@rev", selectionStart: 4 } });
    await screen.findByText("@review-pr");
    fireEvent.keyDown(textarea, { key: "ArrowDown" });
    fireEvent.keyDown(textarea, { key: "Enter", shiftKey: false });

    expect((textarea as HTMLTextAreaElement).value).toContain("Review this PR and list risks.");
    expect(mockSendToSession).not.toHaveBeenCalled();
  });

  it("filters prompts by typed query", async () => {
    // Validates fuzzy filtering by prompt name while typing after @.
    mockListPrompts.mockResolvedValue([
      {
        id: "p1",
        name: "review-pr",
        content: "Review this PR",
        scope: "global",
        createdAt: Date.now(),
        updatedAt: Date.now(),
      },
      {
        id: "p2",
        name: "write-tests",
        content: "Write tests",
        scope: "project",
        createdAt: Date.now(),
        updatedAt: Date.now(),
      },
    ]);
    const { container } = render(<Composer sessionId="s1" />);
    const textarea = container.querySelector("textarea")!;

    fireEvent.change(textarea, { target: { value: "@wri", selectionStart: 4 } });
    await screen.findByText("@write-tests");

    expect(screen.getByText("@write-tests")).toBeTruthy();
    expect(screen.queryByText("@review-pr")).toBeNull();
  });

  it("does not refetch prompts on each @ query keystroke", async () => {
    // Validates prompt fetch remains stable while filtering happens client-side.
    mockListPrompts.mockResolvedValue([
      {
        id: "p1",
        name: "review-pr",
        content: "Review this PR",
        scope: "global",
        createdAt: Date.now(),
        updatedAt: Date.now(),
      },
    ]);
    const { container } = render(<Composer sessionId="s1" />);
    const textarea = container.querySelector("textarea")!;

    await waitFor(() => {
      expect(mockListPrompts).toHaveBeenCalledTimes(1);
    });

    // Opening the menu refreshes the list once (see "refreshes prompts each
    // time the menu opens"); later keystrokes in the same token must not fetch.
    fireEvent.change(textarea, { target: { value: "@r", selectionStart: 2 } });
    await screen.findByText("@review-pr");
    await waitFor(() => expect(mockListPrompts).toHaveBeenCalledTimes(2));
    fireEvent.change(textarea, { target: { value: "@re", selectionStart: 3 } });
    await screen.findByText("@review-pr");
    fireEvent.change(textarea, { target: { value: "@rev", selectionStart: 4 } });
    await screen.findByText("@review-pr");

    expect(mockListPrompts).toHaveBeenCalledTimes(2);
  });

  const reviewPrompt = {
    id: "p1",
    name: "review-pr",
    content: "Review this PR and list risks.",
    scope: "global",
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };

  function lastSentContent(): unknown {
    const call = mockSendToSession.mock.calls.at(-1);
    return (call?.[1] as { content?: string } | undefined)?.content;
  }

  it("sends a message ending in a bare @ instead of inserting the first prompt", async () => {
    // Validates the explicit-pick rule: the menu is open and has items, but
    // the user never navigated and "@" names no prompt, so Enter sends.
    mockListPrompts.mockResolvedValue([reviewPrompt]);
    const { container } = render(<Composer sessionId="s1" />);
    const textarea = container.querySelector("textarea")!;

    fireEvent.change(textarea, { target: { value: "ping @", selectionStart: 6 } });
    await screen.findByText("@review-pr");
    fireEvent.keyDown(textarea, { key: "Enter" });

    expect(lastSentContent()).toBe("ping @");
  });

  it("sends on Enter when the @token only partially matches a prompt", async () => {
    // Validates that a prefix/substring match is a suggestion, not a choice.
    mockListPrompts.mockResolvedValue([reviewPrompt]);
    const { container } = render(<Composer sessionId="s1" />);
    const textarea = container.querySelector("textarea")!;

    fireEvent.change(textarea, { target: { value: "ask @rev", selectionStart: 8 } });
    await screen.findByText("@review-pr");
    fireEvent.keyDown(textarea, { key: "Enter" });

    expect(lastSentContent()).toBe("ask @rev");
  });

  it("sends on Enter when the @token matches no prompt", async () => {
    // Regression: a trailing @token with no match used to swallow Enter, so
    // the message silently never left the composer.
    mockListPrompts.mockResolvedValue([reviewPrompt]);
    const { container } = render(<Composer sessionId="s1" />);
    const textarea = container.querySelector("textarea")!;

    fireEvent.change(textarea, { target: { value: "look at @zzz", selectionStart: 12 } });
    await screen.findByText("No prompts found.");
    fireEvent.keyDown(textarea, { key: "Enter" });

    expect(lastSentContent()).toBe("look at @zzz");
  });

  it("does not open the prompt menu for @file paths and sends them on Enter", async () => {
    // Validates the Claude Code / Codex @file habit: "@src/foo.ts" is a file
    // reference, so no prompt menu appears and Enter sends the text as is.
    mockListPrompts.mockResolvedValue([reviewPrompt]);
    const { container } = render(<Composer sessionId="s1" />);
    const textarea = container.querySelector("textarea")!;
    await waitFor(() => expect(mockListPrompts).toHaveBeenCalled());

    fireEvent.change(textarea, { target: { value: "check @src/foo.ts", selectionStart: 17 } });
    expect(screen.queryByText("@review-pr")).toBeNull();
    expect(screen.queryByText("No prompts found.")).toBeNull();
    fireEvent.keyDown(textarea, { key: "Enter" });

    expect(lastSentContent()).toBe("check @src/foo.ts");
  });

  it("inserts the prompt on Enter when the token is its exact name", async () => {
    // Validates the second explicit-pick path: "@review-pr" names the prompt.
    mockListPrompts.mockResolvedValue([reviewPrompt]);
    const { container } = render(<Composer sessionId="s1" />);
    const textarea = container.querySelector("textarea")! as HTMLTextAreaElement;

    fireEvent.change(textarea, { target: { value: "@review-pr", selectionStart: 10 } });
    await screen.findByText("@review-pr");
    fireEvent.keyDown(textarea, { key: "Enter" });

    expect(textarea.value).toBe("Review this PR and list risks. ");
    expect(mockSendToSession).not.toHaveBeenCalled();
  });

  it("inserts the highlighted prompt with Tab even without navigating", async () => {
    // Validates Tab keeps its "accept the suggestion" meaning.
    mockListPrompts.mockResolvedValue([reviewPrompt]);
    const { container } = render(<Composer sessionId="s1" />);
    const textarea = container.querySelector("textarea")! as HTMLTextAreaElement;

    fireEvent.change(textarea, { target: { value: "@rev", selectionStart: 4 } });
    await screen.findByText("@review-pr");
    fireEvent.keyDown(textarea, { key: "Tab" });

    expect(textarea.value).toBe("Review this PR and list risks. ");
    expect(mockSendToSession).not.toHaveBeenCalled();
  });

  it("hovering an item makes Enter insert it", async () => {
    // Validates pointer navigation counts as an explicit choice.
    mockListPrompts.mockResolvedValue([reviewPrompt]);
    const { container } = render(<Composer sessionId="s1" />);
    const textarea = container.querySelector("textarea")! as HTMLTextAreaElement;

    fireEvent.change(textarea, { target: { value: "@rev", selectionStart: 4 } });
    fireEvent.mouseMove(await screen.findByText("@review-pr"));
    fireEvent.keyDown(textarea, { key: "Enter" });

    expect(textarea.value).toBe("Review this PR and list risks. ");
    expect(mockSendToSession).not.toHaveBeenCalled();
  });

  it("clicking an item inserts it", async () => {
    // Validates click selection still works alongside the new Enter rule.
    mockListPrompts.mockResolvedValue([reviewPrompt]);
    const { container } = render(<Composer sessionId="s1" />);
    const textarea = container.querySelector("textarea")! as HTMLTextAreaElement;

    fireEvent.change(textarea, { target: { value: "@", selectionStart: 1 } });
    fireEvent.click(await screen.findByText("@review-pr"));

    expect(textarea.value).toBe("Review this PR and list risks. ");
  });

  it("refreshes prompts each time the menu opens", async () => {
    // Validates prompts created elsewhere after mount show up: the list is
    // fetched again on every open, not only once per cwd.
    mockListPrompts.mockResolvedValueOnce([]);
    const { container } = render(<Composer sessionId="s1" />);
    const textarea = container.querySelector("textarea")!;
    await waitFor(() => expect(mockListPrompts).toHaveBeenCalledTimes(1));

    mockListPrompts.mockResolvedValue([reviewPrompt]);
    fireEvent.change(textarea, { target: { value: "@", selectionStart: 1 } });

    expect(await screen.findByText("@review-pr")).toBeTruthy();
    expect(mockListPrompts).toHaveBeenCalledTimes(2);
  });

  it("Escape closes the menu and keeps it closed for that token", async () => {
    // Validates Escape really dismisses the menu instead of it reopening on
    // the next render, even while the user keeps typing the same token.
    mockListPrompts.mockResolvedValue([reviewPrompt]);
    const { container } = render(<Composer sessionId="s1" />);
    const textarea = container.querySelector("textarea")!;

    fireEvent.change(textarea, { target: { value: "@rev", selectionStart: 4 } });
    await screen.findByText("@review-pr");
    fireEvent.keyDown(textarea, { key: "Escape" });
    await waitFor(() => expect(screen.queryByText("@review-pr")).toBeNull());

    fireEvent.change(textarea, { target: { value: "@revi", selectionStart: 5 } });
    expect(screen.queryByText("@review-pr")).toBeNull();
  });
});

// ─── Keyboard navigation ────────────────────────────────────────────────────

describe("Composer keyboard navigation", () => {
  it("Escape in the slash menu does not send a message", () => {
    // Verifies pressing Escape while the slash menu is open does not trigger
    // a message send — the key event should be consumed by the menu handler.
    setupMockStore({
      session: {
        slash_commands: ["help", "clear"],
        skills: [],
      },
    });
    const { container } = render(<Composer sessionId="s1" />);
    const textarea = container.querySelector("textarea")!;

    fireEvent.change(textarea, { target: { value: "/" } });
    expect(screen.getByText("/help")).toBeTruthy();

    fireEvent.keyDown(textarea, { key: "Escape" });

    // Escape should NOT send any message
    expect(mockSendToSession).not.toHaveBeenCalled();
    // The text should still be "/" (not cleared)
    expect((textarea as HTMLTextAreaElement).value).toBe("/");
  });

  it("ArrowDown/ArrowUp cycles through slash menu items", () => {
    // Verifies keyboard arrow navigation within the slash command menu.
    setupMockStore({
      session: {
        slash_commands: ["help", "clear"],
        skills: [],
      },
    });
    const { container } = render(<Composer sessionId="s1" />);
    const textarea = container.querySelector("textarea")!;

    fireEvent.change(textarea, { target: { value: "/" } });
    // First item should be highlighted by default (index 0)
    const items = screen.getAllByRole("button").filter(
      (btn) => btn.textContent?.startsWith("/"),
    );
    expect(items.length).toBeGreaterThanOrEqual(2);

    // Arrow down should move selection — pressing Enter selects the item
    fireEvent.keyDown(textarea, { key: "ArrowDown" });
    fireEvent.keyDown(textarea, { key: "Enter" });

    // The selected command should replace the textarea content
    expect((textarea as HTMLTextAreaElement).value).toContain("/clear");
  });

  it("Enter selects the highlighted slash command", () => {
    // Verifies that pressing Enter in the slash menu selects the command
    // without sending it as a message.
    setupMockStore({
      session: {
        slash_commands: ["help"],
        skills: [],
      },
    });
    const { container } = render(<Composer sessionId="s1" />);
    const textarea = container.querySelector("textarea")!;

    fireEvent.change(textarea, { target: { value: "/" } });
    expect(screen.getByText("/help")).toBeTruthy();

    fireEvent.keyDown(textarea, { key: "Enter" });
    // Should NOT send a WebSocket message — it should just fill the command
    expect(mockSendToSession).not.toHaveBeenCalled();
  });
});

// ─── Layout & overflow ──────────────────────────────────────────────────────

describe("Composer layout", () => {
  it("textarea has overflow-y-auto to handle long content", () => {
    // Verifies the textarea scrolls vertically rather than expanding infinitely.
    const { container } = render(<Composer sessionId="s1" />);
    const textarea = container.querySelector("textarea")!;
    expect(textarea.className).toContain("overflow-y-auto");
  });

  it("send button has consistent dimensions", () => {
    // Verifies the send button has explicit sizing classes for consistent layout.
    // Both mobile (w-10 h-10) and desktop (w-9 h-9) send buttons exist in JSDOM.
    render(<Composer sessionId="s1" />);
    const sendBtns = screen.getAllByTitle("Send message");
    expect(sendBtns.length).toBeGreaterThanOrEqual(1);
    // At least one button should have explicit width/height classes
    const hasSize = sendBtns.some((btn) => btn.className.includes("w-"));
    expect(hasSize).toBe(true);
  });

  it("textarea is full-width within its container", () => {
    // Verifies the textarea stretches to fill the input area.
    const { container } = render(<Composer sessionId="s1" />);
    const textarea = container.querySelector("textarea")!;
    expect(textarea.className).toContain("w-full");
  });
});

describe("Composer save prompt", () => {
  it("shows save error when create prompt fails", async () => {
    // Validates API failures are visible to the user instead of being silently ignored.
    mockCreatePrompt.mockRejectedValue(new Error("Could not save prompt right now"));
    const { container } = render(<Composer sessionId="s1" />);
    const textarea = container.querySelector("textarea")!;

    fireEvent.change(textarea, { target: { value: "Prompt body text" } });
    // Mobile + desktop layouts render separate buttons; click the first visible one.
    fireEvent.click(screen.getAllByTitle("Save as prompt")[0]);
    const titleInput = screen.getByPlaceholderText("Prompt title");
    fireEvent.change(titleInput, { target: { value: "My Prompt" } });
    fireEvent.click(screen.getByText("Save"));

    expect(await screen.findByText("Could not save prompt right now")).toBeTruthy();
  });

  it("renders scope buttons in save prompt modal", async () => {
    // Validates the Global / This project scope selector is visible in the save prompt modal.
    const { container } = render(<Composer sessionId="s1" />);
    const textarea = container.querySelector("textarea")!;
    fireEvent.change(textarea, { target: { value: "Some text" } });
    fireEvent.click(screen.getAllByTitle("Save as prompt")[0]);

    expect(screen.getByText("Global")).toBeTruthy();
    expect(screen.getByText("This project")).toBeTruthy();
  });

  it("saves project-scoped prompt with session cwd", async () => {
    // Validates that selecting "This project" sends projectPaths with the session cwd.
    mockCreatePrompt.mockResolvedValue({ id: "p1", name: "test", content: "body", scope: "project", projectPaths: ["/test"] });
    const { container } = render(<Composer sessionId="s1" />);
    const textarea = container.querySelector("textarea")!;
    fireEvent.change(textarea, { target: { value: "Prompt body" } });
    fireEvent.click(screen.getAllByTitle("Save as prompt")[0]);
    fireEvent.change(screen.getByPlaceholderText("Prompt title"), { target: { value: "My Prompt" } });

    // Switch to project scope
    fireEvent.click(screen.getByText("This project"));
    fireEvent.click(screen.getByText("Save"));

    await waitFor(() => {
      expect(mockCreatePrompt).toHaveBeenCalledWith({
        name: "My Prompt",
        content: "Prompt body",
        scope: "project",
        projectPaths: ["/test"],
      });
    });
  });

  it("shows error when saving project-scoped prompt without cwd", async () => {
    // Validates that an informative error is shown when cwd is not available.
    setupMockStore({ isConnected: true, session: { cwd: "" } });
    const { container } = render(<Composer sessionId="s1" />);
    const textarea = container.querySelector("textarea")!;
    fireEvent.change(textarea, { target: { value: "Prompt body" } });
    fireEvent.click(screen.getAllByTitle("Save as prompt")[0]);
    fireEvent.change(screen.getByPlaceholderText("Prompt title"), { target: { value: "My Prompt" } });

    fireEvent.click(screen.getByText("This project"));
    fireEvent.click(screen.getByText("Save"));

    expect(await screen.findByText("No project folder available for this session")).toBeTruthy();
    expect(mockCreatePrompt).not.toHaveBeenCalled();
  });

  it("shows cwd path when project scope selected", () => {
    // Validates the cwd is displayed below the scope selector in project mode.
    const { container } = render(<Composer sessionId="s1" />);
    const textarea = container.querySelector("textarea")!;
    fireEvent.change(textarea, { target: { value: "Prompt body" } });
    fireEvent.click(screen.getAllByTitle("Save as prompt")[0]);
    fireEvent.click(screen.getByText("This project"));

    expect(screen.getByText("/test")).toBeTruthy();
  });

  it("cancel button closes save prompt modal and resets scope", () => {
    // Validates the cancel button resets state.
    const { container } = render(<Composer sessionId="s1" />);
    const textarea = container.querySelector("textarea")!;
    fireEvent.change(textarea, { target: { value: "Prompt body" } });
    fireEvent.click(screen.getAllByTitle("Save as prompt")[0]);
    fireEvent.click(screen.getByText("This project"));
    fireEvent.click(screen.getByText("Cancel"));

    // Modal should be closed
    expect(screen.queryByText("Save prompt")).toBeFalsy();
  });

  it("clears error when typing in prompt title", () => {
    // Validates that typing in the title input clears a previous error.
    setupMockStore({ isConnected: true, session: { cwd: "" } });
    const { container } = render(<Composer sessionId="s1" />);
    const textarea = container.querySelector("textarea")!;
    fireEvent.change(textarea, { target: { value: "body" } });
    fireEvent.click(screen.getAllByTitle("Save as prompt")[0]);
    fireEvent.change(screen.getByPlaceholderText("Prompt title"), { target: { value: "title" } });
    fireEvent.click(screen.getByText("This project"));
    fireEvent.click(screen.getByText("Save"));

    // Error should appear
    expect(screen.getByText("No project folder available for this session")).toBeTruthy();

    // Typing should clear the error
    fireEvent.change(screen.getByPlaceholderText("Prompt title"), { target: { value: "title2" } });
    expect(screen.queryByText("No project folder available for this session")).toBeFalsy();
  });

  it("can toggle scope back to global after selecting project", () => {
    // Validates clicking Global button after selecting "This project" resets scope.
    const { container } = render(<Composer sessionId="s1" />);
    const textarea = container.querySelector("textarea")!;
    fireEvent.change(textarea, { target: { value: "body" } });
    fireEvent.click(screen.getAllByTitle("Save as prompt")[0]);

    // Select project, then switch back to global
    fireEvent.click(screen.getByText("This project"));
    expect(screen.getByText("/test")).toBeTruthy();
    fireEvent.click(screen.getByText("Global"));

    // cwd should no longer be shown
    expect(screen.queryByText("/test")).toBeFalsy();
  });

  it("Save as prompt stays usable when the CLI is disconnected", async () => {
    // Validates saving a prompt needs only text: a session whose CLI dropped
    // after the user typed can still turn that text into a saved prompt.
    const { container, rerender } = render(<Composer sessionId="s1" />);
    const textarea = container.querySelector("textarea")!;
    fireEvent.change(textarea, { target: { value: "Reusable body" } });

    setupMockStore({ isConnected: false });
    rerender(<Composer sessionId="s1" />);

    const saveButtons = screen.getAllByTitle("Save as prompt");
    expect(saveButtons.every((b) => !b.hasAttribute("disabled"))).toBe(true);
    fireEvent.click(saveButtons[0]);
    fireEvent.change(screen.getByPlaceholderText("Prompt title"), { target: { value: "Reusable" } });
    fireEvent.click(screen.getByText("Save"));

    await waitFor(() => {
      expect(mockCreatePrompt).toHaveBeenCalledWith({ name: "Reusable", content: "Reusable body", scope: "global" });
    });
  });

  // Review finding: the previous test typed while connected; a session opened
  // while its CLI is disconnected had a disabled textarea, so no text could
  // ever be entered and Save as prompt stayed disabled.
  it("Save as prompt works in a session that starts disconnected", async () => {
    setupMockStore({ isConnected: false });
    const { container } = render(<Composer sessionId="s1" />);
    fireEvent.change(container.querySelector("textarea")!, { target: { value: "Offline body" } });

    fireEvent.click(screen.getAllByTitle("Save as prompt")[0]);
    fireEvent.change(screen.getByPlaceholderText("Prompt title"), { target: { value: "Offline" } });
    fireEvent.click(screen.getByText("Save"));

    await waitFor(() => {
      expect(mockCreatePrompt).toHaveBeenCalledWith({ name: "Offline", content: "Offline body", scope: "global" });
    });
  });

  it("passes axe accessibility checks", async () => {
    const { axe } = await import("vitest-axe");
    setupMockStore({ isConnected: true });
    const { container } = render(<Composer sessionId="s1" />);
    const results = await axe(container);
    expect(results).toHaveNoViolations();
  });
});

// ─── Toolbar interactions ────────────────────────────────────────────────────

describe("Composer toolbar interactions", () => {
  it("mobile upload image button triggers file input", () => {
    // Validates the mobile upload image button opens the file picker via hidden input.
    const { container } = render(<Composer sessionId="s1" />);
    const fileInput = container.querySelector('input[type="file"]') as HTMLInputElement;
    const clickSpy = vi.spyOn(fileInput, "click");
    // Two attach buttons (mobile first, then desktop), both titled "Attach files" now that any file goes.
    const uploadBtn = screen.getAllByTitle("Attach files")[0];
    fireEvent.click(uploadBtn);
    expect(clickSpy).toHaveBeenCalled();
  });

  it("desktop attach image button triggers file input", () => {
    // Validates the desktop attach image button opens the file picker via hidden input.
    const { container } = render(<Composer sessionId="s1" />);
    const fileInput = container.querySelector('input[type="file"]') as HTMLInputElement;
    const clickSpy = vi.spyOn(fileInput, "click");
    const attachBtn = screen.getAllByTitle("Attach files")[1];
    fireEvent.click(attachBtn);
    expect(clickSpy).toHaveBeenCalled();
  });

  it("accepts PDFs (not just images) on a Claude session", () => {
    // The hidden file input must let PDFs through: it now has no type filter
    // at all, so PDFs and any other file can be attached from desktop too.
    const { container } = render(<Composer sessionId="s1" />);
    const fileInput = container.querySelector('input[type="file"]') as HTMLInputElement;
    expect(fileInput.hasAttribute("accept")).toBe(false);
  });

  it("waits for picked images to be prepared before sending", async () => {
    // Phone photos are scaled down before they are added: until then the
    // composer says so and the send button stays off, so a photo is never
    // sent half-ready or left out of the message.
    let release: () => void = () => {};
    attachmentGate.wait = new Promise<void>((r) => { release = r; });
    try {
      mockReadFileAsBase64.mockResolvedValue({ base64: "jpg64", mediaType: "image/jpeg" });
      const { container } = render(<Composer sessionId="s1" />);
      fireEvent.change(container.querySelector("textarea")!, { target: { value: "look" } });
      fireEvent.change(container.querySelector('input[type="file"]') as HTMLInputElement, {
        target: { files: [new File(["x"], "photo.jpg", { type: "image/jpeg" })] },
      });
      expect(await screen.findByText("Preparing images…")).toBeTruthy();
      for (const b of screen.getAllByTitle("Send message")) expect((b as HTMLButtonElement).disabled).toBe(true);
      release();
      await waitFor(() => expect(screen.queryByText("Preparing images…")).toBeNull());
      expect(screen.getByAltText("photo.jpg")).toBeTruthy();
      for (const b of screen.getAllByTitle("Send message")) expect((b as HTMLButtonElement).disabled).toBe(false);
    } finally {
      release();
      attachmentGate.wait = null;
    }
  });

  it("attaches any file as a chip, and says which ones were left out", async () => {
    // Desktop used to offer images and PDFs only: now any file is attached
    // (a chip with its name), and one over the limit is named in an alert.
    mockReadFileAsBase64.mockResolvedValue({ base64: "zip64", mediaType: "application/zip" });
    const { container } = render(<Composer sessionId="s1" />);
    const fileInput = container.querySelector('input[type="file"]') as HTMLInputElement;
    expect(fileInput.getAttribute("accept")).toBeNull();
    fireEvent.change(fileInput, { target: { files: [new File(["x"], "progetto.zip", { type: "application/zip" }), new File(["y"], "huge.mov", { type: "video/quicktime" })] } });
    expect(await screen.findByText("progetto.zip")).toBeTruthy();
    expect(screen.queryByAltText("progetto.zip")).toBeNull();
    expect(screen.getByRole("alert").textContent).toContain("Not attached: huge.mov (too large)");
  });

  it("attaching a PDF adds a file chip with the filename", async () => {
    // Selecting a PDF should add a non-image attachment rendered as a labelled chip.
    mockReadFileAsBase64.mockResolvedValue({ base64: "pdfb64", mediaType: "application/pdf" });
    const { container } = render(<Composer sessionId="s1" />);
    const fileInput = container.querySelector('input[type="file"]') as HTMLInputElement;
    const pdf = new File(["%PDF-1.7"], "report.pdf", { type: "application/pdf" });
    fireEvent.change(fileInput, { target: { files: [pdf] } });
    // The chip shows the filename (no <img> is rendered for a PDF).
    await waitFor(() => expect(screen.getByText("report.pdf")).toBeTruthy());
    expect(screen.queryByAltText("report.pdf")).toBeNull();
  });

  it("desktop save prompt button opens save modal with default name", () => {
    // Validates clicking the desktop bookmark icon opens save modal and pre-fills name.
    const { container } = render(<Composer sessionId="s1" />);
    const textarea = container.querySelector("textarea")!;
    fireEvent.change(textarea, { target: { value: "My prompt text" } });

    // The second "Save as prompt" button is the desktop one
    const saveButtons = screen.getAllByTitle("Save as prompt");
    fireEvent.click(saveButtons[saveButtons.length - 1]);

    expect(screen.getByText("Save prompt")).toBeTruthy();
    const titleInput = screen.getByPlaceholderText("Prompt title") as HTMLInputElement;
    expect(titleInput.value).toBe("My prompt text");
  });

  it("mode toggle button triggers plan mode on desktop", () => {
    // Validates clicking the mode toggle button on desktop activates plan mode.
    render(<Composer sessionId="s1" />);
    // Mode toggle buttons have title "Toggle mode (Shift+Tab)"
    const modeButtons = screen.getAllByTitle("Toggle mode (Shift+Tab)");
    // Click a mode button to enter plan mode
    fireEvent.click(modeButtons[0]);
    expect(mockSendToSession).toHaveBeenCalledWith("s1", { type: "set_permission_mode", mode: "plan" });
  });

  it("mode toggle restores previous mode when already in plan mode", () => {
    // Validates toggling off plan mode restores the previous permission mode.
    setupMockStore({ session: { permissionMode: "plan" } });
    render(<Composer sessionId="s1" />);
    const modeButtons = screen.getAllByTitle("Toggle mode (Shift+Tab)");
    fireEvent.click(modeButtons[0]);
    expect(mockSendToSession).toHaveBeenCalledWith("s1", { type: "set_permission_mode", mode: "acceptEdits" });
  });

  it("mobile send button dispatches message when text is entered", () => {
    // Validates the mobile send button (w-10 h-10) can send messages.
    const { container } = render(<Composer sessionId="s1" />);
    const textarea = container.querySelector("textarea")!;
    fireEvent.change(textarea, { target: { value: "Mobile message" } });

    // There are two send buttons; both should work. Click the first one (mobile).
    const sendBtns = screen.getAllByTitle("Send message");
    fireEvent.click(sendBtns[0]);
    expect(mockSendToSession).toHaveBeenCalledWith("s1", expect.objectContaining({
      type: "user_message",
      content: "Mobile message",
    }));
  });

  it("clicking a slash command item selects it", () => {
    // Validates clicking a command in the slash menu fills the textarea.
    setupMockStore({ session: { slash_commands: ["help", "clear"], skills: [] } });
    const { container } = render(<Composer sessionId="s1" />);
    const textarea = container.querySelector("textarea")!;

    fireEvent.change(textarea, { target: { value: "/" } });
    // Click the "/clear" button in the menu
    const clearBtn = screen.getByText("/clear").closest("button")!;
    fireEvent.click(clearBtn);
    expect((textarea as HTMLTextAreaElement).value).toContain("/clear");
  });

  it("slash menu closes when text no longer starts with /", () => {
    // Validates the slash menu auto-closes when text changes away from slash prefix.
    setupMockStore({ session: { slash_commands: ["help"], skills: [] } });
    const { container } = render(<Composer sessionId="s1" />);
    const textarea = container.querySelector("textarea")!;

    fireEvent.change(textarea, { target: { value: "/" } });
    expect(screen.getByText("/help")).toBeTruthy();

    // Change to non-slash text — menu should close
    fireEvent.change(textarea, { target: { value: "hello" } });
    expect(screen.queryByText("/help")).toBeFalsy();
  });
});

// ─── Image attachment ────────────────────────────────────────────────────────

describe("Composer image attachment", () => {
  it("file input adds image thumbnails and remove button works", async () => {
    // Validates the file select handler processes images and renders thumbnails.
    mockReadFileAsBase64.mockResolvedValue({ base64: "abc123", mediaType: "image/png" });
    const { container } = render(<Composer sessionId="s1" />);
    const fileInput = container.querySelector('input[type="file"]') as HTMLInputElement;

    // Simulate selecting an image file
    const file = new File(["img"], "test.png", { type: "image/png" });
    Object.defineProperty(fileInput, "files", { value: [file], writable: false });
    fireEvent.change(fileInput);

    // Wait for async readFileAsBase64 to complete
    await waitFor(() => {
      expect(screen.getByAltText("test.png")).toBeTruthy();
    });

    // Remove the image
    fireEvent.click(screen.getByLabelText("Remove attachment"));
    expect(screen.queryByAltText("test.png")).toBeFalsy();
  });
});

// Quotes picked in the chat (QuoteSelectionButton → store.quoteDrafts): the
// composer takes them into the draft as blockquotes after what is already
// there, clears the queue, colors the quoted lines (textarea text turns
// transparent over the colored copy) and sends them as Markdown, so the sent
// message shows them apart from the user's words.
describe("Composer quotes", () => {
  it("adds queued quotes to the draft, colors them and sends them", () => {
    setupMockStore();
    mockStoreState.quoteDrafts = new Map([["s1", ["Port 3456.", "Logs in\nthe log dir."]]]);
    const { container } = render(<Composer sessionId="s1" />);
    const textarea = container.querySelector("textarea")!;
    expect(textarea.value).toBe("> Port 3456.\n\n> Logs in\n> the log dir.\n\n");
    expect(mockClearQuotes).toHaveBeenCalledWith("s1");
    expect(screen.getByTestId("quote-highlight").querySelectorAll("[data-quote-line]")).toHaveLength(3);
    expect(textarea.className).toContain("text-transparent");

    fireEvent.change(textarea, { target: { value: `${textarea.value}why?` } });
    fireEvent.keyDown(textarea, { key: "Enter", shiftKey: false });
    expect(mockSendToSession).toHaveBeenCalledWith("s1", expect.objectContaining({
      content: "> Port 3456.\n\n> Logs in\n> the log dir.\n\nwhy?",
    }));
  });

  it("puts a new quote after the comment already typed", () => {
    setupMockStore();
    const { container, rerender } = render(<Composer sessionId="s1" />);
    const textarea = container.querySelector("textarea")!;
    fireEvent.change(textarea, { target: { value: "> one\n\nfirst comment" } });
    mockStoreState.quoteDrafts = new Map([["s1", ["two"]]]);
    rerender(<Composer sessionId="s1" />);
    expect(textarea.value).toBe("> one\n\nfirst comment\n\n> two\n\n");
  });

  it("keeps plain text without the colored copy", () => {
    setupMockStore();
    const { container } = render(<Composer sessionId="s1" />);
    const textarea = container.querySelector("textarea")!;
    fireEvent.change(textarea, { target: { value: "a > b" } });
    expect(screen.queryByTestId("quote-highlight")).toBeNull();
    expect(textarea.className).toContain("text-cc-fg");
  });

  it("starts the colored copy at the textarea's scroll when a quote is typed in a long draft", () => {
    setupMockStore();
    const { container } = render(<Composer sessionId="s1" />);
    const textarea = container.querySelector("textarea")!;
    // Block, so its wrapper (and the copy, inset-0) is exactly as tall as it.
    expect(textarea.className).toContain("block");
    fireEvent.change(textarea, { target: { value: "long draft\n".repeat(20) } });
    textarea.scrollTop = 120;
    fireEvent.change(textarea, { target: { value: `${"long draft\n".repeat(20)}> quoted` } });
    expect(screen.getByTestId("quote-highlight").scrollTop).toBe(120);
  });

  it("scrolls the colored copy with the textarea", () => {
    setupMockStore();
    mockStoreState.quoteDrafts = new Map([["s1", ["long"]]]);
    const { container } = render(<Composer sessionId="s1" />);
    const textarea = container.querySelector("textarea")!;
    textarea.scrollTop = 40;
    fireEvent.scroll(textarea);
    expect(screen.getByTestId("quote-highlight").scrollTop).toBe(40);
  });
});
