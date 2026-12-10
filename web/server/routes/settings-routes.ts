import { localProviderHealth } from "../local-provider-health.js";
import type { Hono } from "hono";
import { DEFAULT_ANTHROPIC_MODEL, getSettings, updateSettings, type UpdateChannel } from "../settings-manager.js";
import { CLI_BRIDGE_MODE_ERROR, isCliBridgeMode } from "../cli-bridge-mode.js";
import { isValidTimeZoneSetting } from "../time-zone.js";
import { linearCache } from "../linear-cache.js";
import { listConnections } from "../linear-connections.js";
import { hasCodexAuth } from "../codex-auth-check.js";
import { telegramBridgeManager } from "../telegram-bridge-manager.js";

export interface SettingsRouteHooks {
  /** The global timeZone setting changed (agent schedules run in it). */
  onTimeZoneChanged?: () => void;
}

/** What GET and PUT /settings answer: flags and choices, never a key or token. */
function settingsView(settings: ReturnType<typeof getSettings>, connections: ReturnType<typeof listConnections>) {
  return {
    anthropicApiKeyConfigured: !!settings.anthropicApiKey.trim(),
    anthropicModel: settings.anthropicModel || DEFAULT_ANTHROPIC_MODEL,
    claudeCodeOAuthTokenConfigured: !!settings.claudeCodeOAuthToken.trim(),
    openaiApiKeyConfigured: !!settings.openaiApiKey.trim(),
    codexDeviceAuthConfigured: hasCodexAuth(),
    onboardingCompleted: settings.onboardingCompleted,
    linearApiKeyConfigured: !!settings.linearApiKey.trim() || connections.length > 0,
    linearConnectionCount: connections.length,
    linearAutoTransition: settings.linearAutoTransition,
    linearAutoTransitionStateName: settings.linearAutoTransitionStateName,
    linearArchiveTransition: settings.linearArchiveTransition,
    linearArchiveTransitionStateName: settings.linearArchiveTransitionStateName,
    linearOAuthConfigured: !!(settings.linearOAuthClientId.trim() && settings.linearOAuthClientSecret.trim() && settings.linearOAuthAccessToken.trim()),
    linearOAuthCredentialsSaved: !!(settings.linearOAuthClientId.trim() && settings.linearOAuthClientSecret.trim()),
    aiValidationEnabled: settings.aiValidationEnabled,
    aiValidationAutoApprove: settings.aiValidationAutoApprove,
    aiValidationAutoDeny: settings.aiValidationAutoDeny,
    publicUrl: settings.publicUrl,
    updateChannel: settings.updateChannel,
    cliBridgeMode: settings.cliBridgeMode,
    telegramBotTokenConfigured: !!settings.telegramBotToken.trim(),
    telegramSttUrl: settings.telegramSttUrl,
    telegramSttModel: settings.telegramSttModel,
    telegramSttApiKeyConfigured: !!settings.telegramSttApiKey.trim(),
    timeZone: settings.timeZone ?? "",
    companionMcpEnabled: settings.companionMcpEnabled !== false,
    promptSuggestionsEnabled: settings.promptSuggestionsEnabled !== false,
    localLlmEnabled: settings.localLlmEnabled === true,
  };
}

