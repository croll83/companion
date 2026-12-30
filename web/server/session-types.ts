// Types for the WebSocket bridge between Claude Code CLI and the browser

import type { ElicitationRequest } from "./mcp-elicitation.js";
import type { SessionPhase } from "./session-state-machine.js";

// ─── CLI Message Types (NDJSON from Claude Code CLI) ──────────────────────────

export interface CLISystemInitMessage {
  type: "system";
  subtype: "init";
  cwd: string;
  session_id: string;
  tools: string[];
  mcp_servers: { name: string; status: string }[];
  model: string;
  permissionMode: string;
  apiKeySource: string;
  claude_code_version: string;
  slash_commands: string[];
  agents?: string[];
  skills?: string[];
  output_style: string;
  uuid: string;
  /** Claude: the auto-memory folder this run reads and writes. */
  memory_paths?: { auto?: string };
}

export interface CLISystemStatusMessage {
  type: "system";
  subtype: "status";
  status: "compacting" | null;
  permissionMode?: string;
  uuid: string;
  session_id: string;
}

export interface CLICompactBoundaryMessage {
  type: "system";
  subtype: "compact_boundary";
  compact_metadata: {
    trigger: "manual" | "auto";
    pre_tokens: number;
  };
  uuid: string;
  session_id: string;
}

export interface CLITaskNotificationMessage {
  type: "system";
  subtype: "task_notification";
  task_id: string;
  status: "completed" | "failed" | "stopped";
  output_file: string;
  summary: string;
  uuid: string;
  session_id: string;
}

export interface CLIFilesPersistedMessage {
  type: "system";
  subtype: "files_persisted";
  files: { filename: string; file_id: string }[];
  failed: { filename: string; error: string }[];
  processed_at: string;
  uuid: string;
  session_id: string;
}

export interface CLIHookStartedMessage {
  type: "system";
  subtype: "hook_started";
  hook_id: string;
  hook_name: string;
  hook_event: string;
  uuid: string;
  session_id: string;
}

export interface CLIHookProgressMessage {
  type: "system";
  subtype: "hook_progress";
  hook_id: string;
  hook_name: string;
  hook_event: string;
  stdout: string;
  stderr: string;
  output: string;
  uuid: string;
  session_id: string;
}

export interface CLIHookResponseMessage {
  type: "system";
  subtype: "hook_response";
  hook_id: string;
  hook_name: string;
  hook_event: string;
  output: string;
  stdout: string;
  stderr: string;
  exit_code?: number;
  outcome: "success" | "error" | "cancelled";
  uuid: string;
  session_id: string;
}

export type CLISystemMessage =
  | CLISystemInitMessage
  | CLISystemStatusMessage
  | CLICompactBoundaryMessage
  | CLITaskNotificationMessage
  | CLIFilesPersistedMessage
  | CLIHookStartedMessage
  | CLIHookProgressMessage
  | CLIHookResponseMessage;

export interface CLIAssistantMessage {
  type: "assistant";
  message: {
    id: string;
    type: "message";
    role: "assistant";
    model: string;
    content: ContentBlock[];
    stop_reason: string | null;
    /**
     * Present when `stop_reason === "refusal"`: the model declined to answer.
     * `content` is empty in that case. `category` is the policy area
     * (e.g. cyber, bio, frontier_llm, reasoning_extraction).
     */
    stop_details?: { type?: string; category?: string; explanation?: string } | null;
    usage: {
      input_tokens: number;
      output_tokens: number;
      cache_creation_input_tokens: number;
      cache_read_input_tokens: number;
    };
  };
  parent_tool_use_id: string | null;
  error?: string;
  uuid: string;
  session_id: string;
}

export interface CLIResultMessage {
  type: "result";
  subtype: "success" | "error_during_execution" | "error_max_turns" | "error_max_budget_usd" | "error_max_structured_output_retries";
  is_error: boolean;
  result?: string;
  errors?: string[];
  duration_ms: number;
  duration_api_ms: number;
  num_turns: number;
  total_cost_usd: number;
  stop_reason: string | null;
  /** Refusal details when `stop_reason === "refusal"` (see CLIAssistantMessage). */
  stop_details?: { type?: string; category?: string; explanation?: string } | null;
  usage: {
    input_tokens: number;
    output_tokens: number;
    cache_creation_input_tokens: number;
    cache_read_input_tokens: number;
  };
  modelUsage?: Record<string, {
    inputTokens: number;
    outputTokens: number;
    cacheReadInputTokens: number;
    cacheCreationInputTokens: number;
    contextWindow: number;
    maxOutputTokens: number;
    costUSD: number;
  }>;
  total_lines_added?: number;
  total_lines_removed?: number;
  uuid: string;
  session_id: string;
}

