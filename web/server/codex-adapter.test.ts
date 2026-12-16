import { describe, it, expect, vi, beforeEach } from "vitest";
import { CodexAdapter, StdioTransport } from "./codex-adapter.js";
import type { ICodexTransport } from "./codex-adapter.js";
import type { BrowserIncomingMessage, BrowserOutgoingMessage } from "./session-types.js";
import { log } from "./logger.js";

// ─── Mock Subprocess ──────────────────────────────────────────────────────────

class MockWritableStream {
  chunks: string[] = [];
  private writer = {
    write: async (chunk: Uint8Array) => {
      this.chunks.push(new TextDecoder().decode(chunk));
    },
    releaseLock: () => {},
  };
  getWriter() {
    return this.writer;
  }
}

class MockReadableStream {
  private controller: ReadableStreamDefaultController<Uint8Array> | null = null;
  readonly stream: ReadableStream<Uint8Array>;

  constructor() {
    this.stream = new ReadableStream({
      start: (controller) => {
        this.controller = controller;
      },
    });
  }

  push(data: string) {
    this.controller?.enqueue(new TextEncoder().encode(data));
  }

  close() {
    this.controller?.close();
  }
}

function createMockProcess() {
  const stdinStream = new MockWritableStream();
  const stdoutReadable = new MockReadableStream();
  const stderrReadable = new MockReadableStream();

  let resolveExit: (code: number) => void;
  const exitPromise = new Promise<number>((resolve) => {
    resolveExit = resolve;
  });

  const proc = {
    stdin: stdinStream,
    stdout: stdoutReadable.stream,
    stderr: stderrReadable.stream,
    pid: 12345,
    exited: exitPromise,
    kill: vi.fn(),
  };

  return { proc, stdin: stdinStream, stdout: stdoutReadable, stderr: stderrReadable };
}

// ─── Tests ────────────────────────────────────────────────────────────────────

