import {
  mkdirSync,
  readFileSync,
  existsSync,
} from "node:fs";
import { join, dirname } from "node:path";
import { COMPANION_HOME } from "./paths.js";
import { PRIVATE_DIR_MODE, writePrivateFile } from "./private-file.js";
import { isValidTimeZoneSetting } from "./time-zone.js";
import { DEFAULT_CLI_BRIDGE_MODE, isCliBridgeMode, type CliBridgeMode } from "./cli-bridge-mode.js";

export const DEFAULT_ANTHROPIC_MODEL = "claude-sonnet-4-6";

export type UpdateChannel = "stable" | "prerelease";

// The CLI bridge modes (see the per-mode docs in ./cli-bridge-mode.ts) are
// defined ONCE in that browser-safe module so the frontend can share them;
// re-exported here so `settings-manager` stays the settings import surface.
export { CLI_BRIDGE_MODES, type CliBridgeMode } from "./cli-bridge-mode.js";

export interface CompanionSettings {
  anthropicApiKey: string;
  anthropicModel: string;
  /** OAuth token obtained via `claude setup-token` — injected as CLAUDE_CODE_OAUTH_TOKEN */
  claudeCodeOAuthToken: string;
  /** OpenAI API key for Codex — injected as OPENAI_API_KEY */
  openaiApiKey: string;
  /** Whether the onboarding wizard has been completed */
  onboardingCompleted: boolean;
  linearApiKey: string;
  linearAutoTransition: boolean;
  linearAutoTransitionStateId: string;
  linearAutoTransitionStateName: string;
  linearArchiveTransition: boolean;
  linearArchiveTransitionStateId: string;
  linearArchiveTransitionStateName: string;
  /** @deprecated Used only as staging during wizard flow. Per-agent credentials are in AgentConfig.triggers.linear. */
  linearOAuthClientId: string;
  /** @deprecated Used only as staging during wizard flow. Per-agent credentials are in AgentConfig.triggers.linear. */
  linearOAuthClientSecret: string;
  /** @deprecated Used only as staging during wizard flow. Per-agent credentials are in AgentConfig.triggers.linear. */
  linearOAuthWebhookSecret: string;
  /** @deprecated Used only as staging during wizard flow. Per-agent credentials are in AgentConfig.triggers.linear. */
  linearOAuthAccessToken: string;
  /** @deprecated Used only as staging during wizard flow. Per-agent credentials are in AgentConfig.triggers.linear. */
  linearOAuthRefreshToken: string;
  aiValidationEnabled: boolean;
  aiValidationAutoApprove: boolean;
  aiValidationAutoDeny: boolean;
  publicUrl: string;
  updateChannel: UpdateChannel;
  /** See CliBridgeMode. Defaults to DEFAULT_CLI_BRIDGE_MODE ("loopback"). Optional in fixtures; normalize() applies the default. */
  cliBridgeMode?: CliBridgeMode;
  /** Telegram bot token (single bot bridging sessions to Telegram groups/topics). */
  telegramBotToken: string;
  /**
   * Voice notes on the Telegram bridge: an OpenAI-compatible transcription
   * service (base URL like https://host/v1, or the full /audio/transcriptions
   * URL), its optional API key and model. Empty URL = voice notes off.
   */
  telegramSttUrl: string;
  telegramSttApiKey: string;
  telegramSttModel: string;
  /**
   * IANA zone chat times and day separators are shown in (e.g. "Europe/Rome").
   * "" = Automatic: each viewing device uses its own zone. Optional in
   * fixtures; normalize() applies the default.
   */
  timeZone?: string;
  /**
   * "Companion MCP tools for sessions": give every Claude Code and Codex
   * session the built-in `companion` MCP server (wake-ups, agents). Read at
   * each spawn, so a change applies to sessions launched or relaunched after
   * it. Optional in fixtures; normalize() applies the default (on).
   */
  companionMcpEnabled?: boolean;
  /** Claude Code's predicted next prompt after each turn (one more small model call per turn). */
  promptSuggestionsEnabled?: boolean;
  /**
   * "Enable local LLM" (Settings → Providers): Claude Code sessions on a
   * local model through the Companion LLM proxy (docs/local-llm.md). Off by
   * default: until it is on, no "Local" choice exists anywhere.
   */
  localLlmEnabled?: boolean;
  updatedAt: number;
}


