/**
 * Claude Code Backend Adapter
 *
 * Translates between the Claude Code NDJSON WebSocket protocol and
 * The Companion's BrowserIncomingMessage/BrowserOutgoingMessage types.
 *
 * This allows the bridge (and by extension the browser) to be completely
 * unaware of which backend is running -- it sees the same message types
 * regardless of whether Claude Code or Codex is the backend.
 */

import { INLINE_IMAGE_TYPES, INLINE_PDF_MAX_BYTES, attachmentFile, attachmentNote, base64Bytes, type SavedAttachment } from "./attachment-store.js";
import { randomUUID } from "node:crypto";
import { readFileSync, readlinkSync, readdirSync } from "node:fs";
import type { ServerWebSocket, Subprocess } from "bun";
import type { IBackendAdapter } from "./backend-adapter.js";
import type {
  BrowserIncomingMessage,
  BrowserOutgoingMessage,
  CLIMessage,
  CLISystemMessage,
  CLISystemInitMessage,
  CLIAssistantMessage,
  CLIResultMessage,
  CLIStreamEventMessage,
  CLIToolProgressMessage,
  CLIToolUseSummaryMessage,
  CLIControlRequestMessage,
  CLIControlResponseMessage,
  CLIAuthStatusMessage,
  CLIControlCancelRequestMessage,
  CLIStreamlinedTextMessage,
  CLIStreamlinedToolUseSummaryMessage,
  CLIPromptSuggestionMessage,
  CLICompactBoundaryMessage,
  CLITaskNotificationMessage,
  CLIFilesPersistedMessage,
  CLIHookStartedMessage,
  CLIHookProgressMessage,
  CLIHookResponseMessage,
  PermissionRequest,
  McpServerDetail,
  SessionState,
} from "./session-types.js";
import type { SocketData } from "./ws-bridge-types.js";
import type { PendingControlRequest } from "./ws-bridge-types.js";
import type { RecorderManager } from "./recorder.js";
import { parseNDJSON, isDuplicateCLIMessage } from "./ws-bridge-cli-ingest.js";
import type { CLIDedupState } from "./ws-bridge-cli-ingest.js";
import { reportProtocolDrift } from "./protocol-monitor.js";

// --- Constants ----------------------------------------------------------------

/** Number of recent CLI message hashes to track for deduplication on WS reconnect. */
const CLI_DEDUP_WINDOW = 2000;

// --- Claude Code Adapter ------------------------------------------------------

/** A side question reads the whole conversation: give it time. */
const SIDE_QUESTION_TIMEOUT_MS = 180_000;

export class ClaudeAdapter implements IBackendAdapter {
  private sessionId: string;

  // Transport mode. "ws": the CLI connects back to us via --sdk-url (legacy,
  // requires the Anthropic endpoint allowlist workaround). "stdio": we own the
  // child process and exchange the same NDJSON protocol over its stdin/stdout.
  private transportMode: "ws" | "stdio" = "ws";

  // WebSocket to the Claude Code CLI process (transportMode === "ws")
  private cliSocket: ServerWebSocket<SocketData> | null = null;

  // Child process whose stdin/stdout carry the NDJSON protocol (transportMode === "stdio")
  private stdioProc: Subprocess<"pipe", "pipe", "pipe"> | null = null;
  private stdioReaderActive = false;

  // ── stdio attach-input self-heal ──────────────────────────────────────────
  // A user message flushed onto a freshly RE-attached CLI process (relaunch /
  // --resume) can be lost if the child's stdin reader isn't wired yet — the
  // "had to send a second message to deliver the first" symptom. We rely on a
  // proven protocol fact: the CLI emits system.init (and all other output) only
  // AFTER it receives the first user message, so TOTAL silence for a few seconds
  // after we write the input means the write was lost. In that case we re-send
  // once. Armed only on RE-attaches (not the first/cold start, which can take
  // >1s legitimately) and only for input sent right after attach, and cleared on
  // the first byte received — so it never fires when the CLI is actually alive,
  // making the re-send duplicate-safe in practice.
  private attachCount = 0;
  private lastAttachTs = 0;
  private lastUserNdjson: string | null = null;
  private inputAckTimer: ReturnType<typeof setTimeout> | null = null;
  private inputAckResent = false;
  private static readonly ATTACH_INPUT_WINDOW_MS = Number(
    process.env.COMPANION_STDIO_ATTACH_WINDOW_MS || "2000",
  );
  private static readonly INPUT_ACK_TIMEOUT_MS = Number(
    process.env.COMPANION_STDIO_INPUT_ACK_MS || "12000",
  );

  // Callbacks registered by the bridge via on*() methods
  private browserMessageCb: ((msg: BrowserIncomingMessage) => void) | null = null;
  private sessionMetaCb: ((meta: { cliSessionId?: string; model?: string; cwd?: string }) => void) | null = null;
  private disconnectCb: (() => void) | null = null;

  // Pending NDJSON messages queued before CLI WebSocket connects
  private pendingMessages: string[] = [];

  // Async control request/response pairs (e.g. MCP status queries)
  private pendingControlRequests = new Map<string, PendingControlRequest>();

  // CLI message deduplication state (rolling hash window)
  private dedupState: CLIDedupState = {
    recentCLIMessageHashes: [],
    recentCLIMessageHashSet: new Set(),
  };

  // Optional recorder for raw protocol messages
  private recorder: RecorderManager | null;

  // Callback to update session.lastCliActivityTs from the bridge
  private onActivityUpdate: (() => void) | null;

  private protocolDriftSeen = new Set<string>();
  private parseErrorSeen = new Set<string>();

  constructor(
    sessionId: string,
    opts?: {
      recorder?: RecorderManager | null;
      onActivityUpdate?: () => void;
    },
  ) {
    this.sessionId = sessionId;
    this.recorder = opts?.recorder ?? null;
    this.onActivityUpdate = opts?.onActivityUpdate ?? null;
  }

  // -- WebSocket lifecycle ----------------------------------------------------

  /**
   * Called when the CLI WebSocket connects. Stores the socket reference and
   * flushes any NDJSON messages that were queued before the connection.
   */
  attachWebSocket(ws: ServerWebSocket<SocketData>): void {
    this.cliSocket = ws;

    // Flush pending messages
    if (this.pendingMessages.length > 0) {
      console.log(
        `[claude-adapter] Flushing ${this.pendingMessages.length} queued message(s) for session ${this.sessionId}`,
      );
      const queued = this.pendingMessages.splice(0);
      for (const ndjson of queued) {
        this.sendRaw(ndjson);
      }
    }
  }