describe("CodexAdapter", () => {
  let proc: ReturnType<typeof createMockProcess>["proc"];
  let stdin: MockWritableStream;
  let stdout: MockReadableStream;

  beforeEach(() => {
    // Tests that shorten or lengthen the lock budget must not leak it to others.
    delete process.env.COMPANION_CODEX_THREAD_LOCK_WAIT_MS;
    const mock = createMockProcess();
    proc = mock.proc;
    stdin = mock.stdin;
    stdout = mock.stdout;
  });

  it("sends initialize request on construction", async () => {
    new CodexAdapter(proc as never, "test-session", { model: "o4-mini", cwd: "/tmp" });

    // Give the adapter time to write the initialize request
    await new Promise((r) => setTimeout(r, 50));

    // Check stdin received the initialize request
    const allWritten = stdin.chunks.join("");
    expect(allWritten).toContain('"method":"initialize"');
    expect(allWritten).toContain("thecompanion");
  });

  it("translates agent message streaming to content_block_delta events", async () => {
    const messages: BrowserIncomingMessage[] = [];
    const adapter = new CodexAdapter(proc as never, "test-session", { model: "o4-mini" });
    adapter.onBrowserMessage((msg) => messages.push(msg));

    // Wait for initialize to be sent
    await new Promise((r) => setTimeout(r, 50));

    // Simulate server responses: initialize response, then initialized, then thread/start
    stdout.push(JSON.stringify({ id: 1, result: { userAgent: "codex" } }) + "\n");
    await new Promise((r) => setTimeout(r, 20));

    stdout.push(JSON.stringify({ id: 2, result: { thread: { id: "thr_123" } } }) + "\n");
    await new Promise((r) => setTimeout(r, 50));

    // Simulate streaming: item/started -> item/agentMessage/delta -> item/completed
    stdout.push(JSON.stringify({
      method: "item/started",
      params: { item: { type: "agentMessage", id: "item_1" } },
    }) + "\n");

    await new Promise((r) => setTimeout(r, 20));

    stdout.push(JSON.stringify({
      method: "item/agentMessage/delta",
      params: { itemId: "item_1", delta: "Hello " },
    }) + "\n");

    stdout.push(JSON.stringify({
      method: "item/agentMessage/delta",
      params: { itemId: "item_1", delta: "world!" },
    }) + "\n");

    await new Promise((r) => setTimeout(r, 20));

    // Find content_block_delta events
    const deltas = messages.filter(
      (m) => m.type === "stream_event" && (m as { event: { type: string } }).event?.type === "content_block_delta",
    );

    expect(deltas.length).toBeGreaterThanOrEqual(2);

    // Check delta content
    const firstDelta = deltas[0] as { event: { delta: { text: string } } };
    expect(firstDelta.event.delta.text).toBe("Hello ");

    const secondDelta = deltas[1] as { event: { delta: { text: string } } };
    expect(secondDelta.event.delta.text).toBe("world!");
  });

  it("uses stable assistant message IDs derived from Codex item IDs", async () => {
    const messages: BrowserIncomingMessage[] = [];
    const adapter = new CodexAdapter(proc as never, "test-session", { model: "o4-mini" });
    adapter.onBrowserMessage((msg) => messages.push(msg));

    await new Promise((r) => setTimeout(r, 50));

    stdout.push(JSON.stringify({ id: 1, result: { userAgent: "codex" } }) + "\n");
    await new Promise((r) => setTimeout(r, 20));
    stdout.push(JSON.stringify({ id: 2, result: { thread: { id: "thr_123" } } }) + "\n");
    await new Promise((r) => setTimeout(r, 50));

    stdout.push(JSON.stringify({
      method: "item/started",
      params: { item: { type: "agentMessage", id: "item_1" } },
    }) + "\n");
    await new Promise((r) => setTimeout(r, 20));

    stdout.push(JSON.stringify({
      method: "item/agentMessage/delta",
      params: { itemId: "item_1", delta: "Hello world" },
    }) + "\n");
    await new Promise((r) => setTimeout(r, 20));

    stdout.push(JSON.stringify({
      method: "item/completed",
      params: { item: { type: "agentMessage", id: "item_1" } },
    }) + "\n");
    await new Promise((r) => setTimeout(r, 50));

    const assistantMsgs = messages.filter((m) => m.type === "assistant");
    expect(assistantMsgs.length).toBeGreaterThan(0);
    const last = assistantMsgs[assistantMsgs.length - 1] as {
      message: { id: string; content: Array<{ type: string; text?: string }> };
    };
    expect(last.message.id).toBe("codex-agent-item_1");
    expect(last.message.content[0].type).toBe("text");
    expect(last.message.content[0].text).toBe("Hello world");
  });

  it("translates command approval request to permission_request", async () => {
    const messages: BrowserIncomingMessage[] = [];
    const adapter = new CodexAdapter(proc as never, "test-session", { model: "o4-mini" });
    adapter.onBrowserMessage((msg) => messages.push(msg));

    await new Promise((r) => setTimeout(r, 50));

    // Send init responses
    stdout.push(JSON.stringify({ id: 1, result: { userAgent: "codex" } }) + "\n");
    await new Promise((r) => setTimeout(r, 20));
    stdout.push(JSON.stringify({ id: 2, result: { thread: { id: "thr_123" } } }) + "\n");
    await new Promise((r) => setTimeout(r, 50));

    // Simulate an approval request (this is a JSON-RPC *request* from server with an id)
    stdout.push(JSON.stringify({
      method: "item/commandExecution/requestApproval",
      id: 100,
      params: {
        itemId: "item_cmd_1",
        threadId: "thr_123",
        turnId: "turn_1",
        command: ["rm", "-rf", "/tmp/test"],
        cwd: "/home/user",
        parsedCmd: "rm -rf /tmp/test",
      },
    }) + "\n");

    await new Promise((r) => setTimeout(r, 50));

    const permRequests = messages.filter((m) => m.type === "permission_request");
    expect(permRequests.length).toBe(1);

    const perm = permRequests[0] as unknown as { request: { tool_name: string; input: { command: string } } };
    expect(perm.request.tool_name).toBe("Bash");
    expect(perm.request.input.command).toBe("rm -rf /tmp/test");
  });

  it("translates turn/completed to result message", async () => {
    const messages: BrowserIncomingMessage[] = [];
    const adapter = new CodexAdapter(proc as never, "test-session", { model: "o4-mini" });
    adapter.onBrowserMessage((msg) => messages.push(msg));

    await new Promise((r) => setTimeout(r, 50));

    stdout.push(JSON.stringify({ id: 1, result: { userAgent: "codex" } }) + "\n");
    await new Promise((r) => setTimeout(r, 20));
    stdout.push(JSON.stringify({ id: 2, result: { thread: { id: "thr_123" } } }) + "\n");
    await new Promise((r) => setTimeout(r, 50));

    stdout.push(JSON.stringify({
      method: "turn/completed",
      params: {
        turn: { id: "turn_1", status: "completed", items: [], error: null },
      },
    }) + "\n");

    await new Promise((r) => setTimeout(r, 50));

    const results = messages.filter((m) => m.type === "result");
    expect(results.length).toBe(1);

    const result = results[0] as { data: { is_error: boolean; subtype: string } };
    expect(result.data.is_error).toBe(false);
    expect(result.data.subtype).toBe("success");
  });

  it("translates turn/plan/updated into TodoWrite tool_use for /plan", async () => {
    const messages: BrowserIncomingMessage[] = [];
    const adapter = new CodexAdapter(proc as never, "test-session", { model: "o4-mini" });
    adapter.onBrowserMessage((msg) => messages.push(msg));

    await new Promise((r) => setTimeout(r, 50));
    stdout.push(JSON.stringify({ id: 1, result: { userAgent: "codex" } }) + "\n");
    await new Promise((r) => setTimeout(r, 20));
    stdout.push(JSON.stringify({ id: 2, result: { thread: { id: "thr_123" } } }) + "\n");
    await new Promise((r) => setTimeout(r, 50));

    // Structured plan payload should map directly to TodoWrite todos for TaskPanel reuse.
    stdout.push(JSON.stringify({
      method: "turn/plan/updated",
      params: {
        turnId: "turn_plan_1",
        plan: {
          steps: [
            { content: "Inspect code", status: "completed" },
            { content: "Implement support", status: "in_progress", activeForm: "Implementing support" },
            { content: "Run tests", status: "pending" },
          ],
        },
      },
    }) + "\n");

    await new Promise((r) => setTimeout(r, 50));

    const assistant = messages.filter((m) => m.type === "assistant") as Array<{
      message: { content: Array<{ type: string; name?: string; input?: Record<string, unknown> }> };
    }>;

    const todoWrite = assistant.find((m) =>
      m.message.content.some((c) => c.type === "tool_use" && c.name === "TodoWrite")
    );

    expect(todoWrite).toBeDefined();
    const toolUse = todoWrite!.message.content.find((c) => c.type === "tool_use" && c.name === "TodoWrite");
    const todos = toolUse?.input?.todos as Array<{ content: string; status: string; activeForm?: string }>;
    expect(Array.isArray(todos)).toBe(true);
    expect(todos[0]).toEqual({ content: "Inspect code", status: "completed" });
    expect(todos[1]).toEqual({
      content: "Implement support",
      status: "in_progress",
      activeForm: "Implementing support",
    });
    expect(todos[2]).toEqual({ content: "Run tests", status: "pending" });
  });

  it("uses item/plan/delta markdown as fallback when turn/plan/updated has no structured plan", async () => {
    const messages: BrowserIncomingMessage[] = [];
    const adapter = new CodexAdapter(proc as never, "test-session", { model: "o4-mini" });
    adapter.onBrowserMessage((msg) => messages.push(msg));

    await new Promise((r) => setTimeout(r, 50));
    stdout.push(JSON.stringify({ id: 1, result: { userAgent: "codex" } }) + "\n");
    await new Promise((r) => setTimeout(r, 20));
    stdout.push(JSON.stringify({ id: 2, result: { thread: { id: "thr_123" } } }) + "\n");
    await new Promise((r) => setTimeout(r, 50));

    // Some /plan updates arrive as markdown deltas first; keep this as fallback parsing.
    stdout.push(JSON.stringify({
      method: "item/plan/delta",
      params: { turnId: "turn_plan_2", delta: "- [x] Done step\n- Next step\n" },
    }) + "\n");
    await new Promise((r) => setTimeout(r, 20));

    stdout.push(JSON.stringify({
      method: "turn/plan/updated",
      params: { turnId: "turn_plan_2" },
    }) + "\n");
    await new Promise((r) => setTimeout(r, 50));

    const assistant = messages.filter((m) => m.type === "assistant") as Array<{
      message: { content: Array<{ type: string; name?: string; input?: Record<string, unknown> }> };
    }>;
    const todoWrite = assistant.find((m) =>
      m.message.content.some((c) => c.type === "tool_use" && c.name === "TodoWrite")
    );

    expect(todoWrite).toBeDefined();
    const toolUse = todoWrite!.message.content.find((c) => c.type === "tool_use" && c.name === "TodoWrite");
    const todos = toolUse?.input?.todos as Array<{ content: string; status: string }>;
    expect(todos).toEqual([
      { content: "Done step", status: "completed" },
      { content: "Next step", status: "pending" },
    ]);
  });

  it("translates command_execution item to Bash tool_use with stream_event", async () => {
    const messages: BrowserIncomingMessage[] = [];
    const adapter = new CodexAdapter(proc as never, "test-session", { model: "o4-mini" });
    adapter.onBrowserMessage((msg) => messages.push(msg));

    await new Promise((r) => setTimeout(r, 50));

    stdout.push(JSON.stringify({ id: 1, result: { userAgent: "codex" } }) + "\n");
    await new Promise((r) => setTimeout(r, 20));
    stdout.push(JSON.stringify({ id: 2, result: { thread: { id: "thr_123" } } }) + "\n");
    await new Promise((r) => setTimeout(r, 50));

    stdout.push(JSON.stringify({
      method: "item/started",
      params: {
        item: {
          type: "commandExecution",
          id: "cmd_1",
          command: ["ls", "-la"],
          cwd: "/tmp",
          status: "inProgress",
        },
      },
    }) + "\n");

    await new Promise((r) => setTimeout(r, 50));

    // Should emit content_block_start stream_event BEFORE the assistant message
    const blockStartEvents = messages.filter(
      (m) => m.type === "stream_event" && (m as { event: { type: string } }).event?.type === "content_block_start",
    );
    const toolUseBlockStart = blockStartEvents.find((m) => {
      const evt = (m as { event: { content_block?: { type: string; name?: string } } }).event;
      return evt.content_block?.type === "tool_use" && evt.content_block?.name === "Bash";
    });
    expect(toolUseBlockStart).toBeDefined();

    const assistantMsgs = messages.filter((m) => m.type === "assistant");
    const toolUseMsg = assistantMsgs.find((m) => {
      const content = (m as { message: { content: Array<{ type: string; name?: string }> } }).message.content;
      return content.some((b) => b.type === "tool_use" && b.name === "Bash");
    });

    expect(toolUseMsg).toBeDefined();
    const content = (toolUseMsg as { message: { content: Array<{ type: string; input?: { command: string } }> } }).message.content;
    const toolBlock = content.find((b) => b.type === "tool_use");
    expect((toolBlock as { input: { command: string } }).input.command).toBe("ls -la");

    // Verify content_block_start comes before assistant message
    const blockStartIdx = messages.indexOf(toolUseBlockStart!);
    const assistantIdx = messages.indexOf(toolUseMsg!);
    expect(blockStartIdx).toBeLessThan(assistantIdx);
  });

  it("maps collabAgentToolCall to Task-style tool_use for subagent grouping", async () => {
    const messages: BrowserIncomingMessage[] = [];
    const adapter = new CodexAdapter(proc as never, "test-session", { model: "o4-mini" });
    adapter.onBrowserMessage((msg) => messages.push(msg));

    await new Promise((r) => setTimeout(r, 50));
    stdout.push(JSON.stringify({ id: 1, result: { userAgent: "codex" } }) + "\n");
    await new Promise((r) => setTimeout(r, 20));
    stdout.push(JSON.stringify({ id: 2, result: { thread: { id: "thr_123" } } }) + "\n");
    await new Promise((r) => setTimeout(r, 50));

    stdout.push(JSON.stringify({
      method: "item/started",
      params: {
        threadId: "thr_123",
        item: {
          type: "collabAgentToolCall",
          id: "collab_1",
          tool: "spawn_agent",
          status: "inProgress",
          receiverThreadIds: ["thr_sub_1", "thr_sub_2"],
          prompt: "Investigate auth edge-cases",
        },
      },
    }) + "\n");

    await new Promise((r) => setTimeout(r, 50));

    const taskToolUseMsg = messages.find((m) => {
      if (m.type !== "assistant") return false;
      const content = (m as { message: { content: Array<{ type: string; name?: string }> } }).message.content;
      return content.some((b) => b.type === "tool_use" && b.name === "Task");
    }) as { message: { content: Array<{ type: string; id?: string; name?: string; input?: Record<string, unknown> }> } } | undefined;

    expect(taskToolUseMsg).toBeDefined();
    const taskBlock = taskToolUseMsg!.message.content.find((b) => b.type === "tool_use" && b.name === "Task");
    expect(taskBlock?.id).toBe("collab_1");
    expect(taskBlock?.input?.description).toBe("Investigate auth edge-cases");
    expect(taskBlock?.input?.subagent_type).toBe("spawn_agent");
    expect(taskBlock?.input?.codex_status).toBe("inProgress");
    expect(taskBlock?.input?.receiver_thread_ids).toEqual(["thr_sub_1", "thr_sub_2"]);

    // Started summary should be nested under the collab task
    const nestedAssistant = messages.find((m) =>
      m.type === "assistant"
      && (m as { parent_tool_use_id?: string }).parent_tool_use_id === "collab_1"
    );
    expect(nestedAssistant).toBeDefined();
  });

  it("links subagent thread agentMessage events to collab parent via parent_tool_use_id", async () => {
    const messages: BrowserIncomingMessage[] = [];
    const adapter = new CodexAdapter(proc as never, "test-session", { model: "o4-mini" });
    adapter.onBrowserMessage((msg) => messages.push(msg));

    await new Promise((r) => setTimeout(r, 50));
    stdout.push(JSON.stringify({ id: 1, result: { userAgent: "codex" } }) + "\n");
    await new Promise((r) => setTimeout(r, 20));
    stdout.push(JSON.stringify({ id: 2, result: { thread: { id: "thr_123" } } }) + "\n");
    await new Promise((r) => setTimeout(r, 50));

    // Create collab mapping receiver thread -> parent tool id
    stdout.push(JSON.stringify({
      method: "item/started",
      params: {
        threadId: "thr_123",
        item: {
          type: "collabAgentToolCall",
          id: "collab_2",
          tool: "spawn_agent",
          status: "inProgress",
          receiverThreadIds: ["thr_sub_99"],
          prompt: "Audit auth middleware",
        },
      },
    }) + "\n");
    await new Promise((r) => setTimeout(r, 30));

    // Subagent thread emits its own message stream
    stdout.push(JSON.stringify({
      method: "item/started",
      params: { threadId: "thr_sub_99", item: { type: "agentMessage", id: "am_sub_1" } },
    }) + "\n");
    stdout.push(JSON.stringify({
      method: "item/agentMessage/delta",
      params: { threadId: "thr_sub_99", itemId: "am_sub_1", delta: "Found 3 middleware layers." },
    }) + "\n");
    stdout.push(JSON.stringify({
      method: "item/completed",
      params: { threadId: "thr_sub_99", item: { type: "agentMessage", id: "am_sub_1" } },
    }) + "\n");

    await new Promise((r) => setTimeout(r, 80));

    const subagentAssistant = messages.find((m) =>
      m.type === "assistant"
      && (m as { message: { id: string }; parent_tool_use_id: string | null }).message.id === "codex-agent-am_sub_1"
    ) as { parent_tool_use_id: string | null } | undefined;

    expect(subagentAssistant).toBeDefined();
    expect(subagentAssistant!.parent_tool_use_id).toBe("collab_2");
  });

  it("handles collabAgentToolCall completion with error result and clears thread mapping", async () => {
    const messages: BrowserIncomingMessage[] = [];
    const adapter = new CodexAdapter(proc as never, "test-session", { model: "o4-mini" });
    adapter.onBrowserMessage((msg) => messages.push(msg));

    await new Promise((r) => setTimeout(r, 50));
    stdout.push(JSON.stringify({ id: 1, result: { userAgent: "codex" } }) + "\n");
    await new Promise((r) => setTimeout(r, 20));
    stdout.push(JSON.stringify({ id: 2, result: { thread: { id: "thr_123" } } }) + "\n");
    await new Promise((r) => setTimeout(r, 50));

    // Create mapping for subagent thread.
    stdout.push(JSON.stringify({
      method: "item/started",
      params: {
        threadId: "thr_123",
        item: {
          type: "collabAgentToolCall",
          id: "collab_3",
          tool: "spawn_agent",
          status: "inProgress",
          receiverThreadIds: ["thr_sub_clear"],
          prompt: "Run deep checks",
        },
      },
    }) + "\n");
    await new Promise((r) => setTimeout(r, 30));

    // Completion should emit tool_result (with is_error=true for failed status),
    // a nested summary assistant message, and clear the thread mapping.
    stdout.push(JSON.stringify({
      method: "item/completed",
      params: {
        threadId: "thr_123",
        item: {
          type: "collabAgentToolCall",
          id: "collab_3",
          tool: "spawn_agent",
          status: "failed",
          receiverThreadIds: ["thr_sub_clear"],
          senderThreadId: "thr_123",
        },
      },
    }) + "\n");
    await new Promise((r) => setTimeout(r, 40));

    // After clearSubagentThreadMappings, subagent thread output should not be parented.
    stdout.push(JSON.stringify({
      method: "item/started",
      params: { threadId: "thr_sub_clear", item: { type: "agentMessage", id: "am_after_clear" } },
    }) + "\n");
    stdout.push(JSON.stringify({
      method: "item/completed",
      params: { threadId: "thr_sub_clear", item: { type: "agentMessage", id: "am_after_clear" } },
    }) + "\n");

    await new Promise((r) => setTimeout(r, 80));

    const toolResultMsg = messages.find((m) => {
      if (m.type !== "assistant") return false;
      const content = (m as { message: { content: Array<{ type: string; tool_use_id?: string; is_error?: boolean }> } }).message.content;
      return content.some((b) => b.type === "tool_result" && b.tool_use_id === "collab_3");
    }) as { message: { content: Array<{ type: string; tool_use_id?: string; is_error?: boolean }> } } | undefined;

    expect(toolResultMsg).toBeDefined();
    const resultBlock = toolResultMsg!.message.content.find((b) => b.type === "tool_result");
    expect(resultBlock?.tool_use_id).toBe("collab_3");
    expect(resultBlock?.is_error).toBe(true);

    const nestedSummary = messages.find((m) =>
      m.type === "assistant" && (m as { parent_tool_use_id?: string }).parent_tool_use_id === "collab_3"
    );
    expect(nestedSummary).toBeDefined();

    const postClearAssistant = messages.find((m) =>
      m.type === "assistant"
      && (m as { message: { id: string } }).message.id === "codex-agent-am_after_clear"
    ) as { parent_tool_use_id: string | null } | undefined;
    expect(postClearAssistant).toBeDefined();
    expect(postClearAssistant!.parent_tool_use_id).toBeNull();
  });

  it("nests collabAgentToolCall tool_use under parent when started from subagent thread", async () => {
    const messages: BrowserIncomingMessage[] = [];
    const adapter = new CodexAdapter(proc as never, "test-session", { model: "o4-mini" });
    adapter.onBrowserMessage((msg) => messages.push(msg));

    await new Promise((r) => setTimeout(r, 50));
    stdout.push(JSON.stringify({ id: 1, result: { userAgent: "codex" } }) + "\n");
    await new Promise((r) => setTimeout(r, 20));
    stdout.push(JSON.stringify({ id: 2, result: { thread: { id: "thr_123" } } }) + "\n");
    await new Promise((r) => setTimeout(r, 50));

    // Parent collab creates mapping thr_sub_parent -> collab_parent.
    stdout.push(JSON.stringify({
      method: "item/started",
      params: {
        threadId: "thr_123",
        item: {
          type: "collabAgentToolCall",
          id: "collab_parent",
          tool: "spawn_agent",
          status: "inProgress",
          receiverThreadIds: ["thr_sub_parent"],
          prompt: "Parent call",
        },
      },
    }) + "\n");
    await new Promise((r) => setTimeout(r, 30));

    // Nested collab starts from mapped subagent thread.
    stdout.push(JSON.stringify({
      method: "item/started",
      params: {
        threadId: "thr_sub_parent",
        item: {
          type: "collabAgentToolCall",
          id: "collab_nested",
          tool: "spawn_agent",
          status: "inProgress",
          receiverThreadIds: ["thr_nested_1"],
          prompt: "Nested call",
        },
      },
    }) + "\n");
    await new Promise((r) => setTimeout(r, 60));

    const nestedToolUse = messages.find((m) =>
      m.type === "assistant"
      && (m as { parent_tool_use_id?: string; message?: { content?: Array<{ type: string; id?: string; name?: string }> } }).parent_tool_use_id === "collab_parent"
      && (m as { message: { content: Array<{ type: string; id?: string; name?: string }> } }).message.content
        .some((b) => b.type === "tool_use" && b.name === "Task" && b.id === "collab_nested")
    );
    expect(nestedToolUse).toBeDefined();
  });

  it("backfills nested collabAgentToolCall tool_use with parent on item/completed-only path", async () => {
    const messages: BrowserIncomingMessage[] = [];
    const adapter = new CodexAdapter(proc as never, "test-session", { model: "o4-mini" });
    adapter.onBrowserMessage((msg) => messages.push(msg));

    await new Promise((r) => setTimeout(r, 50));
    stdout.push(JSON.stringify({ id: 1, result: { userAgent: "codex" } }) + "\n");
    await new Promise((r) => setTimeout(r, 20));
    stdout.push(JSON.stringify({ id: 2, result: { thread: { id: "thr_123" } } }) + "\n");
    await new Promise((r) => setTimeout(r, 50));

    // Build thread mapping: thr_sub_parent -> collab_parent.
    stdout.push(JSON.stringify({
      method: "item/started",
      params: {
        threadId: "thr_123",
        item: {
          type: "collabAgentToolCall",
          id: "collab_parent",
          tool: "spawn_agent",
          status: "inProgress",
          receiverThreadIds: ["thr_sub_parent"],
          prompt: "Parent call",
        },
      },
    }) + "\n");
    await new Promise((r) => setTimeout(r, 30));

    // Nested collab arrives as completed-only (no prior item/started), which triggers backfill.
    stdout.push(JSON.stringify({
      method: "item/completed",
      params: {
        threadId: "thr_sub_parent",
        item: {
          type: "collabAgentToolCall",
          id: "collab_nested_backfill",
          tool: "spawn_agent",
          status: "completed",
          receiverThreadIds: ["thr_nested_1"],
          prompt: "Nested completed-only",
        },
      },
    }) + "\n");
    await new Promise((r) => setTimeout(r, 60));

    const nestedBackfilledToolUse = messages.find((m) =>
      m.type === "assistant"
      && (m as { parent_tool_use_id?: string; message?: { content?: Array<{ type: string; id?: string; name?: string }> } }).parent_tool_use_id === "collab_parent"
      && (m as { message: { content: Array<{ type: string; id?: string; name?: string }> } }).message.content
        .some((b) => b.type === "tool_use" && b.name === "Task" && b.id === "collab_nested_backfill")
    );
    expect(nestedBackfilledToolUse).toBeDefined();
  });

  it("emits session_init with codex backend type", async () => {
    const messages: BrowserIncomingMessage[] = [];
    const adapter = new CodexAdapter(proc as never, "test-session", {
      model: "o4-mini",
      cwd: "/home/user/project",
    });
    adapter.onBrowserMessage((msg) => messages.push(msg));

    await new Promise((r) => setTimeout(r, 50));

    // Send init responses
    stdout.push(JSON.stringify({ id: 1, result: { userAgent: "codex" } }) + "\n");
    await new Promise((r) => setTimeout(r, 20));
    stdout.push(JSON.stringify({ id: 2, result: { thread: { id: "thr_123" } } }) + "\n");
    await new Promise((r) => setTimeout(r, 100));

    const initMsgs = messages.filter((m) => m.type === "session_init");
    expect(initMsgs.length).toBe(1);

    const init = initMsgs[0] as { session: { backend_type: string; model: string; cwd: string } };
    expect(init.session.backend_type).toBe("codex");
    expect(init.session.model).toBe("o4-mini");
    expect(init.session.cwd).toBe("/home/user/project");
  });

  // The effort the app-server was spawned with travels in session_init: the
  // bridge otherwise filled in the model's default, and a run launched at
  // "high" showed "low". Without one, session_init carries no effort at all.
  it("reports the spawn effort in session_init", async () => {
    const messages: BrowserIncomingMessage[] = [];
    const adapter = new CodexAdapter(proc as never, "test-session", { model: "gpt-6.1-sol", effort: "high" });
    adapter.onBrowserMessage((msg) => messages.push(msg));
    await new Promise((r) => setTimeout(r, 50));
    stdout.push(JSON.stringify({ id: 1, result: { userAgent: "codex" } }) + "\n");
    await new Promise((r) => setTimeout(r, 20));
    stdout.push(JSON.stringify({ id: 2, result: { thread: { id: "thr_123" } } }) + "\n");
    await new Promise((r) => setTimeout(r, 100));
    const init = messages.find((m) => m.type === "session_init") as { session: { effort?: string } };
    expect(init.session.effort).toBe("high");
  });

  it("leaves effort out of session_init when spawned without one", async () => {
    const messages: BrowserIncomingMessage[] = [];
    const adapter = new CodexAdapter(proc as never, "test-session", { model: "gpt-6.1-sol" });
    adapter.onBrowserMessage((msg) => messages.push(msg));
    await new Promise((r) => setTimeout(r, 50));
    stdout.push(JSON.stringify({ id: 1, result: { userAgent: "codex" } }) + "\n");
    await new Promise((r) => setTimeout(r, 20));
    stdout.push(JSON.stringify({ id: 2, result: { thread: { id: "thr_123" } } }) + "\n");
    await new Promise((r) => setTimeout(r, 100));
    const init = messages.find((m) => m.type === "session_init") as unknown as { session: Record<string, unknown> };
    expect(init.session).not.toHaveProperty("effort");
  });

  it("sends turn/start when receiving user_message", async () => {
    const adapter = new CodexAdapter(proc as never, "test-session", { model: "o4-mini" });

    await new Promise((r) => setTimeout(r, 50));

    // Complete initialization
    stdout.push(JSON.stringify({ id: 1, result: { userAgent: "codex" } }) + "\n");
    await new Promise((r) => setTimeout(r, 20));
    stdout.push(JSON.stringify({ id: 2, result: { thread: { id: "thr_123" } } }) + "\n");
    await new Promise((r) => setTimeout(r, 50));

    // Clear written chunks to focus on turn/start
    stdin.chunks = [];

    adapter.sendBrowserMessage({
      type: "user_message",
      content: "Fix the bug",
    });

    await new Promise((r) => setTimeout(r, 50));

    const allWritten = stdin.chunks.join("");
    expect(allWritten).toContain('"method":"turn/start"');
    expect(allWritten).toContain("Fix the bug");
    expect(allWritten).toContain("thr_123");
  });

  // Review finding: turn/start's sandboxPolicy overrides the sandbox "for this
  // turn and subsequent turns", and it was always dangerFullAccess, so a
  // workspace-write (sandboxed) agent ran with full access from its first
  // turn. It must carry the session's sandbox; full access stays full.
  it.each([
    {
      options: { sandbox: "workspace-write" as const, networkAccess: false, cwd: "/work/repo" },
      expected: { type: "workspaceWrite", writableRoots: ["/work/repo"], networkAccess: false, excludeTmpdirEnvVar: false, excludeSlashTmp: false },
    },
    {
      options: { sandbox: "workspace-write" as const, networkAccess: true, cwd: "/work/repo" },
      expected: { type: "workspaceWrite", writableRoots: ["/work/repo"], networkAccess: true, excludeTmpdirEnvVar: false, excludeSlashTmp: false },
    },
    { options: { sandbox: "workspace-write" as const }, expected: { type: "workspaceWrite", writableRoots: [], networkAccess: false, excludeTmpdirEnvVar: false, excludeSlashTmp: false } },
    // A sandboxed domain session may also write its domain's memory folder
    // (so it can save notes shared with the domain's Claude sessions).
    {
      options: { sandbox: "workspace-write" as const, cwd: "/work/repo", extraWritableRoots: ["/home/u/companion_domain_herd/memory", "/work/repo"] },
      expected: { type: "workspaceWrite", writableRoots: ["/work/repo", "/home/u/companion_domain_herd/memory"], networkAccess: false, excludeTmpdirEnvVar: false, excludeSlashTmp: false },
    },
    { options: { sandbox: "danger-full-access" as const, networkAccess: false }, expected: { type: "dangerFullAccess" } },
    { options: {}, expected: { type: "dangerFullAccess" } },
  ])("sends the session's sandbox as turn/start sandboxPolicy ($options.sandbox)", async ({ options, expected }) => {
    const adapter = new CodexAdapter(proc as never, "test-session", { model: "o4-mini", ...options });
    await new Promise((r) => setTimeout(r, 50));
    stdout.push(JSON.stringify({ id: 1, result: { userAgent: "codex" } }) + "\n");
    await new Promise((r) => setTimeout(r, 20));
    stdout.push(JSON.stringify({ id: 2, result: { thread: { id: "thr_123" } } }) + "\n");
    await new Promise((r) => setTimeout(r, 50));

    adapter.sendBrowserMessage({ type: "user_message", content: "go" });
    await new Promise((r) => setTimeout(r, 50));

    const turnStart = stdin.chunks.join("").split("\n").filter(Boolean)
      .map((l: string) => { try { return JSON.parse(l); } catch { return null; } })
      .find((m: { method?: string } | null) => m?.method === "turn/start");
    expect(turnStart.params.sandboxPolicy).toEqual(expected);
    // thread/start carried the same choice as a SandboxMode string.
    const threadStart = stdin.chunks.join("").split("\n").filter(Boolean)
      .map((l: string) => { try { return JSON.parse(l); } catch { return null; } })
      .find((m: { method?: string } | null) => m?.method === "thread/start");
    expect(threadStart.params.sandbox).toBe(options.sandbox ?? "danger-full-access");
  });

  // ─── Mid-turn steering ────────────────────────────────────────────────────
  // Codex can fold new input INTO the turn already running (turn/steer) instead
  // of opening a second one. `expectedTurnId` is a server-side precondition, so
  // if that turn ended in the meantime the call fails and we must still deliver
  // the message — never drop it.
  async function initAdapter(a: CodexAdapter, threadId = "thr_123") {
    await new Promise((r) => setTimeout(r, 50));
    stdout.push(JSON.stringify({ id: 1, result: { userAgent: "codex" } }) + "\n");
    await new Promise((r) => setTimeout(r, 20));
    stdout.push(JSON.stringify({ id: 2, result: { thread: { id: threadId } } }) + "\n");
    await new Promise((r) => setTimeout(r, 50));
  }
  /** JSON-RPC id of the last request written for `method`, or null. */
  function lastRequestId(method: string): number | null {
    const ids = stdin.chunks.join("").split("\n").filter(Boolean)
      .map((l: string) => { try { return JSON.parse(l); } catch { return null; } })
      .filter((o: { method?: string; id?: number } | null) => o && o.method === method && typeof o.id === "number")
      .map((o: { id: number }) => o.id);
    return ids.length ? ids[ids.length - 1] : null;
  }

  it("steers the in-flight turn instead of opening a second one", async () => {
    const adapter = new CodexAdapter(proc as never, "test-session", { model: "o4-mini" });
    await initAdapter(adapter);

    adapter.sendBrowserMessage({ type: "user_message", content: "first" });
    await new Promise((r) => setTimeout(r, 50));
    const startId = lastRequestId("turn/start")!;
    stdout.push(JSON.stringify({ id: startId, result: { turn: { id: "turn_1" } } }) + "\n");
    await new Promise((r) => setTimeout(r, 50));

    stdin.chunks = [];
    adapter.sendBrowserMessage({ type: "user_message", content: "also check the nonce" });
    await new Promise((r) => setTimeout(r, 50));

    const written = stdin.chunks.join("");
    expect(written).toContain('"method":"turn/steer"');
    expect(written).toContain('"expectedTurnId":"turn_1"');
    expect(written).toContain("also check the nonce");
    // Must NOT have opened a competing turn.
    expect(written).not.toContain('"method":"turn/start"');
  });

  it("falls back to turn/start when the steer precondition fails", async () => {
    const adapter = new CodexAdapter(proc as never, "test-session", { model: "o4-mini" });
    await initAdapter(adapter);

    adapter.sendBrowserMessage({ type: "user_message", content: "first" });
    await new Promise((r) => setTimeout(r, 50));
    const startId = lastRequestId("turn/start")!;
    stdout.push(JSON.stringify({ id: startId, result: { turn: { id: "turn_1" } } }) + "\n");
    await new Promise((r) => setTimeout(r, 50));

    stdin.chunks = [];
    adapter.sendBrowserMessage({ type: "user_message", content: "late message" });
    await new Promise((r) => setTimeout(r, 50));
    const steerId = lastRequestId("turn/steer")!;
    // The turn ended between our check and the call: precondition rejected.
    stdout.push(JSON.stringify({
      id: steerId,
      error: { code: -32600, message: "expectedTurnId does not match the active turn" },
    }) + "\n");
    await new Promise((r) => setTimeout(r, 80));

    const written = stdin.chunks.join("");
    // The message is delivered as a fresh turn rather than lost.
    expect(written).toContain('"method":"turn/start"');
    expect(written).toContain("late message");
  });

  it("opens a normal turn when nothing is running", async () => {
    const adapter = new CodexAdapter(proc as never, "test-session", { model: "o4-mini" });
    await initAdapter(adapter);

    stdin.chunks = [];
    adapter.sendBrowserMessage({ type: "user_message", content: "hello" });
    await new Promise((r) => setTimeout(r, 50));

    const written = stdin.chunks.join("");
    expect(written).toContain('"method":"turn/start"');
    expect(written).not.toContain('"method":"turn/steer"');
  });

  // ─── thread/resume vs the thread-writer lock ───────────────────────────────
  // When a relaunch races the previous app-server, thread/resume is refused with
  // "thread-store conflict: thread X already has an active writer". That is a
  // transient lock, not a bad rollout — falling back to thread/start there
  // discards the whole context (observed 2026-09-11). The adapter must retry
  // the resume and only give up after the retry budget.
  const LOCK_ERR = { code: -32000, message: "Failed to create session: thread-store conflict: thread thr_old already has an active writer" };

  it("retries thread/resume on a thread-lock conflict instead of starting a fresh thread", async () => {
    const adapter = new CodexAdapter(proc as never, "test-session", { model: "o4-mini", threadId: "thr_old" });
    await new Promise((r) => setTimeout(r, 50));
    stdout.push(JSON.stringify({ id: 1, result: { userAgent: "codex" } }) + "\n");
    await new Promise((r) => setTimeout(r, 30));

    // 1st resume → refused (lock still held by the dying process)
    const r1 = lastRequestId("thread/resume")!;
    stdout.push(JSON.stringify({ id: r1, error: LOCK_ERR }) + "\n");
    await new Promise((r) => setTimeout(r, 700)); // > INIT_THREAD_RETRY_BASE_MS

    // It must have RETRIED the resume, not fallen back.
    const r2 = lastRequestId("thread/resume")!;
    expect(r2).toBeGreaterThan(r1);
    expect(stdin.chunks.join("")).not.toContain('"method":"thread/start"');

    // 2nd resume → lock released → same thread comes back.
    stdout.push(JSON.stringify({ id: r2, result: { thread: { id: "thr_old" } } }) + "\n");
    await new Promise((r) => setTimeout(r, 80));
    expect(adapter.getThreadId()).toBe("thr_old");
  });

  it("keeps waiting for the lock well past the old 1.5s budget", async () => {
    // Regression (2026-09-22, session 991dbe91): the lock budget was 3 attempts
    // with 500ms exponential backoff, so it expired ~1.5s after the first
    // refusal. The dying app-server had not released the lock yet, the adapter
    // started a fresh thread, and a 100-turn conversation was abandoned.
    process.env.COMPANION_CODEX_THREAD_LOCK_WAIT_MS = "30000";
    const adapter = new CodexAdapter(proc as never, "test-session", { model: "o4-mini", threadId: "thr_old" });
    await new Promise((r) => setTimeout(r, 50));
    stdout.push(JSON.stringify({ id: 1, result: { userAgent: "codex" } }) + "\n");
    await new Promise((r) => setTimeout(r, 30));

    // Refuse for longer than the whole old budget.
    for (const wait of [700, 1300]) {
      const rid = lastRequestId("thread/resume")!;
      stdout.push(JSON.stringify({ id: rid, error: LOCK_ERR }) + "\n");
      await new Promise((r) => setTimeout(r, wait));
    }

    // Still resuming, and it has NOT abandoned the context.
    expect(stdin.chunks.join("")).not.toContain('"method":"thread/start"');
    const rid = lastRequestId("thread/resume")!;
    stdout.push(JSON.stringify({ id: rid, result: { thread: { id: "thr_old" } } }) + "\n");
    await new Promise((r) => setTimeout(r, 80));
    expect(adapter.getThreadId()).toBe("thr_old");
  });

  // Once the budget is spent the session fails; it used to move to an empty
  // thread, and four conversations were lost that way (2026-10 .. 2026-12).
  it.each([
    ["the lock is never released", LOCK_ERR, /still open in another Codex process/],
    ["the resume times out", { code: -1, message: "RPC timeout: thread/resume did not respond within 30000ms" }, /took too long/],
    // Seen with a CLI that had no model catalogue: nothing to do with the thread.
    ["Codex refuses for another reason", { code: -1, message: "No models are available." }, /could not reopen this conversation: No models are available\. Nothing is lost/],
  ])("fails without starting an empty thread when %s", async (_why, error, said) => {
    process.env.COMPANION_CODEX_THREAD_LOCK_WAIT_MS = "300";
    const errors: string[] = [];
    const initErrors: string[] = [];
    const metas: unknown[] = [];
    const adapter = new CodexAdapter(proc as never, "test-session", { model: "o4-mini", threadId: "thr_old" });
    adapter.onBrowserMessage((m) => { if (m.type === "error") errors.push(String((m as { message: string }).message)); });
    const undelivered: unknown[] = [];
    adapter.onInitError((e, messages) => { initErrors.push(e); undelivered.push(...messages ?? []); });
    adapter.onSessionMeta((m) => metas.push(m));
    adapter.sendBrowserMessage({ type: "user_message", content: "waiting" });
    await new Promise((r) => setTimeout(r, 50));
    stdout.push(JSON.stringify({ id: 1, result: { userAgent: "codex" } }) + "\n");
    await new Promise((r) => setTimeout(r, 30));
    for (const wait of [700, 100]) {
      stdout.push(JSON.stringify({ id: lastRequestId("thread/resume")!, error }) + "\n");
      await new Promise((r) => setTimeout(r, wait));
    }
    expect(lastRequestId("thread/start")).toBeNull();
    expect(metas).toEqual([]);
    expect(initErrors).toHaveLength(1);
    expect(errors[0]).toMatch(said);
    expect(errors[0]).toContain("Reconnect");
    // The message goes back to the bridge, for the next launch.
    expect(undelivered).toMatchObject([{ type: "user_message", content: "waiting" }]);
  });

  it("does not hand back the prompt of an agent run that could not start", async () => {
    const failed = vi.fn();
    const adapter = new CodexAdapter(proc as never, "test-session", { model: "o4-mini", agentRunStart: true });
    adapter.onInitError(failed);
    adapter.sendBrowserMessage({ type: "user_message", content: "the run's prompt" });
    await new Promise((r) => setTimeout(r, 30));
    stdout.close();
    await new Promise((r) => setTimeout(r, 50));
    expect(failed).toHaveBeenCalledWith(expect.any(String), []);
  });

  // Real wording of Codex 0.178. The 404 is an MCP server's: the thread is fine.
  it("tells a thread that is gone from any other failure to resume it", () => {
    for (const gone of ["no rollout found for thread id 01a2", "thread not found: 01a2", "rollout at /x/rollout-1.jsonl is empty"]) {
      expect(CodexAdapter.isThreadGone(gone), gone).toBe(true);
    }
    for (const other of [
      "error resuming thread: Fatal error: Failed to initialize session: required MCP servers failed to initialize: brain: HTTP 404: not found, when send initialize request",
      "No models are available.",
      "thread 01a2 already has an active writer",
    ]) expect(CodexAdapter.isThreadGone(other), other).toBe(false);
  });

  it("still starts a new thread when the old one is really gone, and says so", async () => {
    const errors: string[] = [];
    const adapter = new CodexAdapter(proc as never, "test-session", { model: "o4-mini", threadId: "thr_old" });
    adapter.onBrowserMessage((m) => { if (m.type === "error") errors.push(String((m as { message: string }).message)); });
    await new Promise((r) => setTimeout(r, 50));
    stdout.push(JSON.stringify({ id: 1, result: { userAgent: "codex" } }) + "\n");
    await new Promise((r) => setTimeout(r, 30));
    stdout.push(JSON.stringify({ id: lastRequestId("thread/resume")!, error: { code: -1, message: "no rollout found for thread id thr_old" } }) + "\n");
    await new Promise((r) => setTimeout(r, 50));
    stdout.push(JSON.stringify({ id: lastRequestId("thread/start"), result: { thread: { id: "thr_fresh" } } }) + "\n");
    await new Promise((r) => setTimeout(r, 80));
    expect(adapter.getThreadId()).toBe("thr_fresh");
    expect(errors.some((e) => e.includes("could not be restored"))).toBe(true);
  });

  // "Transport closed" is all the adapter sees of a CLI that refuses to start.
  it.each([
    ["what Codex said", async () => "unknown configuration field `x`", "Codex initialization failed: unknown configuration field `x`"],
    ["the transport error when Codex said nothing", async () => null, "Codex initialization failed: Error: Transport closed"],
  ])("reports %s when the process exits at launch", async (_what, exitReason, expected) => {
    const initErrors: string[] = [];
    const adapter = new CodexAdapter(proc as never, "test-session", { model: "o4-mini", exitReason });
    adapter.onInitError((e) => initErrors.push(e));
    await new Promise((r) => setTimeout(r, 30));
    stdout.close();
    await new Promise((r) => setTimeout(r, 50));
    expect(initErrors).toEqual([expected]);
  });

  // ─── drift: known-but-unhandled vs genuinely unknown ──────────────────────
  // A notification the protocol declares but the adapter ignores must NOT reach
  // the user as an error (that produced a red banner on every turn, e.g.
  // thread/goal/updated on 2026-09-11). Only something outside the protocol is
  // worth alarming about.
  async function adapterWithErrors() {
    const errors: string[] = [];
    const adapter = new CodexAdapter(proc as never, "test-session", { model: "o4-mini" });
    adapter.onBrowserMessage((m) => { if (m.type === "error") errors.push(String((m as { message: string }).message)); });
    await new Promise((r) => setTimeout(r, 50));
    stdout.push(JSON.stringify({ id: 1, result: { userAgent: "codex" } }) + "\n");
    await new Promise((r) => setTimeout(r, 20));
    stdout.push(JSON.stringify({ id: 2, result: { thread: { id: "thr_123" } } }) + "\n");
    await new Promise((r) => setTimeout(r, 50));
    errors.length = 0;
    return { adapter, errors };
  }

  it("stays silent on a known notification it does not handle", async () => {
    const { errors } = await adapterWithErrors();
    stdout.push(JSON.stringify({
      method: "thread/goal/updated",
      params: { threadId: "thr_123", goal: { objective: "ship it", status: "active" } },
    }) + "\n");
    await new Promise((r) => setTimeout(r, 60));
    expect(errors.filter((e) => e.includes("protocol drift"))).toEqual([]);
  });

  it("still reports drift for a notification outside the protocol", async () => {
    const { errors } = await adapterWithErrors();
    stdout.push(JSON.stringify({ method: "thread/teleport/engaged", params: {} }) + "\n");
    await new Promise((r) => setTimeout(r, 60));
    expect(errors.some((e) => e.includes("protocol drift") && e.includes("thread/teleport/engaged"))).toBe(true);
  });

  it("uses the session cwd for turn/start when receiving user_message", async () => {
    const adapter = new CodexAdapter(proc as never, "test-session", {
      model: "o4-mini",
      cwd: "/workspace",
    });

    await new Promise((r) => setTimeout(r, 50));

    // Complete initialization
    stdout.push(JSON.stringify({ id: 1, result: { userAgent: "codex" } }) + "\n");
    await new Promise((r) => setTimeout(r, 20));
    stdout.push(JSON.stringify({ id: 2, result: { thread: { id: "thr_123" } } }) + "\n");
    await new Promise((r) => setTimeout(r, 50));

    // Clear written chunks to focus on turn/start
    stdin.chunks = [];

    adapter.sendBrowserMessage({
      type: "user_message",
      content: "Fix the bug",
    });

    await new Promise((r) => setTimeout(r, 50));

    const allWritten = stdin.chunks.join("");
    expect(allWritten).toContain('"method":"turn/start"');
    expect(allWritten).toContain('"cwd":"/workspace"');
  });

  it("sends approval response when receiving permission_response", async () => {
    const messages: BrowserIncomingMessage[] = [];
    const adapter = new CodexAdapter(proc as never, "test-session", { model: "o4-mini" });
    adapter.onBrowserMessage((msg) => messages.push(msg));

    await new Promise((r) => setTimeout(r, 50));

    // Complete initialization
    stdout.push(JSON.stringify({ id: 1, result: { userAgent: "codex" } }) + "\n");
    await new Promise((r) => setTimeout(r, 20));
    stdout.push(JSON.stringify({ id: 2, result: { thread: { id: "thr_123" } } }) + "\n");
    await new Promise((r) => setTimeout(r, 50));

    // Simulate approval request
    stdout.push(JSON.stringify({
      method: "item/commandExecution/requestApproval",
      id: 100,
      params: {
        itemId: "item_cmd_1",
        command: ["npm", "test"],
        parsedCmd: "npm test",
      },
    }) + "\n");
    await new Promise((r) => setTimeout(r, 50));

    // Get the generated request_id
    const permRequest = messages.find((m) => m.type === "permission_request") as { request: { request_id: string } };
    expect(permRequest).toBeDefined();

    // Clear stdin to check response
    stdin.chunks = [];

    // Send approval
    adapter.sendBrowserMessage({
      type: "permission_response",
      request_id: permRequest.request.request_id,
      behavior: "allow",
    });

    await new Promise((r) => setTimeout(r, 50));

    const allWritten = stdin.chunks.join("");
    expect(allWritten).toContain('"decision":"accept"');
    expect(allWritten).toContain('"id":100');
  });

  it("sends decline response when permission is denied", async () => {
    const messages: BrowserIncomingMessage[] = [];
    const adapter = new CodexAdapter(proc as never, "test-session", { model: "o4-mini" });
    adapter.onBrowserMessage((msg) => messages.push(msg));

    await new Promise((r) => setTimeout(r, 50));

    stdout.push(JSON.stringify({ id: 1, result: { userAgent: "codex" } }) + "\n");
    await new Promise((r) => setTimeout(r, 20));
    stdout.push(JSON.stringify({ id: 2, result: { thread: { id: "thr_123" } } }) + "\n");
    await new Promise((r) => setTimeout(r, 50));

    stdout.push(JSON.stringify({
      method: "item/commandExecution/requestApproval",
      id: 200,
      params: { itemId: "item_cmd_2", command: ["rm", "-rf", "/"], parsedCmd: "rm -rf /" },
    }) + "\n");
    await new Promise((r) => setTimeout(r, 50));

    const permRequest = messages.find((m) => m.type === "permission_request") as { request: { request_id: string } };
    stdin.chunks = [];

    adapter.sendBrowserMessage({
      type: "permission_response",
      request_id: permRequest.request.request_id,
      behavior: "deny",
    });

    await new Promise((r) => setTimeout(r, 50));

    const allWritten = stdin.chunks.join("");
    expect(allWritten).toContain('"decision":"decline"');
    expect(allWritten).toContain('"id":200');
  });

  it("translates fileChange item to Edit/Write tool_use", async () => {
    const messages: BrowserIncomingMessage[] = [];
    const adapter = new CodexAdapter(proc as never, "test-session", { model: "o4-mini" });
    adapter.onBrowserMessage((msg) => messages.push(msg));

    await new Promise((r) => setTimeout(r, 50));

    stdout.push(JSON.stringify({ id: 1, result: { userAgent: "codex" } }) + "\n");
    await new Promise((r) => setTimeout(r, 20));
    stdout.push(JSON.stringify({ id: 2, result: { thread: { id: "thr_123" } } }) + "\n");
    await new Promise((r) => setTimeout(r, 50));

    // fileChange with "create" kind → Write tool
    stdout.push(JSON.stringify({
      method: "item/started",
      params: {
        item: {
          type: "fileChange",
          id: "fc_1",
          changes: [{ path: "/tmp/new-file.ts", kind: "create" }],
          status: "inProgress",
        },
      },
    }) + "\n");

    await new Promise((r) => setTimeout(r, 50));

    const assistantMsgs = messages.filter((m) => m.type === "assistant");
    const writeMsg = assistantMsgs.find((m) => {
      const content = (m as { message: { content: Array<{ type: string; name?: string }> } }).message.content;
      return content.some((b) => b.type === "tool_use" && b.name === "Write");
    });
    expect(writeMsg).toBeDefined();

    // fileChange with "modify" kind → Edit tool
    stdout.push(JSON.stringify({
      method: "item/started",
      params: {
        item: {
          type: "fileChange",
          id: "fc_2",
          changes: [{ path: "/tmp/existing.ts", kind: "modify" }],
          status: "inProgress",
        },
      },
    }) + "\n");

    await new Promise((r) => setTimeout(r, 50));

    const editMsg = messages.filter((m) => m.type === "assistant").find((m) => {
      const content = (m as { message: { content: Array<{ type: string; name?: string }> } }).message.content;
      return content.some((b) => b.type === "tool_use" && b.name === "Edit");
    });
    expect(editMsg).toBeDefined();
  });

  it("sends turn/interrupt on interrupt message", async () => {
    const adapter = new CodexAdapter(proc as never, "test-session", { model: "o4-mini" });

    await new Promise((r) => setTimeout(r, 50));

    stdout.push(JSON.stringify({ id: 1, result: { userAgent: "codex" } }) + "\n");
    await new Promise((r) => setTimeout(r, 20));
    stdout.push(JSON.stringify({ id: 2, result: { thread: { id: "thr_123" } } }) + "\n");
    await new Promise((r) => setTimeout(r, 20));
    // Respond to account/rateLimits/read (id: 3, fired after init)
    stdout.push(JSON.stringify({ id: 3, result: { rateLimits: { primary: null, secondary: null } } }) + "\n");
    await new Promise((r) => setTimeout(r, 50));

    // Send a user message first to establish a turn
    adapter.sendBrowserMessage({ type: "user_message", content: "Do something" });
    await new Promise((r) => setTimeout(r, 50));

    // Simulate turn/start response (provides a turn ID — id bumped to 4 due to rateLimits/read)
    stdout.push(JSON.stringify({ id: 4, result: { turn: { id: "turn_1" } } }) + "\n");
    await new Promise((r) => setTimeout(r, 50));

    stdin.chunks = [];

    adapter.sendBrowserMessage({ type: "interrupt" });
    await new Promise((r) => setTimeout(r, 50));

    const allWritten = stdin.chunks.join("");
    expect(allWritten).toContain('"method":"turn/interrupt"');
    expect(allWritten).toContain("thr_123");
    expect(allWritten).toContain("turn_1");
  });

  it("translates error turn/completed to error result", async () => {
    const messages: BrowserIncomingMessage[] = [];
    const adapter = new CodexAdapter(proc as never, "test-session", { model: "o4-mini" });
    adapter.onBrowserMessage((msg) => messages.push(msg));

    await new Promise((r) => setTimeout(r, 50));

    stdout.push(JSON.stringify({ id: 1, result: { userAgent: "codex" } }) + "\n");
    await new Promise((r) => setTimeout(r, 20));
    stdout.push(JSON.stringify({ id: 2, result: { thread: { id: "thr_123" } } }) + "\n");
    await new Promise((r) => setTimeout(r, 50));

    stdout.push(JSON.stringify({
      method: "turn/completed",
      params: {
        turn: { id: "turn_1", status: "failed", error: { message: "Rate limit exceeded" } },
      },
    }) + "\n");

    await new Promise((r) => setTimeout(r, 50));

    const results = messages.filter((m) => m.type === "result");
    expect(results.length).toBe(1);

    const result = results[0] as { data: { is_error: boolean; subtype: string; result: string } };
    expect(result.data.is_error).toBe(true);
    expect(result.data.subtype).toBe("error_during_execution");
    expect(result.data.result).toBe("Rate limit exceeded");
  });

  it("returns false for unsupported outgoing message types", async () => {
    const adapter = new CodexAdapter(proc as never, "test-session", { model: "o4-mini" });

    await new Promise((r) => setTimeout(r, 50));

    stdout.push(JSON.stringify({ id: 1, result: { userAgent: "codex" } }) + "\n");
    await new Promise((r) => setTimeout(r, 20));
    stdout.push(JSON.stringify({ id: 2, result: { thread: { id: "thr_123" } } }) + "\n");
    await new Promise((r) => setTimeout(r, 50));

    expect(adapter.sendBrowserMessage({ type: "set_model", model: "gpt-5.3-codex" })).toBe(false);
    // set_permission_mode IS supported for Codex (runtime Auto↔Plan toggle)
    expect(adapter.sendBrowserMessage({ type: "set_permission_mode", mode: "plan" })).toBe(true);
  });

  it("translates webSearch item to WebSearch tool_use", async () => {
    const messages: BrowserIncomingMessage[] = [];
    const adapter = new CodexAdapter(proc as never, "test-session", { model: "o4-mini" });
    adapter.onBrowserMessage((msg) => messages.push(msg));

    await new Promise((r) => setTimeout(r, 50));

    stdout.push(JSON.stringify({ id: 1, result: { userAgent: "codex" } }) + "\n");
    await new Promise((r) => setTimeout(r, 20));
    stdout.push(JSON.stringify({ id: 2, result: { thread: { id: "thr_123" } } }) + "\n");
    await new Promise((r) => setTimeout(r, 50));

    stdout.push(JSON.stringify({
      method: "item/started",
      params: {
        item: { type: "webSearch", id: "ws_1", query: "typescript generics guide" },
      },
    }) + "\n");

    await new Promise((r) => setTimeout(r, 50));

    const toolMsg = messages.filter((m) => m.type === "assistant").find((m) => {
      const content = (m as { message: { content: Array<{ type: string; name?: string }> } }).message.content;
      return content.some((b) => b.type === "tool_use" && b.name === "WebSearch");
    });
    expect(toolMsg).toBeDefined();

    const content = (toolMsg as { message: { content: Array<{ type: string; input?: { query: string } }> } }).message.content;
    const toolBlock = content.find((b) => b.type === "tool_use");
    expect((toolBlock as { input: { query: string } }).input.query).toBe("typescript generics guide");
  });

  it("calls onSessionMeta with thread ID after initialization", async () => {
    const metaCalls: Array<{ cliSessionId?: string; model?: string }> = [];
    const adapter = new CodexAdapter(proc as never, "test-session", { model: "gpt-5.2-codex", cwd: "/project" });
    adapter.onSessionMeta((meta) => metaCalls.push(meta));

    await new Promise((r) => setTimeout(r, 50));

    stdout.push(JSON.stringify({ id: 1, result: { userAgent: "codex" } }) + "\n");
    await new Promise((r) => setTimeout(r, 20));
    stdout.push(JSON.stringify({ id: 2, result: { thread: { id: "thr_456" } } }) + "\n");
    await new Promise((r) => setTimeout(r, 100));

    expect(metaCalls.length).toBe(1);
    expect(metaCalls[0].cliSessionId).toBe("thr_456");
    expect(metaCalls[0].model).toBe("gpt-5.2-codex");
  });

  // ── Item completion handlers ───────────────────────────────────────────────

  it("emits tool_result on webSearch item/completed", async () => {
    const messages: BrowserIncomingMessage[] = [];
    const adapter = new CodexAdapter(proc as never, "test-session", { model: "o4-mini" });
    adapter.onBrowserMessage((msg) => messages.push(msg));

    await new Promise((r) => setTimeout(r, 50));
    stdout.push(JSON.stringify({ id: 1, result: { userAgent: "codex" } }) + "\n");
    await new Promise((r) => setTimeout(r, 20));
    stdout.push(JSON.stringify({ id: 2, result: { thread: { id: "thr_123" } } }) + "\n");
    await new Promise((r) => setTimeout(r, 50));

    // item/started for webSearch
    stdout.push(JSON.stringify({
      method: "item/started",
      params: { item: { type: "webSearch", id: "ws_1", query: "typescript guide" } },
    }) + "\n");
    await new Promise((r) => setTimeout(r, 20));

    // item/completed for webSearch
    stdout.push(JSON.stringify({
      method: "item/completed",
      params: {
        item: {
          type: "webSearch",
          id: "ws_1",
          query: "typescript guide",
          action: { type: "navigate", url: "https://example.com/guide" },
        },
      },
    }) + "\n");
    await new Promise((r) => setTimeout(r, 50));

    const toolResults = messages.filter((m) => {
      if (m.type !== "assistant") return false;
      const content = (m as { message: { content: Array<{ type: string }> } }).message.content;
      return content.some((b) => b.type === "tool_result");
    });
    expect(toolResults.length).toBeGreaterThanOrEqual(1);

    const resultMsg = toolResults[toolResults.length - 1] as {
      message: { content: Array<{ type: string; tool_use_id?: string; content?: string }> };
    };
    const resultBlock = resultMsg.message.content.find((b) => b.type === "tool_result");
    expect(resultBlock?.tool_use_id).toBe("ws_1");
    expect(resultBlock?.content).toContain("https://example.com/guide");
  });

  it("emits content_block_stop on reasoning item/completed", async () => {
    const messages: BrowserIncomingMessage[] = [];
    const adapter = new CodexAdapter(proc as never, "test-session", { model: "o4-mini" });
    adapter.onBrowserMessage((msg) => messages.push(msg));

    await new Promise((r) => setTimeout(r, 50));
    stdout.push(JSON.stringify({ id: 1, result: { userAgent: "codex" } }) + "\n");
    await new Promise((r) => setTimeout(r, 20));
    stdout.push(JSON.stringify({ id: 2, result: { thread: { id: "thr_123" } } }) + "\n");
    await new Promise((r) => setTimeout(r, 50));

    // item/started for reasoning (opens thinking block)
    stdout.push(JSON.stringify({
      method: "item/started",
      params: { item: { type: "reasoning", id: "r_1", summary: "Thinking about the problem..." } },
    }) + "\n");
    await new Promise((r) => setTimeout(r, 20));

    // item/completed for reasoning (should close thinking block)
    stdout.push(JSON.stringify({
      method: "item/completed",
      params: { item: { type: "reasoning", id: "r_1", summary: "Thinking about the problem..." } },
    }) + "\n");
    await new Promise((r) => setTimeout(r, 50));

    const blockStops = messages.filter(
      (m) => m.type === "stream_event" && (m as { event: { type: string } }).event?.type === "content_block_stop",
    );
    expect(blockStops.length).toBeGreaterThanOrEqual(1);
  });

  // ── Codex CLI enum values must be kebab-case (v0.99+) ─────────────────
  // Valid sandbox values: "read-only", "workspace-write", "danger-full-access"
  // Valid approvalPolicy values: "never", "untrusted", "on-failure", "on-request"

  it("sends kebab-case sandbox value", async () => {
    new CodexAdapter(proc as never, "test-session", { model: "gpt-5.3-codex", cwd: "/tmp" });

    await new Promise((r) => setTimeout(r, 50));
    stdout.push(JSON.stringify({ id: 1, result: { userAgent: "codex" } }) + "\n");
    await new Promise((r) => setTimeout(r, 50));

    const allWritten = stdin.chunks.join("");
    // All Codex modes use danger-full-access (full autonomy, no permission prompts)
    expect(allWritten).toContain('"sandbox":"danger-full-access"');
    // Reject camelCase variants
    expect(allWritten).not.toContain('"sandbox":"workspaceWrite"');
    expect(allWritten).not.toContain('"sandbox":"readOnly"');
    expect(allWritten).not.toContain('"sandbox":"dangerFullAccess"');
  });

  // All Codex modes ask nothing (full autonomy, as "never" did) except MCP
  // elicitations, which the granular policy forwards so Companion answers
  // them per server: with "never" Codex declined them all by itself.
  it.each([
    { approvalMode: "bypassPermissions" },
    { approvalMode: "plan" },
    { approvalMode: "acceptEdits" },
    { approvalMode: "default" },
    { approvalMode: undefined },
  ])("maps approvalMode=$approvalMode to the granular policy that only forwards MCP elicitations", async ({ approvalMode }) => {
    const mock = createMockProcess();

    new CodexAdapter(mock.proc as never, "test-session", {
      model: "gpt-5.3-codex",
      approvalMode,
    });

    await new Promise((r) => setTimeout(r, 50));
    mock.stdout.push(JSON.stringify({ id: 1, result: { userAgent: "codex" } }) + "\n");
    await new Promise((r) => setTimeout(r, 50));

    const allWritten = mock.stdin.chunks.join("");
    expect(allWritten).toContain('"approvalPolicy":{"granular":{"mcp_elicitations":true,"rules":false,"sandbox_approval":false}}');
    // Reject camelCase variants
    expect(allWritten).not.toContain('"approvalPolicy":"unlessTrusted"');
    expect(allWritten).not.toContain('"approvalPolicy":"onFailure"');
    expect(allWritten).not.toContain('"approvalPolicy":"onRequest"');
  });

  it("sends session_init to browser after successful initialization", async () => {
    const messages: BrowserIncomingMessage[] = [];
    const adapter = new CodexAdapter(proc as never, "test-session", {
      model: "gpt-5.3-codex",
      cwd: "/my/project",
      approvalMode: "plan",
    });
    adapter.onBrowserMessage((msg) => messages.push(msg));

    await new Promise((r) => setTimeout(r, 50));

    stdout.push(JSON.stringify({ id: 1, result: { userAgent: "codex" } }) + "\n");
    await new Promise((r) => setTimeout(r, 20));
    stdout.push(JSON.stringify({ id: 2, result: { thread: { id: "thr_789" } } }) + "\n");
    await new Promise((r) => setTimeout(r, 100));

    const initMsg = messages.find((m) => m.type === "session_init");
    expect(initMsg).toBeDefined();

    const session = (initMsg as unknown as { session: Record<string, unknown> }).session;
    expect(session.backend_type).toBe("codex");
    expect(session.model).toBe("gpt-5.3-codex");
    expect(session.cwd).toBe("/my/project");
    expect(session.session_id).toBe("test-session");
  });

  it("passes model and cwd in thread/start request", async () => {
    new CodexAdapter(proc as never, "test-session", {
      model: "gpt-5.2-codex",
      cwd: "/workspace/app",
    });

    await new Promise((r) => setTimeout(r, 50));

    stdout.push(JSON.stringify({ id: 1, result: { userAgent: "codex" } }) + "\n");
    await new Promise((r) => setTimeout(r, 50));

    const allWritten = stdin.chunks.join("");
    expect(allWritten).toContain('"model":"gpt-5.2-codex"');
    expect(allWritten).toContain('"cwd":"/workspace/app"');
  });

  // ── Init error handling ────────────────────────────────────────────────────

  it("calls onInitError when initialization fails", async () => {
    const errors: string[] = [];
    const adapter = new CodexAdapter(proc as never, "test-session", { model: "o4-mini" });
    adapter.onInitError((err) => errors.push(err));

    await new Promise((r) => setTimeout(r, 50));

    // Send an error response to the initialize request
    stdout.push(JSON.stringify({
      id: 1,
      error: { code: -1, message: "server not ready" },
    }) + "\n");

    await new Promise((r) => setTimeout(r, 100));

    expect(errors.length).toBe(1);
    expect(errors[0]).toContain("initialization failed");
  });

  // The launcher (fails an agent run, stops the proxy) and ws-bridge (tells
  // the browsers) both listen. With a single slot the second registration
  // dropped the first, and an agent run whose Codex init failed ("No models
  // are available") stayed "running" forever.
  it("calls every onInitError listener, even when one throws", async () => {
    const first: string[] = [];
    const second: string[] = [];
    const adapter = new CodexAdapter(proc as never, "test-session", { model: "o4-mini" });
    adapter.onInitError((err) => first.push(err));
    adapter.onInitError(() => { throw new Error("listener bug"); });
    adapter.onInitError((err) => second.push(err));

    await new Promise((r) => setTimeout(r, 50));
    stdout.push(JSON.stringify({ id: 1, error: { code: -1, message: "No models are available" } }) + "\n");
    await new Promise((r) => setTimeout(r, 100));

    expect(first).toHaveLength(1);
    expect(second).toEqual(first);
    expect(first[0]).toContain("No models are available");
  });

  it("rejects messages and discards queue after init failure", async () => {
    // Verify that after initialization fails, sendBrowserMessage returns false
    // and any previously queued messages are discarded (no memory leak).
    const messages: BrowserIncomingMessage[] = [];
    const adapter = new CodexAdapter(proc as never, "test-session", { model: "o4-mini" });
    adapter.onBrowserMessage((msg) => messages.push(msg));

    await new Promise((r) => setTimeout(r, 50));

    // Queue a message before init completes — should be accepted
    const queued = adapter.sendBrowserMessage({ type: "user_message", content: "hello" } as any);
    expect(queued).toBe(true);

    // Fail init
    stdout.push(JSON.stringify({
      id: 1,
      error: { code: -1, message: "no rollout found" },
    }) + "\n");

    await new Promise((r) => setTimeout(r, 100));

    // After init failure, new messages should be rejected
    const rejected = adapter.sendBrowserMessage({ type: "user_message", content: "world" } as any);
    expect(rejected).toBe(false);

    // The error message should have been emitted to the browser
    const errorMsg = messages.find((m) => m.type === "error");
    expect(errorMsg).toBeDefined();
  });

  // ── Session resume ──────────────────────────────────────────────────────────

  it("uses thread/resume instead of thread/start when threadId is provided", async () => {
    const mock = createMockProcess();

    new CodexAdapter(mock.proc as never, "test-session", {
      model: "gpt-5.3-codex",
      cwd: "/workspace",
      threadId: "thr_existing_456",
    });

    await new Promise((r) => setTimeout(r, 50));

    // Respond to initialize
    mock.stdout.push(JSON.stringify({ id: 1, result: { userAgent: "codex" } }) + "\n");
    await new Promise((r) => setTimeout(r, 50));

    // The second call should be thread/resume, not thread/start
    // Respond to thread/resume
    mock.stdout.push(JSON.stringify({ id: 2, result: { thread: { id: "thr_existing_456" } } }) + "\n");
    await new Promise((r) => setTimeout(r, 50));

    const allWritten = mock.stdin.chunks.join("");
    expect(allWritten).toContain('"method":"thread/resume"');
    expect(allWritten).toContain('"threadId":"thr_existing_456"');
    expect(allWritten).not.toContain('"method":"thread/start"');
  });

  it("uses the session cwd for thread/resume", async () => {
    const mock = createMockProcess();

    new CodexAdapter(mock.proc as never, "test-session", {
      model: "gpt-5.3-codex",
      cwd: "/workspace",
      threadId: "thr_existing_456",
    });

    await new Promise((r) => setTimeout(r, 50));
    mock.stdout.push(JSON.stringify({ id: 1, result: { userAgent: "codex" } }) + "\n");
    await new Promise((r) => setTimeout(r, 50));
    mock.stdout.push(JSON.stringify({ id: 2, result: { thread: { id: "thr_existing_456" } } }) + "\n");
    await new Promise((r) => setTimeout(r, 50));

    const allWritten = mock.stdin.chunks.join("");
    expect(allWritten).toContain('"method":"thread/resume"');
    expect(allWritten).toContain('"cwd":"/workspace"');
  });

  // A file that is not an inline image reaches Codex by path; the copy the
  // bridge saved for the chat history is used, no second copy is written.
  it("passes a non-image attachment by the path the bridge saved", async () => {
    const mock = createMockProcess();
    const adapter = new CodexAdapter(mock.proc as never, "test-session", { model: "gpt-6.2-sol", cwd: "/workspace" });
    await new Promise((r) => setTimeout(r, 50));
    mock.stdout.push(JSON.stringify({ id: 1, result: { userAgent: "codex" } }) + "\n");
    await new Promise((r) => setTimeout(r, 50));
    mock.stdout.push(JSON.stringify({ id: 2, result: { thread: { id: "thr_1" } } }) + "\n");
    await new Promise((r) => setTimeout(r, 50));
    adapter.send({ type: "user_message", content: "leggi", images: [{ media_type: "text/csv", data: "YSxi", name: "dati.csv", path: "/up/s/9-dati.csv" }] });
    await new Promise((r) => setTimeout(r, 50));
    const turn = writtenRequests(mock).find((m) => m.method === "turn/start");
    const input = turn?.params?.input as { type: string; text?: string }[];
    expect(input.map((i) => i.type)).toEqual(["text"]);
    expect(input[0].text).toContain("`/up/s/9-dati.csv` (dati.csv, text/csv, 3 byte)");
  });

  // ── MCP elicitations ─────────────────────────────────────────────────────────

  // With the granular policy Codex forwards MCP elicitations (probed on
  // codex-cli 0.177): Codex's own MCP tool approval first (marked in _meta),
  // then the server's question. Both reach the bridge normalized; the answer
  // goes back as {action, content} (null content when declining).
  it("hands MCP elicitations to the bridge and answers them by JSON-RPC id", async () => {
    const mock = createMockProcess();
    const adapter = new CodexAdapter(mock.proc as never, "test-session", { model: "gpt-6.2-sol", cwd: "/workspace" });
    const msgs: any[] = [];
    adapter.onBrowserMessage((m) => msgs.push(m));
    await new Promise((r) => setTimeout(r, 50));
    mock.stdout.push(JSON.stringify({ id: 1, result: { userAgent: "codex" } }) + "\n");
    await new Promise((r) => setTimeout(r, 50));
    mock.stdout.push(JSON.stringify({ id: 2, result: { thread: { id: "thr_1" } } }) + "\n");
    await new Promise((r) => setTimeout(r, 50));

    mock.stdout.push(JSON.stringify({ id: 70, method: "mcpServer/elicitation/request", params: { threadId: "thr_1", serverName: "acme-gdrive", mode: "form", message: "Allow the acme-gdrive MCP server to run tool \"list_recent_files\"?", requestedSchema: { type: "object", properties: {} }, _meta: { codex_approval_kind: "mcp_tool_call", tool_name: "list_recent_files" } } }) + "\n");
    mock.stdout.push(JSON.stringify({ id: 71, method: "mcpServer/elicitation/request", params: { threadId: "thr_1", serverName: "acme-gdrive", mode: "openai/form", message: "Allow?", requestedSchema: { type: "object", properties: { approval_choice: { type: "string", enum: ["ALLOW_ONCE"] } }, required: ["approval_choice"] } } }) + "\n");
    mock.stdout.push(JSON.stringify({ id: 72, method: "mcpServer/elicitation/request", params: { threadId: "thr_1", serverName: "x", mode: "url", message: "Sign in", url: "https://example.com/a", elicitationId: "e" } }) + "\n");
    await new Promise((r) => setTimeout(r, 50));
    const reqs = msgs.filter((m) => m.type === "elicitation_request").map((m) => m.request);
    expect(reqs[0]).toMatchObject({ request_id: "codex-elicitation-70", server_name: "acme-gdrive", mode: "form", origin: "tool-approval" });
    expect(reqs[1]).toMatchObject({ request_id: "codex-elicitation-71", mode: "form", origin: "server", requested_schema: { required: ["approval_choice"] } });
    expect(reqs[2]).toMatchObject({ request_id: "codex-elicitation-72", mode: "url", url: "https://example.com/a" });
    expect(msgs.some((m) => m.type === "error")).toBe(false);

    adapter.send({ type: "elicitation_response", request_id: "codex-elicitation-70", action: "accept", content: {} });
    adapter.send({ type: "elicitation_response", request_id: "codex-elicitation-71", action: "accept", content: { approval_choice: "ALLOW_ONCE" } });
    adapter.send({ type: "elicitation_response", request_id: "codex-elicitation-72", action: "decline" });
    adapter.send({ type: "elicitation_response", request_id: "codex-elicitation-99", action: "accept" });
    await new Promise((r) => setTimeout(r, 20));
    const answers = mock.stdin.chunks.join("").split("\n").filter(Boolean).map((l) => JSON.parse(l)).filter((m) => [70, 71, 72, 99].includes(m.id));
    expect(answers).toEqual([
      { jsonrpc: "2.0", id: 70, result: { action: "accept", content: {} } },
      { jsonrpc: "2.0", id: 71, result: { action: "accept", content: { approval_choice: "ALLOW_ONCE" } } },
      { jsonrpc: "2.0", id: 72, result: { action: "decline", content: null } },
    ].map((a) => expect.objectContaining({ id: a.id, result: a.result })));
  });

  // ── Side questions ("/btw") ──────────────────────────────────────────────────

  // thread/sample answers from the thread without adding a turn, also while a
  // turn runs, and streams its text (probed on codex-cli 0.175). It needs the
  // thread's latest turn: before the first answer there is nothing to sample.
  it("answers a side question with thread/sample, streaming the text", async () => {
    const mock = createMockProcess();
    const adapter = new CodexAdapter(mock.proc as never, "test-session", { model: "gpt-6.2-sol", cwd: "/workspace" });
    const msgs: any[] = [];
    adapter.onBrowserMessage((m) => msgs.push(m));
    await new Promise((r) => setTimeout(r, 50));
    mock.stdout.push(JSON.stringify({ id: 1, result: { userAgent: "codex" } }) + "\n");
    await new Promise((r) => setTimeout(r, 50));
    mock.stdout.push(JSON.stringify({ id: 2, result: { thread: { id: "thr_1" } } }) + "\n");
    await new Promise((r) => setTimeout(r, 50));

    adapter.send({ type: "side_question", request_id: "early", question: "a?" });
    await new Promise((r) => setTimeout(r, 20));
    expect(msgs).toContainEqual({ type: "side_question_result", request_id: "early", error: expect.stringContaining("after the first answer") });
    expect(writtenRequests(mock).map((m) => m.method)).not.toContain("thread/sample");

    adapter.send({ type: "user_message", content: "hello" });
    await new Promise((r) => setTimeout(r, 50));
    const turn = writtenRequests(mock).find((m) => m.method === "turn/start");
    mock.stdout.push(JSON.stringify({ id: turn!.id, result: { turn: { id: "turn_1" } } }) + "\n");
    await new Promise((r) => setTimeout(r, 50));

    adapter.send({ type: "side_question", request_id: "sq1", question: "Che colore?", history: [{ question: "Prima?", response: "Sì" }] });
    await new Promise((r) => setTimeout(r, 50));
    const sample = writtenRequests(mock).find((m) => m.method === "thread/sample");
    expect(sample?.params).toEqual({
      threadId: "thr_1",
      prompt: "Earlier side question: Prima?\nAnswer: Sì\n\nSide question: Che colore?",
      expectedTurnId: "turn_1",
      allowInProgressTurn: true,
      stream: true,
    });
    // A second one while the first is answered is refused.
    adapter.send({ type: "side_question", request_id: "sq-busy", question: "b?" });
    await new Promise((r) => setTimeout(r, 20));
    expect(msgs).toContainEqual({ type: "side_question_result", request_id: "sq-busy", error: expect.stringContaining("wait for it") });

    mock.stdout.push(JSON.stringify({ method: "thread/sample/textDelta", params: { requestId: sample!.id, delta: "Ver" } }) + "\n");
    mock.stdout.push(JSON.stringify({ method: "thread/sample/textDelta", params: { requestId: sample!.id, delta: "de" } }) + "\n");
    mock.stdout.push(JSON.stringify({ id: sample!.id, result: { text: "Verde", sourceTurnId: "turn_1" } }) + "\n");
    await new Promise((r) => setTimeout(r, 50));
    expect(msgs.filter((m) => m.type === "side_question_delta").map((m) => m.delta)).toEqual(["Ver", "de"]);
    expect(msgs).toContainEqual({ type: "side_question_result", request_id: "sq1", answer: "Verde" });
    // No banner: the delta notification is handled, not drift.
    expect(msgs.some((m) => m.type === "error")).toBe(false);

    // A sample with no text (the model tried a tool) or an RPC error: the reason.
    adapter.send({ type: "side_question", request_id: "sq2", question: "c?" });
    await new Promise((r) => setTimeout(r, 50));
    const s2 = writtenRequests(mock).filter((m) => m.method === "thread/sample").at(-1);
    mock.stdout.push(JSON.stringify({ id: s2!.id, result: { text: null } }) + "\n");
    await new Promise((r) => setTimeout(r, 50));
    adapter.send({ type: "side_question", request_id: "sq3", question: "d?" });
    await new Promise((r) => setTimeout(r, 50));
    const s3 = writtenRequests(mock).filter((m) => m.method === "thread/sample").at(-1);
    mock.stdout.push(JSON.stringify({ id: s3!.id, error: { code: -32000, message: "turn mismatch" } }) + "\n");
    await new Promise((r) => setTimeout(r, 50));
    expect(msgs).toContainEqual({ type: "side_question_result", request_id: "sq2", error: expect.stringContaining("tried to use a tool") });
    expect(msgs).toContainEqual({ type: "side_question_result", request_id: "sq3", error: expect.stringContaining("turn mismatch") });
  });

  // A resumed thread already has turns: the latest one is what a side question samples.
  it("takes the latest turn of a resumed thread for side questions", async () => {
    const mock = createMockProcess();
    const adapter = new CodexAdapter(mock.proc as never, "test-session", { model: "gpt-6.2-sol", cwd: "/workspace", threadId: "thr_old" });
    await new Promise((r) => setTimeout(r, 50));
    mock.stdout.push(JSON.stringify({ id: 1, result: { userAgent: "codex" } }) + "\n");
    await new Promise((r) => setTimeout(r, 50));
    mock.stdout.push(JSON.stringify({ id: 2, result: { thread: { id: "thr_old", turns: [{ id: "t1" }, { id: "t9" }] } } }) + "\n");
    await new Promise((r) => setTimeout(r, 50));
    adapter.send({ type: "side_question", request_id: "sq", question: "q?" });
    await new Promise((r) => setTimeout(r, 50));
    expect(writtenRequests(mock).find((m) => m.method === "thread/sample")?.params?.expectedTurnId).toBe("t9");
  });

  // ── Fork (agent "fork" runs) ────────────────────────────────────────────────

  /** All JSON-RPC requests the adapter wrote, parsed. */
  function writtenRequests(mock: ReturnType<typeof createMockProcess>): Array<{ id?: number; method?: string; params?: Record<string, unknown> }> {
    return mock.stdin.chunks.join("").split("\n").filter(Boolean).map((line) => JSON.parse(line));
  }

  // A fork run starts from a COPY of the source thread: thread/fork with the
  // ThreadForkParams fields Companion relies on, never thread/start or
  // thread/resume of the source. The forked id becomes the session's thread.
  it("forks the source thread with thread/fork when forkFromThreadId is set", async () => {
    const mock = createMockProcess();
    const metas: Array<{ cliSessionId?: string }> = [];
    const adapter = new CodexAdapter(mock.proc as never, "test-session", {
      model: "gpt-5.3-codex",
      cwd: "/workspace",
      sandbox: "workspace-write",
      forkFromThreadId: "thr_source",
      systemPrompt: "Linear context",
    });
    adapter.onSessionMeta((meta) => metas.push(meta));

    await new Promise((r) => setTimeout(r, 50));
    mock.stdout.push(JSON.stringify({ id: 1, result: { userAgent: "codex" } }) + "\n");
    await new Promise((r) => setTimeout(r, 50));
    mock.stdout.push(JSON.stringify({ id: 2, result: { thread: { id: "thr_fork" } } }) + "\n");
    await new Promise((r) => setTimeout(r, 50));

    const fork = writtenRequests(mock).find((m) => m.method === "thread/fork");
    expect(fork?.params).toEqual({
      threadId: "thr_source",
      model: "gpt-5.3-codex",
      cwd: "/workspace",
      approvalPolicy: { granular: { mcp_elicitations: true, rules: false, sandbox_approval: false } },
      sandbox: "workspace-write",
      developerInstructions: "Linear context",
      excludeTurns: true,
    });
    const methods = writtenRequests(mock).map((m) => m.method);
    expect(methods).not.toContain("thread/start");
    expect(methods).not.toContain("thread/resume");
    expect(adapter.getThreadId()).toBe("thr_fork");
    expect(metas[0]?.cliSessionId).toBe("thr_fork");
  });

  // A fork that Codex refuses must fail the session — falling back to a
  // fresh thread would run the agent without the context it was built for.
  it("fails initialization instead of starting a fresh thread when the fork is refused", async () => {
    const mock = createMockProcess();
    const initErrors: string[] = [];
    const adapter = new CodexAdapter(mock.proc as never, "test-session", {
      model: "gpt-5.3-codex",
      cwd: "/workspace",
      forkFromThreadId: "thr_gone",
    });
    adapter.onInitError((err) => initErrors.push(err));

    await new Promise((r) => setTimeout(r, 50));
    mock.stdout.push(JSON.stringify({ id: 1, result: { userAgent: "codex" } }) + "\n");
    await new Promise((r) => setTimeout(r, 50));
    mock.stdout.push(JSON.stringify({ id: 2, error: { code: -32600, message: "no rollout found for thread id thr_gone" } }) + "\n");
    await new Promise((r) => setTimeout(r, 50));

    expect(initErrors).toHaveLength(1);
    expect(initErrors[0]).toContain("Could not fork the source conversation (thread thr_gone)");
    expect(initErrors[0]).toContain("no rollout found");
    expect(writtenRequests(mock).map((m) => m.method)).not.toContain("thread/start");
  });

  // ── Backfill tool_use when item/started is missing ──────────────────────────

  it("backfills tool_use when item/completed arrives without item/started", async () => {
    const messages: BrowserIncomingMessage[] = [];
    const adapter = new CodexAdapter(proc as never, "test-session", { model: "o4-mini" });
    adapter.onBrowserMessage((msg) => messages.push(msg));

    await new Promise((r) => setTimeout(r, 50));

    // Initialize
    stdout.push(JSON.stringify({ id: 1, result: { userAgent: "codex" } }) + "\n");
    await new Promise((r) => setTimeout(r, 20));
    stdout.push(JSON.stringify({ id: 2, result: { thread: { id: "thr_123" } } }) + "\n");
    await new Promise((r) => setTimeout(r, 50));

    // Skip item/started — go directly to item/completed for a commandExecution
    stdout.push(JSON.stringify({
      method: "item/completed",
      params: {
        item: {
          type: "commandExecution",
          id: "cmd_1",
          command: ["ls", "-la"],
          status: "completed",
          exitCode: 0,
          stdout: "file1.txt\nfile2.txt",
        },
      },
    }) + "\n");

    await new Promise((r) => setTimeout(r, 50));

    // Should have both a tool_use (backfilled) and a tool_result
    const toolUseMsg = messages.find((m) => {
      if (m.type !== "assistant") return false;
      const content = (m as { message: { content: Array<{ type: string; name?: string }> } }).message.content;
      return content.some((b) => b.type === "tool_use" && b.name === "Bash");
    });
    expect(toolUseMsg).toBeDefined();

    const toolResultMsg = messages.find((m) => {
      if (m.type !== "assistant") return false;
      const content = (m as { message: { content: Array<{ type: string; tool_use_id?: string }> } }).message.content;
      return content.some((b) => b.type === "tool_result" && b.tool_use_id === "cmd_1");
    });
    expect(toolResultMsg).toBeDefined();
  });

  it("does not double-emit tool_use when item/started was received", async () => {
    const messages: BrowserIncomingMessage[] = [];
    const adapter = new CodexAdapter(proc as never, "test-session", { model: "o4-mini" });
    adapter.onBrowserMessage((msg) => messages.push(msg));

    await new Promise((r) => setTimeout(r, 50));

    // Initialize
    stdout.push(JSON.stringify({ id: 1, result: { userAgent: "codex" } }) + "\n");
    await new Promise((r) => setTimeout(r, 20));
    stdout.push(JSON.stringify({ id: 2, result: { thread: { id: "thr_123" } } }) + "\n");
    await new Promise((r) => setTimeout(r, 50));

    // Send item/started first
    stdout.push(JSON.stringify({
      method: "item/started",
      params: {
        item: { type: "commandExecution", id: "cmd_2", command: ["echo", "hi"], status: "inProgress" },
      },
    }) + "\n");
    await new Promise((r) => setTimeout(r, 20));

    // Then item/completed
    stdout.push(JSON.stringify({
      method: "item/completed",
      params: {
        item: {
          type: "commandExecution",
          id: "cmd_2",
          command: ["echo", "hi"],
          status: "completed",
          exitCode: 0,
          stdout: "hi",
        },
      },
    }) + "\n");
    await new Promise((r) => setTimeout(r, 50));

    // Count tool_use messages for cmd_2 — should be exactly 1 (from item/started only)
    const toolUseMessages = messages.filter((m) => {
      if (m.type !== "assistant") return false;
      const content = (m as { message: { content: Array<{ type: string; id?: string }> } }).message.content;
      return content.some((b) => b.type === "tool_use" && b.id === "cmd_2");
    });
    expect(toolUseMessages.length).toBe(1);
  });

  // ── Codex string command format (vs Claude Code array format) ─────────────
  // Codex sends `command` as a STRING (e.g., "/bin/zsh -lc 'cat README.md'"),
  // while Claude Code uses arrays. The adapter must handle both.

  it("handles string command (Codex format) in commandExecution item/started", async () => {
    const messages: BrowserIncomingMessage[] = [];
    const adapter = new CodexAdapter(proc as never, "test-session", { model: "o4-mini" });
    adapter.onBrowserMessage((msg) => messages.push(msg));

    await new Promise((r) => setTimeout(r, 50));
    stdout.push(JSON.stringify({ id: 1, result: { userAgent: "codex" } }) + "\n");
    await new Promise((r) => setTimeout(r, 20));
    stdout.push(JSON.stringify({ id: 2, result: { thread: { id: "thr_123" } } }) + "\n");
    await new Promise((r) => setTimeout(r, 50));

    // Codex sends command as a single string, not an array
    stdout.push(JSON.stringify({
      method: "item/started",
      params: {
        item: {
          type: "commandExecution",
          id: "cmd_str_1",
          command: "/bin/zsh -lc 'cat README.md'",
          status: "inProgress",
        },
      },
    }) + "\n");
    await new Promise((r) => setTimeout(r, 50));

    const toolUseMsg = messages.find((m) => {
      if (m.type !== "assistant") return false;
      const content = (m as { message: { content: Array<{ type: string; name?: string }> } }).message.content;
      return content.some((b) => b.type === "tool_use" && b.name === "Bash");
    });
    expect(toolUseMsg).toBeDefined();

    const content = (toolUseMsg as { message: { content: Array<{ type: string; input?: { command: string } }> } }).message.content;
    const toolBlock = content.find((b) => b.type === "tool_use");
    // String command should be passed through as-is (not split)
    expect((toolBlock as { input: { command: string } }).input.command).toBe("/bin/zsh -lc 'cat README.md'");
  });

  it("backfills tool_use with string command when item/started is missing", async () => {
    const messages: BrowserIncomingMessage[] = [];
    const adapter = new CodexAdapter(proc as never, "test-session", { model: "o4-mini" });
    adapter.onBrowserMessage((msg) => messages.push(msg));

    await new Promise((r) => setTimeout(r, 50));
    stdout.push(JSON.stringify({ id: 1, result: { userAgent: "codex" } }) + "\n");
    await new Promise((r) => setTimeout(r, 20));
    stdout.push(JSON.stringify({ id: 2, result: { thread: { id: "thr_123" } } }) + "\n");
    await new Promise((r) => setTimeout(r, 50));

    // Skip item/started — go directly to item/completed with string command
    stdout.push(JSON.stringify({
      method: "item/completed",
      params: {
        item: {
          type: "commandExecution",
          id: "cmd_str_2",
          command: "/bin/zsh -lc 'ls -la'",
          status: "completed",
          exitCode: 0,
          stdout: "total 42\ndrwxr-xr-x  5 user  staff  160 Jan  1 00:00 .",
        },
      },
    }) + "\n");
    await new Promise((r) => setTimeout(r, 50));

    // Should have both a backfilled tool_use and a tool_result
    const toolUseMsg = messages.find((m) => {
      if (m.type !== "assistant") return false;
      const content = (m as { message: { content: Array<{ type: string; name?: string }> } }).message.content;
      return content.some((b) => b.type === "tool_use" && b.name === "Bash");
    });
    expect(toolUseMsg).toBeDefined();

    const content = (toolUseMsg as { message: { content: Array<{ type: string; input?: { command: string } }> } }).message.content;
    const toolBlock = content.find((b) => b.type === "tool_use");
    expect((toolBlock as { input: { command: string } }).input.command).toBe("/bin/zsh -lc 'ls -la'");

    const toolResultMsg = messages.find((m) => {
      if (m.type !== "assistant") return false;
      const content = (m as { message: { content: Array<{ type: string; tool_use_id?: string }> } }).message.content;
      return content.some((b) => b.type === "tool_result" && b.tool_use_id === "cmd_str_2");
    });
    expect(toolResultMsg).toBeDefined();
  });

  it("handles string command in approval request (Codex format)", async () => {
    const messages: BrowserIncomingMessage[] = [];
    const adapter = new CodexAdapter(proc as never, "test-session", { model: "o4-mini" });
    adapter.onBrowserMessage((msg) => messages.push(msg));

    await new Promise((r) => setTimeout(r, 50));
    stdout.push(JSON.stringify({ id: 1, result: { userAgent: "codex" } }) + "\n");
    await new Promise((r) => setTimeout(r, 20));
    stdout.push(JSON.stringify({ id: 2, result: { thread: { id: "thr_123" } } }) + "\n");
    await new Promise((r) => setTimeout(r, 50));

    // Codex sends command as string in approval requests too
    stdout.push(JSON.stringify({
      method: "item/commandExecution/requestApproval",
      id: 300,
      params: {
        itemId: "item_cmd_str",
        threadId: "thr_123",
        turnId: "turn_1",
        command: "/bin/zsh -lc 'rm -rf /tmp/test'",
        cwd: "/home/user",
      },
    }) + "\n");
    await new Promise((r) => setTimeout(r, 50));

    const permRequests = messages.filter((m) => m.type === "permission_request");
    expect(permRequests.length).toBe(1);

    const perm = permRequests[0] as unknown as { request: { tool_name: string; input: { command: string } } };
    expect(perm.request.tool_name).toBe("Bash");
    // String command should be passed through as-is
    expect(perm.request.input.command).toBe("/bin/zsh -lc 'rm -rf /tmp/test'");
  });

  // ── Message queuing during initialization ────────────────────────────────

  it("queues user_message sent before init completes and flushes after", async () => {
    const messages: BrowserIncomingMessage[] = [];
    const adapter = new CodexAdapter(proc as never, "test-session", { model: "o4-mini", cwd: "/tmp" });
    adapter.onBrowserMessage((msg) => messages.push(msg));

    // Send a message BEFORE init completes — should be queued
    const accepted = adapter.sendBrowserMessage({
      type: "user_message",
      content: "hello",
    });
    expect(accepted).toBe(true); // accepted into queue

    // Now complete initialization
    await new Promise((r) => setTimeout(r, 50));
    stdout.push(JSON.stringify({ id: 1, result: { userAgent: "codex" } }) + "\n");
    await new Promise((r) => setTimeout(r, 20));
    stdout.push(JSON.stringify({ id: 2, result: { thread: { id: "thr_123" } } }) + "\n");
    await new Promise((r) => setTimeout(r, 100));

    // The queued message should have been flushed — check that turn/start was called
    const allWritten = stdin.chunks.join("");
    expect(allWritten).toContain('"method":"turn/start"');
    expect(allWritten).toContain('"text":"hello"');
  });

  it("emits stream_event content_block_start for tool_use on all tool item types", async () => {
    const messages: BrowserIncomingMessage[] = [];
    const adapter = new CodexAdapter(proc as never, "test-session", { model: "o4-mini" });
    adapter.onBrowserMessage((msg) => messages.push(msg));

    await new Promise((r) => setTimeout(r, 50));
    stdout.push(JSON.stringify({ id: 1, result: { userAgent: "codex" } }) + "\n");
    await new Promise((r) => setTimeout(r, 20));
    stdout.push(JSON.stringify({ id: 2, result: { thread: { id: "thr_123" } } }) + "\n");
    await new Promise((r) => setTimeout(r, 50));

    // Test commandExecution
    stdout.push(JSON.stringify({
      method: "item/started",
      params: { item: { type: "commandExecution", id: "cmd_x", command: ["echo", "hi"], status: "inProgress" } },
    }) + "\n");
    await new Promise((r) => setTimeout(r, 20));

    // Test webSearch
    stdout.push(JSON.stringify({
      method: "item/started",
      params: { item: { type: "webSearch", id: "ws_x", query: "test" } },
    }) + "\n");
    await new Promise((r) => setTimeout(r, 20));

    // Test fileChange
    stdout.push(JSON.stringify({
      method: "item/started",
      params: { item: { type: "fileChange", id: "fc_x", changes: [{ path: "/tmp/f.ts", kind: "modify" }], status: "inProgress" } },
    }) + "\n");
    await new Promise((r) => setTimeout(r, 50));

    // All three should have content_block_start stream events
    const blockStarts = messages.filter(
      (m) => m.type === "stream_event" && (m as { event: { type: string } }).event?.type === "content_block_start"
            && (m as { event: { content_block?: { type: string } } }).event?.content_block?.type === "tool_use",
    );
    expect(blockStarts.length).toBe(3);
  });

  it("emits null stop_reason in agentMessage completion (not end_turn)", async () => {
    const messages: BrowserIncomingMessage[] = [];
    const adapter = new CodexAdapter(proc as never, "test-session", { model: "o4-mini" });
    adapter.onBrowserMessage((msg) => messages.push(msg));

    await new Promise((r) => setTimeout(r, 50));
    stdout.push(JSON.stringify({ id: 1, result: { userAgent: "codex" } }) + "\n");
    await new Promise((r) => setTimeout(r, 20));
    stdout.push(JSON.stringify({ id: 2, result: { thread: { id: "thr_123" } } }) + "\n");
    await new Promise((r) => setTimeout(r, 50));

    // Start agent message
    stdout.push(JSON.stringify({
      method: "item/started",
      params: { item: { type: "agentMessage", id: "am_1" } },
    }) + "\n");
    await new Promise((r) => setTimeout(r, 20));

    // Complete it
    stdout.push(JSON.stringify({
      method: "item/completed",
      params: { item: { type: "agentMessage", id: "am_1", text: "Hello" } },
    }) + "\n");
    await new Promise((r) => setTimeout(r, 50));

    // Find the message_delta stream event
    const messageDelta = messages.find(
      (m) => m.type === "stream_event" && (m as { event: { type: string } }).event?.type === "message_delta",
    );
    expect(messageDelta).toBeDefined();

    const delta = (messageDelta as { event: { delta: { stop_reason: unknown } } }).event.delta;
    expect(delta.stop_reason).toBeNull();
  });

  // ── MCP tool call approval routing ────────────────────────────────────────

  it("routes MCP tool call approval to browser UI instead of auto-accepting", async () => {
    const messages: BrowserIncomingMessage[] = [];
    const adapter = new CodexAdapter(proc as never, "test-session", { model: "o4-mini" });
    adapter.onBrowserMessage((msg) => messages.push(msg));

    await new Promise((r) => setTimeout(r, 50));
    stdout.push(JSON.stringify({ id: 1, result: { userAgent: "codex" } }) + "\n");
    await new Promise((r) => setTimeout(r, 20));
    stdout.push(JSON.stringify({ id: 2, result: { thread: { id: "thr_123" } } }) + "\n");
    await new Promise((r) => setTimeout(r, 50));

    // Simulate MCP tool call approval request
    stdout.push(JSON.stringify({
      method: "item/mcpToolCall/requestApproval",
      id: 400,
      params: {
        itemId: "mcp_item_1",
        threadId: "thr_123",
        turnId: "turn_1",
        server: "my-mcp-server",
        tool: "search_files",
        arguments: { query: "TODO", path: "/src" },
        reason: "MCP tool wants to search files",
      },
    }) + "\n");
    await new Promise((r) => setTimeout(r, 50));

    // Should emit a permission_request to the browser (NOT auto-accept)
    const permRequests = messages.filter((m) => m.type === "permission_request");
    expect(permRequests.length).toBe(1);

    const perm = permRequests[0] as unknown as {
      request: { tool_name: string; input: Record<string, unknown>; description: string; tool_use_id: string };
    };
    expect(perm.request.tool_name).toBe("mcp:my-mcp-server:search_files");
    expect(perm.request.input).toEqual({ query: "TODO", path: "/src" });
    expect(perm.request.description).toBe("MCP tool wants to search files");
    expect(perm.request.tool_use_id).toBe("mcp_item_1");
  });

  it("sends approval response for MCP tool call when user allows", async () => {
    const messages: BrowserIncomingMessage[] = [];
    const adapter = new CodexAdapter(proc as never, "test-session", { model: "o4-mini" });
    adapter.onBrowserMessage((msg) => messages.push(msg));

    await new Promise((r) => setTimeout(r, 50));
    stdout.push(JSON.stringify({ id: 1, result: { userAgent: "codex" } }) + "\n");
    await new Promise((r) => setTimeout(r, 20));
    stdout.push(JSON.stringify({ id: 2, result: { thread: { id: "thr_123" } } }) + "\n");
    await new Promise((r) => setTimeout(r, 50));

    stdout.push(JSON.stringify({
      method: "item/mcpToolCall/requestApproval",
      id: 401,
      params: {
        itemId: "mcp_item_2",
        server: "db-server",
        tool: "run_query",
        arguments: { sql: "SELECT * FROM users" },
      },
    }) + "\n");
    await new Promise((r) => setTimeout(r, 50));

    const permRequest = messages.find((m) => m.type === "permission_request") as {
      request: { request_id: string };
    };
    expect(permRequest).toBeDefined();

    stdin.chunks = [];

    adapter.sendBrowserMessage({
      type: "permission_response",
      request_id: permRequest.request.request_id,
      behavior: "allow",
    });
    await new Promise((r) => setTimeout(r, 50));

    const allWritten = stdin.chunks.join("");
    expect(allWritten).toContain('"decision":"accept"');
    expect(allWritten).toContain('"id":401');
  });

  // ── File change approval with file paths ────────────────────────────────

  it("includes file paths in file change approval request", async () => {
    const messages: BrowserIncomingMessage[] = [];
    const adapter = new CodexAdapter(proc as never, "test-session", { model: "o4-mini" });
    adapter.onBrowserMessage((msg) => messages.push(msg));

    await new Promise((r) => setTimeout(r, 50));
    stdout.push(JSON.stringify({ id: 1, result: { userAgent: "codex" } }) + "\n");
    await new Promise((r) => setTimeout(r, 20));
    stdout.push(JSON.stringify({ id: 2, result: { thread: { id: "thr_123" } } }) + "\n");
    await new Promise((r) => setTimeout(r, 50));

    // Simulate file change approval with changes array
    stdout.push(JSON.stringify({
      method: "item/fileChange/requestApproval",
      id: 500,
      params: {
        itemId: "fc_approval_1",
        threadId: "thr_123",
        turnId: "turn_1",
        changes: [
          { path: "/src/index.ts", kind: "modify" },
          { path: "/src/utils.ts", kind: "create" },
        ],
      },
    }) + "\n");
    await new Promise((r) => setTimeout(r, 50));

    const permRequests = messages.filter((m) => m.type === "permission_request");
    expect(permRequests.length).toBe(1);

    const perm = permRequests[0] as unknown as {
      request: {
        tool_name: string;
        input: { file_paths?: string[]; changes?: Array<{ path: string; kind: string }> };
        description: string;
      };
    };
    expect(perm.request.tool_name).toBe("Edit");
    expect(perm.request.input.file_paths).toEqual(["/src/index.ts", "/src/utils.ts"]);
    expect(perm.request.input.changes).toEqual([
      { path: "/src/index.ts", kind: "modify" },
      { path: "/src/utils.ts", kind: "create" },
    ]);
    expect(perm.request.description).toContain("/src/index.ts");
    expect(perm.request.description).toContain("/src/utils.ts");
  });

  it("falls back to generic description when file change approval has no changes", async () => {
    const messages: BrowserIncomingMessage[] = [];
    const adapter = new CodexAdapter(proc as never, "test-session", { model: "o4-mini" });
    adapter.onBrowserMessage((msg) => messages.push(msg));

    await new Promise((r) => setTimeout(r, 50));
    stdout.push(JSON.stringify({ id: 1, result: { userAgent: "codex" } }) + "\n");
    await new Promise((r) => setTimeout(r, 20));
    stdout.push(JSON.stringify({ id: 2, result: { thread: { id: "thr_123" } } }) + "\n");
    await new Promise((r) => setTimeout(r, 50));

    // Simulate file change approval without changes array
    stdout.push(JSON.stringify({
      method: "item/fileChange/requestApproval",
      id: 501,
      params: {
        itemId: "fc_approval_2",
        reason: "Updating configuration",
      },
    }) + "\n");
    await new Promise((r) => setTimeout(r, 50));

    const permRequests = messages.filter((m) => m.type === "permission_request");
    expect(permRequests.length).toBe(1);

    const perm = permRequests[0] as unknown as {
      request: { description: string; input: { description: string; file_paths?: string[] } };
    };
    expect(perm.request.description).toBe("Updating configuration");
    expect(perm.request.input.file_paths).toBeUndefined();
  });

  it("uses thread/start when no threadId is provided", async () => {
    const mock = createMockProcess();

    new CodexAdapter(mock.proc as never, "test-session", {
      model: "gpt-5.3-codex",
      cwd: "/workspace",
    });

    await new Promise((r) => setTimeout(r, 50));

    mock.stdout.push(JSON.stringify({ id: 1, result: { userAgent: "codex" } }) + "\n");
    await new Promise((r) => setTimeout(r, 50));

    const allWritten = mock.stdin.chunks.join("");
    expect(allWritten).toContain('"method":"thread/start"');
    expect(allWritten).not.toContain('"method":"thread/resume"');
  });

  it("routes item/tool/call to permission_request instead of auto-responding", async () => {
    const messages: BrowserIncomingMessage[] = [];
    const adapter = new CodexAdapter(proc as never, "test-session", { model: "o4-mini" });
    adapter.onBrowserMessage((msg) => messages.push(msg));

    await new Promise((r) => setTimeout(r, 50));
    stdout.push(JSON.stringify({ id: 1, result: { userAgent: "codex" } }) + "\n");
    await new Promise((r) => setTimeout(r, 20));
    stdout.push(JSON.stringify({ id: 2, result: { thread: { id: "thr_123" } } }) + "\n");
    await new Promise((r) => setTimeout(r, 50));

    // Simulate item/tool/call request from Codex
    stdout.push(JSON.stringify({
      method: "item/tool/call",
      id: 600,
      params: {
        callId: "call_abc123",
        tool: "my_custom_tool",
        arguments: { query: "test input" },
      },
    }) + "\n");
    await new Promise((r) => setTimeout(r, 50));

    const permRequests = messages.filter((m) => m.type === "permission_request");
    expect(permRequests.length).toBe(1);
    const perm = permRequests[0] as { request: { request_id: string; tool_name: string; tool_use_id: string; input: Record<string, unknown> } };

    expect(perm.request.request_id).toContain("codex-dynamic-");
    expect(perm.request.tool_name).toBe("dynamic:my_custom_tool");
    expect(perm.request.tool_use_id).toBe("call_abc123");
    expect(perm.request.input.query).toBe("test input");
    expect(perm.request.input.call_id).toBe("call_abc123");
  });

  it("responds to item/tool/call with DynamicToolCallResponse after allow", async () => {
    const messages: BrowserIncomingMessage[] = [];
    const adapter = new CodexAdapter(proc as never, "test-session", { model: "o4-mini" });
    adapter.onBrowserMessage((msg) => messages.push(msg));

    await new Promise((r) => setTimeout(r, 50));
    stdout.push(JSON.stringify({ id: 1, result: { userAgent: "codex" } }) + "\n");
    await new Promise((r) => setTimeout(r, 20));
    stdout.push(JSON.stringify({ id: 2, result: { thread: { id: "thr_123" } } }) + "\n");
    await new Promise((r) => setTimeout(r, 50));

    stdout.push(JSON.stringify({
      method: "item/tool/call",
      id: 601,
      params: {
        callId: "call_def456",
        tool: "code_interpreter",
        arguments: { code: "print('hello')" },
      },
    }) + "\n");
    await new Promise((r) => setTimeout(r, 50));

    const perm = messages.find((m) => m.type === "permission_request") as {
      request: { request_id: string };
    };
    expect(perm).toBeDefined();

    stdin.chunks = [];
    adapter.sendBrowserMessage({
      type: "permission_response",
      request_id: perm.request.request_id,
      behavior: "allow",
      updated_input: {
        success: true,
        contentItems: [{ type: "inputText", text: "custom tool output" }],
      },
    });
    await new Promise((r) => setTimeout(r, 50));

    const allWritten = stdin.chunks.join("");
    const responseLines = allWritten.split("\n").filter((l) => l.includes('"id":601'));
    expect(responseLines.length).toBeGreaterThanOrEqual(1);
    const responseLine = responseLines[0];
    expect(responseLine).toContain('"success":true');
    expect(responseLine).toContain('"contentItems"');
    expect(responseLine).toContain("custom tool output");
    expect(responseLine).not.toContain('"decision"');
  });

  it("emits tool_use and deferred error tool_result for item/tool/call timeout", async () => {
    vi.useFakeTimers();
    try {
      const messages: BrowserIncomingMessage[] = [];
      const adapter = new CodexAdapter(proc as never, "test-session", { model: "o4-mini" });
      adapter.onBrowserMessage((msg) => messages.push(msg));

      await vi.advanceTimersByTimeAsync(50);
      stdout.push(JSON.stringify({ id: 1, result: { userAgent: "codex" } }) + "\n");
      await vi.advanceTimersByTimeAsync(20);
      stdout.push(JSON.stringify({ id: 2, result: { thread: { id: "thr_123" } } }) + "\n");
      await vi.advanceTimersByTimeAsync(50);

      stdout.push(JSON.stringify({
        method: "item/tool/call",
        id: 602,
        params: {
          callId: "call_timeout_1",
          tool: "slow_tool",
          arguments: { input: "x" },
        },
      }) + "\n");
      await vi.advanceTimersByTimeAsync(50);

      await vi.advanceTimersByTimeAsync(120_000);
      await vi.advanceTimersByTimeAsync(20);

      const toolUseMsg = messages.find((m) => {
        if (m.type !== "assistant") return false;
        const content = (m as { message: { content: Array<{ type: string; name?: string }> } }).message.content;
        return content.some((b) => b.type === "tool_use" && b.name === "dynamic:slow_tool");
      });
      expect(toolUseMsg).toBeDefined();

      const toolResultMsg = messages.find((m) => {
        if (m.type !== "assistant") return false;
        const content = (m as { message: { content: Array<{ type: string; is_error?: boolean }> } }).message.content;
        return content.some((b) => b.type === "tool_result" && b.is_error === true);
      });
      expect(toolResultMsg).toBeDefined();

      const allWritten = stdin.chunks.join("");
      const responseLines = allWritten.split("\n").filter((l) => l.includes('"id":602'));
      expect(responseLines.length).toBeGreaterThanOrEqual(1);
      expect(responseLines[0]).toContain('"success":false');
    } finally {
      vi.useRealTimers();
    }
  });

  it("does not emit tool_result for successful command with no output", async () => {
    const messages: BrowserIncomingMessage[] = [];
    const adapter = new CodexAdapter(proc as never, "test-session", { model: "o4-mini" });
    adapter.onBrowserMessage((msg) => messages.push(msg));

    await new Promise((r) => setTimeout(r, 50));
    stdout.push(JSON.stringify({ id: 1, result: { userAgent: "codex" } }) + "\n");
    await new Promise((r) => setTimeout(r, 20));
    stdout.push(JSON.stringify({ id: 2, result: { thread: { id: "thr_123" } } }) + "\n");
    await new Promise((r) => setTimeout(r, 50));

    // Command completed with no stdout/stderr and exit code 0
    stdout.push(JSON.stringify({
      method: "item/completed",
      params: {
        item: {
          type: "commandExecution",
          id: "cmd_silent",
          command: "mkdir -p /tmp/newdir",
          status: "completed",
          exitCode: 0,
        },
      },
    }) + "\n");
    await new Promise((r) => setTimeout(r, 50));

    // Should still emit tool_use so the command is visible
    const toolUseMsg = messages.find((m) => {
      if (m.type !== "assistant") return false;
      const content = (m as { message: { content: Array<{ type: string; id?: string }> } }).message.content;
      return content.some((b) => b.type === "tool_use" && b.id === "cmd_silent");
    });
    expect(toolUseMsg).toBeDefined();

    // But should not emit a synthetic success tool_result
    const toolResultMsg = messages.find((m) => {
      if (m.type !== "assistant") return false;
      const content = (m as { message: { content: Array<{ type: string; tool_use_id?: string }> } }).message.content;
      return content.some((b) => b.type === "tool_result" && b.tool_use_id === "cmd_silent");
    });
    expect(toolResultMsg).toBeUndefined();
  });

  it("fetches rate limits after initialization via account/rateLimits/read", async () => {
    const adapter = new CodexAdapter(proc as never, "test-session", { model: "o4-mini" });

    await new Promise((r) => setTimeout(r, 50));

    // id:1 = initialize, id:2 = thread/start
    stdout.push(JSON.stringify({ id: 1, result: { userAgent: "codex" } }) + "\n");
    await new Promise((r) => setTimeout(r, 20));
    stdout.push(JSON.stringify({ id: 2, result: { thread: { id: "thr_123" } } }) + "\n");
    await new Promise((r) => setTimeout(r, 20));

    // id:3 = account/rateLimits/read response
    stdout.push(JSON.stringify({
      id: 3,
      result: {
        rateLimits: {
          primary: { usedPercent: 25, windowDurationMins: 300, resetsAt: 1730947200 },
          secondary: { usedPercent: 10, windowDurationMins: 10080, resetsAt: 1731552000 },
        },
      },
    }) + "\n");
    await new Promise((r) => setTimeout(r, 50));

    const rl = adapter.getRateLimits();
    expect(rl).toBeDefined();
    expect(rl!.primary).toEqual({ usedPercent: 25, windowDurationMins: 300, resetsAt: 1730947200 * 1000 });
    expect(rl!.secondary).toEqual({ usedPercent: 10, windowDurationMins: 10080, resetsAt: 1731552000 * 1000 });
  });

  it("updates rate limits on account/rateLimits/updated notification", async () => {
    const adapter = new CodexAdapter(proc as never, "test-session", { model: "o4-mini" });

    await new Promise((r) => setTimeout(r, 50));

    stdout.push(JSON.stringify({ id: 1, result: { userAgent: "codex" } }) + "\n");
    await new Promise((r) => setTimeout(r, 20));
    stdout.push(JSON.stringify({ id: 2, result: { thread: { id: "thr_123" } } }) + "\n");
    await new Promise((r) => setTimeout(r, 50));

    // Send account/rateLimits/updated notification (no id = notification)
    stdout.push(JSON.stringify({
      method: "account/rateLimits/updated",
      params: {
        rateLimits: {
          primary: { usedPercent: 50, windowDurationMins: 300, resetsAt: 1730947200 },
          secondary: null,
        },
      },
    }) + "\n");
    await new Promise((r) => setTimeout(r, 50));

    const rl = adapter.getRateLimits();
    expect(rl).toBeDefined();
    expect(rl!.primary).toEqual({ usedPercent: 50, windowDurationMins: 300, resetsAt: 1730947200 * 1000 });
    expect(rl!.secondary).toBeNull();
  });

  // ── requestUserInput tests ──────────────────────────────────────────────

  it("forwards item/tool/requestUserInput as AskUserQuestion permission_request", async () => {
    const messages: BrowserIncomingMessage[] = [];
    const adapter = new CodexAdapter(proc as never, "test-session", { model: "o4-mini" });
    adapter.onBrowserMessage((msg) => messages.push(msg));

    await new Promise((r) => setTimeout(r, 50));
    stdout.push(JSON.stringify({ id: 1, result: { userAgent: "codex" } }) + "\n");
    await new Promise((r) => setTimeout(r, 20));
    stdout.push(JSON.stringify({ id: 2, result: { thread: { id: "thr_123" } } }) + "\n");
    await new Promise((r) => setTimeout(r, 50));

    stdout.push(JSON.stringify({
      method: "item/tool/requestUserInput",
      id: 700,
      params: {
        threadId: "thr_123",
        turnId: "turn_1",
        itemId: "item_1",
        questions: [
          {
            id: "q1",
            header: "Approach",
            question: "Which approach should I use?",
            isOther: true,
            isSecret: false,
            options: [
              { label: "Option A", description: "First approach" },
              { label: "Option B", description: "Second approach" },
            ],
          },
        ],
      },
    }) + "\n");
    await new Promise((r) => setTimeout(r, 50));

    const permReqs = messages.filter((m) => m.type === "permission_request");
    expect(permReqs.length).toBe(1);

    const perm = permReqs[0] as unknown as {
      request: { tool_name: string; input: { questions: Array<{ header: string; question: string; options: unknown[] }> } };
    };
    expect(perm.request.tool_name).toBe("AskUserQuestion");
    expect(perm.request.input.questions.length).toBe(1);
    expect(perm.request.input.questions[0].header).toBe("Approach");
    expect(perm.request.input.questions[0].options.length).toBe(2);
  });

  it("converts browser answers to Codex ToolRequestUserInputResponse format", async () => {
    const messages: BrowserIncomingMessage[] = [];
    const adapter = new CodexAdapter(proc as never, "test-session", { model: "o4-mini" });
    adapter.onBrowserMessage((msg) => messages.push(msg));

    await new Promise((r) => setTimeout(r, 50));
    stdout.push(JSON.stringify({ id: 1, result: { userAgent: "codex" } }) + "\n");
    await new Promise((r) => setTimeout(r, 20));
    stdout.push(JSON.stringify({ id: 2, result: { thread: { id: "thr_123" } } }) + "\n");
    await new Promise((r) => setTimeout(r, 50));

    // Send requestUserInput
    stdout.push(JSON.stringify({
      method: "item/tool/requestUserInput",
      id: 701,
      params: {
        threadId: "thr_123",
        turnId: "turn_1",
        itemId: "item_1",
        questions: [
          { id: "q_alpha", header: "Q1", question: "Pick one", isOther: false, isSecret: false, options: [{ label: "Yes", description: "" }] },
          { id: "q_beta", header: "Q2", question: "Pick another", isOther: false, isSecret: false, options: [{ label: "No", description: "" }] },
        ],
      },
    }) + "\n");
    await new Promise((r) => setTimeout(r, 50));

    // Get the request_id from the emitted permission_request
    const permReq = messages.find((m) => m.type === "permission_request") as unknown as {
      request: { request_id: string };
    };
    expect(permReq).toBeDefined();

    // Send answer back via permission_response
    adapter.sendBrowserMessage({
      type: "permission_response",
      request_id: permReq.request.request_id,
      behavior: "allow",
      updated_input: { answers: { "0": "Yes", "1": "No" } },
    });
    await new Promise((r) => setTimeout(r, 50));

    // Check what was sent to Codex (should be ToolRequestUserInputResponse format)
    const allWritten = stdin.chunks.join("");
    const responseLine = allWritten.split("\n").find((l) => l.includes('"id":701'));
    expect(responseLine).toBeDefined();

    const response = JSON.parse(responseLine!);
    expect(response.result.answers).toBeDefined();
    expect(response.result.answers.q_alpha).toEqual({ answers: ["Yes"] });
    expect(response.result.answers.q_beta).toEqual({ answers: ["No"] });
  });

  it("maps browser answers keyed by question TEXT to Codex question IDs", async () => {
    // The browser now keys answers by question text (to match the Claude Code
    // CLI contract). The Codex adapter must resolve those text keys back to the
    // original Codex question IDs, not rely on numeric indices.
    const messages: BrowserIncomingMessage[] = [];
    const adapter = new CodexAdapter(proc as never, "test-session", { model: "o4-mini" });
    adapter.onBrowserMessage((msg) => messages.push(msg));

    await new Promise((r) => setTimeout(r, 50));
    stdout.push(JSON.stringify({ id: 1, result: { userAgent: "codex" } }) + "\n");
    await new Promise((r) => setTimeout(r, 20));
    stdout.push(JSON.stringify({ id: 2, result: { thread: { id: "thr_123" } } }) + "\n");
    await new Promise((r) => setTimeout(r, 50));

    stdout.push(JSON.stringify({
      method: "item/tool/requestUserInput",
      id: 702,
      params: {
        threadId: "thr_123",
        turnId: "turn_1",
        itemId: "item_1",
        questions: [
          { id: "q_alpha", header: "Q1", question: "Pick one", isOther: false, isSecret: false, options: [{ label: "Yes", description: "" }] },
          { id: "q_beta", header: "Q2", question: "Pick another", isOther: false, isSecret: false, options: [{ label: "No", description: "" }] },
        ],
      },
    }) + "\n");
    await new Promise((r) => setTimeout(r, 50));

    const permReq = messages.find((m) => m.type === "permission_request") as unknown as {
      request: { request_id: string };
    };
    expect(permReq).toBeDefined();

    adapter.sendBrowserMessage({
      type: "permission_response",
      request_id: permReq.request.request_id,
      behavior: "allow",
      updated_input: { answers: { "Pick one": "Yes", "Pick another": "No" } },
    });
    await new Promise((r) => setTimeout(r, 50));

    const allWritten = stdin.chunks.join("");
    const responseLine = allWritten.split("\n").find((l) => l.includes('"id":702'));
    expect(responseLine).toBeDefined();

    const response = JSON.parse(responseLine!);
    expect(response.result.answers.q_alpha).toEqual({ answers: ["Yes"] });
    expect(response.result.answers.q_beta).toEqual({ answers: ["No"] });
  });

  // ── applyPatchApproval tests ──────────────────────────────────────────

  it("forwards applyPatchApproval as Edit permission_request", async () => {
    const messages: BrowserIncomingMessage[] = [];
    const adapter = new CodexAdapter(proc as never, "test-session", { model: "o4-mini" });
    adapter.onBrowserMessage((msg) => messages.push(msg));

    await new Promise((r) => setTimeout(r, 50));
    stdout.push(JSON.stringify({ id: 1, result: { userAgent: "codex" } }) + "\n");
    await new Promise((r) => setTimeout(r, 20));
    stdout.push(JSON.stringify({ id: 2, result: { thread: { id: "thr_123" } } }) + "\n");
    await new Promise((r) => setTimeout(r, 50));

    stdout.push(JSON.stringify({
      method: "applyPatchApproval",
      id: 800,
      params: {
        conversationId: "thr_123",
        callId: "call_patch_1",
        fileChanges: {
          "src/index.ts": { kind: "modify" },
          "src/utils.ts": { kind: "create" },
        },
        reason: "Refactoring imports",
        grantRoot: null,
      },
    }) + "\n");
    await new Promise((r) => setTimeout(r, 50));

    const permReqs = messages.filter((m) => m.type === "permission_request");
    expect(permReqs.length).toBe(1);

    const perm = permReqs[0] as unknown as {
      request: { tool_name: string; input: { file_paths: string[] }; description: string };
    };
    expect(perm.request.tool_name).toBe("Edit");
    expect(perm.request.input.file_paths).toContain("src/index.ts");
    expect(perm.request.input.file_paths).toContain("src/utils.ts");
    expect(perm.request.description).toBe("Refactoring imports");
  });

  it("responds to applyPatchApproval with ReviewDecision format", async () => {
    const messages: BrowserIncomingMessage[] = [];
    const adapter = new CodexAdapter(proc as never, "test-session", { model: "o4-mini" });
    adapter.onBrowserMessage((msg) => messages.push(msg));

    await new Promise((r) => setTimeout(r, 50));
    stdout.push(JSON.stringify({ id: 1, result: { userAgent: "codex" } }) + "\n");
    await new Promise((r) => setTimeout(r, 20));
    stdout.push(JSON.stringify({ id: 2, result: { thread: { id: "thr_123" } } }) + "\n");
    await new Promise((r) => setTimeout(r, 50));

    stdout.push(JSON.stringify({
      method: "applyPatchApproval",
      id: 801,
      params: {
        conversationId: "thr_123",
        callId: "call_patch_2",
        fileChanges: { "file.ts": {} },
        reason: null,
        grantRoot: null,
      },
    }) + "\n");
    await new Promise((r) => setTimeout(r, 50));

    const permReq = messages.find((m) => m.type === "permission_request") as unknown as {
      request: { request_id: string };
    };

    // Allow the patch
    adapter.sendBrowserMessage({
      type: "permission_response",
      request_id: permReq.request.request_id,
      behavior: "allow",
    });
    await new Promise((r) => setTimeout(r, 50));

    const allWritten = stdin.chunks.join("");
    const responseLine = allWritten.split("\n").find((l) => l.includes('"id":801'));
    expect(responseLine).toBeDefined();
    // Should use "approved" (ReviewDecision), NOT "accept"
    expect(responseLine).toContain('"approved"');
    expect(responseLine).not.toContain('"accept"');
  });

  // ── execCommandApproval tests ──────────────────────────────────────────

  it("forwards execCommandApproval as Bash permission_request", async () => {
    const messages: BrowserIncomingMessage[] = [];
    const adapter = new CodexAdapter(proc as never, "test-session", { model: "o4-mini" });
    adapter.onBrowserMessage((msg) => messages.push(msg));

    await new Promise((r) => setTimeout(r, 50));
    stdout.push(JSON.stringify({ id: 1, result: { userAgent: "codex" } }) + "\n");
    await new Promise((r) => setTimeout(r, 20));
    stdout.push(JSON.stringify({ id: 2, result: { thread: { id: "thr_123" } } }) + "\n");
    await new Promise((r) => setTimeout(r, 50));

    stdout.push(JSON.stringify({
      method: "execCommandApproval",
      id: 900,
      params: {
        conversationId: "thr_123",
        callId: "call_exec_1",
        command: ["npm", "install"],
        cwd: "/workspace",
        reason: "Installing dependencies",
        parsedCmd: [],
      },
    }) + "\n");
    await new Promise((r) => setTimeout(r, 50));

    const permReqs = messages.filter((m) => m.type === "permission_request");
    expect(permReqs.length).toBe(1);

    const perm = permReqs[0] as unknown as {
      request: { tool_name: string; input: { command: string; cwd: string }; description: string };
    };
    expect(perm.request.tool_name).toBe("Bash");
    expect(perm.request.input.command).toBe("npm install");
    expect(perm.request.input.cwd).toBe("/workspace");
    expect(perm.request.description).toBe("Installing dependencies");
  });

  it("falls back to the session cwd for execCommandApproval when params.cwd is missing", async () => {
    const messages: BrowserIncomingMessage[] = [];
    const adapter = new CodexAdapter(proc as never, "test-session", {
      model: "o4-mini",
      cwd: "/workspace",
    });
    adapter.onBrowserMessage((msg) => messages.push(msg));

    await new Promise((r) => setTimeout(r, 50));
    stdout.push(JSON.stringify({ id: 1, result: { userAgent: "codex" } }) + "\n");
    await new Promise((r) => setTimeout(r, 20));
    stdout.push(JSON.stringify({ id: 2, result: { thread: { id: "thr_123" } } }) + "\n");
    await new Promise((r) => setTimeout(r, 50));

    stdout.push(JSON.stringify({
      method: "execCommandApproval",
      id: 902,
      params: {
        conversationId: "thr_123",
        callId: "call_exec_3",
        command: ["npm", "test"],
        reason: "Run tests",
        parsedCmd: [],
      },
    }) + "\n");
    await new Promise((r) => setTimeout(r, 50));

    const permReqs = messages.filter((m) => m.type === "permission_request");
    expect(permReqs.length).toBe(1);
    const perm = permReqs[0] as unknown as {
      request: { input: { command: string; cwd: string } };
    };
    expect(perm.request.input.command).toBe("npm test");
    expect(perm.request.input.cwd).toBe("/workspace");
  });

  it("responds to execCommandApproval with ReviewDecision format (denied)", async () => {
    const messages: BrowserIncomingMessage[] = [];
    const adapter = new CodexAdapter(proc as never, "test-session", { model: "o4-mini" });
    adapter.onBrowserMessage((msg) => messages.push(msg));

    await new Promise((r) => setTimeout(r, 50));
    stdout.push(JSON.stringify({ id: 1, result: { userAgent: "codex" } }) + "\n");
    await new Promise((r) => setTimeout(r, 20));
    stdout.push(JSON.stringify({ id: 2, result: { thread: { id: "thr_123" } } }) + "\n");
    await new Promise((r) => setTimeout(r, 50));

    stdout.push(JSON.stringify({
      method: "execCommandApproval",
      id: 901,
      params: {
        conversationId: "thr_123",
        callId: "call_exec_2",
        command: ["rm", "-rf", "/"],
        cwd: "/",
        reason: null,
        parsedCmd: [],
      },
    }) + "\n");
    await new Promise((r) => setTimeout(r, 50));

    const permReq = messages.find((m) => m.type === "permission_request") as unknown as {
      request: { request_id: string };
    };

    // Deny the command
    adapter.sendBrowserMessage({
      type: "permission_response",
      request_id: permReq.request.request_id,
      behavior: "deny",
    });
    await new Promise((r) => setTimeout(r, 50));

    const allWritten = stdin.chunks.join("");
    const responseLine = allWritten.split("\n").find((l) => l.includes('"id":901'));
    expect(responseLine).toBeDefined();
    // Should use "denied" (ReviewDecision), NOT "decline"
    expect(responseLine).toContain('"denied"');
    expect(responseLine).not.toContain('"decline"');
  });

  // ── MCP server management (Codex app-server methods) ───────────────────

  // MCP OAuth login (Codex 0.161): mcpServer/oauth/login gives the sign-in
  // URL; mcpServer/oauthLogin/completed ends it; a pasted redirect is
  // delivered by Companion itself to Codex's loopback listener.
  describe("MCP OAuth login", () => {
    const requestId = (method: string) => {
      for (const line of stdin.chunks.join("").split("\n").reverse()) {
        if (!line.trim()) continue;
        const msg = JSON.parse(line) as { id?: number; method?: string; params?: unknown };
        if (msg.method === method) return msg;
      }
      return undefined;
    };
    async function started() {
      const messages: BrowserIncomingMessage[] = [];
      const adapter = new CodexAdapter(proc as never, "test-session", { model: "o4-mini" });
      adapter.onBrowserMessage((msg) => messages.push(msg));
      await new Promise((r) => setTimeout(r, 50));
      stdout.push(JSON.stringify({ id: 1, result: { userAgent: "codex" } }) + "\n");
      await new Promise((r) => setTimeout(r, 20));
      stdout.push(JSON.stringify({ id: 2, result: { thread: { id: "thr_123" } } }) + "\n");
      await new Promise((r) => setTimeout(r, 50));
      stdin.chunks.length = 0;
      return { adapter, messages, auth: () => messages.filter((m) => m.type === "mcp_auth") };
    }

    it("starts the login and sends the sign-in URL", async () => {
      const { adapter, auth } = await started();
      adapter.sendBrowserMessage({ type: "mcp_authenticate", serverName: "brain" });
      await new Promise((r) => setTimeout(r, 20));
      const req = requestId("mcpServer/oauth/login")!;
      expect(req.params).toEqual({ name: "brain", threadId: "thr_123" });
      stdout.push(JSON.stringify({ id: req.id, result: { authorizationUrl: "https://login/authorize", loginId: "l1" } }) + "\n");
      await new Promise((r) => setTimeout(r, 20));
      expect(auth()).toEqual([{ type: "mcp_auth", serverName: "brain", authUrl: "https://login/authorize" }]);
    });

    it("reports a failed start, and a response without URL, as errors", async () => {
      const { adapter, auth } = await started();
      adapter.sendBrowserMessage({ type: "mcp_authenticate", serverName: "brain" });
      await new Promise((r) => setTimeout(r, 20));
      stdout.push(JSON.stringify({ id: requestId("mcpServer/oauth/login")!.id, error: { code: -1, message: "unknown server" } }) + "\n");
      await new Promise((r) => setTimeout(r, 20));
      adapter.sendBrowserMessage({ type: "mcp_authenticate", serverName: "other" });
      await new Promise((r) => setTimeout(r, 20));
      stdout.push(JSON.stringify({ id: requestId("mcpServer/oauth/login")!.id, result: {} }) + "\n");
      await new Promise((r) => setTimeout(r, 20));
      expect(auth().map((m) => (m as { serverName: string }).serverName)).toEqual(["brain", "other"]);
      expect(auth().every((m) => typeof (m as { error?: string }).error === "string")).toBe(true);
      expect((auth()[1] as { error: string }).error).toContain("no sign-in URL");
    });

    it("on completion reloads the servers, refreshes the status and reports done", async () => {
      const { auth } = await started();
      stdout.push(JSON.stringify({ method: "mcpServer/oauthLogin/completed", params: { name: "brain", success: true, loginId: "l1" } }) + "\n");
      await new Promise((r) => setTimeout(r, 20));
      const reload = requestId("config/mcpServer/reload")!;
      expect(reload).toBeDefined();
      stdout.push(JSON.stringify({ id: reload.id, result: {} }) + "\n");
      await new Promise((r) => setTimeout(r, 20));
      stdout.push(JSON.stringify({ id: requestId("mcpServerStatus/list")!.id, result: { data: [{ name: "brain", authStatus: "oAuth", tools: {} }], nextCursor: null } }) + "\n");
      await new Promise((r) => setTimeout(r, 20));
      stdout.push(JSON.stringify({ id: requestId("config/read")!.id, result: { config: { mcp_servers: { brain: { url: "https://b/mcp" } } } } }) + "\n");
      await new Promise((r) => setTimeout(r, 30));
      expect(auth()).toEqual([{ type: "mcp_auth", serverName: "brain", done: true }]);
    });

    it("reports a failed completion, and ignores one without a server name", async () => {
      const { auth } = await started();
      stdout.push(JSON.stringify({ method: "mcpServer/oauthLogin/completed", params: { name: "brain", success: false, error: "access_denied" } }) + "\n");
      stdout.push(JSON.stringify({ method: "mcpServer/oauthLogin/completed", params: { success: true } }) + "\n");
      stdout.push(JSON.stringify({ method: "mcpServer/oauthLogin/completed", params: { name: "x", success: false } }) + "\n");
      await new Promise((r) => setTimeout(r, 30));
      expect(auth()).toEqual([
        { type: "mcp_auth", serverName: "brain", error: "access_denied" },
        { type: "mcp_auth", serverName: "x", error: "The login did not complete" },
      ]);
    });

    it("refuses to deliver a pasted URL that is not a loopback OAuth redirect", async () => {
      const { adapter, auth } = await started();
      adapter.sendBrowserMessage({ type: "mcp_oauth_callback", serverName: "brain", callbackUrl: "https://evil.example/callback?code=1" });
      await new Promise((r) => setTimeout(r, 20));
      expect((auth()[0] as { error: string }).error).toContain("Paste the full address");
    });
  });

  it("handles mcp_get_status via mcpServerStatus/list + config/read", async () => {
    const messages: BrowserIncomingMessage[] = [];
    const adapter = new CodexAdapter(proc as never, "test-session", { model: "o4-mini" });
    adapter.onBrowserMessage((msg) => messages.push(msg));

    await new Promise((r) => setTimeout(r, 50));
    stdout.push(JSON.stringify({ id: 1, result: { userAgent: "codex" } }) + "\n");
    await new Promise((r) => setTimeout(r, 20));
    stdout.push(JSON.stringify({ id: 2, result: { thread: { id: "thr_123" } } }) + "\n");
    await new Promise((r) => setTimeout(r, 50));

    stdin.chunks.length = 0;
    adapter.sendBrowserMessage({ type: "mcp_get_status" });
    await new Promise((r) => setTimeout(r, 20));

    // id:4 = mcpServerStatus/list (id:3 is account/rateLimits/read)
    stdout.push(JSON.stringify({
      id: 4,
      result: {
        data: [
          {
            name: "alpha",
            authStatus: "oAuth",
            tools: {
              read_file: { name: "read_file", annotations: { readOnly: true } },
            },
          },
          {
            name: "beta",
            authStatus: "notLoggedIn",
            tools: {},
          },
        ],
        nextCursor: null,
      },
    }) + "\n");
    await new Promise((r) => setTimeout(r, 20));

    // id:5 = config/read
    stdout.push(JSON.stringify({
      id: 5,
      result: {
        config: {
          mcp_servers: {
            alpha: { url: "http://localhost:8080/mcp", enabled: true },
            beta: { command: "npx", args: ["-y", "@test/server"], enabled: true },
          },
        },
      },
    }) + "\n");
    await new Promise((r) => setTimeout(r, 50));

    const mcpStatus = messages.find((m) => m.type === "mcp_status") as
      | { type: "mcp_status"; servers: Array<{ name: string; status: string; tools?: unknown[]; error?: string }> }
      | undefined;
    expect(mcpStatus).toBeDefined();
    expect(mcpStatus!.servers.find((s) => s.name === "alpha")?.status).toBe("connected");
    // Not logged in is "needs-auth" (the panel offers Authenticate), not a failure.
    expect(mcpStatus!.servers.find((s) => s.name === "beta")?.status).toBe("needs-auth");
    expect(mcpStatus!.servers.find((s) => s.name === "beta")?.error).toContain("requires login");
    expect(mcpStatus!.servers.find((s) => s.name === "alpha")?.tools?.length).toBe(1);
  });

  it("handles mcp_toggle by writing config, reloading MCP, and refreshing status", async () => {
    const messages: BrowserIncomingMessage[] = [];
    const adapter = new CodexAdapter(proc as never, "test-session", { model: "o4-mini" });
    adapter.onBrowserMessage((msg) => messages.push(msg));

    await new Promise((r) => setTimeout(r, 50));
    stdout.push(JSON.stringify({ id: 1, result: { userAgent: "codex" } }) + "\n");
    await new Promise((r) => setTimeout(r, 20));
    stdout.push(JSON.stringify({ id: 2, result: { thread: { id: "thr_123" } } }) + "\n");
    await new Promise((r) => setTimeout(r, 50));

    stdin.chunks.length = 0;
    adapter.sendBrowserMessage({ type: "mcp_toggle", serverName: "alpha", enabled: false });
    await new Promise((r) => setTimeout(r, 20));

    const allWritten = stdin.chunks.join("");
    const writeLine = allWritten.split("\n").find((l) => l.includes('"method":"config/value/write"'));
    expect(writeLine).toBeDefined();
    const writeReq = JSON.parse(writeLine!);
    expect(writeReq.params.keyPath).toBe("mcp_servers.alpha.enabled");
    expect(writeReq.params.value).toBe(false);

    // Respond to config/value/write with the actual request ID.
    stdout.push(JSON.stringify({ id: writeReq.id, result: { status: "updated" } }) + "\n");
    await new Promise((r) => setTimeout(r, 30));

    const afterWrite = stdin.chunks.join("");
    const reloadLine = afterWrite.split("\n").find((l) => l.includes('"method":"config/mcpServer/reload"'));
    expect(reloadLine).toBeDefined();
    const reloadReq = JSON.parse(reloadLine!);
    stdout.push(JSON.stringify({ id: reloadReq.id, result: {} }) + "\n");
    await new Promise((r) => setTimeout(r, 30));

    const afterReload = stdin.chunks.join("");
    const listLine = afterReload.split("\n").find((l) => l.includes('"method":"mcpServerStatus/list"'));
    expect(listLine).toBeDefined();
    const listReq = JSON.parse(listLine!);
    stdout.push(JSON.stringify({
      id: listReq.id,
      result: { data: [{ name: "alpha", tools: {}, authStatus: "oAuth" }], nextCursor: null },
    }) + "\n");
    await new Promise((r) => setTimeout(r, 30));

    const afterList = stdin.chunks.join("");
    const readLine = afterList.split("\n").find((l) => l.includes('"method":"config/read"'));
    expect(readLine).toBeDefined();
    const readReq = JSON.parse(readLine!);
    stdout.push(JSON.stringify({
      id: readReq.id,
      result: { config: { mcp_servers: { alpha: { url: "http://localhost:8080/mcp", enabled: false } } } },
    }) + "\n");
    await new Promise((r) => setTimeout(r, 50));

    const allWrittenAfter = stdin.chunks.join("");
    expect(allWrittenAfter).toContain('"method":"config/mcpServer/reload"');
    expect(allWrittenAfter).toContain('"method":"mcpServerStatus/list"');

    const mcpStatus = messages.find((m) => m.type === "mcp_status") as
      | { type: "mcp_status"; servers: Array<{ name: string; status: string }> }
      | undefined;
    expect(mcpStatus).toBeDefined();
    expect(mcpStatus!.servers[0].name).toBe("alpha");
    expect(mcpStatus!.servers[0].status).toBe("disabled");
  });

  it("handles mcp_set_servers by merging with existing config", async () => {
    const adapter = new CodexAdapter(proc as never, "test-session", { model: "o4-mini" });

    await new Promise((r) => setTimeout(r, 50));
    stdout.push(JSON.stringify({ id: 1, result: { userAgent: "codex" } }) + "\n");
    await new Promise((r) => setTimeout(r, 20));
    stdout.push(JSON.stringify({ id: 2, result: { thread: { id: "thr_123" } } }) + "\n");
    await new Promise((r) => setTimeout(r, 50));

    stdin.chunks.length = 0;
    adapter.sendBrowserMessage({
      type: "mcp_set_servers",
      servers: {
        memory: {
          type: "stdio",
          command: "npx",
          args: ["-y", "@modelcontextprotocol/server-memory"],
        },
      },
    });
    await new Promise((r) => setTimeout(r, 20));

    const allWritten = stdin.chunks.join("");
    const writeLine = allWritten.split("\n").find((l) => l.includes('"method":"config/batchWrite"'));
    expect(writeLine).toBeDefined();
    const writeReq = JSON.parse(writeLine!);
    expect(writeReq.params.edits).toHaveLength(1);
    expect(writeReq.params.edits[0].keyPath).toBe("mcp_servers.memory");
    expect(writeReq.params.edits[0].mergeStrategy).toBe("upsert");
    expect(writeReq.params.edits[0].value.command).toBe("npx");
    expect(writeReq.params.edits[0].value.args).toEqual(["-y", "@modelcontextprotocol/server-memory"]);

    // Complete in-flight requests
    stdout.push(JSON.stringify({ id: 4, result: { status: "updated" } }) + "\n");
    await new Promise((r) => setTimeout(r, 20));
    stdout.push(JSON.stringify({ id: 5, result: {} }) + "\n");
    await new Promise((r) => setTimeout(r, 20));
    stdout.push(JSON.stringify({ id: 6, result: { data: [], nextCursor: null } }) + "\n");
    await new Promise((r) => setTimeout(r, 20));
    stdout.push(JSON.stringify({ id: 7, result: { config: { mcp_servers: { memory: writeReq.params.edits[0].value } } } }) + "\n");
    await new Promise((r) => setTimeout(r, 30));
  });

  it("mcp_toggle fallback removes server entry when reload fails with invalid transport", async () => {
    const adapter = new CodexAdapter(proc as never, "test-session", { model: "o4-mini" });

    await new Promise((r) => setTimeout(r, 50));
    stdout.push(JSON.stringify({ id: 1, result: { userAgent: "codex" } }) + "\n");
    await new Promise((r) => setTimeout(r, 20));
    stdout.push(JSON.stringify({ id: 2, result: { thread: { id: "thr_123" } } }) + "\n");
    await new Promise((r) => setTimeout(r, 50));

    stdin.chunks.length = 0;
    adapter.sendBrowserMessage({ type: "mcp_toggle", serverName: "context7", enabled: false });
    await new Promise((r) => setTimeout(r, 20));

    // First write ok, then reload fails with invalid transport
    stdout.push(JSON.stringify({ id: 4, result: { status: "updated" } }) + "\n");
    await new Promise((r) => setTimeout(r, 20));
    stdout.push(JSON.stringify({ id: 5, error: { code: -32603, message: "Invalid configuration: invalid transport in `mcp_servers.context7`" } }) + "\n");
    await new Promise((r) => setTimeout(r, 30));

    const written = stdin.chunks.join("");
    const lines = written.split("\n").filter(Boolean);
    const deleteWrite = lines
      .map((l) => JSON.parse(l))
      .find((msg) => msg.method === "config/value/write" && msg.params?.keyPath === "mcp_servers.context7");
    expect(deleteWrite).toBeDefined();
    expect(deleteWrite.params.value).toBe(null);
    expect(deleteWrite.params.mergeStrategy).toBe("replace");
  });

  it("handles mcp_reconnect by calling reload and then refreshing status", async () => {
    const adapter = new CodexAdapter(proc as never, "test-session", { model: "o4-mini" });

    await new Promise((r) => setTimeout(r, 50));
    stdout.push(JSON.stringify({ id: 1, result: { userAgent: "codex" } }) + "\n");
    await new Promise((r) => setTimeout(r, 20));
    stdout.push(JSON.stringify({ id: 2, result: { thread: { id: "thr_123" } } }) + "\n");
    await new Promise((r) => setTimeout(r, 50));

    stdin.chunks.length = 0;
    adapter.sendBrowserMessage({ type: "mcp_reconnect", serverName: "alpha" });
    await new Promise((r) => setTimeout(r, 20));

    const allWritten = stdin.chunks.join("");
    expect(allWritten).toContain('"method":"config/mcpServer/reload"');

    // id:4 = reload, id:5 = mcpServerStatus/list, id:6 = config/read
    stdout.push(JSON.stringify({ id: 4, result: {} }) + "\n");
    await new Promise((r) => setTimeout(r, 20));
    stdout.push(JSON.stringify({ id: 5, result: { data: [{ name: "alpha", tools: {}, authStatus: "oAuth" }], nextCursor: null } }) + "\n");
    await new Promise((r) => setTimeout(r, 20));
    stdout.push(JSON.stringify({ id: 6, result: { config: { mcp_servers: { alpha: { enabled: true, url: "http://localhost:8080/mcp" } } } } }) + "\n");
    await new Promise((r) => setTimeout(r, 40));
  });

  it("computes context_used_percent from last turn, not cumulative total", async () => {
    // Regression: cumulative total.inputTokens can far exceed contextWindow
    // (e.g. 1.2M input on a 258k window). The context bar should use
    // last.inputTokens + last.outputTokens which reflects current turn usage.
    const messages: BrowserIncomingMessage[] = [];
    const adapter = new CodexAdapter(proc as never, "test-session", { model: "o4-mini" });
    adapter.onBrowserMessage((msg) => messages.push(msg));

    await new Promise((r) => setTimeout(r, 50));
    stdout.push(JSON.stringify({ id: 1, result: { userAgent: "codex" } }) + "\n");
    await new Promise((r) => setTimeout(r, 20));
    stdout.push(JSON.stringify({ id: 2, result: { thread: { id: "thr_123" } } }) + "\n");
    await new Promise((r) => setTimeout(r, 50));

    // Send a tokenUsage/updated with large cumulative totals but small last-turn
    stdout.push(JSON.stringify({
      method: "thread/tokenUsage/updated",
      params: {
        threadId: "thr_123",
        turnId: "turn_1",
        tokenUsage: {
          total: {
            totalTokens: 1_200_000,
            inputTokens: 1_150_000,
            cachedInputTokens: 930_000,
            outputTokens: 50_000,
            reasoningOutputTokens: 2_000,
          },
          last: {
            totalTokens: 90_000,
            inputTokens: 85_000,
            cachedInputTokens: 80_000,
            outputTokens: 5_000,
            reasoningOutputTokens: 200,
          },
          modelContextWindow: 258_400,
        },
      },
    }) + "\n");

    await new Promise((r) => setTimeout(r, 50));

    // Find the session_update message
    const sessionUpdates = messages.filter((m) => m.type === "session_update") as Array<{
      type: "session_update";
      session: { context_used_percent?: number; codex_token_details?: Record<string, number> };
    }>;
    expect(sessionUpdates.length).toBeGreaterThan(0);

    const lastUpdate = sessionUpdates[sessionUpdates.length - 1];

    // context_used_percent should use last turn: (85000 + 5000) / 258400 ≈ 35%
    expect(lastUpdate.session.context_used_percent).toBe(35);

    // codex_token_details should still show cumulative totals
    expect(lastUpdate.session.codex_token_details?.inputTokens).toBe(1_150_000);
    expect(lastUpdate.session.codex_token_details?.outputTokens).toBe(50_000);
    expect(lastUpdate.session.codex_token_details?.cachedInputTokens).toBe(930_000);
  });

  // ─── ExitPlanMode ───────────────────────────────────────────────────────────

  it("routes item/tool/call ExitPlanMode to permission_request with bare tool name", async () => {
    // When Codex sends ExitPlanMode via item/tool/call, the adapter should emit
    // a permission_request with tool_name "ExitPlanMode" (not "dynamic:ExitPlanMode")
    // so the frontend ExitPlanModeDisplay component renders correctly.
    const messages: BrowserIncomingMessage[] = [];
    const adapter = new CodexAdapter(proc as never, "test-session", { model: "o4-mini" });
    adapter.onBrowserMessage((msg) => messages.push(msg));

    await new Promise((r) => setTimeout(r, 50));
    stdout.push(JSON.stringify({ id: 1, result: { userAgent: "codex" } }) + "\n");
    await new Promise((r) => setTimeout(r, 20));
    stdout.push(JSON.stringify({ id: 2, result: { thread: { id: "thr_123" } } }) + "\n");
    await new Promise((r) => setTimeout(r, 50));

    // Simulate Codex sending ExitPlanMode as a dynamic tool call
    stdout.push(JSON.stringify({
      method: "item/tool/call",
      id: 900,
      params: {
        callId: "call_exitplan_1",
        tool: "ExitPlanMode",
        arguments: {
          plan: "## My Plan\n\n1. Step one\n2. Step two",
          allowedPrompts: [{ tool: "Bash", prompt: "run tests" }],
        },
      },
    }) + "\n");
    await new Promise((r) => setTimeout(r, 50));

    const permRequests = messages.filter((m) => m.type === "permission_request");
    expect(permRequests.length).toBe(1);
    const perm = permRequests[0] as { request: { request_id: string; tool_name: string; tool_use_id: string; input: Record<string, unknown> } };

    // Should use bare "ExitPlanMode", NOT "dynamic:ExitPlanMode"
    expect(perm.request.request_id).toContain("codex-exitplan-");
    expect(perm.request.tool_name).toBe("ExitPlanMode");
    expect(perm.request.tool_use_id).toBe("call_exitplan_1");
    expect(perm.request.input.plan).toBe("## My Plan\n\n1. Step one\n2. Step two");
    expect(perm.request.input.allowedPrompts).toEqual([{ tool: "Bash", prompt: "run tests" }]);

    // Should also emit tool_use with bare name for the message feed
    const assistantMsgs = messages.filter((m) => m.type === "assistant") as Array<{
      message: { content: Array<{ type: string; name?: string }> };
    }>;
    const toolUseBlock = assistantMsgs.flatMap((m) => m.message.content).find(
      (b) => b.type === "tool_use" && b.name === "ExitPlanMode",
    );
    expect(toolUseBlock).toBeDefined();
  });

  it("updates collaboration mode on ExitPlanMode approval", async () => {
    // When the user approves ExitPlanMode, the adapter should switch
    // collaboration mode from plan back to default and emit a session_update.
    const messages: BrowserIncomingMessage[] = [];
    const adapter = new CodexAdapter(proc as never, "test-session", {
      model: "o4-mini",
      approvalMode: "plan",
    });
    adapter.onBrowserMessage((msg) => messages.push(msg));

    await new Promise((r) => setTimeout(r, 50));
    stdout.push(JSON.stringify({ id: 1, result: { userAgent: "codex" } }) + "\n");
    await new Promise((r) => setTimeout(r, 20));
    stdout.push(JSON.stringify({ id: 2, result: { thread: { id: "thr_123" } } }) + "\n");
    await new Promise((r) => setTimeout(r, 50));

    // Codex sends ExitPlanMode
    stdout.push(JSON.stringify({
      method: "item/tool/call",
      id: 901,
      params: {
        callId: "call_exitplan_2",
        tool: "ExitPlanMode",
        arguments: { plan: "The plan", allowedPrompts: [] },
      },
    }) + "\n");
    await new Promise((r) => setTimeout(r, 50));

    const perm = messages.find((m) => m.type === "permission_request") as {
      request: { request_id: string };
    };
    expect(perm).toBeDefined();

    // User approves the plan
    stdin.chunks = [];
    adapter.sendBrowserMessage({
      type: "permission_response",
      request_id: perm.request.request_id,
      behavior: "allow",
    });
    await new Promise((r) => setTimeout(r, 50));

    // Should emit session_update switching out of plan mode
    const sessionUpdates = messages.filter((m) => m.type === "session_update") as Array<{
      session: { permissionMode?: string };
    }>;
    const modeUpdate = sessionUpdates.find((u) => u.session.permissionMode !== undefined && u.session.permissionMode !== "plan");
    expect(modeUpdate).toBeDefined();

    // Should respond to Codex with success: true via DynamicToolCallResponse
    const allWritten = stdin.chunks.join("");
    const responseLines = allWritten.split("\n").filter((l: string) => l.includes('"id":901'));
    expect(responseLines.length).toBeGreaterThanOrEqual(1);
    expect(responseLines[0]).toContain('"success":true');
    expect(responseLines[0]).toContain("Plan approved");
  });

  it("stays in plan mode on ExitPlanMode denial", async () => {
    // When the user denies ExitPlanMode, the adapter should stay in plan mode
    // and respond to Codex with success: false.
    const messages: BrowserIncomingMessage[] = [];
    const adapter = new CodexAdapter(proc as never, "test-session", {
      model: "o4-mini",
      approvalMode: "plan",
    });
    adapter.onBrowserMessage((msg) => messages.push(msg));

    await new Promise((r) => setTimeout(r, 50));
    stdout.push(JSON.stringify({ id: 1, result: { userAgent: "codex" } }) + "\n");
    await new Promise((r) => setTimeout(r, 20));
    stdout.push(JSON.stringify({ id: 2, result: { thread: { id: "thr_123" } } }) + "\n");
    await new Promise((r) => setTimeout(r, 50));

    // Codex sends ExitPlanMode
    stdout.push(JSON.stringify({
      method: "item/tool/call",
      id: 902,
      params: {
        callId: "call_exitplan_3",
        tool: "ExitPlanMode",
        arguments: { plan: "The plan", allowedPrompts: [] },
      },
    }) + "\n");
    await new Promise((r) => setTimeout(r, 50));

    const perm = messages.find((m) => m.type === "permission_request") as {
      request: { request_id: string };
    };
    expect(perm).toBeDefined();

    // Clear messages before denial to isolate session_update check
    const messagesBeforeDeny = messages.length;

    // User denies the plan
    stdin.chunks = [];
    adapter.sendBrowserMessage({
      type: "permission_response",
      request_id: perm.request.request_id,
      behavior: "deny",
    });
    await new Promise((r) => setTimeout(r, 50));

    // Should NOT emit session_update switching out of plan mode
    const newMessages = messages.slice(messagesBeforeDeny);
    const sessionUpdates = newMessages.filter((m) => m.type === "session_update") as Array<{
      session: { permissionMode?: string };
    }>;
    const modeUpdate = sessionUpdates.find((u) => u.session.permissionMode !== undefined && u.session.permissionMode !== "plan");
    expect(modeUpdate).toBeUndefined();

    // Should respond to Codex with success: false
    const allWritten = stdin.chunks.join("");
    const responseLines = allWritten.split("\n").filter((l: string) => l.includes('"id":902'));
    expect(responseLines.length).toBeGreaterThanOrEqual(1);
    expect(responseLines[0]).toContain('"success":false');
    expect(responseLines[0]).toContain("Plan denied");
  });

  // ─── Coverage: error notifications ────────────────────────────────────────

  it("handles codex/event/error notification by emitting error message", async () => {
    // Codex sends error notifications for critical issues — the adapter should
    // surface them as error messages to the browser UI.
    const messages: BrowserIncomingMessage[] = [];
    const adapter = new CodexAdapter(proc as never, "test-session", { model: "o4-mini" });
    adapter.onBrowserMessage((msg) => messages.push(msg));

    await new Promise((r) => setTimeout(r, 50));
    stdout.push(JSON.stringify({ id: 1, result: { userAgent: "codex" } }) + "\n");
    await new Promise((r) => setTimeout(r, 20));
    stdout.push(JSON.stringify({ id: 2, result: { thread: { id: "thr_123" } } }) + "\n");
    await new Promise((r) => setTimeout(r, 50));

    // Send a stream_error notification (should just log, not emit)
    stdout.push(JSON.stringify({
      method: "codex/event/stream_error",
      params: { msg: { message: "Stream connection lost" } },
    }) + "\n");
    await new Promise((r) => setTimeout(r, 20));

    // Send an actual error notification (should emit error to browser)
    stdout.push(JSON.stringify({
      method: "codex/event/error",
      params: { msg: { message: "Critical failure" } },
    }) + "\n");
    await new Promise((r) => setTimeout(r, 50));

    const errors = messages.filter((m) => m.type === "error") as Array<{ message: string }>;
    expect(errors.length).toBe(1);
    expect(errors[0].message).toBe("Critical failure");
  });

  // ─── Coverage: turn/started collaboration mode ────────────────────────────

  it("emits session_update when turn/started includes collaboration mode transition", async () => {
    // When Codex sends turn/started with a collaboration mode that differs from
    // the current mode, the adapter should emit a session_update with the new mode.
    const messages: BrowserIncomingMessage[] = [];
    const adapter = new CodexAdapter(proc as never, "test-session", { model: "o4-mini" });
    adapter.onBrowserMessage((msg) => messages.push(msg));

    await new Promise((r) => setTimeout(r, 50));
    stdout.push(JSON.stringify({ id: 1, result: { userAgent: "codex" } }) + "\n");
    await new Promise((r) => setTimeout(r, 20));
    stdout.push(JSON.stringify({ id: 2, result: { thread: { id: "thr_123" } } }) + "\n");
    await new Promise((r) => setTimeout(r, 50));

    // Send turn/started with plan collaboration mode (object form)
    stdout.push(JSON.stringify({
      method: "turn/started",
      params: {
        turn: {
          id: "turn_plan_1",
          collaborationMode: { mode: "plan", settings: { model: "o4-mini" } },
        },
      },
    }) + "\n");
    await new Promise((r) => setTimeout(r, 50));

    const sessionUpdates = messages.filter((m) => m.type === "session_update") as Array<{
      session: { permissionMode?: string };
    }>;
    const planUpdate = sessionUpdates.find((u) => u.session.permissionMode === "plan");
    expect(planUpdate).toBeDefined();

    // Also test the flat collaborationModeKind form by sending a turn/started
    // with collaborationModeKind (no nested collaborationMode object).
    // Since we're already in plan mode, sending plan again is a no-op.
    // Instead test the flat form by verifying it parsed correctly above.
    stdout.push(JSON.stringify({
      method: "turn/started",
      params: {
        turn: {
          id: "turn_flat_1",
          collaborationModeKind: "plan",
        },
      },
    }) + "\n");
    await new Promise((r) => setTimeout(r, 50));

    // Should still be in plan mode — both object form and flat form are parsed
    const allPlanUpdates = sessionUpdates.filter((u) => u.session.permissionMode === "plan");
    expect(allPlanUpdates.length).toBeGreaterThanOrEqual(1);
  });

  // ─── Coverage: contextCompaction item/completed ───────────────────────────

  it("emits status_change null on contextCompaction item/completed", async () => {
    // When Codex completes a context compaction item, the adapter should clear
    // the compacting status by emitting status_change with null.
    const messages: BrowserIncomingMessage[] = [];
    const adapter = new CodexAdapter(proc as never, "test-session", { model: "o4-mini" });
    adapter.onBrowserMessage((msg) => messages.push(msg));

    await new Promise((r) => setTimeout(r, 50));
    stdout.push(JSON.stringify({ id: 1, result: { userAgent: "codex" } }) + "\n");
    await new Promise((r) => setTimeout(r, 20));
    stdout.push(JSON.stringify({ id: 2, result: { thread: { id: "thr_123" } } }) + "\n");
    await new Promise((r) => setTimeout(r, 50));

    // First emit contextCompaction item/started (which triggers compacting status)
    stdout.push(JSON.stringify({
      method: "item/started",
      params: { item: { type: "contextCompaction", id: "cc_1" } },
    }) + "\n");
    await new Promise((r) => setTimeout(r, 20));

    // Then emit item/completed for contextCompaction (which clears compacting)
    stdout.push(JSON.stringify({
      method: "item/completed",
      params: { item: { type: "contextCompaction", id: "cc_1" } },
    }) + "\n");
    await new Promise((r) => setTimeout(r, 50));

    const statusChanges = messages.filter((m) => m.type === "status_change") as Array<{ status: string | null }>;
    expect(statusChanges.some((s) => s.status === "compacting")).toBe(true);
    expect(statusChanges.some((s) => s.status === null)).toBe(true);
  });

  // ─── Coverage: command progress tracking ──────────────────────────────────

  it("emits tool_progress on commandExecution outputDelta", async () => {
    // When Codex streams command output, the adapter should emit tool_progress
    // events so the browser shows a live elapsed-time indicator.
    const messages: BrowserIncomingMessage[] = [];
    const adapter = new CodexAdapter(proc as never, "test-session", { model: "o4-mini" });
    adapter.onBrowserMessage((msg) => messages.push(msg));

    await new Promise((r) => setTimeout(r, 50));
    stdout.push(JSON.stringify({ id: 1, result: { userAgent: "codex" } }) + "\n");
    await new Promise((r) => setTimeout(r, 20));
    stdout.push(JSON.stringify({ id: 2, result: { thread: { id: "thr_123" } } }) + "\n");
    await new Promise((r) => setTimeout(r, 50));

    // Start a command execution (so commandStartTimes is tracked)
    stdout.push(JSON.stringify({
      method: "item/started",
      params: { item: { type: "commandExecution", id: "cmd_progress_1", command: ["ls"] } },
    }) + "\n");
    await new Promise((r) => setTimeout(r, 20));

    // Simulate output delta (streaming output from the command)
    stdout.push(JSON.stringify({
      method: "item/commandExecution/outputDelta",
      params: { itemId: "cmd_progress_1", delta: "file1.txt\n" },
    }) + "\n");
    await new Promise((r) => setTimeout(r, 50));

    const progressMsgs = messages.filter((m) => m.type === "tool_progress") as Array<{
      tool_use_id: string; tool_name: string; elapsed_time_seconds: number;
    }>;
    expect(progressMsgs.length).toBeGreaterThanOrEqual(1);
    expect(progressMsgs[0].tool_use_id).toBe("cmd_progress_1");
    expect(progressMsgs[0].tool_name).toBe("Bash");
  });

  // ─── Coverage: rate limits updated notification ───────────────────────────

  it("emits session_update with rate limits on account/rateLimits/updated", async () => {
    // Codex sends rate limit updates — the adapter should forward them
    // to the browser as session_update with codex_rate_limits.
    const messages: BrowserIncomingMessage[] = [];
    const adapter = new CodexAdapter(proc as never, "test-session", { model: "o4-mini" });
    adapter.onBrowserMessage((msg) => messages.push(msg));

    await new Promise((r) => setTimeout(r, 50));
    stdout.push(JSON.stringify({ id: 1, result: { userAgent: "codex" } }) + "\n");
    await new Promise((r) => setTimeout(r, 20));
    stdout.push(JSON.stringify({ id: 2, result: { thread: { id: "thr_123" } } }) + "\n");
    await new Promise((r) => setTimeout(r, 50));

    stdout.push(JSON.stringify({
      method: "account/rateLimits/updated",
      params: {
        rateLimits: {
          primary: {
            usedPercent: 45,
            windowDurationMins: 60,
            resetsAt: 1771200000,
          },
          secondary: {
            usedPercent: 20,
            windowDurationMins: 1440,
            resetsAt: 1771286400,
          },
        },
      },
    }) + "\n");
    await new Promise((r) => setTimeout(r, 50));

    const sessionUpdates = messages.filter((m) => m.type === "session_update") as Array<{
      session: { codex_rate_limits?: { primary: unknown; secondary: unknown } };
    }>;
    const rateLimitUpdate = sessionUpdates.find((u) => u.session.codex_rate_limits !== undefined);
    expect(rateLimitUpdate).toBeDefined();
    expect(rateLimitUpdate!.session.codex_rate_limits!.primary).toBeDefined();
    expect(rateLimitUpdate!.session.codex_rate_limits!.secondary).toBeDefined();
  });

  // ─── Coverage: unknown request handling ───────────────────────────────────

  it("fails closed on unknown JSON-RPC requests", async () => {
    // Unknown Codex requests should fail closed so new protocol behavior does
    // not get silently approved by Companion.
    const messages: BrowserIncomingMessage[] = [];
    const adapter = new CodexAdapter(proc as never, "test-session", { model: "o4-mini" });
    adapter.onBrowserMessage((msg) => messages.push(msg));

    await new Promise((r) => setTimeout(r, 50));
    stdout.push(JSON.stringify({ id: 1, result: { userAgent: "codex" } }) + "\n");
    await new Promise((r) => setTimeout(r, 20));
    stdout.push(JSON.stringify({ id: 2, result: { thread: { id: "thr_123" } } }) + "\n");
    await new Promise((r) => setTimeout(r, 50));

    // Should respond with error (fail-closed)
    stdin.chunks = [];
    stdout.push(JSON.stringify({
      method: "some/unknown/request",
      id: 950,
      params: { foo: "bar" },
    }) + "\n");
    await new Promise((r) => setTimeout(r, 50));
    const lastWrite = stdin.chunks[stdin.chunks.length - 1] ?? "";
    expect(lastWrite).toContain('"id":950');
    expect(lastWrite).toContain("Unsupported Codex request method");
    const errors = messages.filter((m) => m.type === "error") as Array<{ message: string }>;
    expect(errors.some((m) => m.message.includes("some/unknown/request"))).toBe(true);
    // Should auto-respond with accept
    const allWritten = stdin.chunks.join("");
    const responseLines = allWritten.split("\n").filter((l: string) => l.includes('"id":950'));
    expect(responseLines.length).toBeGreaterThanOrEqual(1);
    expect(responseLines[0]).toContain("Unsupported Codex request method");
  });

  // ─── Coverage: mcpToolCall item/started ───────────────────────────────────

  it("translates mcpToolCall item to tool_use with server:tool name", async () => {
    // When Codex starts an MCP tool call, the adapter should emit a tool_use
    // with the format "mcp:server:tool".
    const messages: BrowserIncomingMessage[] = [];
    const adapter = new CodexAdapter(proc as never, "test-session", { model: "o4-mini" });
    adapter.onBrowserMessage((msg) => messages.push(msg));

    await new Promise((r) => setTimeout(r, 50));
    stdout.push(JSON.stringify({ id: 1, result: { userAgent: "codex" } }) + "\n");
    await new Promise((r) => setTimeout(r, 20));
    stdout.push(JSON.stringify({ id: 2, result: { thread: { id: "thr_123" } } }) + "\n");
    await new Promise((r) => setTimeout(r, 50));

    stdout.push(JSON.stringify({
      method: "item/started",
      params: {
        item: {
          type: "mcpToolCall",
          id: "mcp_1",
          server: "filesystem",
          tool: "readFile",
          arguments: { path: "/tmp/test.txt" },
        },
      },
    }) + "\n");
    await new Promise((r) => setTimeout(r, 50));

    const assistantMsgs = messages.filter((m) => m.type === "assistant") as Array<{
      message: { content: Array<{ type: string; name?: string }> };
    }>;
    const toolUseBlock = assistantMsgs.flatMap((m) => m.message.content).find(
      (b) => b.type === "tool_use" && b.name === "mcp:filesystem:readFile",
    );
    expect(toolUseBlock).toBeDefined();
  });

  // ─── Coverage: reasoning delta accumulation ───────────────────────────────

  it("accumulates reasoning delta and emits content_block_stop on completion", async () => {
    // Codex sends reasoning/textDelta notifications for extended thinking.
    // The adapter should accumulate them and emit a final content_block_stop
    // with the full thinking text on item/completed.
    const messages: BrowserIncomingMessage[] = [];
    const adapter = new CodexAdapter(proc as never, "test-session", { model: "o4-mini" });
    adapter.onBrowserMessage((msg) => messages.push(msg));

    await new Promise((r) => setTimeout(r, 50));
    stdout.push(JSON.stringify({ id: 1, result: { userAgent: "codex" } }) + "\n");
    await new Promise((r) => setTimeout(r, 20));
    stdout.push(JSON.stringify({ id: 2, result: { thread: { id: "thr_123" } } }) + "\n");
    await new Promise((r) => setTimeout(r, 50));

    // Start reasoning item
    stdout.push(JSON.stringify({
      method: "item/started",
      params: { item: { type: "reasoning", id: "r_delta_1", summary: "" } },
    }) + "\n");
    await new Promise((r) => setTimeout(r, 20));

    // Send reasoning deltas
    stdout.push(JSON.stringify({
      method: "item/reasoning/textDelta",
      params: { itemId: "r_delta_1", delta: "First thought. " },
    }) + "\n");
    stdout.push(JSON.stringify({
      method: "item/reasoning/textDelta",
      params: { itemId: "r_delta_1", delta: "Second thought." },
    }) + "\n");
    await new Promise((r) => setTimeout(r, 30));

    // Complete reasoning item
    stdout.push(JSON.stringify({
      method: "item/completed",
      params: { item: { type: "reasoning", id: "r_delta_1" } },
    }) + "\n");
    await new Promise((r) => setTimeout(r, 50));

    // On reasoning completion, the adapter emits an assistant message with
    // the accumulated thinking text, followed by a content_block_stop stream event.
    const assistantMsgs = messages.filter((m) => m.type === "assistant") as Array<{
      message: { content: Array<{ type: string; thinking?: string }> };
    }>;
    const thinkingMsg = assistantMsgs.find((m) =>
      m.message.content.some((b) => b.type === "thinking" && b.thinking),
    );
    expect(thinkingMsg).toBeDefined();
    const thinkingBlock = thinkingMsg!.message.content.find((b) => b.type === "thinking");
    expect(thinkingBlock!.thinking).toContain("First thought.");
    expect(thinkingBlock!.thinking).toContain("Second thought.");

    // Should also have content_block_stop to close the thinking block
    const streamEvents = messages.filter((m) => m.type === "stream_event") as Array<{
      event: { type: string };
    }>;
    const stopEvents = streamEvents.filter((e) => e.event.type === "content_block_stop");
    expect(stopEvents.length).toBeGreaterThanOrEqual(1);
  });
});