const DEFAULT_PATH = join(COMPANION_HOME, "settings.json");

let loaded = false;
let filePath = DEFAULT_PATH;
let settings: CompanionSettings = {
  anthropicApiKey: "",
  anthropicModel: DEFAULT_ANTHROPIC_MODEL,
  claudeCodeOAuthToken: "",
  openaiApiKey: "",
  onboardingCompleted: false,
  linearApiKey: "",
  linearAutoTransition: false,
  linearAutoTransitionStateId: "",
  linearAutoTransitionStateName: "",
  linearArchiveTransition: false,
  linearArchiveTransitionStateId: "",
  linearArchiveTransitionStateName: "",
  linearOAuthClientId: "",
  linearOAuthClientSecret: "",
  linearOAuthWebhookSecret: "",
  linearOAuthAccessToken: "",
  linearOAuthRefreshToken: "",
  aiValidationEnabled: false,
  aiValidationAutoApprove: true,
  aiValidationAutoDeny: false,
  publicUrl: "",
  updateChannel: "stable",
  cliBridgeMode: DEFAULT_CLI_BRIDGE_MODE,
  telegramBotToken: "",
  telegramSttUrl: "",
  telegramSttApiKey: "",
  telegramSttModel: "",
  timeZone: "",
  companionMcpEnabled: true,
  promptSuggestionsEnabled: true,
  updatedAt: 0,
};