export interface CLIStreamEventMessage {
  type: "stream_event";
  event: unknown;
  parent_tool_use_id: string | null;
  uuid: string;
  session_id: string;
}

export interface CLIToolProgressMessage {
  type: "tool_progress";
  tool_use_id: string;
  tool_name: string;
  parent_tool_use_id: string | null;
  elapsed_time_seconds: number;
  uuid: string;
  session_id: string;
}

export interface CLIToolUseSummaryMessage {
  type: "tool_use_summary";
  summary: string;
  preceding_tool_use_ids: string[];
  uuid: string;
  session_id: string;
}

/**
 * An MCP server asks something during a tool call (SDK control request
 * "elicitation", verified on CLI 2.1.326). The answer is a control_response
 * whose response is {action: "accept" | "decline" | "cancel", content?}.
 */
export interface CLIElicitationRequest {
  subtype: "elicitation";
  mcp_server_name: string;
  message: string;
  mode?: "form" | "url";
  url?: string;
  elicitation_id?: string;
  requested_schema?: Record<string, unknown>;
  property_order?: string[];
  title?: string;
  display_name?: string;
  description?: string;
}

export interface CLIControlRequestMessage {
  type: "control_request";
  request_id: string;
  request: CLIElicitationRequest | {
    subtype: "can_use_tool";
    tool_name: string;
    input: Record<string, unknown>;
    permission_suggestions?: PermissionUpdate[];
    description?: string;
    tool_use_id: string;
    agent_id?: string;
    title?: string;
    display_name?: string;
    blocked_path?: string;
    decision_reason?: string;
  };
}

export interface CLIKeepAliveMessage {
  type: "keep_alive";
}

export interface CLIAuthStatusMessage {
  type: "auth_status";
  isAuthenticating: boolean;
  output: string[];
  error?: string;
  uuid: string;
  session_id: string;
}

export interface CLIControlResponseMessage {
  type: "control_response";
  response: {
    subtype: "success" | "error";
    request_id: string;
    response?: Record<string, unknown>;
    error?: string;
  };
}

/** CLI echoes user messages back (including subagent tool_result blocks). */
export interface CLIUserEchoMessage {
  tool_use_result?: { success?: boolean };
  type: "user";
  message: { role: string; content: unknown };
  uuid?: string;
  session_id?: string;
}

/** Rate-limit status from Claude API (allowed/throttled). */
export interface CLIRateLimitEventMessage {
  type: "rate_limit_event";
  rate_limit_info: Record<string, unknown>;
  uuid?: string;
}

/** CLI cancels a pending control_request (e.g. permission revoked). */
export interface CLIControlCancelRequestMessage {
  type: "control_cancel_request";
  request_id: string;
}

/** Simplified assistant text (streamlined output mode). @internal */
export interface CLIStreamlinedTextMessage {
  type: "streamlined_text";
  text: string;
  session_id: string;
  uuid: string;
}

/** Simplified tool use summary (e.g. "Read 2 files, wrote 1 file"). @internal */
export interface CLIStreamlinedToolUseSummaryMessage {
  type: "streamlined_tool_use_summary";
  tool_summary: string;
  session_id: string;
  uuid: string;
}

/**
 * The predicted next user prompt (with --prompt-suggestions). Current CLIs send
 * one `suggestion` (verified on 2.1.326); `suggestions` is the older shape.
 */
export interface CLIPromptSuggestionMessage {
  type: "prompt_suggestion";
  suggestion?: string;
  suggestions?: string[];
  session_id: string;
  uuid: string;
}

export type CLIMessage =
  | { type: "command_lifecycle"; command_uuid: string; state: string }
  | CLISystemMessage
  | CLIAssistantMessage
  | CLIResultMessage
  | CLIStreamEventMessage
  | CLIToolProgressMessage
  | CLIToolUseSummaryMessage
  | CLIControlRequestMessage
  | CLIControlResponseMessage
  | CLIKeepAliveMessage
  | CLIAuthStatusMessage
  | CLIUserEchoMessage
  | CLIRateLimitEventMessage
  | CLIControlCancelRequestMessage
  | CLIStreamlinedTextMessage
  | CLIStreamlinedToolUseSummaryMessage
  | CLIPromptSuggestionMessage;

// ─── Content Block Types ──────────────────────────────────────────────────────