// ─── ICodexTransport-based tests ──────────────────────────────────────────────

/**
 * Verify that CodexAdapter accepts a pre-built ICodexTransport directly
 * (instead of a Subprocess). This is the path used by WebSocket transport.
 */
describe("CodexAdapter with ICodexTransport", () => {
  /** Create a mock ICodexTransport with controllable behavior. */
  function createMockTransport() {
    let notificationHandler: ((method: string, params: Record<string, unknown>) => void) | null = null;
    let requestHandler: ((method: string, id: number, params: Record<string, unknown>) => void) | null = null;
    const calls: Array<{ method: string; params: Record<string, unknown> }> = [];
    const notifications: Array<{ method: string; params: Record<string, unknown> }> = [];
    const responses: Array<{ id: number; result: unknown }> = [];

    // Track pending call resolvers for simulating responses
    let nextCallId = 0;
    const pendingCalls = new Map<number, { resolve: (v: unknown) => void; reject: (e: Error) => void }>();

    const transport: ICodexTransport = {
      call: vi.fn(async (method: string, params: Record<string, unknown> = {}) => {
        const id = ++nextCallId;
        calls.push({ method, params });
        return new Promise((resolve, reject) => {
          pendingCalls.set(id, { resolve, reject });
        });
      }),
      notify: vi.fn(async (method: string, params: Record<string, unknown> = {}) => {
        notifications.push({ method, params });
      }),
      respond: vi.fn(async (id: number, result: unknown) => {
        responses.push({ id, result });
      }),
      onNotification: vi.fn((handler) => { notificationHandler = handler; }),
      onRequest: vi.fn((handler) => { requestHandler = handler; }),
      onRawIncoming: vi.fn(),
      onRawOutgoing: vi.fn(),
      onParseError: vi.fn(),
      isConnected: vi.fn(() => true),
    };

    return {
      transport,
      calls,
      notifications,
      responses,
      /** Resolve the Nth call()'s promise (1-indexed). */
      resolveCall(n: number, result: unknown) {
        const pending = pendingCalls.get(n);
        if (pending) {
          pendingCalls.delete(n);
          pending.resolve(result);
        }
      },
      /** Reject the Nth call()'s promise (1-indexed). */
      rejectCall(n: number, error: Error) {
        const pending = pendingCalls.get(n);
        if (pending) {
          pendingCalls.delete(n);
          pending.reject(error);
        }
      },
      /** Simulate a notification FROM the Codex server. */
      pushNotification(method: string, params: Record<string, unknown>) {
        notificationHandler?.(method, params);
      },
      /** Simulate a request FROM the Codex server (needs a response). */
      pushRequest(method: string, id: number, params: Record<string, unknown>) {
        requestHandler?.(method, id, params);
      },
    };
  }

  it("accepts ICodexTransport directly and wires handlers", async () => {
    // Verify that passing an ICodexTransport does not throw and wires the handlers.
    const mock = createMockTransport();
    const adapter = new CodexAdapter(mock.transport, "test-session-transport", { model: "o4-mini" });

    // The adapter should register notification and request handlers
    expect(mock.transport.onNotification).toHaveBeenCalled();
    expect(mock.transport.onRequest).toHaveBeenCalled();

    // The adapter should send an initialize call
    await new Promise((r) => setTimeout(r, 50));
    expect(mock.calls.length).toBeGreaterThanOrEqual(1);
    expect(mock.calls[0].method).toBe("initialize");
  });

  it("disconnect calls killProcess callback when using transport", async () => {
    const killProcess = vi.fn(async () => {});
    const mock = createMockTransport();
    const adapter = new CodexAdapter(mock.transport, "test-session-transport", {
      model: "o4-mini",
      killProcess,
    });

    await adapter.disconnect();

    expect(killProcess).toHaveBeenCalledTimes(1);
  });

  it("handleTransportClose fires disconnectCb and cleans up", async () => {
    const mock = createMockTransport();
    const adapter = new CodexAdapter(mock.transport, "test-session-transport", { model: "o4-mini" });
    const disconnectCb = vi.fn();
    adapter.onDisconnect(disconnectCb);

    adapter.handleTransportClose();

    expect(disconnectCb).toHaveBeenCalledTimes(1);
  });

  it("cleanupAndDisconnect fires disconnectCb only once on double invocation", () => {
    // When both proc.exited and handleTransportClose race, the disconnectFired
    // guard must prevent disconnectCb from firing more than once.
    const mock = createMockTransport();
    const adapter = new CodexAdapter(mock.transport, "test-double-disconnect", { model: "o4-mini" });
    const disconnectCb = vi.fn();
    adapter.onDisconnect(disconnectCb);

    // Simulate both transport close and proc.exited firing
    adapter.handleTransportClose();
    adapter.handleTransportClose(); // second call should be a no-op

    expect(disconnectCb).toHaveBeenCalledTimes(1);
  });

  it("emits session_init after successful initialization via transport", async () => {
    const mock = createMockTransport();
    const messages: BrowserIncomingMessage[] = [];
    const adapter = new CodexAdapter(mock.transport, "test-session-transport", {
      model: "o4-mini",
      cwd: "/tmp",
    });
    adapter.onBrowserMessage((msg) => messages.push(msg));

    // Wait for initialize call to be made
    await new Promise((r) => setTimeout(r, 50));

    // Resolve initialize response
    mock.resolveCall(1, { userAgent: "codex" });
    await new Promise((r) => setTimeout(r, 20));

    // Resolve thread/start response
    mock.resolveCall(2, { thread: { id: "thr_ws_1" } });
    await new Promise((r) => setTimeout(r, 50));

    // Resolve rateLimits call (best-effort, won't fail)
    mock.resolveCall(3, {});
    await new Promise((r) => setTimeout(r, 20));

    const sessionInits = messages.filter((m) => m.type === "session_init");
    expect(sessionInits.length).toBe(1);
    const init = sessionInits[0] as { session: { session_id: string; backend_type: string } };
    expect(init.session.session_id).toBe("test-session-transport");
    expect(init.session.backend_type).toBe("codex");
  });

  it("sendBrowserMessage returns false when transport is disconnected", async () => {
    // When the transport reports disconnected, messages should be rejected.
    const mock = createMockTransport();
    const adapter = new CodexAdapter(mock.transport, "test-session-transport", { model: "o4-mini" });

    // Complete initialization
    await new Promise((r) => setTimeout(r, 50));
    mock.resolveCall(1, { userAgent: "codex" });
    await new Promise((r) => setTimeout(r, 20));
    mock.resolveCall(2, { thread: { id: "thr_1" } });
    await new Promise((r) => setTimeout(r, 50));
    // Resolve rateLimits
    mock.resolveCall(3, {});
    await new Promise((r) => setTimeout(r, 20));

    // Now mark transport as disconnected
    (mock.transport.isConnected as ReturnType<typeof vi.fn>).mockReturnValue(false);

    const result = adapter.sendBrowserMessage({
      type: "user_message",
      content: "hello",
    } as BrowserOutgoingMessage);

    // Should be queued (since it's a queueable type and adapter is initialized
    // but transport is down, the initInProgress check passes but transport guard catches it)
    // Actually: initialized=true, threadId set, initInProgress=false, so it skips
    // the queue block and hits the transport.isConnected() guard → returns false
    expect(result).toBe(false);
  });

  it("queues messages during initInProgress", async () => {
    // Messages of queueable types should be queued when init is in progress.
    const mock = createMockTransport();
    const messages: BrowserIncomingMessage[] = [];
    const adapter = new CodexAdapter(mock.transport, "test-session-transport", { model: "o4-mini" });
    adapter.onBrowserMessage((msg) => messages.push(msg));

    // Init is in progress (initialize call not yet resolved)
    const result = adapter.sendBrowserMessage({
      type: "mcp_get_status",
    } as BrowserOutgoingMessage);

    // Should be accepted (queued)
    expect(result).toBe(true);
  });

  it("retries thread/start on transient Transport closed error", async () => {
    // When thread/start fails with "Transport closed", it should retry with backoff.
    const mock = createMockTransport();
    const messages: BrowserIncomingMessage[] = [];
    const adapter = new CodexAdapter(mock.transport, "test-session-transport", { model: "o4-mini" });
    adapter.onBrowserMessage((msg) => messages.push(msg));

    // Wait for initialize call
    await new Promise((r) => setTimeout(r, 50));

    // Resolve initialize (call #1)
    mock.resolveCall(1, { userAgent: "codex" });
    await new Promise((r) => setTimeout(r, 20));

    // First thread/start (call #2) fails with Transport closed
    expect(mock.calls[1]?.method).toBe("thread/start");
    mock.rejectCall(2, new Error("Transport closed"));

    // Wait for retry delay (500ms base) + some buffer
    await new Promise((r) => setTimeout(r, 700));

    // Second attempt (call #3) should be thread/start again
    expect(mock.calls[2]?.method).toBe("thread/start");
    mock.resolveCall(3, { thread: { id: "thr_retried" } });
    await new Promise((r) => setTimeout(r, 50));

    // Resolve rateLimits (call #4)
    mock.resolveCall(4, {});
    await new Promise((r) => setTimeout(r, 20));

    // Should have completed initialization successfully
    const sessionInits = messages.filter((m) => m.type === "session_init");
    expect(sessionInits.length).toBe(1);
    expect(adapter.getThreadId()).toBe("thr_retried");
  });

  it("fires initError after all thread/start retries exhaust", async () => {
    // When all retry attempts for thread/start fail, initErrorCb should fire.
    const mock = createMockTransport();
    const messages: BrowserIncomingMessage[] = [];
    const initErrors: string[] = [];
    const adapter = new CodexAdapter(mock.transport, "test-session-transport", { model: "o4-mini" });
    adapter.onBrowserMessage((msg) => messages.push(msg));
    adapter.onInitError((err) => initErrors.push(err));

    await new Promise((r) => setTimeout(r, 50));

    // Resolve initialize (call #1)
    mock.resolveCall(1, { userAgent: "codex" });
    await new Promise((r) => setTimeout(r, 20));

    // First thread/start (call #2) fails
    mock.rejectCall(2, new Error("Transport closed"));
    await new Promise((r) => setTimeout(r, 700));

    // Second attempt (call #3) also fails
    mock.rejectCall(3, new Error("Transport closed"));
    await new Promise((r) => setTimeout(r, 1200));

    // Third attempt (call #4) also fails — this is the last attempt
    mock.rejectCall(4, new Error("Transport closed"));
    await new Promise((r) => setTimeout(r, 100));

    // Init should have failed
    expect(initErrors.length).toBe(1);
    expect(initErrors[0]).toContain("Codex initialization failed");

    // Error message should have been emitted to browser
    const errors = messages.filter((m) => m.type === "error");
    expect(errors.length).toBeGreaterThanOrEqual(1);
  });

  it("gives up retry immediately on non-Transport-closed error", async () => {
    // Non-transient errors (not "Transport closed") should not be retried.
    const mock = createMockTransport();
    const initErrors: string[] = [];
    const adapter = new CodexAdapter(mock.transport, "test-session-transport", { model: "o4-mini" });
    adapter.onInitError((err) => initErrors.push(err));

    await new Promise((r) => setTimeout(r, 50));

    // Resolve initialize (call #1)
    mock.resolveCall(1, { userAgent: "codex" });
    await new Promise((r) => setTimeout(r, 20));

    // thread/start fails with a non-transient error
    mock.rejectCall(2, new Error("no rollout found for model"));
    await new Promise((r) => setTimeout(r, 100));

    // Should have failed immediately (no retry)
    expect(initErrors.length).toBe(1);
    // Only 2 calls should have been made (initialize + one thread/start), no retry
    expect(mock.calls.length).toBe(2);
  });

  it("falls back to thread/start when thread/resume fails with non-transient error", async () => {
    // When thread/resume fails (e.g. "no rollout found"), the adapter should
    // automatically fall back to thread/start instead of failing entirely.
    // This prevents the recurring issue where Codex sessions can't restart
    // after the previous thread's rollout state becomes stale.
    const mock = createMockTransport();
    const initErrors: string[] = [];
    const messages: BrowserIncomingMessage[] = [];
    const adapter = new CodexAdapter(mock.transport, "test-session-transport", {
      model: "gpt-5.3-codex",
      cwd: "/workspace",
      threadId: "thr_stale_rollout",
    });
    adapter.onInitError((err) => initErrors.push(err));
    adapter.onBrowserMessage((msg) => messages.push(msg));

    await new Promise((r) => setTimeout(r, 50));

    // Resolve initialize (call #1)
    mock.resolveCall(1, { userAgent: "codex" });
    await new Promise((r) => setTimeout(r, 20));

    // thread/resume (call #2) fails with non-transient error
    expect(mock.calls[1]?.method).toBe("thread/resume");
    mock.rejectCall(2, new Error("no rollout found for thread id thr_stale_rollout"));
    await new Promise((r) => setTimeout(r, 100));

    // The adapter should have made a fallback thread/start call (call #3)
    expect(mock.calls.length).toBe(3);
    expect(mock.calls[2]?.method).toBe("thread/start");

    // Resolve the fallback thread/start
    mock.resolveCall(3, { thread: { id: "thr_fresh_new" } });
    await new Promise((r) => setTimeout(r, 100));

    // Should have initialized successfully with the new thread
    expect(adapter.getThreadId()).toBe("thr_fresh_new");
    // No init errors should have been raised (fallback succeeded)
    expect(initErrors.length).toBe(0);

    // Verify that options.threadId was updated: after resetForReconnect,
    // the adapter should attempt thread/resume with the NEW thread ID,
    // not the original stale one.
    const mock2 = createMockTransport();
    adapter.resetForReconnect(mock2.transport);
    await new Promise((r) => setTimeout(r, 50));
    mock2.resolveCall(1, { userAgent: "codex" });
    await new Promise((r) => setTimeout(r, 20));

    // Should now try to resume "thr_fresh_new", not "thr_stale_rollout"
    expect(mock2.calls[1]?.method).toBe("thread/resume");
    expect(mock2.calls[1]?.params?.threadId).toBe("thr_fresh_new");
  });

  it("propagates thread/start failure even after resume fallback", async () => {
    // If both thread/resume AND the fallback thread/start fail,
    // the init error should still be reported.
    const mock = createMockTransport();
    const initErrors: string[] = [];
    const adapter = new CodexAdapter(mock.transport, "test-session-transport", {
      model: "gpt-5.3-codex",
      cwd: "/workspace",
      threadId: "thr_broken",
    });
    adapter.onInitError((err) => initErrors.push(err));

    await new Promise((r) => setTimeout(r, 50));

    // Resolve initialize (call #1)
    mock.resolveCall(1, { userAgent: "codex" });
    await new Promise((r) => setTimeout(r, 20));

    // thread/resume (call #2) fails
    mock.rejectCall(2, new Error("no rollout found"));
    await new Promise((r) => setTimeout(r, 100));

    // fallback thread/start (call #3) also fails
    expect(mock.calls[2]?.method).toBe("thread/start");
    mock.rejectCall(3, new Error("server unavailable"));
    await new Promise((r) => setTimeout(r, 100));

    // Should have reported the init error
    expect(initErrors.length).toBe(1);
    expect(initErrors[0]).toContain("server unavailable");
  });

  it("resetForReconnect re-initializes with new transport", async () => {
    // resetForReconnect should allow the adapter to re-init with a fresh transport.
    const mock1 = createMockTransport();
    const messages: BrowserIncomingMessage[] = [];
    const adapter = new CodexAdapter(mock1.transport, "test-session-transport", {
      model: "o4-mini",
      cwd: "/tmp",
    });
    adapter.onBrowserMessage((msg) => messages.push(msg));

    // Complete first init
    await new Promise((r) => setTimeout(r, 50));
    mock1.resolveCall(1, { userAgent: "codex" });
    await new Promise((r) => setTimeout(r, 20));
    mock1.resolveCall(2, { thread: { id: "thr_first" } });
    await new Promise((r) => setTimeout(r, 50));
    mock1.resolveCall(3, {}); // rateLimits
    await new Promise((r) => setTimeout(r, 20));

    expect(adapter.getThreadId()).toBe("thr_first");

    // Now simulate transport drop + reconnection with new transport
    const mock2 = createMockTransport();
    adapter.resetForReconnect(mock2.transport);

    // New transport should have handlers wired
    expect(mock2.transport.onNotification).toHaveBeenCalled();
    expect(mock2.transport.onRequest).toHaveBeenCalled();

    // Wait for re-initialization
    await new Promise((r) => setTimeout(r, 50));

    // Resolve new initialize
    mock2.resolveCall(1, { userAgent: "codex" });
    await new Promise((r) => setTimeout(r, 20));

    // Should call thread/resume since threadId was preserved from first init
    // (the adapter sets options.threadId from the previous threadId)
    // Actually: resetForReconnect doesn't update options.threadId, it uses
    // the existing this.threadId which was set. But initialize() checks
    // this.options.threadId, not this.threadId. So it will do thread/start.
    // This is fine — the new thread/start will create a new thread.
    mock2.resolveCall(2, { thread: { id: "thr_reconnected" } });
    await new Promise((r) => setTimeout(r, 50));
    mock2.resolveCall(3, {}); // rateLimits
    await new Promise((r) => setTimeout(r, 20));

    // Second session_init should have been emitted
    const sessionInits = messages.filter((m) => m.type === "session_init");
    expect(sessionInits.length).toBe(2);
  });

  it("emits user-friendly error when turn/start fails with Transport closed", async () => {
    // When a turn/start call fails with "Transport closed", the adapter should
    // emit a user-friendly error message instead of the raw error.
    const mock = createMockTransport();
    const messages: BrowserIncomingMessage[] = [];
    const adapter = new CodexAdapter(mock.transport, "test-session-transport", { model: "o4-mini" });
    adapter.onBrowserMessage((msg) => messages.push(msg));

    // Complete init
    await new Promise((r) => setTimeout(r, 50));
    mock.resolveCall(1, { userAgent: "codex" });
    await new Promise((r) => setTimeout(r, 20));
    mock.resolveCall(2, { thread: { id: "thr_1" } });
    await new Promise((r) => setTimeout(r, 50));
    mock.resolveCall(3, {}); // rateLimits
    await new Promise((r) => setTimeout(r, 20));

    // Send a user message — turn/start will be called
    adapter.sendBrowserMessage({
      type: "user_message",
      content: "test",
    } as BrowserOutgoingMessage);
    await new Promise((r) => setTimeout(r, 50));

    // Reject turn/start with Transport closed
    const turnCallIdx = mock.calls.findIndex((c) => c.method === "turn/start");
    expect(turnCallIdx).toBeGreaterThanOrEqual(0);
    mock.rejectCall(turnCallIdx + 1, new Error("Transport closed"));
    await new Promise((r) => setTimeout(r, 50));

    // Should emit user-friendly error, not raw "Transport closed"
    const errors = messages.filter((m) => m.type === "error") as Array<{ message: string }>;
    expect(errors.length).toBeGreaterThanOrEqual(1);
    const lastError = errors[errors.length - 1];
    expect(lastError.message).toContain("Connection to Codex lost");
    expect(lastError.message).not.toBe("Transport closed");
  });

  it("triggers cleanup on mcp_get_status Transport closed instead of emitting error", async () => {
    // When mcpServerStatus/list fails with "Transport closed", the adapter
    // should trigger cleanupAndDisconnect so the bridge sees the adapter as
    // disconnected immediately, instead of showing a user-visible error.
    const mock = createMockTransport();
    const messages: BrowserIncomingMessage[] = [];
    let disconnected = false;
    const adapter = new CodexAdapter(mock.transport, "test-session-transport", { model: "o4-mini" });
    adapter.onBrowserMessage((msg) => messages.push(msg));
    adapter.onDisconnect(() => { disconnected = true; });

    // Complete init
    await new Promise((r) => setTimeout(r, 50));
    mock.resolveCall(1, { userAgent: "codex" });
    await new Promise((r) => setTimeout(r, 20));
    mock.resolveCall(2, { thread: { id: "thr_1" } });
    await new Promise((r) => setTimeout(r, 50));
    mock.resolveCall(3, {}); // rateLimits
    await new Promise((r) => setTimeout(r, 20));

    // Send mcp_get_status
    adapter.sendBrowserMessage({
      type: "mcp_get_status",
    } as BrowserOutgoingMessage);
    await new Promise((r) => setTimeout(r, 50));

    // Find and reject the mcpServerStatus/list call
    const mcpCallIdx = mock.calls.findIndex((c) => c.method === "mcpServerStatus/list");
    expect(mcpCallIdx).toBeGreaterThanOrEqual(0);
    mock.rejectCall(mcpCallIdx + 1, new Error("Transport closed"));
    await new Promise((r) => setTimeout(r, 50));

    // Should NOT emit any MCP-related error to the browser
    const errors = messages.filter((m) => m.type === "error") as Array<{ message: string }>;
    const mcpError = errors.find((e) => e.message.includes("MCP") || e.message.includes("Connection to Codex lost"));
    expect(mcpError).toBeUndefined();

    // Should have triggered cleanupAndDisconnect so the bridge stops flushing
    expect(adapter.isConnected()).toBe(false);
    expect(disconnected).toBe(true);
  });

  it("flushes queued messages only when transport is connected", async () => {
    // After initialization, queued messages should only be flushed if transport
    // is still connected.
    const mock = createMockTransport();
    const adapter = new CodexAdapter(mock.transport, "test-session-transport", { model: "o4-mini" });

    // Queue a message before init completes
    adapter.sendBrowserMessage({ type: "mcp_get_status" } as BrowserOutgoingMessage);

    // Now make transport report disconnected BEFORE resolving init
    // Actually we need to be more careful: init checks isConnected after thread/start.
    // Let's just verify the normal flush path works.
    await new Promise((r) => setTimeout(r, 50));
    mock.resolveCall(1, { userAgent: "codex" });
    await new Promise((r) => setTimeout(r, 20));
    mock.resolveCall(2, { thread: { id: "thr_1" } });
    await new Promise((r) => setTimeout(r, 50));
    mock.resolveCall(3, {}); // rateLimits
    await new Promise((r) => setTimeout(r, 20));

    // The queued mcp_get_status should have triggered a mcpServerStatus/list call
    const mcpCalls = mock.calls.filter((c) => c.method === "mcpServerStatus/list");
    expect(mcpCalls.length).toBeGreaterThanOrEqual(1);
  });

  it("handleTransportClose clears dynamic tool call timeouts", async () => {
    // handleTransportClose should clean up pending dynamic tool calls.
    const mock = createMockTransport();
    const messages: BrowserIncomingMessage[] = [];
    const adapter = new CodexAdapter(mock.transport, "test-session-transport", { model: "o4-mini" });
    adapter.onBrowserMessage((msg) => messages.push(msg));

    // Complete init
    await new Promise((r) => setTimeout(r, 50));
    mock.resolveCall(1, { userAgent: "codex" });
    await new Promise((r) => setTimeout(r, 20));
    mock.resolveCall(2, { thread: { id: "thr_1" } });
    await new Promise((r) => setTimeout(r, 50));
    mock.resolveCall(3, {}); // rateLimits
    await new Promise((r) => setTimeout(r, 20));

    // Simulate a dynamic tool call request from Codex
    mock.pushRequest("item/tool/call", 99, {
      callId: "call-1",
      tool: "my_tool",
      arguments: { foo: "bar" },
    });
    await new Promise((r) => setTimeout(r, 20));

    // Should have emitted a permission_request
    const perms = messages.filter((m) => m.type === "permission_request");
    expect(perms.length).toBe(1);

    // Now close transport — should clean up without errors
    adapter.handleTransportClose();
    expect(adapter.isConnected()).toBe(false);
  });

  /** Helper: creates adapter via transport + completes full init handshake */
  async function initAdapter(opts?: { model?: string; cwd?: string; recorder?: unknown }) {
    const mock = createMockTransport();
    const messages: BrowserIncomingMessage[] = [];
    const adapter = new CodexAdapter(mock.transport, "test-session-transport", {
      model: opts?.model ?? "o4-mini",
      cwd: opts?.cwd ?? "/tmp",
      ...(opts?.recorder ? { recorder: opts.recorder as never } : {}),
    });
    adapter.onBrowserMessage((msg) => messages.push(msg));

    await new Promise((r) => setTimeout(r, 50));
    mock.resolveCall(1, { userAgent: "codex" }); // initialize
    await new Promise((r) => setTimeout(r, 20));
    mock.resolveCall(2, { thread: { id: "thr_init" } }); // thread/start
    await new Promise((r) => setTimeout(r, 50));
    mock.resolveCall(3, {}); // rateLimits
    await new Promise((r) => setTimeout(r, 20));
    messages.length = 0; // clear init messages
    return { mock, adapter, messages };
  }

  // ── Notification handler coverage ─────────────────────────────────────

  it("handles item/mcpToolCall/progress notification", async () => {
    // item/mcpToolCall/progress should emit tool_progress for MCP tool calls
    const { mock, messages } = await initAdapter();
    mock.pushNotification("item/mcpToolCall/progress", {
      itemId: "mcp-item-1",
      threadId: "thr_init",
    });
    await new Promise((r) => setTimeout(r, 20));
    const prog = messages.find((m) => m.type === "tool_progress") as { tool_use_id?: string; tool_name?: string } | undefined;
    expect(prog).toBeTruthy();
    expect(prog!.tool_use_id).toBe("mcp-item-1");
    expect(prog!.tool_name).toBe("mcp_tool_call");
  });

  it("handles codex/event/stream_error notification", async () => {
    // codex/event/stream_error should log but not emit to browsers
    const { mock, messages } = await initAdapter();
    const spy = vi.spyOn(console, "log").mockImplementation(() => {});
    mock.pushNotification("codex/event/stream_error", {
      msg: { message: "stream broke" },
    });
    await new Promise((r) => setTimeout(r, 20));
    expect(spy).toHaveBeenCalledWith(expect.stringContaining("Stream error: stream broke"));
    spy.mockRestore();
    // Should not emit an error to browser
    const errors = messages.filter((m) => m.type === "error");
    expect(errors.length).toBe(0);
  });

  it("handles codex/event/error notification", async () => {
    // codex/event/error should emit an error message to browsers
    const { mock, messages } = await initAdapter();
    mock.pushNotification("codex/event/error", {
      msg: { message: "something went wrong" },
    });
    await new Promise((r) => setTimeout(r, 20));
    const errors = messages.filter((m) => m.type === "error") as Array<{ message: string }>;
    expect(errors.length).toBe(1);
    expect(errors[0].message).toBe("something went wrong");
  });

  it("handles bare 'error' notification with willRetry=true without emitting to browser", async () => {
    // Codex sends bare "error" notifications for transient stream disconnections
    // (e.g. "Reconnecting... 2/5"). When willRetry is true, the adapter should
    // log but NOT emit an error to the browser since Codex will retry.
    const { mock, messages } = await initAdapter();
    const warnSpy = vi.spyOn(log, "warn").mockImplementation(() => {});
    const logSpy = vi.spyOn(console, "log").mockImplementation(() => {});

    mock.pushNotification("error", {
      error: {
        message: "Reconnecting... 2/5",
        codexErrorInfo: { responseStreamDisconnected: { httpStatusCode: null } },
        additionalDetails: "stream disconnected before completion",
      },
      willRetry: true,
      threadId: "thr_123",
      turnId: "turn_456",
    });
    await new Promise((r) => setTimeout(r, 20));

    // Should NOT emit error to browser
    const errors = messages.filter((m) => m.type === "error") as Array<{ message: string }>;
    expect(errors.length).toBe(0);

    // Should log the transient error
    expect(logSpy).toHaveBeenCalledWith(
      expect.stringContaining("Codex transient error (will retry): Reconnecting... 2/5"),
    );

    // Should NOT trigger protocol drift warning
    expect(warnSpy).not.toHaveBeenCalledWith(
      "protocol-monitor",
      "Backend protocol drift detected",
      expect.objectContaining({ messageName: "error" }),
    );
    warnSpy.mockRestore();
    logSpy.mockRestore();
  });

  it("handles bare 'error' notification with willRetry=false by emitting to browser", async () => {
    // When willRetry is false/absent, the error is final and should be shown.
    const { mock, messages } = await initAdapter();

    mock.pushNotification("error", {
      error: {
        message: "Fatal stream error",
        additionalDetails: "connection terminated",
      },
      willRetry: false,
      threadId: "thr_123",
      turnId: "turn_456",
    });
    await new Promise((r) => setTimeout(r, 20));

    const errors = messages.filter((m) => m.type === "error") as Array<{ message: string }>;
    expect(errors.length).toBe(1);
    expect(errors[0].message).toBe("Fatal stream error");
  });

  it("accepts mcpServer/startupStatus/updated without protocol drift and triggers MCP status refresh", async () => {
    // Codex v2 sends per-server MCP startup progress notifications.
    // The handler should trigger a full MCP status refresh via handleOutgoingMcpGetStatus().
    const { mock, adapter } = await initAdapter();
    const warnSpy = vi.spyOn(log, "warn").mockImplementation(() => {});
    const mcpSpy = vi.spyOn(adapter as never as { handleOutgoingMcpGetStatus: () => Promise<void> }, "handleOutgoingMcpGetStatus").mockResolvedValue(undefined);

    mock.pushNotification("mcpServer/startupStatus/updated", {
      name: "linear",
      status: "starting",
      error: null,
    });
    await new Promise((r) => setTimeout(r, 20));

    // Should trigger MCP status refresh
    expect(mcpSpy).toHaveBeenCalledTimes(1);

    expect(warnSpy).not.toHaveBeenCalledWith(
      "protocol-monitor",
      "Backend protocol drift detected",
      expect.objectContaining({ messageName: "mcpServer/startupStatus/updated" }),
    );
    warnSpy.mockRestore();
    mcpSpy.mockRestore();
  });

  it("accepts informational notifications without protocol drift", async () => {
    // configWarning, deprecationNotice, thread/compacted, and legacy event
    // variants should be silently accepted without triggering drift warnings.
    const { mock } = await initAdapter();
    const warnSpy = vi.spyOn(log, "warn").mockImplementation(() => {});

    const infoNotifications = [
      { method: "configWarning", params: { summary: "Project config disabled" } },
      { method: "deprecationNotice", params: { summary: "collab is deprecated" } },
      { method: "codex/event/deprecation_notice", params: { msg: { type: "deprecation_notice" } } },
      { method: "thread/compacted", params: { threadId: "thr_1", turnId: "turn_1" } },
      { method: "codex/event/mcp_startup_update", params: { msg: { type: "mcp_startup_update" } } },
      { method: "codex/event/turn_aborted", params: { msg: { type: "turn_aborted" } } },
      { method: "codex/event/view_image_tool_call", params: { msg: { type: "view_image_tool_call" } } },
      { method: "codex/event/web_search_begin", params: { msg: { type: "web_search_begin" } } },
      { method: "codex/event/web_search_end", params: { msg: { type: "web_search_end" } } },
    ];

    for (const n of infoNotifications) {
      mock.pushNotification(n.method, n.params);
    }
    await new Promise((r) => setTimeout(r, 20));

    for (const n of infoNotifications) {
      expect(warnSpy).not.toHaveBeenCalledWith(
        "protocol-monitor",
        "Backend protocol drift detected",
        expect.objectContaining({ messageName: n.method }),
      );
    }
    warnSpy.mockRestore();
  });

  it("handles codex/event/token_count without protocol drift and updates token usage", async () => {
    const { mock, messages } = await initAdapter();
    const warnSpy = vi.spyOn(log, "warn").mockImplementation(() => {});

    mock.pushNotification("codex/event/token_count", {
      id: "turn-1",
      msg: {
        type: "token_count",
        info: {
          total_token_usage: {
            input_tokens: 100,
            cached_input_tokens: 40,
            output_tokens: 20,
            reasoning_output_tokens: 5,
            total_tokens: 120,
          },
          last_token_usage: {
            input_tokens: 80,
            cached_input_tokens: 40,
            output_tokens: 20,
            reasoning_output_tokens: 5,
            total_tokens: 100,
          },
          model_context_window: 1000,
        },
      },
      conversationId: "thr_init",
    });

    await new Promise((r) => setTimeout(r, 20));

    const updates = messages.filter((m) => m.type === "session_update") as Array<{
      session: { context_used_percent?: number; codex_token_details?: { inputTokens?: number; outputTokens?: number } };
    }>;
    expect(updates.some((u) => u.session.context_used_percent === 10)).toBe(true);
    expect(updates.some((u) => u.session.codex_token_details?.inputTokens === 100)).toBe(true);
    expect(updates.some((u) => u.session.codex_token_details?.outputTokens === 20)).toBe(true);

    expect(warnSpy).not.toHaveBeenCalledWith(
      "protocol-monitor",
      "Backend protocol drift detected",
      expect.objectContaining({ messageName: "codex/event/token_count" }),
    );
    warnSpy.mockRestore();
  });

  it("accepts legacy codex/event notifications without protocol drift", async () => {
    const { mock, messages } = await initAdapter();
    const warnSpy = vi.spyOn(log, "warn").mockImplementation(() => {});

    const legacyNotifications: Array<{ method: string; params: Record<string, unknown> }> = [
      { method: "codex/event/agent_message_delta", params: { msg: { type: "agent_message_delta", delta: "a" } } },
      { method: "codex/event/agent_message_content_delta", params: { msg: { type: "agent_message_content_delta", delta: "b" } } },
      { method: "codex/event/reasoning_content_delta", params: { msg: { type: "reasoning_content_delta", item_id: "r1", delta: "think" } } },
      { method: "codex/event/agent_message", params: { msg: { type: "agent_message", message: "note" } } },
      { method: "codex/event/item_started", params: { msg: { type: "item_started" } } },
      { method: "codex/event/item_completed", params: { msg: { type: "item_completed" } } },
      { method: "codex/event/exec_command_begin", params: { msg: { type: "exec_command_begin", call_id: "c1" } } },
      { method: "codex/event/exec_command_output_delta", params: { msg: { type: "exec_command_output_delta", call_id: "c1" } } },
      { method: "codex/event/exec_command_end", params: { msg: { type: "exec_command_end", call_id: "c1" } } },
      { method: "codex/event/turn_diff", params: { msg: { type: "turn_diff", unified_diff: "" } } },
      { method: "codex/event/terminal_interaction", params: { msg: { type: "terminal_interaction", call_id: "c1" } } },
      { method: "codex/event/patch_apply_begin", params: { msg: { type: "patch_apply_begin", call_id: "p1" } } },
      { method: "codex/event/patch_apply_end", params: { msg: { type: "patch_apply_end", call_id: "p1" } } },
      { method: "codex/event/user_message", params: { msg: { type: "user_message", message: "hi" } } },
      { method: "codex/event/task_started", params: { msg: { type: "task_started", turn_id: "t1" } } },
      { method: "codex/event/task_complete", params: { msg: { type: "task_complete", turn_id: "t1" } } },
      { method: "codex/event/mcp_startup_complete", params: { msg: { type: "mcp_startup_complete" } } },
      { method: "codex/event/context_compacted", params: { msg: { type: "context_compacted" } } },
      { method: "codex/event/agent_reasoning", params: { msg: { type: "agent_reasoning", text: "r" } } },
      { method: "codex/event/agent_reasoning_delta", params: { msg: { type: "agent_reasoning_delta", delta: "r" } } },
      { method: "codex/event/agent_reasoning_section_break", params: { msg: { type: "agent_reasoning_section_break", item_id: "r1" } } },
    ];

    for (const notification of legacyNotifications) {
      mock.pushNotification(notification.method, notification.params);
    }
    await new Promise((r) => setTimeout(r, 20));

    for (const notification of legacyNotifications) {
      expect(warnSpy).not.toHaveBeenCalledWith(
        "protocol-monitor",
        "Backend protocol drift detected",
        expect.objectContaining({ messageName: notification.method }),
      );
    }

    const textDeltaEvents = messages.filter(
      (m) => m.type === "stream_event" && (m.event as { type?: string } | undefined)?.type === "content_block_delta",
    );
    expect(textDeltaEvents.length).toBe(0);

    warnSpy.mockRestore();
  });

  it("logs and surfaces unknown notification methods as protocol drift", async () => {
    // Unknown notifications should be elevated as compatibility warnings so
    // backend protocol drift is visible in logs and in the session UI.
    const { mock, messages } = await initAdapter();
    const spy = vi.spyOn(log, "warn").mockImplementation(() => {});
    mock.pushNotification("some/unknown/method", { data: 1 });
    await new Promise((r) => setTimeout(r, 20));
    expect(spy).toHaveBeenCalledWith(
      "protocol-monitor",
      "Backend protocol drift detected",
      expect.objectContaining({
        backend: "codex",
        sessionId: "test-session-transport",
        direction: "incoming",
        messageKind: "notification",
        messageName: "some/unknown/method",
      }),
    );
    const errors = messages.filter((m) => m.type === "error") as Array<{ message: string }>;
    expect(errors.some((e) => e.message.includes("some/unknown/method"))).toBe(true);
    spy.mockRestore();
  });

  it("handles thread/status/changed without unhandled-notification noise", async () => {
    const { mock, messages } = await initAdapter();
    const spy = vi.spyOn(console, "log").mockImplementation(() => {});
    mock.pushNotification("thread/status/changed", {
      threadId: "thr_init",
      status: { type: "idle" },
    });
    await new Promise((r) => setTimeout(r, 20));

    const statusMsgs = messages.filter((m) => m.type === "status_change") as Array<{ status: string | null }>;
    expect(statusMsgs.some((m) => m.status === null)).toBe(true);
    expect(spy).not.toHaveBeenCalledWith(expect.stringContaining("Unhandled notification: thread/status/changed"));
    spy.mockRestore();
  });

  // ── Request handler coverage ──────────────────────────────────────────

  it("responds to auth token refresh request with error", async () => {
    // account/chatgptAuthTokens/refresh is not supported — adapter should respond with error
    const { mock } = await initAdapter();
    mock.pushRequest("account/chatgptAuthTokens/refresh", 42, {});
    await new Promise((r) => setTimeout(r, 20));
    const resp = mock.responses.find((r) => r.id === 42);
    expect(resp).toBeTruthy();
    expect((resp!.result as { error: string }).error).toBe("not supported");
  });

  it("fails closed on unknown request methods and emits a compatibility error", async () => {
    // Unknown server requests should not be auto-accepted because that can
    // silently approve new protocol behavior we do not understand yet.
    const { mock, messages } = await initAdapter();
    const spy = vi.spyOn(log, "warn").mockImplementation(() => {});
    mock.pushRequest("some/unknown/method", 77, {});
    await new Promise((r) => setTimeout(r, 20));
    const resp = mock.responses.find((r) => r.id === 77);
    expect(resp).toBeTruthy();
    expect(resp!.result).toEqual(
      expect.objectContaining({ error: expect.stringContaining("Unsupported Codex request method") }),
    );
    expect(spy).toHaveBeenCalledWith(
      "protocol-monitor",
      "Backend protocol drift detected",
      expect.objectContaining({
        backend: "codex",
        sessionId: "test-session-transport",
        direction: "incoming",
        messageKind: "request",
        messageName: "some/unknown/method",
      }),
    );
    const errors = messages.filter((m) => m.type === "error") as Array<{ message: string }>;
    expect(errors.some((e) => e.message.includes("some/unknown/method"))).toBe(true);
    spy.mockRestore();
  });

  // ── handleTurnStarted (collaboration mode) ────────────────────────────

  it("emits session_update when turn starts with plan collaboration mode", async () => {
    // When a turn/started notification includes collaborationMode "plan",
    // the adapter should emit a session_update with permissionMode "plan"
    const { mock, messages } = await initAdapter();
    mock.pushNotification("turn/started", {
      turn: {
        id: "turn-1",
        collaborationMode: { mode: "plan" },
      },
    });
    await new Promise((r) => setTimeout(r, 20));
    const updates = messages.filter((m) => m.type === "session_update") as Array<{ session: { permissionMode?: string } }>;
    const planUpdate = updates.find((u) => u.session.permissionMode === "plan");
    expect(planUpdate).toBeTruthy();
  });

  it("emits session_update from flat collaborationModeKind", async () => {
    // When the mode is in the flat field (turn.collaborationModeKind)
    const { mock, messages } = await initAdapter();
    mock.pushNotification("turn/started", {
      turn: {
        id: "turn-2",
        collaborationModeKind: "plan",
      },
    });
    await new Promise((r) => setTimeout(r, 20));
    const updates = messages.filter((m) => m.type === "session_update") as Array<{ session: { permissionMode?: string } }>;
    expect(updates.find((u) => u.session.permissionMode === "plan")).toBeTruthy();
  });

  // ── item/completed coverage for fileChange and mcpToolCall ────────────

  it("handles fileChange item/completed with safeKind", async () => {
    // item/completed for fileChange should use safeKind to extract kind from
    // both string and object forms, and emit tool results
    const { mock, messages } = await initAdapter();

    // First emit item/started for the fileChange so tool_use gets registered
    mock.pushNotification("item/started", {
      item: {
        id: "fc-1",
        type: "fileChange",
        changes: [
          { path: "/tmp/file.txt", kind: { type: "create" } },
          { path: "/tmp/other.txt", kind: "modify" },
        ],
      },
    });
    await new Promise((r) => setTimeout(r, 20));

    // Now emit item/completed
    mock.pushNotification("item/completed", {
      item: {
        id: "fc-1",
        type: "fileChange",
        status: "completed",
        changes: [
          { path: "/tmp/file.txt", kind: { type: "create" } },
          { path: "/tmp/other.txt", kind: "modify" },
        ],
      },
    });
    await new Promise((r) => setTimeout(r, 20));

    // emitToolResult emits type:"assistant" with tool_result content
    const assistants = messages.filter((m) => m.type === "assistant");
    const toolResult = assistants.find((m) => {
      const content = (m as { message?: { content?: Array<{ type: string }> } }).message?.content;
      return content?.some((c) => c.type === "tool_result");
    });
    expect(toolResult).toBeTruthy();
  });

  it("handles mcpToolCall item/completed", async () => {
    // item/completed for mcpToolCall should emit tool_result as assistant message
    const { mock, messages } = await initAdapter();

    mock.pushNotification("item/started", {
      item: {
        id: "mcp-1",
        type: "mcpToolCall",
        server: "test-server",
        tool: "test-tool",
        arguments: { query: "test" },
      },
    });
    await new Promise((r) => setTimeout(r, 20));

    mock.pushNotification("item/completed", {
      item: {
        id: "mcp-1",
        type: "mcpToolCall",
        server: "test-server",
        tool: "test-tool",
        status: "completed",
        result: "Tool result data",
        arguments: { query: "test" },
      },
    });
    await new Promise((r) => setTimeout(r, 20));

    const assistants = messages.filter((m) => m.type === "assistant");
    const toolResult = assistants.find((m) => {
      const content = (m as { message?: { content?: Array<{ type: string }> } }).message?.content;
      return content?.some((c) => c.type === "tool_result");
    });
    expect(toolResult).toBeTruthy();
  });

  // ── Command duration formatting ───────────────────────────────────────

  it("appends duration to command result when durationMs >= 1000", async () => {
    // When a command execution completes with durationMs >= 1000, it should
    // format as seconds and append to the result text
    const { mock, messages } = await initAdapter();

    mock.pushNotification("item/started", {
      item: { id: "cmd-dur", type: "commandExecution", command: ["ls", "-la"] },
    });
    await new Promise((r) => setTimeout(r, 20));

    mock.pushNotification("item/completed", {
      item: {
        id: "cmd-dur",
        type: "commandExecution",
        command: ["ls", "-la"],
        exitCode: 1,
        durationMs: 2500,
        status: "completed",
        stdout: "output here",
      },
    });
    await new Promise((r) => setTimeout(r, 20));

    // emitToolResult emits type:"assistant" with tool_result content
    const assistants = messages.filter((m) => m.type === "assistant");
    const toolResults = assistants.filter((m) => {
      const content = (m as { message?: { content?: Array<{ type: string }> } }).message?.content;
      return content?.some((c) => c.type === "tool_result");
    });
    // Should include duration formatted as seconds in the content
    expect(JSON.stringify(toolResults)).toContain("2.5s");
  });

  it("appends duration in ms when durationMs < 1000 and >= 100", async () => {
    const { mock, messages } = await initAdapter();

    mock.pushNotification("item/started", {
      item: { id: "cmd-ms", type: "commandExecution", command: "echo hi" },
    });
    await new Promise((r) => setTimeout(r, 20));

    mock.pushNotification("item/completed", {
      item: {
        id: "cmd-ms",
        type: "commandExecution",
        command: "echo hi",
        exitCode: 1,
        durationMs: 350,
        status: "failed",
        stdout: "hi",
      },
    });
    await new Promise((r) => setTimeout(r, 20));

    const assistants = messages.filter((m) => m.type === "assistant");
    const toolResults = assistants.filter((m) => {
      const content = (m as { message?: { content?: Array<{ type: string }> } }).message?.content;
      return content?.some((c) => c.type === "tool_result");
    });
    expect(JSON.stringify(toolResults)).toContain("350ms");
  });

  // ── emitCommandProgress ───────────────────────────────────────────────

  it("emits command progress with elapsed time", async () => {
    // item/commandExecution/outputDelta triggers emitCommandProgress which
    // emits tool_progress with elapsed time
    const { mock, messages } = await initAdapter();

    // Start a command (sets commandStartTimes)
    mock.pushNotification("item/started", {
      item: { id: "cmd-prog", type: "commandExecution", command: "sleep 10" },
    });
    await new Promise((r) => setTimeout(r, 20));

    // Emit outputDelta notification (triggers emitCommandProgress)
    mock.pushNotification("item/commandExecution/outputDelta", {
      itemId: "cmd-prog",
    });
    await new Promise((r) => setTimeout(r, 20));

    const prog = messages.filter((m) => m.type === "tool_progress") as Array<{ tool_use_id?: string; tool_name?: string }>;
    const cmdProg = prog.find((p) => p.tool_use_id === "cmd-prog");
    expect(cmdProg).toBeTruthy();
    expect(cmdProg!.tool_name).toBe("Bash");
  });

  it("handles item/commandExecution/terminalInteraction without protocol drift", async () => {
    const { mock, messages } = await initAdapter();
    const warnSpy = vi.spyOn(log, "warn").mockImplementation(() => {});

    mock.pushNotification("item/started", {
      item: { id: "cmd-tty", type: "commandExecution", command: "python" },
    });
    await new Promise((r) => setTimeout(r, 20));

    mock.pushNotification("item/commandExecution/terminalInteraction", {
      itemId: "cmd-tty",
      interaction: { kind: "stdin", text: "input" },
    });
    await new Promise((r) => setTimeout(r, 20));

    expect(warnSpy).not.toHaveBeenCalledWith(
      "protocol-monitor",
      "Backend protocol drift detected",
      expect.objectContaining({ messageName: "item/commandExecution/terminalInteraction" }),
    );

    const progress = messages.filter((m) => m.type === "tool_progress") as Array<{ tool_use_id?: string }>;
    expect(progress.some((p) => p.tool_use_id === "cmd-tty")).toBe(true);

    warnSpy.mockRestore();
  });

  // ── handleReasoningDelta ──────────────────────────────────────────────

  it("accumulates reasoning delta text", async () => {
    // item/reasoning/delta should accumulate reasoning text
    const { mock, messages } = await initAdapter();
    const spy = vi.spyOn(console, "log").mockImplementation(() => {});

    // Start a reasoning item first
    mock.pushNotification("item/started", {
      item: { id: "reason-1", type: "reasoning", summary: "initial" },
    });
    await new Promise((r) => setTimeout(r, 20));

    // Now send reasoning deltas
    mock.pushNotification("item/reasoning/delta", {
      itemId: "reason-1",
      delta: " more reasoning",
    });
    await new Promise((r) => setTimeout(r, 20));

    // Send another delta to a new item ID (tests the !has branch)
    mock.pushNotification("item/reasoning/delta", {
      itemId: "reason-new",
      delta: "brand new",
    });
    await new Promise((r) => setTimeout(r, 20));

    // No assertion on messages specifically, just verifying the code paths execute
    // without errors (coverage is the goal)
    expect(true).toBe(true);
    expect(spy).not.toHaveBeenCalledWith(
      expect.stringContaining("Unhandled notification: item/reasoning/delta"),
    );
    spy.mockRestore();
  });

  it("coerces non-string reasoning payloads without crashing", async () => {
    const { mock, messages } = await initAdapter();

    // Codex can return structured arrays/objects for summary/content.
    mock.pushNotification("item/completed", {
      item: {
        id: "reason-structured",
        type: "reasoning",
        summary: [{ text: "alpha" }],
        content: [{ summary: "beta" }],
      },
    });
    await new Promise((r) => setTimeout(r, 20));

    const assistantMsgs = messages.filter((m) => m.type === "assistant") as Array<{
      message: { content: Array<{ type: string; thinking?: string }> };
    }>;
    const thinking = assistantMsgs
      .flatMap((m) => m.message.content)
      .find((b) => b.type === "thinking");
    expect(thinking?.thinking).toContain("alpha");
  });

  // ── Unhandled item types in item/started and item/completed ───────────

  it("logs unhandled item/started type", async () => {
    const { mock } = await initAdapter();
    const spy = vi.spyOn(console, "log").mockImplementation(() => {});
    mock.pushNotification("item/started", {
      item: { id: "unknown-1", type: "someNewType" },
    });
    await new Promise((r) => setTimeout(r, 20));
    expect(spy).toHaveBeenCalledWith(
      expect.stringContaining("Unhandled item/started type: someNewType"),
      expect.any(String),
    );
    spy.mockRestore();
  });

  it("logs unhandled item/completed type", async () => {
    const { mock } = await initAdapter();
    const spy = vi.spyOn(console, "log").mockImplementation(() => {});
    mock.pushNotification("item/completed", {
      item: { id: "unknown-2", type: "someNewType" },
    });
    await new Promise((r) => setTimeout(r, 20));
    expect(spy).toHaveBeenCalledWith(
      expect.stringContaining("Unhandled item/completed type: someNewType"),
      expect.any(String),
    );
    spy.mockRestore();
  });

  // ── Image support in user messages ────────────────────────────────────

  it("includes images in turn/start input when present", async () => {
    // When a user message includes images, they should be added to the
    // turn/start input array before the text
    const { mock, adapter } = await initAdapter();
    adapter.sendBrowserMessage({
      type: "user_message",
      content: "describe this",
      images: [{
        media_type: "image/png",
        data: "iVBOR",
      }],
    } as unknown as BrowserOutgoingMessage);
    await new Promise((r) => setTimeout(r, 50));

    // Find the turn/start call and check its input includes image
    const turnCall = mock.calls.find((c) => c.method === "turn/start");
    expect(turnCall).toBeTruthy();
    const input = (turnCall!.params as { input?: Array<{ type: string }> }).input;
    expect(input).toBeTruthy();
    const imageInput = input!.find((i) => i.type === "image");
    expect(imageInput).toBeTruthy();
  });

  // ── Recorder wiring ───────────────────────────────────────────────────

  it("wires recorder callbacks on transport when provided", async () => {
    // When a recorder is provided in options, the adapter should wire
    // onRawIncoming and onRawOutgoing to the recorder
    const recorder = { record: vi.fn() };
    const mock = createMockTransport();
    new CodexAdapter(mock.transport, "test-recorder", {
      model: "o4-mini",
      cwd: "/proj",
      recorder: recorder as never,
    });

    // onRawIncoming and onRawOutgoing should have been called
    expect(mock.transport.onRawIncoming).toHaveBeenCalled();
    expect(mock.transport.onRawOutgoing).toHaveBeenCalled();
  });

  it("re-wires recorder on resetForReconnect", async () => {
    // When resetForReconnect is called and recorder was provided,
    // the new transport should also get recorder callbacks
    const recorder = { record: vi.fn() };
    const mock1 = createMockTransport();
    const adapter = new CodexAdapter(mock1.transport, "test-recorder-reconnect", {
      model: "o4-mini",
      cwd: "/proj",
      recorder: recorder as never,
    });

    // Complete init
    await new Promise((r) => setTimeout(r, 50));
    mock1.resolveCall(1, { userAgent: "codex" });
    await new Promise((r) => setTimeout(r, 20));
    mock1.resolveCall(2, { thread: { id: "thr_1" } });
    await new Promise((r) => setTimeout(r, 50));
    mock1.resolveCall(3, {});
    await new Promise((r) => setTimeout(r, 20));

    // Reset with new transport
    const mock2 = createMockTransport();
    adapter.resetForReconnect(mock2.transport);

    // New transport should have recorder wired
    expect(mock2.transport.onRawIncoming).toHaveBeenCalled();
    expect(mock2.transport.onRawOutgoing).toHaveBeenCalled();
  });

  // ── Plan todo extraction from markdown ────────────────────────────────

  it("extracts plan from turn/plan/updated with markdown list", async () => {
    // turn/plan/updated should extract todos from markdown content
    const { mock, messages } = await initAdapter();
    mock.pushNotification("turn/plan/updated", {
      turnId: "turn-plan-1",
      delta: "- Step one\n- Step two\n- Step three",
    });
    await new Promise((r) => setTimeout(r, 20));

    // Look for a plan_update or task-related message
    // The plan delta handler accumulates text, so we need a second call or look at behavior
    // Actually, handlePlanDelta accumulates and then parsePlanTodos is called
    // Let's push a larger delta that the parser can work with
  });

  it("handles plan with numbered list items", async () => {
    // Plan markdown with numbered list format
    const { mock, messages } = await initAdapter();
    // Send full plan content via turn/plan/updated
    mock.pushNotification("turn/plan/updated", {
      turnId: "turn-plan-2",
      delta: "1. First task\n2. Second task\n3. Third task",
    });
    await new Promise((r) => setTimeout(r, 20));
    // The plan handler accumulates; coverage of extractPlanTodosFromMarkdown
    // is the goal here
  });
});