  /**
   * Called when the CLI WebSocket closes. Guards against stale socket references
   * (a new WS may have opened before the old one closed).
   */
  detachWebSocket(ws: ServerWebSocket<SocketData>): void {
    // Only detach if this is the current socket -- ignore stale close events
    if (this.cliSocket !== ws) return;
    this.cliSocket = null;
    this.disconnectCb?.();
  }

  // -- stdio transport lifecycle ----------------------------------------------

  /**
   * Attach a child process whose stdin/stdout carry the NDJSON protocol.
   * Switches the adapter into stdio transport mode, starts reading stdout, and
   * flushes any messages queued before the process was ready. This is the
   * stdio equivalent of attachWebSocket() and is used for host Claude sessions
   * spawned without --sdk-url.
   */
  attachStdio(proc: Subprocess<"pipe", "pipe", "pipe">): void {
    this.transportMode = "stdio";
    this.stdioProc = proc;
    // Reset the attach-input self-heal state for this (re)attach.
    this.attachCount += 1;
    this.lastAttachTs = Date.now();
    this.inputAckResent = false;
    this.clearInputAckTimer();
    this.startStdioReader(proc);

    if (this.pendingMessages.length > 0) {
      console.log(
        `[claude-adapter] Flushing ${this.pendingMessages.length} queued message(s) for session ${this.sessionId} (stdio)`,
      );
      const queued = this.pendingMessages.splice(0);
      for (const ndjson of queued) {
        this.sendRaw(ndjson);
      }
    }
  }