export type ContentBlock =
  | { type: "text"; text: string }
  | { type: "tool_use"; id: string; name: string; input: Record<string, unknown> }
  | { type: "tool_result"; tool_use_id: string; content: string | ContentBlock[]; is_error?: boolean }
  | { type: "thinking"; thinking: string; budget_tokens?: number };

// ─── Browser Message Types (browser <-> bridge) ──────────────────────────────

/** Messages the browser sends to the bridge */
export type BrowserOutgoingMessage =
  /** `images` carries any attachment (base64); `path` is set by the bridge once it saved the file. */
  | { type: "user_message"; content: string; session_id?: string; images?: { media_type: string; data: string; name?: string; path?: string }[]; client_msg_id?: string }
  | { type: "permission_response"; request_id: string; behavior: "allow" | "deny"; updated_input?: Record<string, unknown>; updated_permissions?: PermissionUpdate[]; message?: string; client_msg_id?: string }
  | { type: "session_focus" }
  | { type: "history_load_more"; before_index: number }
  | { type: "session_subscribe"; last_seq: number }
  | { type: "session_ack"; last_seq: number }
  | { type: "interrupt"; client_msg_id?: string }
  | { type: "set_model"; model: string; client_msg_id?: string }
  | { type: "set_ultracode"; enabled: boolean; client_msg_id?: string }
  | { type: "set_effort"; effort: string; client_msg_id?: string }
  | { type: "set_permission_mode"; mode: string; client_msg_id?: string }
  | { type: "mcp_get_status"; client_msg_id?: string }
  | { type: "mcp_toggle"; serverName: string; enabled: boolean; client_msg_id?: string }
  | { type: "mcp_reconnect"; serverName: string; client_msg_id?: string }
  | { type: "mcp_set_servers"; servers: Record<string, McpServerConfig>; client_msg_id?: string }
  /** Start the OAuth login of an MCP server: the answer is an `mcp_auth` with the sign-in URL. */
  | { type: "mcp_authenticate"; serverName: string; client_msg_id?: string }
  /** The URL the sign-in page redirected to, pasted when the browser is not on Companion's machine. */
  | { type: "mcp_oauth_callback"; serverName: string; callbackUrl: string; client_msg_id?: string }
  | { type: "set_ai_validation"; aiValidationEnabled?: boolean | null; aiValidationAutoApprove?: boolean | null; aiValidationAutoDeny?: boolean | null; client_msg_id?: string }
  | { type: "end_session"; reason?: string; client_msg_id?: string }
  | { type: "stop_task"; task_id: string; client_msg_id?: string }
  | { type: "update_environment_variables"; variables: Record<string, string>; client_msg_id?: string }
  /**
   * A side question ("/btw"): answered from the session's context without
   * entering the conversation or stopping a turn in progress. `history`: the
   * earlier side questions of this view, for follow-ups (Claude only).
   */
  | { type: "side_question"; request_id: string; question: string; history?: { question: string; response: string }[]; client_msg_id?: string }
  /** The answer to an MCP elicitation the session was asked to show (server set to "ask"). */
  | { type: "elicitation_response"; request_id: string; action: "accept" | "decline" | "cancel"; content?: Record<string, unknown>; client_msg_id?: string };