function normalize(raw: Partial<CompanionSettings> | null | undefined): CompanionSettings {
  return {
    anthropicApiKey: typeof raw?.anthropicApiKey === "string" ? raw.anthropicApiKey : "",
    anthropicModel:
      typeof raw?.anthropicModel === "string" && raw.anthropicModel.trim()
        ? raw.anthropicModel === "claude-sonnet-4.6" ? DEFAULT_ANTHROPIC_MODEL : raw.anthropicModel
        : DEFAULT_ANTHROPIC_MODEL,
    claudeCodeOAuthToken: typeof raw?.claudeCodeOAuthToken === "string" ? raw.claudeCodeOAuthToken : "",
    openaiApiKey: typeof raw?.openaiApiKey === "string" ? raw.openaiApiKey : "",
    onboardingCompleted: typeof raw?.onboardingCompleted === "boolean" ? raw.onboardingCompleted : false,
    linearApiKey: typeof raw?.linearApiKey === "string" ? raw.linearApiKey : "",
    linearAutoTransition: typeof raw?.linearAutoTransition === "boolean" ? raw.linearAutoTransition : false,
    linearAutoTransitionStateId: typeof raw?.linearAutoTransitionStateId === "string" ? raw.linearAutoTransitionStateId : "",
    linearAutoTransitionStateName: typeof raw?.linearAutoTransitionStateName === "string" ? raw.linearAutoTransitionStateName : "",
    linearArchiveTransition: typeof raw?.linearArchiveTransition === "boolean" ? raw.linearArchiveTransition : false,
    linearArchiveTransitionStateId: typeof raw?.linearArchiveTransitionStateId === "string" ? raw.linearArchiveTransitionStateId : "",
    linearArchiveTransitionStateName: typeof raw?.linearArchiveTransitionStateName === "string" ? raw.linearArchiveTransitionStateName : "",
    linearOAuthClientId: typeof raw?.linearOAuthClientId === "string" ? raw.linearOAuthClientId : "",
    linearOAuthClientSecret: typeof raw?.linearOAuthClientSecret === "string" ? raw.linearOAuthClientSecret : "",
    linearOAuthWebhookSecret: typeof raw?.linearOAuthWebhookSecret === "string" ? raw.linearOAuthWebhookSecret : "",
    linearOAuthAccessToken: typeof raw?.linearOAuthAccessToken === "string" ? raw.linearOAuthAccessToken : "",
    linearOAuthRefreshToken: typeof raw?.linearOAuthRefreshToken === "string" ? raw.linearOAuthRefreshToken : "",
    aiValidationEnabled: typeof raw?.aiValidationEnabled === "boolean" ? raw.aiValidationEnabled : false,
    aiValidationAutoApprove: typeof raw?.aiValidationAutoApprove === "boolean" ? raw.aiValidationAutoApprove : true,
    aiValidationAutoDeny: typeof raw?.aiValidationAutoDeny === "boolean" ? raw.aiValidationAutoDeny : false,
    publicUrl: typeof raw?.publicUrl === "string" ? raw.publicUrl.trim().replace(/\/+$/, "") : "",
    updateChannel: raw?.updateChannel === "prerelease" ? "prerelease" : "stable",
    cliBridgeMode: isCliBridgeMode(raw?.cliBridgeMode) ? raw.cliBridgeMode : DEFAULT_CLI_BRIDGE_MODE,
    telegramBotToken: typeof raw?.telegramBotToken === "string" ? raw.telegramBotToken : "",
    telegramSttUrl: typeof raw?.telegramSttUrl === "string" ? raw.telegramSttUrl.trim().replace(/\/+$/, "") : "",
    telegramSttApiKey: typeof raw?.telegramSttApiKey === "string" ? raw.telegramSttApiKey : "",
    telegramSttModel: typeof raw?.telegramSttModel === "string" ? raw.telegramSttModel.trim() : "",
    timeZone:
      typeof raw?.timeZone === "string" && isValidTimeZoneSetting(raw.timeZone.trim())
        ? raw.timeZone.trim()
        : "",
    companionMcpEnabled: typeof raw?.companionMcpEnabled === "boolean" ? raw.companionMcpEnabled : true,
    promptSuggestionsEnabled: typeof raw?.promptSuggestionsEnabled === "boolean" ? raw.promptSuggestionsEnabled : true,
    localLlmEnabled: raw?.localLlmEnabled === true,
    updatedAt: typeof raw?.updatedAt === "number" ? raw.updatedAt : 0,
  };
}

function ensureLoaded(): void {
  if (loaded) return;
  try {
    if (existsSync(filePath)) {
      const raw = readFileSync(filePath, "utf-8");
      settings = normalize(JSON.parse(raw) as Partial<CompanionSettings>);
    }
  } catch {
    settings = normalize(null);
  }
  loaded = true;
}

function persist(): void {
  // Holds secrets: owner-only file. COMPANION_HOME gets 0700 only when it is
  // created here; an existing one is left as the user set it.
  mkdirSync(dirname(filePath), { recursive: true, mode: PRIVATE_DIR_MODE });
  writePrivateFile(filePath, JSON.stringify(settings, null, 2));
}

export function getSettings(): CompanionSettings {
  ensureLoaded();
  return { ...settings };
}

