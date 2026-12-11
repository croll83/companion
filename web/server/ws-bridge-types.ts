import type { ServerWebSocket } from "bun";
import type { ElicitationRequest } from "./mcp-elicitation.js";
import type {
  BackendType,
  BrowserIncomingMessage,
  PermissionRequest,
  SessionState,
  BufferedBrowserEvent,
} from "./session-types.js";
import type { IBackendAdapter } from "./backend-adapter.js";
import type { SessionStateMachine } from "./session-state-machine.js";
import { getSettings } from "./settings-manager.js";

export interface CLISocketData {
  kind: "cli";
  sessionId: string;
}

export interface BrowserSocketData {
  kind: "browser";
  sessionId: string;
  subscribed?: boolean;
  lastAckSeq?: number;
}

export interface TerminalSocketData {
  kind: "terminal";
  terminalId: string;
}

export type SocketData = CLISocketData | BrowserSocketData | TerminalSocketData;

/** Tracks a pending control_request sent to CLI that expects a control_response. */
export interface PendingControlRequest {
  subtype: string;
  resolve: (response: unknown) => void;
  /** Called with the CLI's error text when the request is refused. */
  reject?: (error: string) => void;
}

export interface Session {
  id: string;
  backendType: BackendType;
  /** Unified backend adapter — replaces the former cliSocket (Claude) / codexAdapter (Codex) fields. */
  backendAdapter: IBackendAdapter | null;
  browserSockets: Set<ServerWebSocket<SocketData>>;
  state: SessionState;
  pendingPermissions: Map<string, PermissionRequest>;
  /** MCP elicitations shown to the browsers and not answered yet (ws-bridge-elicitation.ts). Not persisted. */
  pendingElicitations?: Map<string, PendingElicitation>;
  messageHistory: BrowserIncomingMessage[];
  pendingMessages: string[];
  nextEventSeq: number;
  eventBuffer: BufferedBrowserEvent[];
  lastAckSeq: number;
  processedClientMessageIds: string[];
  processedClientMessageIdSet: Set<string>;
  /** Timestamp of last non-keepalive CLI message (for idle detection) */
  /** Tool calls issued but not yet resolved — see session-work.ts. */
  openToolCalls: Set<string>;
  /** The idle-kill stopped this CLI on purpose: its exit is not a lost connection. */
  idleKilled?: boolean;
  /** Live background tasks as last reported by the CLI — see session-work.ts. */
  backgroundTasks: Map<string, { type: string; description: string; ambient: boolean }>;
  /** The CLI's declared turn state, when it reports one. */
  cliState?: "idle" | "running" | "requires_action";
  /** When a client last reported this session as focused; 0 = never. */
  lastFocusTs: number;
  lastCliActivityTs: number;
  /** Timestamp of last real user interaction (user_message / permission_response). */
  lastUserActivityTs: number;
  /** Formal session state machine tracking phase and validating transitions. */
  stateMachine: SessionStateMachine;
  /** Cleanup function for state machine transition listener — call on session teardown. */
  unsubscribeStateMachine?: () => void;
  /**
   * Last connection state broadcast to browsers, for deduping cli_connected /
   * cli_disconnected notifications (see WsBridge.notifyCliConnection).
   */
  lastConnectionBroadcast?: "connected" | "disconnected";
}

export type GitSessionKey =
  | "git_branch"
  | "is_worktree"
  | "repo_root"
  | "git_ahead"
  | "git_behind";

export function makeDefaultState(
  sessionId: string,
  backendType: BackendType = "claude",
): SessionState {
  return {
    session_id: sessionId,
    backend_type: backendType,
    model: "",
    cwd: "",
    tools: [],
    permissionMode: "default",
    claude_code_version: "",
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
    aiValidationEnabled: getSettings().aiValidationEnabled,
    aiValidationAutoApprove: getSettings().aiValidationAutoApprove,
    aiValidationAutoDeny: getSettings().aiValidationAutoDeny,
  };
}

export interface PendingElicitation {
  request: ElicitationRequest;
  expiresAt: number;
  timer: ReturnType<typeof setTimeout>;
}