/** Messages the bridge sends to the browser */
export type BrowserIncomingMessageBase =
  | { type: "session_init"; session: SessionState }
  | { type: "session_update"; session: Partial<SessionState> }
  | { type: "assistant"; message: CLIAssistantMessage["message"]; parent_tool_use_id: string | null; timestamp?: number }
  | { type: "stream_event"; event: unknown; parent_tool_use_id: string | null }
  | {
    type: "system_event";
    event:
      | { subtype: "session_contact"; peerId: string; peerName: string; incoming: boolean; summary: string }
      | Pick<CLICompactBoundaryMessage, "subtype" | "compact_metadata" | "uuid" | "session_id">
      | Pick<CLITaskNotificationMessage, "subtype" | "task_id" | "status" | "output_file" | "summary" | "uuid" | "session_id">
      | Pick<CLIFilesPersistedMessage, "subtype" | "files" | "failed" | "processed_at" | "uuid" | "session_id">
      | Pick<CLIHookStartedMessage, "subtype" | "hook_id" | "hook_name" | "hook_event" | "uuid" | "session_id">
      | Pick<CLIHookProgressMessage, "subtype" | "hook_id" | "hook_name" | "hook_event" | "stdout" | "stderr" | "output" | "uuid" | "session_id">
      | Pick<CLIHookResponseMessage, "subtype" | "hook_id" | "hook_name" | "hook_event" | "output" | "stdout" | "stderr" | "exit_code" | "outcome" | "uuid" | "session_id">;
    timestamp?: number;
  }
  | { type: "result"; data: CLIResultMessage }
  | { type: "permission_request"; request: PermissionRequest }
  | { type: "permission_cancelled"; request_id: string }
  | { type: "permission_auto_resolved"; request: PermissionRequest; behavior: "allow" | "deny"; reason: string }
  | { type: "tool_progress"; tool_use_id: string; tool_name: string; elapsed_time_seconds: number }
  | { type: "tool_use_summary"; summary: string; tool_use_ids: string[] }
  | { type: "status_change"; status: "compacting" | "idle" | "running" | null }
  /**
   * The CLI's live background tasks (shells, Monitors, workflows, backgrounded
   * agents) — the full set, re-sent whenever it changes. Level signal: replace,
   * never pair edges (see session-work.ts).
   */
  | { type: "background_tasks"; tasks: { task_id: string; task_type: string; description: string; ambient?: boolean }[] }
  /** The CLI's own turn state: authoritative where the phase is only inferred. */
  | { type: "cli_session_state"; state: "idle" | "running" | "requires_action" }
  | { type: "auth_status"; isAuthenticating: boolean; output: string[]; error?: string }
  /** `timestamp`: server send time, stamped on broadcast (see ws-bridge-publish.ts). */
  | { type: "error"; message: string; timestamp?: number }
  | { type: "refusal"; category?: string; explanation?: string; model?: string; timestamp?: number }
  | { type: "cli_disconnected" }
  | { type: "cli_connected" }
  | { type: "user_message"; content: string; timestamp: number; id?: string; attachments?: { path: string; name: string; media_type: string }[] }
  | {
    type: "message_history";
    messages: BrowserIncomingMessage[];
    /** Index of the first message in the full history (0 = from the beginning). */
    startIndex?: number;
    /** Size of the full history, so the client knows more exists. */
    total?: number;
    /** An older page: merge into what is on screen, do not treat as the truth. */
    prepend?: boolean;
  }
  | { type: "event_replay"; events: BufferedBrowserEvent[] }
  | { type: "session_name_update"; name: string }
  | { type: "pr_status_update"; pr: import("./github-pr.js").GitHubPRInfo | null; available: boolean }
  | { type: "mcp_status"; servers: McpServerDetail[] }
  /** Progress of an MCP OAuth login: the sign-in URL, then done or an error. */
  | { type: "mcp_auth"; serverName: string; authUrl?: string; done?: boolean; error?: string }
  | { type: "session_phase"; phase: SessionPhase; previousPhase: SessionPhase }
  | { type: "prompt_suggestion"; suggestions: string[] }
  /**
   * An MCP server asks something during a tool call. From an adapter to the
   * bridge (which decides: mcp-elicitation.ts), and from the bridge to the
   * browsers only when the server is set to "ask" in an interactive session.
   */
  | { type: "elicitation_request"; request: ElicitationRequest; expires_at?: number }
  /** An elicitation shown to the browsers was answered, declined on timeout, or withdrawn. */
  | { type: "elicitation_resolved"; request_id: string; action: "accept" | "decline" | "cancel"; reason: "answered" | "timeout" | "cancelled" }
  /** Part of a side question's answer, as it is written (Codex streams it). */
  | { type: "side_question_delta"; request_id: string; delta: string }
  /** A side question's answer, or why there is none. */
  | { type: "side_question_result"; request_id: string; answer?: string; error?: string }
  | { type: "streamlined_text"; text: string }
  | { type: "streamlined_tool_use_summary"; tool_summary: string };

export type BrowserIncomingMessage = BrowserIncomingMessageBase & { seq?: number };

export type ReplayableBrowserIncomingMessage = Exclude<BrowserIncomingMessageBase, { type: "event_replay" }>;

export interface BufferedBrowserEvent {
  seq: number;
  message: ReplayableBrowserIncomingMessage;
}

// ─── Session State ────────────────────────────────────────────────────────────

export type BackendType = "claude" | "codex";