export function updateSettings(
  patch: Partial<Pick<CompanionSettings, "anthropicApiKey" | "anthropicModel" | "claudeCodeOAuthToken" | "openaiApiKey" | "onboardingCompleted" | "linearApiKey" | "linearAutoTransition" | "linearAutoTransitionStateId" | "linearAutoTransitionStateName" | "linearArchiveTransition" | "linearArchiveTransitionStateId" | "linearArchiveTransitionStateName" | "linearOAuthClientId" | "linearOAuthClientSecret" | "linearOAuthWebhookSecret" | "linearOAuthAccessToken" | "linearOAuthRefreshToken" | "aiValidationEnabled" | "aiValidationAutoApprove" | "aiValidationAutoDeny" | "publicUrl" | "updateChannel" | "cliBridgeMode" | "telegramBotToken" | "telegramSttUrl" | "telegramSttApiKey" | "telegramSttModel" | "timeZone" | "companionMcpEnabled" | "promptSuggestionsEnabled" | "localLlmEnabled">>,
): CompanionSettings {
  ensureLoaded();
  settings = normalize({
    anthropicApiKey: patch.anthropicApiKey ?? settings.anthropicApiKey,
    anthropicModel: patch.anthropicModel ?? settings.anthropicModel,
    claudeCodeOAuthToken: patch.claudeCodeOAuthToken ?? settings.claudeCodeOAuthToken,
    openaiApiKey: patch.openaiApiKey ?? settings.openaiApiKey,
    onboardingCompleted: patch.onboardingCompleted ?? settings.onboardingCompleted,
    linearApiKey: patch.linearApiKey ?? settings.linearApiKey,
    linearAutoTransition: patch.linearAutoTransition ?? settings.linearAutoTransition,
    linearAutoTransitionStateId: patch.linearAutoTransitionStateId ?? settings.linearAutoTransitionStateId,
    linearAutoTransitionStateName: patch.linearAutoTransitionStateName ?? settings.linearAutoTransitionStateName,
    linearArchiveTransition: patch.linearArchiveTransition ?? settings.linearArchiveTransition,
    linearArchiveTransitionStateId: patch.linearArchiveTransitionStateId ?? settings.linearArchiveTransitionStateId,
    linearArchiveTransitionStateName: patch.linearArchiveTransitionStateName ?? settings.linearArchiveTransitionStateName,
    linearOAuthClientId: patch.linearOAuthClientId ?? settings.linearOAuthClientId,
    linearOAuthClientSecret: patch.linearOAuthClientSecret ?? settings.linearOAuthClientSecret,
    linearOAuthWebhookSecret: patch.linearOAuthWebhookSecret ?? settings.linearOAuthWebhookSecret,
    linearOAuthAccessToken: patch.linearOAuthAccessToken ?? settings.linearOAuthAccessToken,
    linearOAuthRefreshToken: patch.linearOAuthRefreshToken ?? settings.linearOAuthRefreshToken,
    aiValidationEnabled: patch.aiValidationEnabled ?? settings.aiValidationEnabled,
    aiValidationAutoApprove: patch.aiValidationAutoApprove ?? settings.aiValidationAutoApprove,
    aiValidationAutoDeny: patch.aiValidationAutoDeny ?? settings.aiValidationAutoDeny,
    publicUrl: patch.publicUrl ?? settings.publicUrl,
    updateChannel: patch.updateChannel ?? settings.updateChannel,
    cliBridgeMode: patch.cliBridgeMode ?? settings.cliBridgeMode,
    telegramBotToken: patch.telegramBotToken ?? settings.telegramBotToken,
    telegramSttUrl: patch.telegramSttUrl ?? settings.telegramSttUrl,
    telegramSttApiKey: patch.telegramSttApiKey ?? settings.telegramSttApiKey,
    telegramSttModel: patch.telegramSttModel ?? settings.telegramSttModel,
    timeZone: patch.timeZone ?? settings.timeZone,
    companionMcpEnabled: patch.companionMcpEnabled ?? settings.companionMcpEnabled,
    promptSuggestionsEnabled: patch.promptSuggestionsEnabled ?? settings.promptSuggestionsEnabled,
    localLlmEnabled: patch.localLlmEnabled ?? settings.localLlmEnabled,
    updatedAt: Date.now(),
  });
  persist();
  return { ...settings };
}

export function _resetForTest(customPath?: string): void {
  loaded = false;
  filePath = customPath || DEFAULT_PATH;
  settings = normalize(null);
}