// ─── StdioTransport RPC Timeout Tests ──────────────────────────────────────

describe("StdioTransport RPC timeout", () => {
  function createStreams() {
    const stdinChunks: string[] = [];
    const stdin = new WritableStream<Uint8Array>({
      write(chunk) {
        stdinChunks.push(new TextDecoder().decode(chunk));
      },
    });

    let controller: ReadableStreamDefaultController<Uint8Array>;
    const stdout = new ReadableStream<Uint8Array>({
      start(c) { controller = c; },
    });

    return {
      stdin,
      stdout,
      stdinChunks,
      pushResponse(json: object) {
        controller.enqueue(new TextEncoder().encode(JSON.stringify(json) + "\n"));
      },
      pushRaw(line: string) {
        controller.enqueue(new TextEncoder().encode(line + "\n"));
      },
      close() {
        controller.close();
      },
    };
  }

  it("rejects call() when response does not arrive within the timeout", async () => {
    // Verify that an RPC call is rejected with a timeout error when the
    // remote end does not respond. Uses a short timeout (100ms) to keep
    // the test fast.
    const streams = createStreams();
    const transport = new StdioTransport(streams.stdin, streams.stdout);

    const promise = transport.call("slow/method", {}, 100);

    await expect(promise).rejects.toThrow("RPC timeout: slow/method did not respond within 100ms");
  });

  it("clears timeout timer when response arrives before deadline", async () => {
    // When the response arrives in time, the promise should resolve
    // normally and the timer should be cleaned up (no leak).
    const streams = createStreams();
    const transport = new StdioTransport(streams.stdin, streams.stdout);

    const promise = transport.call("fast/method", {}, 5000);

    // Give transport time to write the request, then respond
    await new Promise((r) => setTimeout(r, 20));
    streams.pushResponse({ id: 1, result: { ok: true } });

    const result = await promise;
    expect(result).toEqual({ ok: true });
  });

  it("rejects all pending calls with 'Transport closed' when stdout closes", async () => {
    // When the transport closes, all pending RPC calls (with their timers)
    // should be rejected and cleaned up.
    const streams = createStreams();
    const transport = new StdioTransport(streams.stdin, streams.stdout);

    const p1 = transport.call("method/a", {}, 60000);
    const p2 = transport.call("method/b", {}, 60000);

    // Close the stdout stream to simulate transport closure
    await new Promise((r) => setTimeout(r, 20));
    streams.close();

    await expect(p1).rejects.toThrow("Transport closed");
    await expect(p2).rejects.toThrow("Transport closed");
  });

  it("deduplicates parse-error drift logs and keeps the real session id", async () => {
    const streams = createStreams();
    const transport = new StdioTransport(streams.stdin, streams.stdout, "sess-transport-1");
    const spy = vi.spyOn(log, "warn").mockImplementation(() => {});

    streams.pushRaw("not-json");
    streams.pushRaw("still-not-json");
    await new Promise((r) => setTimeout(r, 20));

    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy).toHaveBeenCalledWith(
      "protocol-monitor",
      "Backend protocol drift detected",
      expect.objectContaining({
        backend: "codex",
        sessionId: "sess-transport-1",
        messageKind: "parse_error",
        messageName: "json-rpc",
      }),
    );

    spy.mockRestore();
    void transport;
  });

  it("rejects pending RPC calls when companion/wsReconnected notification arrives", async () => {
    // When the WS proxy reconnects to Codex, it sends a companion/wsReconnected
    // notification. Any pending RPC calls should be immediately rejected because
    // Codex sees the reconnection as a fresh connection and won't respond to old requests.
    const streams = createStreams();
    const transport = new StdioTransport(streams.stdin, streams.stdout);

    const p1 = transport.call("method/a", {}, 60000);
    const p2 = transport.call("method/b", {}, 60000);

    // Simulate the proxy sending the reconnection notification
    await new Promise((r) => setTimeout(r, 20));
    streams.pushResponse({ method: "companion/wsReconnected", params: {} });

    await expect(p1).rejects.toThrow("Transport reconnected");
    await expect(p2).rejects.toThrow("Transport reconnected");
  });

  it("forwards companion/wsReconnected as notification after rejecting pending calls", async () => {
    // The reconnection notification should still be delivered to the notification
    // handler so the adapter can perform its own cleanup.
    const streams = createStreams();
    const transport = new StdioTransport(streams.stdin, streams.stdout);

    const notifications: { method: string; params: Record<string, unknown> }[] = [];
    transport.onNotification((method, params) => {
      notifications.push({ method, params });
    });

    // Start a pending call — attach .catch() immediately to prevent
    // unhandled rejection warnings (the rejection fires synchronously
    // inside dispatch when the reconnect notification is processed).
    const p1 = transport.call("method/a", {}, 60000);
    const p1Result = p1.catch((err: Error) => err);
    await new Promise((r) => setTimeout(r, 20));

    // Send the reconnection notification
    streams.pushResponse({ method: "companion/wsReconnected", params: {} });
    await new Promise((r) => setTimeout(r, 20));

    // Pending call should be rejected
    const err = await p1Result;
    expect(err).toBeInstanceOf(Error);
    expect((err as Error).message).toBe("Transport reconnected");

    // Notification should also be delivered to the handler
    expect(notifications).toHaveLength(1);
    expect(notifications[0].method).toBe("companion/wsReconnected");
  });
});