export interface SessionState {
  session_id: string;
  backend_type?: BackendType;
  model: string;
  /** Reasoning-effort level for effort-capable models (fable-5, Opus 4.6+). */
  effort?: string;
  /**
   * Effort levels this session's model accepts. Only populated for Codex, whose
   * levels vary per model and are only knowable server-side (models cache); the
   * Claude UI resolves them from the static table in effort.ts.
   */
  supportedEfforts?: string[];
  /** Claude: ultracode as confirmed by the CLI (not merely requested). */
  ultracode?: boolean;
  /**
   * When the CLI last answered an ultracode change, accepted or refused. A
   * refusal leaves `ultracode` unchanged, so the UI needs this to know the
   * request is settled.
   */
  ultracodeConfirmedAt?: number;
  /** Same as ultracodeConfirmedAt, for runtime effort changes (Claude). */
  effortConfirmedAt?: number;
  cwd: string;
  /** Claude: the auto-memory folder reported by the CLI at init. */
  memory_dir?: string;
  tools: string[];
  permissionMode: string;
  claude_code_version: string;
  mcp_servers: { name: string; status: string }[];
  agents: string[];
  slash_commands: string[];
  skills: string[];
  total_cost_usd: number;
  num_turns: number;
  context_used_percent: number;
  is_compacting: boolean;
  git_branch: string;
  is_worktree: boolean;
  repo_root: string;
  git_ahead: number;
  git_behind: number;
  total_lines_added: number;
  total_lines_removed: number;
  // Codex-specific token details (forwarded from thread/tokenUsage/updated)
  codex_token_details?: {
    inputTokens: number;
    outputTokens: number;
    cachedInputTokens: number;
    reasoningOutputTokens: number;
    modelContextWindow: number;
  };
  // Codex-specific rate limits (forwarded from account/rateLimits/updated)
  codex_rate_limits?: {
    primary: { usedPercent: number; windowDurationMins: number; resetsAt: number } | null;
    secondary: { usedPercent: number; windowDurationMins: number; resetsAt: number } | null;
  };
  /** If this session was spawned by an agent */
  agentId?: string;
  /** Human-readable name of the agent that spawned this session */
  agentName?: string;
  /** Per-session AI validation override. null/undefined = use global default */
  aiValidationEnabled?: boolean | null;
  /** Per-session auto-approve override. null/undefined = use global default */
  aiValidationAutoApprove?: boolean | null;
  /** Per-session auto-deny override. null/undefined = use global default */
  aiValidationAutoDeny?: boolean | null;
  /** If this session is linked to a Linear agent session */
  linearSessionId?: string;
}

// ─── MCP Types ───────────────────────────────────────────────────────────────

export interface McpServerConfig {
  type: "stdio" | "sse" | "http" | "sdk";
  command?: string;
  args?: string[];
  env?: Record<string, string>;
  url?: string;
}

export interface McpServerDetail {
  name: string;
  /** "needs-auth": an OAuth server waiting for a login (see McpServerAuth). */
  status: "connected" | "failed" | "disabled" | "connecting" | "needs-auth";
  serverInfo?: unknown;
  error?: string;
  config: { type: string; url?: string; command?: string; args?: string[] };
  scope: string;
  tools?: { name: string; annotations?: { readOnly?: boolean; destructive?: boolean; openWorld?: boolean } }[];
}

// ─── Permission Request ──────────────────────────────────────────────────────

// ─── Permission Rule Types ───────────────────────────────────────────────────

export type PermissionDestination = "userSettings" | "projectSettings" | "localSettings" | "session" | "cliArg";

export type PermissionUpdate =
  | { type: "addRules"; rules: { toolName: string; ruleContent?: string }[]; behavior: "allow" | "deny" | "ask"; destination: PermissionDestination }
  | { type: "replaceRules"; rules: { toolName: string; ruleContent?: string }[]; behavior: "allow" | "deny" | "ask"; destination: PermissionDestination }
  | { type: "removeRules"; rules: { toolName: string; ruleContent?: string }[]; behavior: "allow" | "deny" | "ask"; destination: PermissionDestination }
  | { type: "setMode"; mode: string; destination: PermissionDestination }
  | { type: "addDirectories"; directories: string[]; destination: PermissionDestination }
  | { type: "removeDirectories"; directories: string[]; destination: PermissionDestination };

export interface AiValidationInfo {
  verdict: "safe" | "dangerous" | "uncertain";
  reason: string;
  ruleBasedOnly: boolean;
}

export interface PermissionRequest {
  request_id: string;
  tool_name: string;
  input: Record<string, unknown>;
  permission_suggestions?: PermissionUpdate[];
  description?: string;
  tool_use_id: string;
  agent_id?: string;
  title?: string;
  display_name?: string;
  blocked_path?: string;
  decision_reason?: string;
  timestamp: number;
  ai_validation?: AiValidationInfo;
}

// ─── Session Creation Progress (SSE streaming) ──────────────────────────────

export type CreationStepId =
  | "resolving_env"
  | "fetching_git"
  | "checkout_branch"
  | "pulling_git"
  | "creating_worktree"
  | "launching_cli";

export interface CreationProgressEvent {
  step: CreationStepId;
  label: string;
  status: "in_progress" | "done" | "error";
}