  /**
   * Continuously read NDJSON lines from the child's stdout and route them
   * through the same ingestion path as the WebSocket transport. Buffers across
   * chunk boundaries so a message split between two reads is not corrupted.
   * When stdout closes (process exiting), fires the disconnect callback so the
   * bridge can mark the session disconnected and the launcher can relaunch.
   */
  private async startStdioReader(proc: Subprocess<"pipe", "pipe", "pipe">): Promise<void> {
    if (this.stdioReaderActive) return;
    this.stdioReaderActive = true;
    const decoder = new TextDecoder();
    let buffer = "";
    let bytesRead = 0;
    let readerError: unknown = null;
    const reader = (proc.stdout as ReadableStream<Uint8Array>).getReader();
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        // NOTE: inbound bytes alone do NOT prove the CLI consumed our input —
        // it emits unrelated output (control responses, diagnostics) too. The
        // self-heal is cleared in routeCLIMessage(), on a frame that can only
        // exist because our user message was taken up.
        bytesRead += value.byteLength;
        buffer += decoder.decode(value, { stream: true });
        const lastNl = buffer.lastIndexOf("\n");
        if (lastNl === -1) continue;
        const complete = buffer.slice(0, lastNl + 1);
        buffer = buffer.slice(lastNl + 1);
        this.handleRawMessage(complete);
      }
      const tail = (buffer + decoder.decode()).trim();
      if (tail) this.handleRawMessage(tail);
    } catch (err) {
      readerError = err;
      console.error(`[claude-adapter] stdio reader error for session ${this.sessionId}:`, err);
    } finally {
      this.stdioReaderActive = false;
      this.clearInputAckTimer();
      // Attribution for the "session died mid-answer" class of bug. A clean EOF
      // on a process that is STILL ALIVE means something closed the stream on
      // our side — not the CLI finishing — and the user loses the rest of the
      // answer. Without this we cannot tell the two apart after the fact.
      // kill(pid, 0) succeeds on a zombie too, so it cannot tell "still running"
      // from "just exited, not yet reaped" — the exact distinction that matters
      // here. Read the state letter from /proc instead (R/S/D running, Z zombie).
      let procState = "unknown";
      if (proc.pid) {
        try {
          const stat = readFileSync(`/proc/${proc.pid}/stat`, "utf8");
          procState = stat.slice(stat.lastIndexOf(")") + 2).split(" ")[0] ?? "unknown";
        } catch { procState = "gone"; }
      }
      console.warn(
        `[claude-adapter] stdio reader ENDED for session ${this.sessionId}: ` +
        `cause=${readerError ? "error" : "eof"} procState=${procState} ` +
        `exitCode=${proc.exitCode ?? "n/a"} ` +
        `bytesRead=${bytesRead} attachedForMs=${Date.now() - this.lastAttachTs} ` +
        stdoutForensics(proc.pid),
      );
      if (this.transportMode === "stdio" && this.stdioProc === proc) {
        this.stdioProc = null;
        this.disconnectCb?.();
      }
    }
  }

  // -- IBackendAdapter: Event registration ------------------------------------

  // Resolve a live peer at tool invocation, then publish only after its matching success.
  prepareContact?: (pid: number, summary: string) => (() => void) | undefined;
  private pendingContacts = new Map<string, () => void>();

  onBrowserMessage(cb: (msg: BrowserIncomingMessage) => void): void {
    this.browserMessageCb = cb;
  }

  onSessionMeta(cb: (meta: { cliSessionId?: string; model?: string; cwd?: string }) => void): void {
    this.sessionMetaCb = cb;
  }

  onDisconnect(cb: () => void): void {
    this.disconnectCb = cb;
  }

  // -- IBackendAdapter: Transport state ---------------------------------------

  isConnected(): boolean {
    if (this.transportMode === "stdio") return this.stdioProc !== null;
    return this.cliSocket !== null;
  }

  /**
   * True when this adapter bridges a host CLI over stdin/stdout (no CLI
   * WebSocket). In stdio mode no `handleCLIClose` ever fires, so the bridge
   * must drive disconnect handling from the adapter's onDisconnect callback.
   */
  isStdio(): boolean {
    return this.transportMode === "stdio";
  }

  async disconnect(): Promise<void> {
    // Clear pending control requests to prevent memory leaks from
    // unresolved promises (CLI won't respond after disconnect)
    this.pendingControlRequests.clear();
    if (this.transportMode === "stdio") {
      const proc = this.stdioProc;
      this.stdioProc = null;
      if (proc) {
        try { proc.stdin?.end(); } catch { /* sink may already be closed */ }
        try { proc.kill(); } catch { /* process may already be gone */ }
      }
      return;
    }
    if (this.cliSocket) {
      try {
        this.cliSocket.close();
      } catch {
        // Socket may already be closed
      }
      this.cliSocket = null;
    }
  }

  /**
   * Handle transport-level close (used when WS proxy drops).
   * Clears the transport reference without triggering the disconnect callback,
   * allowing the CLI to reconnect.
   */
  handleTransportClose(): void {
    if (this.transportMode === "stdio") {
      this.stdioProc = null;
      return;
    }
    this.cliSocket = null;
  }

  // -- IBackendAdapter: Raw message ingestion from CLI ------------------------

  /**
   * Called when raw NDJSON data arrives from the CLI WebSocket.
   * Parses lines, deduplicates, and routes each message.
   */
  handleRawMessage(data: string): void {
    // Record raw incoming CLI message before any parsing
    this.recorder?.record(
      this.sessionId, "in", data, "cli", "claude", "",
    );

    const lines = parseNDJSON(data);
    for (const line of lines) {
      let msg: CLIMessage;
      try {
        msg = JSON.parse(line);
      } catch {
        reportProtocolDrift(
          this.parseErrorSeen,
          {
            backend: "claude",
            sessionId: this.sessionId,
            direction: "incoming",
            messageKind: "parse_error",
            messageName: "ndjson",
            rawPreview: line,
          },
          (message) => this.browserMessageCb?.({ type: "error", message }),
        );
        continue;
      }

      if (isDuplicateCLIMessage(msg, line, this.dedupState, CLI_DEDUP_WINDOW)) {
        continue;
      }

      // Proof the CLI actually consumed our input: `system` (the CLI emits
      // system/init ONLY after receiving a user message) or any turn output.
      // Anything else is not an ack — see startStdioReader().
      const t = (msg as { type?: string }).type;
      if (t === "system" || t === "assistant" || t === "stream_event" || t === "result") {
        this.clearInputAckTimer();
      }

      this.routeCLIMessage(msg);
    }
  }

  // -- IBackendAdapter: send() -- browser -> CLI translation ------------------

  send(msg: BrowserOutgoingMessage): boolean {
    switch (msg.type) {
      case "user_message":
        return this.handleOutgoingUserMessage(msg);

      case "permission_response":
        return this.handleOutgoingPermissionResponse(msg);

      case "interrupt":
        return this.handleOutgoingInterrupt();

      case "set_model":
        return this.handleOutgoingSetModel(msg.model);

      case "set_ultracode":
        return this.handleOutgoingSetUltracode(msg.enabled);

      case "side_question":
        this.handleOutgoingSideQuestion(msg);
        return true;

      case "elicitation_response":
        // SDK control_response for an elicitation: {action, content?}.
        this.sendToBackend(JSON.stringify({
          type: "control_response",
          response: {
            subtype: "success",
            request_id: msg.request_id,
            response: { action: msg.action, ...(msg.content ? { content: msg.content } : {}) },
          },
        }));
        return true;

      case "set_effort":
        return this.handleOutgoingSetEffort(msg.effort);

      case "set_permission_mode":
        return this.handleOutgoingSetPermissionMode(msg.mode);

      case "set_ai_validation":
        // AI validation state is managed at the bridge/session level, not
        // forwarded to the CLI. Return true to indicate acceptance.
        return true;

      case "mcp_get_status":
        return this.handleOutgoingMcpGetStatus();

      case "mcp_toggle":
        return this.handleOutgoingMcpToggle(msg.serverName, msg.enabled);

      case "mcp_reconnect":
        return this.handleOutgoingMcpReconnect(msg.serverName);

      case "mcp_authenticate":
        void this.handleOutgoingMcpAuthenticate(msg.serverName);
        return true;

      case "mcp_oauth_callback":
        void this.handleOutgoingMcpOAuthCallback(msg.serverName, msg.callbackUrl);
        return true;

      case "mcp_set_servers":
        return this.handleOutgoingMcpSetServers(msg.servers);

      case "end_session":
        return this.handleOutgoingEndSession((msg as { reason?: string }).reason);

      case "stop_task":
        return this.handleOutgoingStopTask((msg as { task_id: string }).task_id);

      case "update_environment_variables":
        return this.handleOutgoingUpdateEnvVars((msg as { variables: Record<string, string> }).variables);

      case "session_subscribe":
      case "session_ack":
        // These are handled at the bridge level -- never forwarded to the backend.
        return false;

      default:
        return false;
    }
  }

  // -- Outgoing message handlers (browser -> NDJSON) --------------------------

  private handleOutgoingUserMessage(
    msg: { type: "user_message"; content: string; session_id?: string; images?: { media_type: string; data: string; name?: string; path?: string }[] },
  ): boolean {
    // Build content: if attachments are present, use content block array; otherwise plain string
    let content: string | unknown[];
    if (msg.images?.length) {
      // The `images` field carries any base64 attachment. Images Claude takes
      // inline become `image` blocks, PDFs (up to 20 MB) `document` blocks;
      // anything else (archives, Office files, code, larger PDFs, HEIC...) is
      // a file on disk the model reads by path, as with Codex.
      const blocks: unknown[] = [];
      const files: SavedAttachment[] = [];
      for (const att of msg.images) {
        if (INLINE_IMAGE_TYPES.has(att.media_type)) {
          blocks.push({ type: "image", source: { type: "base64", media_type: att.media_type, data: att.data } });
        } else if (att.media_type === "application/pdf" && base64Bytes(att.data) <= INLINE_PDF_MAX_BYTES) {
          blocks.push({ type: "document", source: { type: "base64", media_type: "application/pdf", data: att.data } });
        } else {
          try {
            files.push(attachmentFile(this.sessionId, att));
          } catch (err) {
            console.warn(`[claude-adapter] could not save attachment ${att.name ?? att.media_type}:`, err);
          }
        }
      }
      blocks.push({ type: "text", text: msg.content + attachmentNote(files) });
      content = blocks;
    } else {
      content = msg.content;
    }

    const ndjson = JSON.stringify({
      type: "user",
      message: { role: "user", content },
      parent_tool_use_id: null,
      session_id: msg.session_id || "",
    });
    this.sendToBackend(ndjson);
    return true;
  }

  private handleOutgoingPermissionResponse(
    msg: {
      type: "permission_response";
      request_id: string;
      behavior: "allow" | "deny";
      updated_input?: Record<string, unknown>;
      updated_permissions?: unknown[];
      message?: string;
    },
  ): boolean {
    if (msg.behavior === "allow") {
      const response: Record<string, unknown> = {
        behavior: "allow",
        updatedInput: msg.updated_input ?? {},
      };
      if (msg.updated_permissions?.length) {
        response.updatedPermissions = msg.updated_permissions;
      }
      const ndjson = JSON.stringify({
        type: "control_response",
        response: {
          subtype: "success",
          request_id: msg.request_id,
          response,
        },
      });
      this.sendToBackend(ndjson);
    } else {
      const ndjson = JSON.stringify({
        type: "control_response",
        response: {
          subtype: "success",
          request_id: msg.request_id,
          response: {
            behavior: "deny",
            message: msg.message || "Denied by user",
          },
        },
      });
      this.sendToBackend(ndjson);
    }
    return true;
  }

  private handleOutgoingInterrupt(): boolean {
    const ndjson = JSON.stringify({
      type: "control_request",
      request_id: randomUUID(),
      request: { subtype: "interrupt" },
    });
    this.sendToBackend(ndjson);
    return true;
  }

  /**
   * Change runtime flag settings and report what the CLI actually applied.
   *
   * apply_flag_settings answers "success" even for values it ignores — probed
   * on CLI 2.1.288: `effortLevel: "bogus"` returns success and leaves the
   * effort untouched, and ultracode returns success on Haiku too. So the
   * answer to apply is not a confirmation. The confirmation is a get_settings
   * read-back of `applied`, which is what gets reported to the browser.
   */
  private applyFlagSettingsAndConfirm(
    settings: Record<string, unknown>,
    report: (applied: { effort?: string; ultracode?: boolean }, error?: string) => void,
  ): void {
    const readBack = (applyError?: string) => {
      this.sendControlRequest(
        { subtype: "get_settings" },
        {
          subtype: "get_settings",
          resolve: (response) => {
            const applied = (response as { applied?: { effort?: unknown; ultracode?: unknown } }).applied ?? {};
            report(
              {
                effort: typeof applied.effort === "string" ? applied.effort : undefined,
                ultracode: typeof applied.ultracode === "boolean" ? applied.ultracode : undefined,
              },
              applyError,
            );
          },
          reject: (error) => report({}, applyError ?? `could not read the settings back (${error})`),
        },
      );
    };
    this.sendControlRequest(
      { subtype: "apply_flag_settings", settings },
      { subtype: "apply_flag_settings", resolve: () => readBack(), reject: (error) => readBack(error) },
    );
  }

  /**
   * A side question ("/btw"): the CLI's `side_question` control request
   * answers from the conversation without adding to it or stopping a turn
   * (probed on CLI 2.1.326: `{response, synthetic}`). Earlier side questions
   * go along as `history` so follow-ups work.
   */
  private handleOutgoingSideQuestion(msg: Extract<BrowserOutgoingMessage, { type: "side_question" }>): void {
    const history = (msg.history ?? []).filter((h) => typeof h?.question === "string" && typeof h?.response === "string").slice(-10);
    const reply = (r: { answer?: string; error?: string }) =>
      this.browserMessageCb?.({ type: "side_question_result", request_id: msg.request_id, ...r });
    this.requestControl({ subtype: "side_question", question: msg.question, ...(history.length ? { history } : {}) }, SIDE_QUESTION_TIMEOUT_MS)
      .then((response) => {
        const answer = (response as { response?: unknown }).response;
        reply(typeof answer === "string" && answer.trim() ? { answer } : { error: "The CLI gave no answer" });
      })
      .catch((err: unknown) => reply({ error: err instanceof Error ? err.message : String(err) }));
  }

  /**
   * Toggle ultracode on the live CLI, without a relaunch. The browser only
   * learns the state the CLI reports as applied; `ultracodeConfirmedAt` moves
   * on every answer so the UI stops waiting even when nothing changed.
   */
  private handleOutgoingSetUltracode(enabled: boolean): boolean {
    this.applyFlagSettingsAndConfirm({ ultracode: enabled }, (applied, error) => {
      if (error || applied.ultracode !== enabled) {
        const why = error ?? `the CLI kept it ${applied.ultracode ? "on" : "off"}`;
        this.browserMessageCb?.({ type: "error", message: `Ultracode not changed: ${why}` });
      }
      this.browserMessageCb?.({
        type: "session_update",
        session: {
          ...(applied.ultracode !== undefined ? { ultracode: applied.ultracode } : {}),
          ultracodeConfirmedAt: Date.now(),
        },
      });
    });
    return true;
  }

  /**
   * Change reasoning effort on the live CLI, without a relaunch.
   *
   * This used to kill and respawn the CLI with a new --effort, reconnecting the
   * session for every change. The CLI accepts effort at runtime through the same
   * flag-settings channel as ultracode ("only effortLevel and ultracode can" be
   * changed this way); --effort still seeds it at launch.
   */
  private handleOutgoingSetEffort(effort: string): boolean {
    this.applyFlagSettingsAndConfirm({ effortLevel: effort }, (applied, error) => {
      if (error || applied.effort !== effort) {
        const why = error ?? `the CLI is still on ${applied.effort ?? "an unknown level"}`;
        this.browserMessageCb?.({ type: "error", message: `Effort not changed: ${why}` });
      }
      this.browserMessageCb?.({
        type: "session_update",
        session: {
          ...(applied.effort !== undefined ? { effort: applied.effort } : {}),
          effortConfirmedAt: Date.now(),
        },
      });
    });
    return true;
  }

  private handleOutgoingSetModel(model: string): boolean {
    const ndjson = JSON.stringify({
      type: "control_request",
      request_id: randomUUID(),
      request: { subtype: "set_model", model },
    });
    this.sendToBackend(ndjson);
    return true;
  }

  private handleOutgoingSetPermissionMode(mode: string): boolean {
    const ndjson = JSON.stringify({
      type: "control_request",
      request_id: randomUUID(),
      request: { subtype: "set_permission_mode", mode },
    });
    this.sendToBackend(ndjson);
    return true;
  }

  private handleOutgoingMcpGetStatus(): boolean {
    this.sendControlRequest(
      { subtype: "mcp_status" },
      {
        subtype: "mcp_status",
        resolve: (response) => {
          const servers = (response as { mcpServers?: McpServerDetail[] }).mcpServers ?? [];
          this.browserMessageCb?.({ type: "mcp_status", servers });
        },
      },
    );
    return true;
  }

  private handleOutgoingMcpToggle(serverName: string, enabled: boolean): boolean {
    this.sendControlRequest({ subtype: "mcp_toggle", serverName, enabled });
    // Refresh MCP status after a delay to pick up the change
    setTimeout(() => this.handleOutgoingMcpGetStatus(), 500);
    return true;
  }

  private handleOutgoingMcpReconnect(serverName: string): boolean {
    this.sendControlRequest({ subtype: "mcp_reconnect", serverName });
    // Refresh MCP status after a delay to pick up the reconnection
    setTimeout(() => this.handleOutgoingMcpGetStatus(), 1000);
    return true;
  }

  /** How often, and for how long, a started OAuth login is watched for completion. */
  static MCP_AUTH_POLL_MS = 3_000;
  static MCP_AUTH_POLL_LIMIT_MS = 5 * 60_000;

  /**
   * Start an MCP server's OAuth login (`mcp_authenticate`, verified on CLI
   * 2.1.293) and send the sign-in URL to the browser. With the browser on
   * this machine the CLI's localhost listener gets the redirect and connects
   * the server by itself: the status is polled until it is connected.
   */
  private async handleOutgoingMcpAuthenticate(serverName: string): Promise<void> {
    try {
      const res = await this.requestControl({ subtype: "mcp_authenticate", serverName }, 30_000) as { authUrl?: string } | undefined;
      if (!res?.authUrl) {
        this.browserMessageCb?.({ type: "mcp_auth", serverName, done: true });
        return;
      }
      this.browserMessageCb?.({ type: "mcp_auth", serverName, authUrl: res.authUrl });
      this.watchMcpLogin(serverName, Date.now() + ClaudeAdapter.MCP_AUTH_POLL_LIMIT_MS);
    } catch (err) {
      this.browserMessageCb?.({ type: "mcp_auth", serverName, error: err instanceof Error ? err.message : String(err) });
    }
  }

  private watchMcpLogin(serverName: string, until: number): void {
    setTimeout(async () => {
      if (!this.isConnected() || Date.now() > until) return;
      try {
        const res = await this.requestControl({ subtype: "mcp_status" }) as { mcpServers?: McpServerDetail[] } | undefined;
        const servers = res?.mcpServers ?? [];
        if (servers.find((s) => s.name === serverName)?.status === "connected") {
          this.browserMessageCb?.({ type: "mcp_status", servers });
          this.browserMessageCb?.({ type: "mcp_auth", serverName, done: true });
          return;
        }
      } catch {
        /* keep watching */
      }
      this.watchMcpLogin(serverName, until);
    }, ClaudeAdapter.MCP_AUTH_POLL_MS);
  }

  /**
   * The redirect URL pasted by the user (browser on another machine): the CLI
   * finishes the login with it, then the server is reconnected in place.
   */
  private async handleOutgoingMcpOAuthCallback(serverName: string, callbackUrl: string): Promise<void> {
    try {
      await this.requestControl({ subtype: "mcp_oauth_callback_url", serverName, callbackUrl }, 30_000);
      // The token is saved, but the running session only uses it after a reconnect.
      await this.requestControl({ subtype: "mcp_reconnect", serverName }, 30_000);
      this.handleOutgoingMcpGetStatus();
      this.browserMessageCb?.({ type: "mcp_auth", serverName, done: true });
    } catch (err) {
      this.browserMessageCb?.({ type: "mcp_auth", serverName, error: err instanceof Error ? err.message : String(err) });
    }
  }

  private handleOutgoingMcpSetServers(servers: Record<string, unknown>): boolean {
    this.sendControlRequest({ subtype: "mcp_set_servers", servers });
    // Refresh MCP status after a delay to pick up the new server config
    setTimeout(() => this.handleOutgoingMcpGetStatus(), 2000);
    return true;
  }

  private handleOutgoingEndSession(reason?: string): boolean {
    this.sendControlRequest({ subtype: "end_session", ...(reason ? { reason } : {}) });
    return true;
  }

  private handleOutgoingStopTask(taskId: string): boolean {
    this.sendControlRequest({ subtype: "stop_task", task_id: taskId });
    return true;
  }

  private handleOutgoingUpdateEnvVars(variables: Record<string, string>): boolean {
    const ndjson = JSON.stringify({
      type: "update_environment_variables",
      variables,
    });
    this.sendToBackend(ndjson);
    return true;
  }

  // -- CLI message routing (NDJSON -> BrowserIncomingMessage) -----------------

  private routeCLIMessage(msg: CLIMessage): void {
    // Track activity for idle detection (skip keepalives -- they don't indicate real work)
    if (msg.type !== "keep_alive") {
      this.onActivityUpdate?.();
    }

    switch (msg.type) {
      case "system":
        this.handleSystemMessage(msg);
        break;

      case "assistant":
        this.handleAssistantMessage(msg);
        break;

      case "result":
        this.handleResultMessage(msg);
        break;

      case "stream_event":
        this.handleStreamEvent(msg);
        break;

      case "control_request":
        this.handleControlRequest(msg);
        break;

      case "control_response":
        this.handleControlResponse(msg);
        break;

      case "tool_progress":
        this.handleToolProgress(msg);
        break;

      case "tool_use_summary":
        this.handleToolUseSummary(msg);
        break;

      case "auth_status":
        this.handleAuthStatus(msg);
        break;

      case "keep_alive":
        // Silently consume keepalives
        break;

      case "command_lifecycle":
        // Command boundaries also occur outside peer messaging. They carry no routing data.
        break;

      case "user":
        if (this.pendingContacts.size && Array.isArray(msg.message?.content)) {
          for (const block of msg.message.content) {
            if (block?.type !== "tool_result") continue;
            const publish = this.pendingContacts.get(block.tool_use_id);
            this.pendingContacts.delete(block.tool_use_id);
            if (!block.is_error && msg.tool_use_result?.success === true) publish?.();
          }
        }
        // CLI echoes back user messages (including tool_result blocks from
        // subagents). These are purely informational — the bridge already
        // persists user messages from the browser side. Silently drop them
        // to avoid rendering raw tool_result JSON in the chat UI.
        break;

      case "rate_limit_event":
        // Rate-limit status from Claude API (allowed/throttled). Silently
        // consumed — no user-facing action needed.
        break;

      case "control_cancel_request":
        this.handleControlCancelRequest(msg as CLIControlCancelRequestMessage);
        break;

      case "streamlined_text":
        this.handleStreamlinedText(msg as CLIStreamlinedTextMessage);
        break;

      case "streamlined_tool_use_summary":
        this.handleStreamlinedToolUseSummary(msg as CLIStreamlinedToolUseSummaryMessage);
        break;

      case "prompt_suggestion":
        this.handlePromptSuggestion(msg as CLIPromptSuggestionMessage);
        break;

      default:
        reportProtocolDrift(
          this.protocolDriftSeen,
          {
            backend: "claude",
            sessionId: this.sessionId,
            direction: "incoming",
            messageKind: "message",
            messageName: (msg as { type?: string }).type || "unknown",
            rawPreview: JSON.stringify(msg),
          },
          (message) => this.browserMessageCb?.({ type: "error", message }),
        );
        break;
    }
  }

  // -- System message handling ------------------------------------------------

  private handleSystemMessage(msg: CLISystemMessage): void {
    if (msg.subtype === "init") {
      this.handleSystemInit(msg as CLISystemInitMessage);
      return;
    }

    if (msg.subtype === "status") {
      const statusMsg = msg as { subtype: "status"; status: "compacting" | null; permissionMode?: string; uuid: string; session_id: string };
      // Include permissionMode in the emitted message so the bridge can update session state
      const statusChange: Record<string, unknown> = {
        type: "status_change",
        status: statusMsg.status ?? null,
      };
      if (statusMsg.permissionMode) {
        statusChange.permissionMode = statusMsg.permissionMode;
      }
      this.browserMessageCb?.(statusChange as BrowserIncomingMessage);
      return;
    }

    if (msg.subtype === "compact_boundary") {
      const m = msg as CLICompactBoundaryMessage;
      this.emitSystemEvent({
        subtype: "compact_boundary",
        compact_metadata: m.compact_metadata,
        uuid: m.uuid,
        session_id: m.session_id,
      });
      return;
    }

    // The CLI's own answer to "is there still work in flight?". Companion used
    // to drop both, so a turn that ended with a terraform plan or a workflow
    // running in the background looked idle, and the idle-kill took the CLI —
    // and the background work with it — 30 minutes later.
    if ((msg.subtype as string) === "background_tasks_changed") {
      const tasks = (msg as unknown as { tasks?: unknown }).tasks;
      if (Array.isArray(tasks)) {
        this.browserMessageCb?.({
          type: "background_tasks",
          tasks: tasks
            .filter((t): t is { task_id: string } => typeof (t as { task_id?: unknown })?.task_id === "string")
            .map((t) => {
              const r = t as { task_id: string; task_type?: unknown; description?: unknown; ambient?: unknown };
              return {
                task_id: r.task_id,
                task_type: typeof r.task_type === "string" ? r.task_type : "unknown",
                description: typeof r.description === "string" ? r.description : "",
                ...(r.ambient === true ? { ambient: true } : {}),
              };
            }),
        });
      }
      return;
    }
    if ((msg.subtype as string) === "session_state_changed") {
      const state = (msg as unknown as { state?: unknown }).state;
      if (state === "idle" || state === "running" || state === "requires_action") {
        this.browserMessageCb?.({ type: "cli_session_state", state });
      }
      return;
    }

    if (msg.subtype === "task_notification") {
      const m = msg as CLITaskNotificationMessage;
      this.emitSystemEvent({
        subtype: "task_notification",
        task_id: m.task_id,
        status: m.status,
        output_file: m.output_file,
        summary: m.summary,
        uuid: m.uuid,
        session_id: m.session_id,
      });
      return;
    }

    if (msg.subtype === "files_persisted") {
      const m = msg as CLIFilesPersistedMessage;
      this.emitSystemEvent({
        subtype: "files_persisted",
        files: m.files,
        failed: m.failed,
        processed_at: m.processed_at,
        uuid: m.uuid,
        session_id: m.session_id,
      });
      return;
    }

    if (msg.subtype === "hook_started") {
      const m = msg as CLIHookStartedMessage;
      this.emitSystemEvent({
        subtype: "hook_started",
        hook_id: m.hook_id,
        hook_name: m.hook_name,
        hook_event: m.hook_event,
        uuid: m.uuid,
        session_id: m.session_id,
      });
      return;
    }

    if (msg.subtype === "hook_progress") {
      const m = msg as CLIHookProgressMessage;
      // hook_progress is transient -- emitted but not persisted in message history.
      // The bridge handler decides on persistence based on message type.
      this.emitSystemEvent({
        subtype: "hook_progress",
        hook_id: m.hook_id,
        hook_name: m.hook_name,
        hook_event: m.hook_event,
        stdout: m.stdout,
        stderr: m.stderr,
        output: m.output,
        uuid: m.uuid,
        session_id: m.session_id,
      });
      return;
    }

    if (msg.subtype === "hook_response") {
      const m = msg as CLIHookResponseMessage;
      this.emitSystemEvent({
        subtype: "hook_response",
        hook_id: m.hook_id,
        hook_name: m.hook_name,
        hook_event: m.hook_event,
        output: m.output,
        stdout: m.stdout,
        stderr: m.stderr,
        exit_code: m.exit_code,
        outcome: m.outcome,
        uuid: m.uuid,
        session_id: m.session_id,
      });
      return;
    }

    // Unknown system subtypes are intentionally ignored until we map them.
  }

  private handleSystemInit(msg: CLISystemInitMessage): void {
    // Emit session metadata so the bridge can update session state
    this.sessionMetaCb?.({
      cliSessionId: msg.session_id,
      model: msg.model,
      cwd: msg.cwd,
    });

    // Emit session_init to browsers with CLI-provided fields only.
    // The bridge's attachBackendAdapter handler will merge these into the
    // canonical session state (which owns git info, cost, etc.) and broadcast.
    this.browserMessageCb?.({
      type: "session_init",
      session: {
        session_id: msg.session_id,
        model: msg.model,
        cwd: msg.cwd,
        tools: msg.tools,
        permissionMode: msg.permissionMode,
        claude_code_version: msg.claude_code_version,
        mcp_servers: msg.mcp_servers,
        agents: msg.agents ?? [],
        slash_commands: msg.slash_commands ?? [],
        skills: msg.skills ?? [],
        ...(msg.memory_paths?.auto ? { memory_dir: msg.memory_paths.auto.replace(/\/+$/, "") } : {}),
      } as SessionState,
    });

    // Flush any NDJSON messages queued before the CLI was initialized
    // (e.g. user sent a message while the CLI was still starting up).
    if (this.pendingMessages.length > 0) {
      console.log(
        `[claude-adapter] Flushing ${this.pendingMessages.length} queued message(s) after init for session ${this.sessionId}`,
      );
      const queued = this.pendingMessages.splice(0);
      for (const ndjson of queued) {
        this.sendRaw(ndjson);
      }
    }
  }

  // -- Assistant, result, stream ----------------------------------------------

  private handleAssistantMessage(msg: CLIAssistantMessage): void {
    for (const block of msg.message?.content ?? []) {
      if (block.type !== "tool_use" || block.name !== "SendMessage") continue;
      const input = block.input;
      if (input?.recipient_kind !== "session" || typeof input.recipient !== "string") continue;
      const pid = /^uds:.*\/cc-socks\/(\d+)\.sock$/.exec(input.recipient)?.[1];
      if (!pid) continue;
      const summary = typeof input.summary === "string" ? input.summary.trim().slice(0, 240) : "";
      const publish = this.prepareContact?.(Number(pid), summary);
      if (publish) this.pendingContacts.set(block.id, publish);
    }
    this.browserMessageCb?.({
      type: "assistant",
      message: msg.message,
      parent_tool_use_id: msg.parent_tool_use_id,
      timestamp: Date.now(),
    });
  }

  private handleResultMessage(msg: CLIResultMessage): void {
    this.pendingContacts.clear();
    this.browserMessageCb?.({
      type: "result",
      data: msg,
    });
  }

  private handleStreamEvent(msg: CLIStreamEventMessage): void {
    this.browserMessageCb?.({
      type: "stream_event",
      event: msg.event,
      parent_tool_use_id: msg.parent_tool_use_id,
    });
  }

  // -- Control request (permission) -------------------------------------------

  private handleControlRequest(msg: CLIControlRequestMessage): void {
    // An MCP server asks something during a tool call. Unanswered, the tool
    // call waits forever: the bridge always answers (ws-bridge-elicitation.ts).
    if (msg.request.subtype === "elicitation") {
      const r = msg.request;
      this.browserMessageCb?.({
        type: "elicitation_request",
        request: {
          request_id: msg.request_id,
          server_name: r.mcp_server_name,
          message: r.message,
          mode: r.mode ?? "form",
          ...(r.url ? { url: r.url } : {}),
          ...(r.requested_schema ? { requested_schema: r.requested_schema } : {}),
          ...(r.property_order ? { property_order: r.property_order } : {}),
          ...(r.title ? { title: r.title } : {}),
          ...(r.description ? { description: r.description } : {}),
          origin: "server",
        },
      });
      return;
    }
    if (msg.request.subtype === "can_use_tool") {
      const perm: PermissionRequest = {
        request_id: msg.request_id,
        tool_name: msg.request.tool_name,
        input: msg.request.input,
        permission_suggestions: msg.request.permission_suggestions,
        description: msg.request.description,
        tool_use_id: msg.request.tool_use_id,
        agent_id: msg.request.agent_id,
        title: msg.request.title,
        display_name: msg.request.display_name,
        blocked_path: msg.request.blocked_path,
        decision_reason: msg.request.decision_reason,
        timestamp: Date.now(),
      };

      this.browserMessageCb?.({
        type: "permission_request",
        request: perm,
      });
    }
  }

  // -- Control cancel request ------------------------------------------------

  private handleControlCancelRequest(msg: CLIControlCancelRequestMessage): void {
    // Clean up any pending async control request in the adapter
    this.pendingControlRequests.delete(msg.request_id);
    // Emit permission_cancelled so the bridge removes from pendingPermissions
    this.browserMessageCb?.({
      type: "permission_cancelled",
      request_id: msg.request_id,
    });
  }

  // -- Streamlined messages (simplified output mode) -------------------------

  private handleStreamlinedText(msg: CLIStreamlinedTextMessage): void {
    this.browserMessageCb?.({
      type: "streamlined_text",
      text: msg.text,
    } as BrowserIncomingMessage);
  }

  private handleStreamlinedToolUseSummary(msg: CLIStreamlinedToolUseSummaryMessage): void {
    this.browserMessageCb?.({
      type: "streamlined_tool_use_summary",
      tool_summary: msg.tool_summary,
    } as BrowserIncomingMessage);
  }

  // -- Prompt suggestions ----------------------------------------------------

  private handlePromptSuggestion(msg: CLIPromptSuggestionMessage): void {
    const suggestions = [...(msg.suggestions ?? []), ...(msg.suggestion ? [msg.suggestion] : [])]
      .filter((x): x is string => typeof x === "string" && !!x.trim());
    if (suggestions.length === 0) return;
    this.browserMessageCb?.({ type: "prompt_suggestion", suggestions });
  }

  // -- Control response (for pending control requests like MCP status) --------

  private handleControlResponse(msg: CLIControlResponseMessage): void {
    const reqId = msg.response.request_id;
    const pending = this.pendingControlRequests.get(reqId);
    if (!pending) return;
    this.pendingControlRequests.delete(reqId);
    if (msg.response.subtype === "error") {
      console.warn(
        `[claude-adapter] Control request ${pending.subtype} failed: ${msg.response.error}`,
      );
      pending.reject?.(String(msg.response.error ?? "refused by the CLI"));
      return;
    }
    pending.resolve(msg.response.response ?? {});
  }

  // -- Tool progress & summary ------------------------------------------------

  private handleToolProgress(msg: CLIToolProgressMessage): void {
    this.browserMessageCb?.({
      type: "tool_progress",
      tool_use_id: msg.tool_use_id,
      tool_name: msg.tool_name,
      elapsed_time_seconds: msg.elapsed_time_seconds,
    });
  }

  private handleToolUseSummary(msg: CLIToolUseSummaryMessage): void {
    this.browserMessageCb?.({
      type: "tool_use_summary",
      summary: msg.summary,
      tool_use_ids: msg.preceding_tool_use_ids,
    });
  }

  // -- Auth status ------------------------------------------------------------

  private handleAuthStatus(msg: CLIAuthStatusMessage): void {
    this.browserMessageCb?.({
      type: "auth_status",
      isAuthenticating: msg.isAuthenticating,
      output: msg.output,
      error: msg.error,
    });
  }

  // -- Helpers ----------------------------------------------------------------

  /**
   * Emit a system_event BrowserIncomingMessage to browsers.
   */
  private emitSystemEvent(
    event: Extract<BrowserIncomingMessage, { type: "system_event" }>["event"],
  ): void {
    this.browserMessageCb?.({
      type: "system_event",
      event,
      timestamp: Date.now(),
    });
  }

  /**
   * Send a control_request to the CLI and optionally track the pending response.
   */
  private sendControlRequest(
    request: Record<string, unknown>,
    onResponse?: PendingControlRequest,
  ): void {
    const requestId = randomUUID();
    if (onResponse) {
      this.pendingControlRequests.set(requestId, onResponse);
    }
    const ndjson = JSON.stringify({
      type: "control_request",
      request_id: requestId,
      request,
    });
    this.sendToBackend(ndjson);
  }

  /**
   * Send a control request and wait for its answer (rejects on a CLI error
   * or after `timeoutMs` without one).
   */
  private requestControl(request: Record<string, unknown>, timeoutMs = 10_000): Promise<unknown> {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error(`${String(request.subtype)}: no answer from the CLI`)), timeoutMs);
      this.sendControlRequest(request, {
        subtype: String(request.subtype),
        resolve: (response) => { clearTimeout(timer); resolve(response); },
        reject: (error) => { clearTimeout(timer); reject(new Error(error)); },
      });
    });
  }

  /** Claude in Chrome: make the session drive this browser. */
  async selectChromeBrowser(deviceId: string): Promise<void> {
    await this.requestControl({ subtype: "select_chrome_browser", device_id: deviceId });
  }

  /**
   * Send a raw NDJSON string to the CLI, bypassing the BrowserOutgoingMessage
   * translation layer. Used for Claude-specific control requests (e.g. initialize)
   * that don't map to a BrowserOutgoingMessage type.
   */
  sendRawNDJSON(ndjson: string): void {
    this.sendToBackend(ndjson);
  }

  /**
   * Send an NDJSON string to the CLI. If the CLI socket is not yet connected,
   * queues the message for later delivery (flushed in attachWebSocket).
   */
  private sendToBackend(ndjson: string): void {
    if (!this.isConnected()) {
      console.log(
        `[claude-adapter] CLI not yet connected for session ${this.sessionId}, queuing message`,
      );
      this.pendingMessages.push(ndjson);
      return;
    }
    this.sendRaw(ndjson);
  }

  /**
   * Low-level send: writes NDJSON to the active transport with a newline
   * delimiter. Records the outgoing message. Assumes the transport is connected
   * (checked by sendToBackend / flushed after attach).
   */
  private sendRaw(ndjson: string): void {
    // Record raw outgoing CLI message
    this.recorder?.record(
      this.sessionId, "out", ndjson, "cli", "claude", "",
    );
    try {
      // NDJSON requires a newline delimiter
      if (this.transportMode === "stdio") {
        const sink = this.stdioProc?.stdin;
        if (!sink) throw new Error("stdio transport not connected");
        sink.write(ndjson + "\n");
        sink.flush();
        this.maybeArmInputAck(ndjson);
      } else {
        this.cliSocket!.send(ndjson + "\n");
      }
    } catch (err) {
      console.error(
        `[claude-adapter] Failed to send to CLI for session ${this.sessionId}:`,
        err,
      );
    }
  }

  /**
   * Arm the attach-input self-heal after writing a user message to stdin, IF the
   * write happened right after a re-attach (relaunch / --resume). See the field
   * comment for the rationale. The CLI emits output only after receiving the
   * first user message, so if nothing comes back within the timeout, the write
   * was lost and we re-send once.
   */
  private maybeArmInputAck(ndjson: string): void {
    let isUser = false;
    try { isUser = (JSON.parse(ndjson) as { type?: string }).type === "user"; } catch { /* not JSON */ }
    if (!isUser) return;
    this.lastUserNdjson = ndjson;
    if (this.inputAckResent) return; // already re-sent once for this attach
    if (this.attachCount <= 1) return; // first/cold start can be legitimately slow
    if (Date.now() - this.lastAttachTs > ClaudeAdapter.ATTACH_INPUT_WINDOW_MS) return; // not an on-attach send
    this.clearInputAckTimer();
    this.inputAckTimer = setTimeout(() => {
      this.inputAckTimer = null;
      if (this.inputAckResent || !this.lastUserNdjson || !this.isConnected()) return;
      this.inputAckResent = true;
      console.warn(
        `[claude-adapter] No CLI output ${ClaudeAdapter.INPUT_ACK_TIMEOUT_MS}ms after attach input for session ${this.sessionId} — re-sending (stdin attach race)`,
      );
      this.sendRaw(this.lastUserNdjson);
    }, ClaudeAdapter.INPUT_ACK_TIMEOUT_MS);
  }

  /** Cancel the attach-input self-heal timer, if armed. */
  private clearInputAckTimer(): void {
    if (this.inputAckTimer) {
      clearTimeout(this.inputAckTimer);
      this.inputAckTimer = null;
    }
  }
}