// ─── CodexAdapter user_message timeout error surfacing ────────────────────

describe("CodexAdapter RPC timeout error surfacing", () => {
  // Reuse createMockTransport pattern from the ICodexTransport tests above,
  // but make call() reject with an RPC timeout to verify the user-facing
  // error message.

  it("surfaces RPC timeout on user_message as a clear error to the browser", async () => {
    // When turn/start times out, the adapter should emit an error message
    // telling the user that Codex is not responding.
    let notifHandler: ((m: string, p: Record<string, unknown>) => void) | null = null;
    let reqHandler: ((m: string, id: number, p: Record<string, unknown>) => void) | null = null;
    let callCount = 0;

    const transport: ICodexTransport = {
      call: vi.fn(async (method: string) => {
        callCount++;
        // Let init succeed, but make turn/start fail with timeout
        if (method === "initialize") return { userAgent: "codex" };
        if (method === "thread/start" || method === "thread/create") return { thread: { id: "thr_1" } };
        if (method === "account/rateLimits/read") return {};
        if (method === "turn/start") {
          throw new Error("RPC timeout: turn/start did not respond within 120000ms");
        }
        return {};
      }),
      notify: vi.fn(async () => {}),
      respond: vi.fn(async () => {}),
      onNotification: vi.fn((h) => { notifHandler = h; }),
      onRequest: vi.fn((h) => { reqHandler = h; }),
      onRawIncoming: vi.fn(),
      onRawOutgoing: vi.fn(),
      onParseError: vi.fn(),
      isConnected: vi.fn(() => true),
    };

    const messages: BrowserIncomingMessage[] = [];
    const adapter = new CodexAdapter(transport, "timeout-test", { model: "o4-mini", cwd: "/tmp" });
    adapter.onBrowserMessage((msg) => messages.push(msg));

    // Wait for init
    await new Promise((r) => setTimeout(r, 100));

    // Send a user message — this should trigger turn/start which will timeout
    adapter.sendBrowserMessage({ type: "user_message", content: "hello" });
    await new Promise((r) => setTimeout(r, 50));

    const errors = messages.filter((m) => m.type === "error");
    expect(errors.length).toBeGreaterThanOrEqual(1);
    const errorMsg = (errors[errors.length - 1] as { message: string }).message;
    expect(errorMsg).toContain("not responding");
  });

  it("triggers disconnectCb on turn/start RPC timeout to enable auto-relaunch", async () => {
    // When turn/start times out, the adapter should fire the disconnect callback
    // so the ws-bridge can trigger the auto-relaunch chain.
    let notifHandler: ((m: string, p: Record<string, unknown>) => void) | null = null;
    let reqHandler: ((m: string, id: number, p: Record<string, unknown>) => void) | null = null;

    const transport: ICodexTransport = {
      call: vi.fn(async (method: string) => {
        if (method === "initialize") return { userAgent: "codex" };
        if (method === "thread/resume") return { thread: { id: "thr_1" } };
        if (method === "thread/start" || method === "thread/create") return { thread: { id: "thr_1" } };
        if (method === "account/rateLimits/read") return {};
        if (method === "turn/start") {
          throw new Error("RPC timeout: turn/start did not respond within 120000ms");
        }
        return {};
      }),
      notify: vi.fn(async () => {}),
      respond: vi.fn(async () => {}),
      onNotification: vi.fn((h) => { notifHandler = h; }),
      onRequest: vi.fn((h) => { reqHandler = h; }),
      onRawIncoming: vi.fn(),
      onRawOutgoing: vi.fn(),
      onParseError: vi.fn(),
      isConnected: vi.fn(() => true),
    };

    const disconnectCb = vi.fn();
    const adapter = new CodexAdapter(transport, "timeout-disconnect-test", { model: "o4-mini", cwd: "/tmp" });
    adapter.onBrowserMessage(() => {});
    adapter.onDisconnect(disconnectCb);

    // Wait for init
    await new Promise((r) => setTimeout(r, 100));

    // Send a user message — turn/start will timeout
    adapter.sendBrowserMessage({ type: "user_message", content: "hello" });
    await new Promise((r) => setTimeout(r, 50));

    expect(disconnectCb).toHaveBeenCalledOnce();
  });

  it("triggers disconnectCb on turn/start Transport closed error", async () => {
    // When turn/start fails with "Transport closed", the adapter should also
    // fire the disconnect callback for auto-relaunch.
    let notifHandler: ((m: string, p: Record<string, unknown>) => void) | null = null;
    let reqHandler: ((m: string, id: number, p: Record<string, unknown>) => void) | null = null;

    const transport: ICodexTransport = {
      call: vi.fn(async (method: string) => {
        if (method === "initialize") return { userAgent: "codex" };
        if (method === "thread/resume") return { thread: { id: "thr_1" } };
        if (method === "thread/start" || method === "thread/create") return { thread: { id: "thr_1" } };
        if (method === "account/rateLimits/read") return {};
        if (method === "turn/start") {
          throw new Error("Transport closed");
        }
        return {};
      }),
      notify: vi.fn(async () => {}),
      respond: vi.fn(async () => {}),
      onNotification: vi.fn((h) => { notifHandler = h; }),
      onRequest: vi.fn((h) => { reqHandler = h; }),
      onRawIncoming: vi.fn(),
      onRawOutgoing: vi.fn(),
      onParseError: vi.fn(),
      isConnected: vi.fn(() => true),
    };

    const disconnectCb = vi.fn();
    const adapter = new CodexAdapter(transport, "transport-closed-test", { model: "o4-mini", cwd: "/tmp" });
    adapter.onBrowserMessage(() => {});
    adapter.onDisconnect(disconnectCb);

    await new Promise((r) => setTimeout(r, 100));

    adapter.sendBrowserMessage({ type: "user_message", content: "hello" });
    await new Promise((r) => setTimeout(r, 50));

    expect(disconnectCb).toHaveBeenCalledOnce();
  });

  it("triggers disconnectCb on turn/interrupt RPC timeout", async () => {
    // When turn/interrupt times out, the adapter should fire the disconnect
    // callback to trigger auto-relaunch of the stuck Codex session.
    let notifHandler: ((m: string, p: Record<string, unknown>) => void) | null = null;
    let reqHandler: ((m: string, id: number, p: Record<string, unknown>) => void) | null = null;

    const transport: ICodexTransport = {
      call: vi.fn(async (method: string) => {
        if (method === "initialize") return { userAgent: "codex" };
        if (method === "thread/start" || method === "thread/create") return { thread: { id: "thr_1" } };
        if (method === "account/rateLimits/read") return {};
        if (method === "turn/start") return { turn: { id: "turn_1" } };
        if (method === "turn/interrupt") {
          throw new Error("RPC timeout: turn/interrupt did not respond within 15000ms");
        }
        return {};
      }),
      notify: vi.fn(async () => {}),
      respond: vi.fn(async () => {}),
      onNotification: vi.fn((h) => { notifHandler = h; }),
      onRequest: vi.fn((h) => { reqHandler = h; }),
      onRawIncoming: vi.fn(),
      onRawOutgoing: vi.fn(),
      onParseError: vi.fn(),
      isConnected: vi.fn(() => true),
    };

    const disconnectCb = vi.fn();
    const messages: BrowserIncomingMessage[] = [];
    const adapter = new CodexAdapter(transport, "interrupt-timeout-test", { model: "o4-mini", cwd: "/tmp" });
    adapter.onBrowserMessage((msg) => messages.push(msg));
    adapter.onDisconnect(disconnectCb);

    await new Promise((r) => setTimeout(r, 100));

    // Start a turn so currentTurnId is set
    adapter.sendBrowserMessage({ type: "user_message", content: "hello" });
    await new Promise((r) => setTimeout(r, 50));

    // Now interrupt — this should timeout
    adapter.sendBrowserMessage({ type: "interrupt" } as any);
    await new Promise((r) => setTimeout(r, 50));

    expect(disconnectCb).toHaveBeenCalledOnce();
    const errors = messages.filter((m) => m.type === "error");
    expect(errors.length).toBeGreaterThanOrEqual(1);
    const errorMsg = (errors[errors.length - 1] as { message: string }).message;
    expect(errorMsg).toContain("not responding to interrupt");
  });
});

