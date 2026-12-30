import type { LocalSessionView } from "../server/routes/local-provider-routes.js";
import type {
  SessionState,
  PermissionRequest,
  AiValidationInfo,
  ContentBlock,
  BrowserIncomingMessage,
  BrowserOutgoingMessage,
  BackendType,
  McpServerDetail,
  McpServerConfig,
  CreationProgressEvent,
} from "../server/session-types.js";

export type { SessionState, PermissionRequest, AiValidationInfo, ContentBlock, BrowserIncomingMessage, BrowserOutgoingMessage, BackendType, McpServerDetail, McpServerConfig, CreationProgressEvent };
export type { SessionPhase } from "../server/session-state-machine.js";

export interface ChatMessage {
  contact?: { peerId: string; peerName: string; incoming: boolean };
  id: string;
  role: "user" | "assistant" | "system";
  content: string;
  contentBlocks?: ContentBlock[];
  images?: { media_type: string; data: string; name?: string }[];
  /** Attachments saved on the server (user messages from the history): shown by path. */
  attachments?: { path: string; name: string; media_type: string }[];
  timestamp: number;
  parentToolUseId?: string | null;
  isStreaming?: boolean;
  streamingPhase?: "thinking" | "text";
  model?: string;
  stopReason?: string | null;
  /** Present when the model declined (stop_reason "refusal"); rendered as a banner. */
  refusal?: { category?: string; explanation?: string; model?: string };
  /**
   * Backend-reported error (protocol drift, init failure, …). Rendered in red
   * on a dark plate: these used to look identical to the grey "system" hairline
   * separators and were easy to scroll straight past.
   */
  isError?: boolean;
  /**
   * Set when the server never recorded when this message was sent (history
   * entries written before timestamps were stamped). `timestamp` then holds a
   * placeholder that only serves ordering; the UI must not show it as a time.
   */
  timestampUnknown?: boolean;
}

export interface TaskItem {
  id: string;
  subject: string;
  description: string;
  activeForm?: string;
  status: "pending" | "in_progress" | "completed";
  owner?: string;
  blockedBy?: string[];
}

export type ProcessStatus = "running" | "completed" | "failed" | "stopped";

export interface ProcessItem {
  /** Claude Code internal task_id (e.g., "b9d9718") */
  taskId: string;
  /** The tool_use_id from the Bash tool_use block that spawned this process */
  toolUseId: string;
  /** The shell command that was run in the background */
  command: string;
  /** Human-readable description from the Bash tool input */
  description: string;
  /** Path to the output file (from tool_result content) */
  outputFile: string;
  /** Current status */
  status: ProcessStatus;
  /** Timestamp when the process was first detected */
  startedAt: number;
  /** Timestamp when status changed to a terminal state */
  completedAt?: number;
  /** Summary text from task_notification */
  summary?: string;
}

export type BackgroundAgentStatus = "running" | "completed" | "failed";

export interface BackgroundAgentItem {
  /** The tool_use_id of the Agent tool call that spawned this */
  toolUseId: string;
  /** Agent name (from the `name` input field) */
  name: string;
  /** Short description (from the `description` input field) */
  description: string;
  /** Agent type (e.g., "Explore", "general-purpose") */
  agentType: string;
  /** Current status */
  status: BackgroundAgentStatus;
  /** Timestamp when detected */
  startedAt: number;
  /** Timestamp when completed/failed */
  completedAt?: number;
  /** Result summary from task_notification */
  summary?: string;
}

export interface SystemProcess {
  /** OS process ID */
  pid: number;
  /** Short command name (e.g., "node", "bun", "python3") */
  command: string;
  /** Full command line with arguments */
  fullCommand: string;
  /** TCP ports this process is listening on */
  ports: number[];
  /** Process working directory, when available */
  cwd?: string;
  /** Best-effort process start timestamp (ms since epoch) */
  startedAt?: number;
}

export interface SdkSessionInfo {
  sessionId: string;
  cliSessionId?: string;
  pid?: number;
  state: "starting" | "connected" | "running" | "exited";
  exitCode?: number | null;
  model?: string;
  /** Reasoning-effort level for effort-capable models (fable-5, Opus 4.6+). */
  effort?: string;
  /** Claude: ultracode as last confirmed by the CLI, re-applied on relaunch. */
  ultracode?: boolean;
  permissionMode?: string;
  cwd: string;
  createdAt: number;
  archived?: boolean;
  name?: string;
  backendType?: BackendType;
  gitBranch?: string;
  gitAhead?: number;
  gitBehind?: number;
  totalLinesAdded?: number;
  totalLinesRemoved?: number;
  resumeSessionAt?: string;
  forkSession?: boolean;
  /** If this session was spawned by an agent */
  agentId?: string;
  /** Human-readable name of the agent that spawned this session */
  agentName?: string;
  /** Env profile picked explicitly at creation (slug only). */
  envSlug?: string;
  /** Names (never values) of the env profiles applied at the last CLI spawn. */
  envProfiles?: string[];
  /** Domain slug: what the session shares with the domain's other sessions. */
  domain?: string;
  /** From before domains: shown under GLOBAL, spawned as before (folder memory). */
  legacyMemory?: boolean;
  /** Legacy Claude session moved with "Change folder": the memory folder it keeps. */
  pinnedMemoryDir?: string;
  /** The session's own folder (stable), unlike `cwd`, which follows the CLI's `cd`. */
  folder?: string;
  /**
   * Claude Code on a local provider instead of the Anthropic account: the
   * provider's name and levels (for the badge and the effort selector). Set
   * at creation, never changed.
   */
  local?: LocalSessionView;
  /** Delivered a result the user has not seen yet (server/session-unread.ts). */
  unread?: boolean;
  /** Doing work that must not be interrupted: a turn, a tool call, background work, a pending approval. */
  busy?: boolean;
}