/**
 * Who closed the CLI's stdout? (Forensics for "stdout EOF on a live CLI".)
 *
 * Observed repeatedly: the read side reaches EOF while the CLI is still alive
 * and nobody signalled it; Companion then relaunches and the SIGTERM kills its
 * running tools (the "exit 137" an agent sees on resume). The CLI's stdout is a
 * socket, and a socket can be shut down by ANY process holding it, not only the
 * CLI. This records, at the moment of EOF: whether the CLI still holds its
 * stdout, which other processes hold the same socket, and what the CLI is
 * blocked on — enough to tell a CLI that closed its own stdout from one whose
 * socket was shut down underneath it.
 */
function stdoutForensics(pid: number | undefined): string {
  if (!pid) return "fd1=n/a";
  const read = (path: string): string | null => {
    try { return readFileSync(path, "utf8").trim(); } catch { return null; }
  };
  let fd1: string | null = null;
  try { fd1 = readlinkSync(`/proc/${pid}/fd/1`); } catch { fd1 = null; }
  const holders: string[] = [];
  if (fd1?.startsWith("socket:")) {
    try {
      for (const entry of readdirSync("/proc")) {
        if (!/^\d+$/.test(entry) || entry === String(pid)) continue;
        let fds: string[];
        try { fds = readdirSync(`/proc/${entry}/fd`); } catch { continue; }
        for (const fd of fds) {
          let link: string;
          try { link = readlinkSync(`/proc/${entry}/fd/${fd}`); } catch { continue; }
          if (link === fd1) {
            const cmd = (read(`/proc/${entry}/cmdline`) ?? "").replace(/\0/g, " ").slice(0, 60);
            holders.push(`${entry}:fd${fd}:${cmd}`);
          }
        }
      }
    } catch { /* best effort */ }
  }
  const wchan = read(`/proc/${pid}/wchan`) ?? "n/a";
  const children = (read(`/proc/${pid}/task/${pid}/children`) ?? "").split(/\s+/).filter(Boolean).length;
  return `fd1=${fd1 ?? "closed"} sharedWith=[${holders.join(" ; ")}] wchan=${wchan} children=${children}`;
}