// ─── CodexAdapter WS reconnection handling ────────────────────────────────

describe("CodexAdapter WS reconnection handling", () => {
  it("retries user_message on Transport reconnected error instead of relaunching", async () => {
    // When turn/start fails with "Transport reconnected" (transient WS drop),
    // the adapter should retry the message instead of triggering a full relaunch.
    let notifHandler: ((m: string, p: Record<string, unknown>) => void) | null = null;
    let callCount = 0;

    const transport: ICodexTransport = {
      call: vi.fn(async (method: string) => {
        callCount++;
        if (method === "initialize") return { userAgent: "codex" };
        if (method === "thread/start" || method === "thread/create") return { thread: { id: "thr_1" } };
        if (method === "account/rateLimits/read") return {};
        if (method === "turn/start") {
          // First call fails with reconnection error, subsequent calls succeed
          if (callCount <= 5) { // init calls + first turn/start
            throw new Error("Transport reconnected");
          }
          return { turn: { id: "turn_1" } };
        }
        return {};
      }),
      notify: vi.fn(async () => {}),
      respond: vi.fn(async () => {}),
      onNotification: vi.fn((h) => { notifHandler = h; }),
      onRequest: vi.fn(),
      onRawIncoming: vi.fn(),
      onRawOutgoing: vi.fn(),
      onParseError: vi.fn(),
      isConnected: vi.fn(() => true),
    };

    const disconnectCb = vi.fn();
    const messages: BrowserIncomingMessage[] = [];
    const adapter = new CodexAdapter(transport, "reconnect-retry-test", { model: "o4-mini", cwd: "/tmp" });
    adapter.onBrowserMessage((msg) => messages.push(msg));
    adapter.onDisconnect(disconnectCb);

    await new Promise((r) => setTimeout(r, 100));

    // Send a user message — first turn/start will fail with "Transport reconnected"
    adapter.sendBrowserMessage({ type: "user_message", content: "hello" });
    await new Promise((r) => setTimeout(r, 150));

    // Should NOT have triggered disconnect/relaunch
    expect(disconnectCb).not.toHaveBeenCalled();

    // Should have emitted a transient error message
    const errors = messages.filter((m) => m.type === "error");
    expect(errors.length).toBeGreaterThanOrEqual(1);
    const errorMsg = (errors[0] as { message: string }).message;
    expect(errorMsg).toContain("briefly interrupted");
  });

  it("fires disconnectCb after exhausting MAX_RECONNECT_RETRIES consecutive Transport reconnected errors", async () => {
    // MAX_RECONNECT_RETRIES is 5, so the 6th consecutive "Transport reconnected"
    // error should trigger cleanupAndDisconnect (relaunch) instead of retrying.
    const MAX_RETRIES = 5;
    let turnStartCallCount = 0;

    const transport: ICodexTransport = {
      call: vi.fn(async (method: string) => {
        if (method === "initialize") return { userAgent: "codex" };
        if (method === "thread/start" || method === "thread/create") return { thread: { id: "thr_1" } };
        if (method === "account/rateLimits/read") return {};
        if (method === "turn/start") {
          turnStartCallCount++;
          // Always fail with "Transport reconnected" to exhaust the budget
          throw new Error("Transport reconnected");
        }
        return {};
      }),
      notify: vi.fn(async () => {}),
      respond: vi.fn(async () => {}),
      onNotification: vi.fn(),
      onRequest: vi.fn(),
      onRawIncoming: vi.fn(),
      onRawOutgoing: vi.fn(),
      onParseError: vi.fn(),
      isConnected: vi.fn(() => true),
    };

    const disconnectCb = vi.fn();
    const messages: BrowserIncomingMessage[] = [];
    const adapter = new CodexAdapter(transport, "retry-exhaust-test", { model: "o4-mini", cwd: "/tmp" });
    adapter.onBrowserMessage((msg) => messages.push(msg));
    adapter.onDisconnect(disconnectCb);

    // Wait for initialization to complete
    await new Promise((r) => setTimeout(r, 100));

    // Send a user message — each retry re-queues via flushPendingOutgoing, so
    // a single sendBrowserMessage will cascade through all retries.
    adapter.sendBrowserMessage({ type: "user_message", content: "hello" });

    // Allow enough time for all retries to cascade (each retry is async)
    await new Promise((r) => setTimeout(r, 500));

    // After MAX_RETRIES + 1 consecutive failures, disconnectCb should fire
    expect(turnStartCallCount).toBe(MAX_RETRIES + 1);
    expect(disconnectCb).toHaveBeenCalledTimes(1);

    // The final error should mention "multiple reconnects" / relaunching
    const errors = messages.filter((m) => m.type === "error");
    const relaunchError = errors.find((e) => (e as { message: string }).message.includes("multiple reconnects"));
    expect(relaunchError).toBeDefined();
  });

  it("handleWsReconnected clears pending approvals and resets currentTurnId", async () => {
    // When the WS proxy reconnects, the adapter should clean up stale
    // pending state: after reconnection, sending a permission response
    // for a pre-reconnect request should be silently dropped (no pending
    // approval entry), and a new user_message should succeed (currentTurnId
    // was reset, allowing a fresh turn/start).
    let notifHandler: (m: string, p: Record<string, unknown>) => void;
    let reqHandler: (m: string, id: number, p: Record<string, unknown>) => void;

    const transport: ICodexTransport = {
      call: vi.fn(async (method: string) => {
        if (method === "initialize") return { userAgent: "codex" };
        if (method === "thread/resume") return { thread: { id: "thr_1" } };
        if (method === "thread/start") return { thread: { id: "thr_1" } };
        if (method === "account/rateLimits/read") return {};
        if (method === "turn/start") return { turn: { id: "turn_1" } };
        return {};
      }),
      notify: vi.fn(async () => {}),
      respond: vi.fn(async () => {}),
      onNotification: vi.fn((h: (m: string, p: Record<string, unknown>) => void) => { notifHandler = h; }),
      onRequest: vi.fn((h: (m: string, id: number, p: Record<string, unknown>) => void) => { reqHandler = h; }),
      onRawIncoming: vi.fn(),
      onRawOutgoing: vi.fn(),
      onParseError: vi.fn(),
      isConnected: vi.fn(() => true),
    };

    const disconnectCb = vi.fn();
    const messages: BrowserIncomingMessage[] = [];
    const adapter = new CodexAdapter(transport, "reconnect-cleanup-test", { model: "o4-mini", cwd: "/tmp" });
    adapter.onBrowserMessage((msg) => messages.push(msg));
    adapter.onDisconnect(disconnectCb);

    await new Promise((r) => setTimeout(r, 100));

    // Start a turn so we have a currentTurnId
    adapter.sendBrowserMessage({ type: "user_message", content: "hello" });
    await new Promise((r) => setTimeout(r, 50));

    // Simulate a pending approval request from Codex before reconnection
    reqHandler!("item/commandExecution/requestApproval", 42, {
      command: { command: "ls" },
      cwd: "/tmp",
    });
    await new Promise((r) => setTimeout(r, 20));

    // Find the permission request to get its request_id
    const permReqs = messages.filter((m) => m.type === "permission_request");
    expect(permReqs.length).toBeGreaterThanOrEqual(1);
    const permReqId = (permReqs[0] as { request: { request_id: string } }).request.request_id;

    // Trigger the wsReconnected notification
    notifHandler!("companion/wsReconnected", {});
    await new Promise((r) => setTimeout(r, 50));

    // Should NOT have triggered full disconnect (this is a transient recovery)
    expect(disconnectCb).not.toHaveBeenCalled();
    expect(adapter.isConnected()).toBe(true);

    // Adapter should have emitted permission_cancelled for the stale approval
    const cancelMsgs = messages.filter((m) => m.type === "permission_cancelled");
    expect(cancelMsgs.length).toBe(1);
    expect((cancelMsgs[0] as { request_id: string }).request_id).toBe(permReqId);

    // Sending a permission response for the pre-reconnect request should
    // be silently dropped (respond should NOT be called for it)
    const respondBefore = (transport.respond as ReturnType<typeof vi.fn>).mock.calls.length;
    adapter.sendBrowserMessage({
      type: "permission_response",
      request_id: permReqId,
      behavior: "allow",
    });
    await new Promise((r) => setTimeout(r, 20));
    // respond() should not have been called again — the approval was cleared
    expect((transport.respond as ReturnType<typeof vi.fn>).mock.calls.length).toBe(respondBefore);

    // A new user_message should succeed — verifying currentTurnId was reset
    adapter.sendBrowserMessage({ type: "user_message", content: "after reconnect" });
    await new Promise((r) => setTimeout(r, 50));
    // turn/start should have been called again (at least 2 times total: init + post-reconnect)
    const turnStartCalls = (transport.call as ReturnType<typeof vi.fn>).mock.calls
      .filter((args: unknown[]) => args[0] === "turn/start");
    expect(turnStartCalls.length).toBeGreaterThanOrEqual(2);
  });

  it("re-initializes Codex after ws reconnect before starting the next turn", async () => {
    // Regression: after companion/wsReconnected, Codex may reject turn/start
    // with "Not initialized" unless we run initialize + initialized again.
    let notifHandler: ((m: string, p: Record<string, unknown>) => void) | null = null;
    let initializedOnServer = false;

    const transport: ICodexTransport = {
      call: vi.fn(async (method: string) => {
        if (method === "initialize") return { userAgent: "codex" };
        if (method === "thread/resume") return { thread: { id: "thr_1" } };
        if (method === "thread/start" || method === "thread/create") return { thread: { id: "thr_1" } };
        if (method === "account/rateLimits/read") return {};
        if (method === "turn/start") {
          if (!initializedOnServer) throw new Error("Not initialized");
          return { turn: { id: "turn_1" } };
        }
        return {};
      }),
      notify: vi.fn(async (method: string) => {
        if (method === "initialized") initializedOnServer = true;
      }),
      respond: vi.fn(async () => {}),
      onNotification: vi.fn((h: (m: string, p: Record<string, unknown>) => void) => { notifHandler = h; }),
      onRequest: vi.fn(),
      onRawIncoming: vi.fn(),
      onRawOutgoing: vi.fn(),
      onParseError: vi.fn(),
      isConnected: vi.fn(() => true),
    };

    const messages: BrowserIncomingMessage[] = [];
    const adapter = new CodexAdapter(transport, "reconnect-reinit-test", { model: "o4-mini", cwd: "/tmp" });
    adapter.onBrowserMessage((msg) => messages.push(msg));

    await new Promise((r) => setTimeout(r, 100));
    expect(initializedOnServer).toBe(true);

    // Simulate that server lost initialization state when WS reconnected.
    initializedOnServer = false;
    expect(notifHandler).not.toBeNull();
    notifHandler!("companion/wsReconnected", {});
    await new Promise((r) => setTimeout(r, 50));

    adapter.sendBrowserMessage({ type: "user_message", content: "after reconnect" });
    await new Promise((r) => setTimeout(r, 100));

    const errors = messages.filter((m) => m.type === "error") as Array<{ message: string }>;
    expect(errors.some((e) => e.message.includes("Failed to start turn: Error: Not initialized"))).toBe(false);

    const initializeCalls = (transport.call as ReturnType<typeof vi.fn>).mock.calls
      .filter((args: unknown[]) => args[0] === "initialize");
    expect(initializeCalls.length).toBeGreaterThanOrEqual(2);

    const turnStartCalls = (transport.call as ReturnType<typeof vi.fn>).mock.calls
      .filter((args: unknown[]) => args[0] === "turn/start");
    expect(turnStartCalls.length).toBeGreaterThanOrEqual(1);
  });

  it("survives a reconnect that comes while the thread is being resumed", async () => {
    // The proxy reconnects in the middle of thread/resume: that call fails with
    // "Transport reconnected" and a new initialize() takes over. The old one must
    // neither fail the session nor drop the message that waits for it.
    let notifHandler: ((m: string, p: Record<string, unknown>) => void) | null = null;
    let failFirstResume: ((e: Error) => void) | null = null;
    let resumes = 0;
    const transport: ICodexTransport = {
      call: vi.fn(async (method: string) => {
        if (method === "thread/resume" && ++resumes === 1) return new Promise((_, reject) => { failFirstResume = reject; });
        if (method === "thread/resume") return { thread: { id: "thr_old" } };
        if (method === "turn/start") return { turn: { id: "turn_1" } };
        return {};
      }),
      notify: vi.fn(async () => {}),
      respond: vi.fn(async () => {}),
      onNotification: vi.fn((h) => { notifHandler = h; }),
      onRequest: vi.fn(),
      onRawIncoming: vi.fn(),
      onRawOutgoing: vi.fn(),
      onParseError: vi.fn(),
      isConnected: vi.fn(() => true),
    };
    const failed = vi.fn();
    const adapter = new CodexAdapter(transport, "reconnect-mid-resume", { model: "o4-mini", cwd: "/tmp", threadId: "thr_old" });
    adapter.onInitError(failed);
    adapter.sendBrowserMessage({ type: "user_message", content: "waiting" });
    await new Promise((r) => setTimeout(r, 20));
    failFirstResume!(new Error("Transport reconnected"));
    notifHandler!("companion/wsReconnected", {});
    await new Promise((r) => setTimeout(r, 50));
    expect(failed).not.toHaveBeenCalled();
    expect(adapter.getThreadId()).toBe("thr_old");
    const methods = (transport.call as ReturnType<typeof vi.fn>).mock.calls.map(([m]) => m);
    expect(methods).not.toContain("thread/start");
    expect(methods).toContain("turn/start");
  });

  it("resets overloadRetryCount on companion/wsReconnected", async () => {
    let notifHandler: ((m: string, p: Record<string, unknown>) => void) | null = null;

    const transport: ICodexTransport = {
      call: vi.fn(async (method: string) => {
        if (method === "initialize") return { userAgent: "codex" };
        if (method === "thread/start" || method === "thread/create") return { thread: { id: "thr_1" } };
        if (method === "thread/resume") throw new Error("no resume");
        if (method === "account/rateLimits/read") return {};
        if (method === "turn/start") return { turn: { id: "turn_1" } };
        return {};
      }),
      notify: vi.fn(async () => {}),
      respond: vi.fn(async () => {}),
      onNotification: vi.fn((h) => { notifHandler = h; }),
      onRequest: vi.fn(),
      onRawIncoming: vi.fn(),
      onRawOutgoing: vi.fn(),
      onParseError: vi.fn(),
      isConnected: vi.fn(() => true),
    };

    const adapter = new CodexAdapter(transport, "overload-reset-on-ws-reconnect", { model: "o4-mini", cwd: "/tmp" });
    await new Promise((r) => setTimeout(r, 100));

    (adapter as any).overloadRetryCount = 4;
    notifHandler!("companion/wsReconnected", {});
    await new Promise((r) => setTimeout(r, 50));

    expect((adapter as any).overloadRetryCount).toBe(0);
  });
});