export function registerSettingsRoutes(api: Hono, hooks: SettingsRouteHooks = {}): void {
  api.get("/settings", (c) => {
    const settings = getSettings();
    const connections = listConnections();
    return c.json(settingsView(settings, connections));
  });

  api.put("/settings", async (c) => {
    const body = await c.req.json().catch(() => ({}));
    if (body.anthropicApiKey !== undefined && typeof body.anthropicApiKey !== "string") {
      return c.json({ error: "anthropicApiKey must be a string" }, 400);
    }
    if (body.anthropicModel !== undefined && typeof body.anthropicModel !== "string") {
      return c.json({ error: "anthropicModel must be a string" }, 400);
    }
    if (body.linearApiKey !== undefined && typeof body.linearApiKey !== "string") {
      return c.json({ error: "linearApiKey must be a string" }, 400);
    }
    if (body.linearAutoTransition !== undefined && typeof body.linearAutoTransition !== "boolean") {
      return c.json({ error: "linearAutoTransition must be a boolean" }, 400);
    }
    if (body.linearAutoTransitionStateId !== undefined && typeof body.linearAutoTransitionStateId !== "string") {
      return c.json({ error: "linearAutoTransitionStateId must be a string" }, 400);
    }
    if (body.linearAutoTransitionStateName !== undefined && typeof body.linearAutoTransitionStateName !== "string") {
      return c.json({ error: "linearAutoTransitionStateName must be a string" }, 400);
    }
    if (body.linearArchiveTransition !== undefined && typeof body.linearArchiveTransition !== "boolean") {
      return c.json({ error: "linearArchiveTransition must be a boolean" }, 400);
    }
    if (body.linearArchiveTransitionStateId !== undefined && typeof body.linearArchiveTransitionStateId !== "string") {
      return c.json({ error: "linearArchiveTransitionStateId must be a string" }, 400);
    }
    if (body.linearArchiveTransitionStateName !== undefined && typeof body.linearArchiveTransitionStateName !== "string") {
      return c.json({ error: "linearArchiveTransitionStateName must be a string" }, 400);
    }
    if (body.aiValidationEnabled !== undefined && typeof body.aiValidationEnabled !== "boolean") {
      return c.json({ error: "aiValidationEnabled must be a boolean" }, 400);
    }
    if (body.aiValidationAutoApprove !== undefined && typeof body.aiValidationAutoApprove !== "boolean") {
      return c.json({ error: "aiValidationAutoApprove must be a boolean" }, 400);
    }
    if (body.aiValidationAutoDeny !== undefined && typeof body.aiValidationAutoDeny !== "boolean") {
      return c.json({ error: "aiValidationAutoDeny must be a boolean" }, 400);
    }
    if (body.publicUrl !== undefined) {
      if (typeof body.publicUrl !== "string") {
        return c.json({ error: "publicUrl must be a string" }, 400);
      }
      const trimmed = body.publicUrl.trim().replace(/\/+$/, "");
      if (trimmed !== "" && !/^https?:\/\/.+/.test(trimmed)) {
        return c.json({ error: "publicUrl must be a valid http/https URL" }, 400);
      }
    }
    if (body.updateChannel !== undefined && body.updateChannel !== "stable" && body.updateChannel !== "prerelease") {
      return c.json({ error: "updateChannel must be 'stable' or 'prerelease'" }, 400);
    }
    if (body.linearOAuthClientId !== undefined && typeof body.linearOAuthClientId !== "string") {
      return c.json({ error: "linearOAuthClientId must be a string" }, 400);
    }
    if (body.linearOAuthClientSecret !== undefined && typeof body.linearOAuthClientSecret !== "string") {
      return c.json({ error: "linearOAuthClientSecret must be a string" }, 400);
    }
    if (body.linearOAuthWebhookSecret !== undefined && typeof body.linearOAuthWebhookSecret !== "string") {
      return c.json({ error: "linearOAuthWebhookSecret must be a string" }, 400);
    }
    if (body.claudeCodeOAuthToken !== undefined && typeof body.claudeCodeOAuthToken !== "string") {
      return c.json({ error: "claudeCodeOAuthToken must be a string" }, 400);
    }
    if (body.openaiApiKey !== undefined && typeof body.openaiApiKey !== "string") {
      return c.json({ error: "openaiApiKey must be a string" }, 400);
    }
    if (body.telegramBotToken !== undefined && typeof body.telegramBotToken !== "string") {
      return c.json({ error: "telegramBotToken must be a string" }, 400);
    }
    for (const k of ["telegramSttUrl", "telegramSttApiKey", "telegramSttModel"] as const) {
      if (body[k] !== undefined && typeof body[k] !== "string") return c.json({ error: `${k} must be a string` }, 400);
    }
    if (typeof body.telegramSttUrl === "string" && body.telegramSttUrl.trim() && !/^https?:\/\/\S+$/.test(body.telegramSttUrl.trim())) {
      return c.json({ error: "telegramSttUrl must start with http:// or https://" }, 400);
    }
    if (body.timeZone !== undefined) {
      if (typeof body.timeZone !== "string") {
        return c.json({ error: "timeZone must be a string" }, 400);
      }
      if (!isValidTimeZoneSetting(body.timeZone.trim())) {
        return c.json({ error: "timeZone must be empty (automatic) or a valid IANA time zone" }, 400);
      }
    }
    if (body.companionMcpEnabled !== undefined && typeof body.companionMcpEnabled !== "boolean") {
      return c.json({ error: "companionMcpEnabled must be a boolean" }, 400);
    }
    if (body.promptSuggestionsEnabled !== undefined && typeof body.promptSuggestionsEnabled !== "boolean") {
      return c.json({ error: "promptSuggestionsEnabled must be a boolean" }, 400);
    }
    if (body.localLlmEnabled !== undefined && typeof body.localLlmEnabled !== "boolean") {
      return c.json({ error: "localLlmEnabled must be a boolean" }, 400);
    }
    if (body.onboardingCompleted !== undefined && typeof body.onboardingCompleted !== "boolean") {
      return c.json({ error: "onboardingCompleted must be a boolean" }, 400);
    }
    // Valid modes come from the single CLI_BRIDGE_MODES list (cli-bridge-mode.ts)
    // so a new mode can never be silently rejected here again.
    if (body.cliBridgeMode !== undefined && !isCliBridgeMode(body.cliBridgeMode)) {
      return c.json({ error: CLI_BRIDGE_MODE_ERROR }, 400);
    }
    const hasAnyField = body.anthropicApiKey !== undefined || body.anthropicModel !== undefined
      || body.claudeCodeOAuthToken !== undefined || body.openaiApiKey !== undefined
      || body.onboardingCompleted !== undefined
      || body.linearApiKey !== undefined || body.linearAutoTransition !== undefined
      || body.linearAutoTransitionStateId !== undefined || body.linearAutoTransitionStateName !== undefined
      || body.linearArchiveTransition !== undefined || body.linearArchiveTransitionStateId !== undefined
      || body.linearArchiveTransitionStateName !== undefined
      || body.linearOAuthClientId !== undefined || body.linearOAuthClientSecret !== undefined
      || body.linearOAuthWebhookSecret !== undefined
      || body.aiValidationEnabled !== undefined || body.aiValidationAutoApprove !== undefined
      || body.aiValidationAutoDeny !== undefined
      || body.publicUrl !== undefined
      || body.updateChannel !== undefined
      || body.cliBridgeMode !== undefined
      || body.telegramBotToken !== undefined
      || body.telegramSttUrl !== undefined || body.telegramSttApiKey !== undefined || body.telegramSttModel !== undefined
      || body.timeZone !== undefined
      || body.companionMcpEnabled !== undefined
      || body.promptSuggestionsEnabled !== undefined
      || body.localLlmEnabled !== undefined;
    if (!hasAnyField) {
      return c.json({ error: "At least one settings field is required" }, 400);
    }

    if (typeof body.linearApiKey === "string") {
      linearCache.clear();
    }

    const previousTimeZone = getSettings().timeZone ?? "";
    const settings = updateSettings({
      anthropicApiKey:
        typeof body.anthropicApiKey === "string"
          ? body.anthropicApiKey.trim()
          : undefined,
      anthropicModel:
        typeof body.anthropicModel === "string"
          ? (body.anthropicModel.trim() || DEFAULT_ANTHROPIC_MODEL)
          : undefined,
      claudeCodeOAuthToken:
        typeof body.claudeCodeOAuthToken === "string"
          ? body.claudeCodeOAuthToken.trim()
          : undefined,
      openaiApiKey:
        typeof body.openaiApiKey === "string"
          ? body.openaiApiKey.trim()
          : undefined,
      onboardingCompleted:
        typeof body.onboardingCompleted === "boolean"
          ? body.onboardingCompleted
          : undefined,
      linearApiKey:
        typeof body.linearApiKey === "string"
          ? body.linearApiKey.trim()
          : undefined,
      linearAutoTransition:
        typeof body.linearAutoTransition === "boolean"
          ? body.linearAutoTransition
          : undefined,
      linearAutoTransitionStateId:
        typeof body.linearAutoTransitionStateId === "string"
          ? body.linearAutoTransitionStateId.trim()
          : undefined,
      linearAutoTransitionStateName:
        typeof body.linearAutoTransitionStateName === "string"
          ? body.linearAutoTransitionStateName.trim()
          : undefined,
      linearArchiveTransition:
        typeof body.linearArchiveTransition === "boolean"
          ? body.linearArchiveTransition
          : undefined,
      linearArchiveTransitionStateId:
        typeof body.linearArchiveTransitionStateId === "string"
          ? body.linearArchiveTransitionStateId.trim()
          : undefined,
      linearArchiveTransitionStateName:
        typeof body.linearArchiveTransitionStateName === "string"
          ? body.linearArchiveTransitionStateName.trim()
          : undefined,
      linearOAuthClientId:
        typeof body.linearOAuthClientId === "string"
          ? body.linearOAuthClientId.trim()
          : undefined,
      linearOAuthClientSecret:
        typeof body.linearOAuthClientSecret === "string"
          ? body.linearOAuthClientSecret.trim()
          : undefined,
      linearOAuthWebhookSecret:
        typeof body.linearOAuthWebhookSecret === "string"
          ? body.linearOAuthWebhookSecret.trim()
          : undefined,
      aiValidationEnabled:
        typeof body.aiValidationEnabled === "boolean"
          ? body.aiValidationEnabled
          : undefined,
      aiValidationAutoApprove:
        typeof body.aiValidationAutoApprove === "boolean"
          ? body.aiValidationAutoApprove
          : undefined,
      aiValidationAutoDeny:
        typeof body.aiValidationAutoDeny === "boolean"
          ? body.aiValidationAutoDeny
          : undefined,
      publicUrl:
        typeof body.publicUrl === "string"
          ? body.publicUrl.trim().replace(/\/+$/, "")
          : undefined,
      updateChannel:
        body.updateChannel === "stable" || body.updateChannel === "prerelease"
          ? (body.updateChannel as UpdateChannel)
          : undefined,
      cliBridgeMode: isCliBridgeMode(body.cliBridgeMode) ? body.cliBridgeMode : undefined,
      telegramBotToken:
        typeof body.telegramBotToken === "string"
          ? body.telegramBotToken.trim()
          : undefined,
      telegramSttUrl: typeof body.telegramSttUrl === "string" ? body.telegramSttUrl.trim().replace(/\/+$/, "") : undefined,
      telegramSttApiKey: typeof body.telegramSttApiKey === "string" ? body.telegramSttApiKey.trim() : undefined,
      telegramSttModel: typeof body.telegramSttModel === "string" ? body.telegramSttModel.trim() : undefined,
      timeZone:
        typeof body.timeZone === "string"
          ? body.timeZone.trim()
          : undefined,
      companionMcpEnabled:
        typeof body.companionMcpEnabled === "boolean"
          ? body.companionMcpEnabled
          : undefined,
      promptSuggestionsEnabled: typeof body.promptSuggestionsEnabled === "boolean" ? body.promptSuggestionsEnabled : undefined,
      localLlmEnabled: typeof body.localLlmEnabled === "boolean" ? body.localLlmEnabled : undefined,
    });
    // Turned on: check the providers now rather than at the next 30 s tick.
    if (body.localLlmEnabled === true) void localProviderHealth.checkAll();

    // Token added/changed/cleared → spawn or stop the bridge child accordingly.
    if (body.telegramBotToken !== undefined) telegramBridgeManager.sync();
    // Agent schedules are armed in the configured zone: re-arm them.
    if ((settings.timeZone ?? "") !== previousTimeZone) hooks.onTimeZoneChanged?.();

    return c.json(settingsView(settings, listConnections()));
  });

  api.post("/settings/anthropic/verify", async (c) => {
    const body = await c.req.json().catch(() => ({} as { apiKey?: string }));
    const apiKey = typeof body.apiKey === "string" ? body.apiKey.trim() : "";
    if (!apiKey) {
      return c.json({ valid: false, error: "API key is required" }, 400);
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10_000);

    try {
      const res = await fetch("https://api.anthropic.com/v1/models", {
        headers: {
          "x-api-key": apiKey,
          "anthropic-version": "2023-06-01",
        },
        signal: controller.signal,
      });

      if (res.ok) {
        return c.json({ valid: true });
      }
      return c.json({ valid: false, error: `API returned ${res.status}` });
    } catch (err) {
      const isAbort = err instanceof Error && err.name === "AbortError";
      return c.json({ valid: false, error: isAbort ? "Request timed out" : "Request failed" });
    } finally {
      clearTimeout(timer);
    }
  });
}