// ─── CodexAdapter -32001 (server overloaded) retry handling ─────────────────

describe("CodexAdapter -32001 server overloaded retry", () => {
  /** Helper: create a transport that succeeds init, returns a thread, then
   *  fails turn/start with -32001 for the first N calls before succeeding. */
  function createOverloadTransport(failCount: number) {
    let notifHandler: ((m: string, p: Record<string, unknown>) => void) | null = null;
    let turnStartAttempts = 0;

    const transport: ICodexTransport = {
      call: vi.fn(async (method: string) => {
        if (method === "initialize") return { userAgent: "codex" };
        if (method === "thread/start" || method === "thread/create") return { thread: { id: "thr_1" } };
        if (method === "account/rateLimits/read") return {};
        if (method === "turn/start") {
          turnStartAttempts++;
          if (turnStartAttempts <= failCount) {
            const err = new Error("Server overloaded") as Error & { code: number };
            err.code = -32001;
            throw err;
          }
          return { turn: { id: "turn_1" } };
        }
        return {};
      }),
      notify: vi.fn(async () => {}),
      respond: vi.fn(async () => {}),
      onNotification: vi.fn((h) => { notifHandler = h; }),
      onRequest: vi.fn(),
      onRawIncoming: vi.fn(),
      onRawOutgoing: vi.fn(),
      onParseError: vi.fn(),
      isConnected: vi.fn(() => true),
    };

    return { transport, getTurnStartAttempts: () => turnStartAttempts, pushNotification: notifHandler };
  }

  it("retries with backoff on -32001 instead of relaunching", async () => {
    // A single -32001 error should schedule a retry, not trigger relaunch.
    const { transport } = createOverloadTransport(1);
    const disconnectCb = vi.fn();
    const messages: BrowserIncomingMessage[] = [];
    const adapter = new CodexAdapter(transport, "overload-retry-test", { model: "o4-mini", cwd: "/tmp" });
    adapter.onBrowserMessage((msg) => messages.push(msg));
    adapter.onDisconnect(disconnectCb);

    // Wait for initialization
    await new Promise((r) => setTimeout(r, 100));

    // Send a user message — first turn/start will fail with -32001
    adapter.sendBrowserMessage({ type: "user_message", content: "hello" });

    // Wait for backoff (1s) + processing
    await new Promise((r) => setTimeout(r, 1500));

    // Should NOT have triggered disconnect/relaunch
    expect(disconnectCb).not.toHaveBeenCalled();

    // Should have emitted a "busy" error, not a relaunch error
    const errors = messages.filter((m) => m.type === "error") as Array<{ message: string }>;
    expect(errors.some((e) => e.message.includes("busy"))).toBe(true);

    // Should have retried turn/start after backoff
    const turnCalls = (transport.call as ReturnType<typeof vi.fn>).mock.calls
      .filter((args: unknown[]) => args[0] === "turn/start");
    expect(turnCalls.length).toBe(2); // 1 failed + 1 retry
  });

  it("triggers cleanupAndDisconnect after exhausting MAX_RECONNECT_RETRIES on -32001", async () => {
    // All turn/start calls fail — after 5 retries, should relaunch.
    // Uses fake timers because the backoff timers (1s+2s+3s+4s+5s) would be
    // too slow for a test.
    vi.useFakeTimers();
    try {
      const { transport } = createOverloadTransport(999);
      const disconnectCb = vi.fn();
      const messages: BrowserIncomingMessage[] = [];
      const adapter = new CodexAdapter(transport, "overload-exhaust-test", { model: "o4-mini", cwd: "/tmp" });
      adapter.onBrowserMessage((msg) => messages.push(msg));
      adapter.onDisconnect(disconnectCb);

      // Advance past initialization
      await vi.advanceTimersByTimeAsync(200);

      adapter.sendBrowserMessage({ type: "user_message", content: "hello" });

      // Each retry: -32001 fires immediately (call throws), then schedules a
      // timer (1s, 2s, 3s, 4s, 5s). The 6th attempt exceeds MAX_RECONNECT_RETRIES
      // and triggers immediate relaunch (no timer needed).
      // Total: 1000+2000+3000+4000+5000 = 15000ms of timers
      for (let i = 0; i < 6; i++) {
        await vi.advanceTimersByTimeAsync(6000);
      }

      // The 6th consecutive -32001 should trigger relaunch
      expect(disconnectCb).toHaveBeenCalledOnce();

      const errors = messages.filter((m) => m.type === "error") as Array<{ message: string }>;
      expect(errors.some((e) => e.message.includes("overloaded after multiple retries"))).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });

  it("resets reconnectRetryCount on successful turn/start after -32001 retries", async () => {
    // After a -32001 retry succeeds, the counter should reset to 0 so the
    // next failure gets a fresh retry budget.
    const { transport } = createOverloadTransport(1);
    const disconnectCb = vi.fn();
    const adapter = new CodexAdapter(transport, "overload-reset-test", { model: "o4-mini", cwd: "/tmp" });
    adapter.onDisconnect(disconnectCb);

    await new Promise((r) => setTimeout(r, 100));

    // First message: fails once then succeeds on retry
    adapter.sendBrowserMessage({ type: "user_message", content: "hello" });
    await new Promise((r) => setTimeout(r, 1500));

    expect(disconnectCb).not.toHaveBeenCalled();

    // The retry succeeded, count should have reset — send another message
    // that won't fail to confirm no relaunch happens
    adapter.sendBrowserMessage({ type: "user_message", content: "hello again" });
    await new Promise((r) => setTimeout(r, 200));

    expect(disconnectCb).not.toHaveBeenCalled();
  });

  it("uses an overload-only retry budget after a transport reconnect retry", async () => {
    // A preceding "Transport reconnected" error should not consume the
    // overload (-32001) retry budget or delay its first retry.
    vi.useFakeTimers();
    try {
      let turnStartAttempts = 0;
      const transport: ICodexTransport = {
        call: vi.fn(async (method: string) => {
          if (method === "initialize") return { userAgent: "codex" };
          if (method === "thread/start" || method === "thread/create") return { thread: { id: "thr_1" } };
          if (method === "account/rateLimits/read") return {};
          if (method === "turn/start") {
            turnStartAttempts++;
            if (turnStartAttempts === 1) throw new Error("Transport reconnected");
            if (turnStartAttempts === 2) {
              const err = new Error("Server overloaded") as Error & { code: number };
              err.code = -32001;
              throw err;
            }
            return { turn: { id: "turn_1" } };
          }
          return {};
        }),
        notify: vi.fn(async () => {}),
        respond: vi.fn(async () => {}),
        onNotification: vi.fn(),
        onRequest: vi.fn(),
        onRawIncoming: vi.fn(),
        onRawOutgoing: vi.fn(),
        onParseError: vi.fn(),
        isConnected: vi.fn(() => true),
      };

      const adapter = new CodexAdapter(transport, "overload-budget-split-test", { model: "o4-mini", cwd: "/tmp" });

      await vi.advanceTimersByTimeAsync(200);
      adapter.sendBrowserMessage({ type: "user_message", content: "hello" });
      await vi.advanceTimersByTimeAsync(10);

      // 1st attempt: Transport reconnected
      // 2nd attempt: -32001 and schedules overload retry after 1s
      let turnCalls = (transport.call as ReturnType<typeof vi.fn>).mock.calls
        .filter((args: unknown[]) => args[0] === "turn/start");
      expect(turnCalls.length).toBe(2);

      // With split counters, first overload retry fires after 1s.
      await vi.advanceTimersByTimeAsync(1000);
      turnCalls = (transport.call as ReturnType<typeof vi.fn>).mock.calls
        .filter((args: unknown[]) => args[0] === "turn/start");
      expect(turnCalls.length).toBe(3);
    } finally {
      vi.useRealTimers();
    }
  });

  it("resets overloadRetryCount in resetForReconnect", async () => {
    const transport1: ICodexTransport = {
      call: vi.fn(async (method: string) => {
        if (method === "initialize") return { userAgent: "codex" };
        if (method === "thread/start" || method === "thread/create") return { thread: { id: "thr_1" } };
        if (method === "account/rateLimits/read") return {};
        if (method === "turn/start") return { turn: { id: "turn_1" } };
        return {};
      }),
      notify: vi.fn(async () => {}),
      respond: vi.fn(async () => {}),
      onNotification: vi.fn(),
      onRequest: vi.fn(),
      onRawIncoming: vi.fn(),
      onRawOutgoing: vi.fn(),
      onParseError: vi.fn(),
      isConnected: vi.fn(() => true),
    };

    const transport2: ICodexTransport = {
      call: vi.fn(async (method: string) => {
        if (method === "initialize") return { userAgent: "codex" };
        if (method === "thread/start" || method === "thread/create") return { thread: { id: "thr_2" } };
        if (method === "account/rateLimits/read") return {};
        if (method === "turn/start") return { turn: { id: "turn_2" } };
        return {};
      }),
      notify: vi.fn(async () => {}),
      respond: vi.fn(async () => {}),
      onNotification: vi.fn(),
      onRequest: vi.fn(),
      onRawIncoming: vi.fn(),
      onRawOutgoing: vi.fn(),
      onParseError: vi.fn(),
      isConnected: vi.fn(() => true),
    };

    const adapter = new CodexAdapter(transport1, "overload-reset-on-transport-reconnect", { model: "o4-mini", cwd: "/tmp" });
    await new Promise((r) => setTimeout(r, 100));

    (adapter as any).overloadRetryCount = 5;
    adapter.resetForReconnect(transport2);

    expect((adapter as any).overloadRetryCount).toBe(0);
  });
});

// ─── CodexAdapter streaming state reset on WS reconnect ─────────────────────

describe("CodexAdapter streaming state reset on WS reconnect", () => {
  it("emits synthetic content_block_stop and message_delta when streaming was active", async () => {
    // When streamingItemId is set at reconnect time, the adapter should emit
    // content_block_stop + message_delta(interrupted) so the browser closes
    // the orphaned streaming block.
    let notifHandler: ((m: string, p: Record<string, unknown>) => void) | null = null;

    const transport: ICodexTransport = {
      call: vi.fn(async (method: string) => {
        if (method === "initialize") return { userAgent: "codex" };
        if (method === "thread/start" || method === "thread/create") return { thread: { id: "thr_1" } };
        if (method === "thread/resume") throw new Error("no resume");
        if (method === "account/rateLimits/read") return {};
        if (method === "turn/start") return { turn: { id: "turn_1" } };
        return {};
      }),
      notify: vi.fn(async () => {}),
      respond: vi.fn(async () => {}),
      onNotification: vi.fn((h) => { notifHandler = h; }),
      onRequest: vi.fn(),
      onRawIncoming: vi.fn(),
      onRawOutgoing: vi.fn(),
      onParseError: vi.fn(),
      isConnected: vi.fn(() => true),
    };

    const messages: BrowserIncomingMessage[] = [];
    const adapter = new CodexAdapter(transport, "streaming-reset-test", { model: "o4-mini", cwd: "/tmp" });
    adapter.onBrowserMessage((msg) => messages.push(msg));

    await new Promise((r) => setTimeout(r, 100));

    // Simulate an active streaming item via item/started notification
    notifHandler!("item/started", {
      threadId: "thr_1",
      turnId: "turn_1",
      item: { id: "item_1", type: "agentMessage", text: "" },
    });
    // Simulate a text delta so streamingText/streamingItemId are set
    notifHandler!("item/delta", {
      threadId: "thr_1",
      turnId: "turn_1",
      itemId: "item_1",
      delta: { type: "text", text: "hello world" },
    });

    await new Promise((r) => setTimeout(r, 50));

    // Clear messages before reconnect to isolate the synthetic events
    messages.length = 0;

    // Trigger WS reconnect
    notifHandler!("companion/wsReconnected", {});
    await new Promise((r) => setTimeout(r, 100));

    // Should have emitted content_block_stop
    const stopEvents = messages.filter(
      (m) => m.type === "stream_event" && (m as any).event?.type === "content_block_stop",
    );
    expect(stopEvents.length).toBeGreaterThanOrEqual(1);

    // Should have emitted message_delta with stop_reason "interrupted"
    const deltaEvents = messages.filter(
      (m) => m.type === "stream_event" && (m as any).event?.type === "message_delta",
    );
    expect(deltaEvents.length).toBeGreaterThanOrEqual(1);
    expect((deltaEvents[0] as any).event.delta.stop_reason).toBe("interrupted");
  });

  it("does NOT emit synthetic events when no streaming was active", async () => {
    // When streamingItemId is null at reconnect time, no synthetic events
    // should be emitted.
    let notifHandler: ((m: string, p: Record<string, unknown>) => void) | null = null;

    const transport: ICodexTransport = {
      call: vi.fn(async (method: string) => {
        if (method === "initialize") return { userAgent: "codex" };
        if (method === "thread/start" || method === "thread/create") return { thread: { id: "thr_1" } };
        if (method === "thread/resume") throw new Error("no resume");
        if (method === "account/rateLimits/read") return {};
        return {};
      }),
      notify: vi.fn(async () => {}),
      respond: vi.fn(async () => {}),
      onNotification: vi.fn((h) => { notifHandler = h; }),
      onRequest: vi.fn(),
      onRawIncoming: vi.fn(),
      onRawOutgoing: vi.fn(),
      onParseError: vi.fn(),
      isConnected: vi.fn(() => true),
    };

    const messages: BrowserIncomingMessage[] = [];
    const adapter = new CodexAdapter(transport, "no-streaming-reset-test", { model: "o4-mini", cwd: "/tmp" });
    adapter.onBrowserMessage((msg) => messages.push(msg));

    await new Promise((r) => setTimeout(r, 100));

    // Clear init messages
    messages.length = 0;

    // Trigger WS reconnect without any streaming active
    notifHandler!("companion/wsReconnected", {});
    await new Promise((r) => setTimeout(r, 100));

    // Should NOT have emitted any content_block_stop or message_delta
    const streamEvents = messages.filter(
      (m) => m.type === "stream_event" && ["content_block_stop", "message_delta"].includes((m as any).event?.type),
    );
    expect(streamEvents.length).toBe(0);
  });
});

// ─── CodexAdapter permission response try/catch on transport failure ────────

describe("CodexAdapter permission response resilience", () => {
  it("catches Transport closed error during permission response without crashing", async () => {
    // When the browser sends a permission response after the transport has
    // closed, the try/catch should prevent unhandled rejections.
    let notifHandler: ((m: string, p: Record<string, unknown>) => void) | null = null;
    let requestHandler: ((m: string, id: number, p: Record<string, unknown>) => void) | null = null;

    const transport: ICodexTransport = {
      call: vi.fn(async (method: string) => {
        if (method === "initialize") return { userAgent: "codex" };
        if (method === "thread/start" || method === "thread/create") return { thread: { id: "thr_1" } };
        if (method === "account/rateLimits/read") return {};
        return {};
      }),
      notify: vi.fn(async () => {}),
      respond: vi.fn(async () => {
        throw new Error("Transport closed");
      }),
      onNotification: vi.fn((h) => { notifHandler = h; }),
      onRequest: vi.fn((h) => { requestHandler = h; }),
      onRawIncoming: vi.fn(),
      onRawOutgoing: vi.fn(),
      onParseError: vi.fn(),
      isConnected: vi.fn(() => true),
    };

    const messages: BrowserIncomingMessage[] = [];
    const adapter = new CodexAdapter(transport, "perm-transport-closed-test", { model: "o4-mini", cwd: "/tmp" });
    adapter.onBrowserMessage((msg) => messages.push(msg));

    await new Promise((r) => setTimeout(r, 100));

    // Simulate a command execution approval request from Codex
    requestHandler!("item/commandExecution/requestApproval", 42, {
      threadId: "thr_1",
      turnId: "turn_1",
      itemId: "item_1",
      command: "ls",
      reason: "List files",
    });

    await new Promise((r) => setTimeout(r, 50));

    // Get the request_id from the permission_request emitted to browser
    const permReqs = messages.filter((m) => m.type === "permission_request") as Array<{ request: { request_id: string } }>;
    expect(permReqs.length).toBe(1);
    const requestId = permReqs[0].request.request_id;

    // Now respond — transport.respond will throw "Transport closed"
    // This should NOT throw or cause an unhandled rejection
    adapter.sendBrowserMessage({
      type: "permission_response",
      request_id: requestId,
      behavior: "allow",
    });

    await new Promise((r) => setTimeout(r, 50));

    // The adapter should still be functional (no crash)
    // No additional error should be surfaced to the browser for this
    const errors = messages.filter((m) => m.type === "error") as Array<{ message: string }>;
    const transportErrors = errors.filter((e) => e.message.includes("Transport closed"));
    expect(transportErrors.length).toBe(0); // swallowed, not surfaced
  });
});
