import { chmodSync, mkdtempSync, rmSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import {
  getSettings,
  updateSettings,
  _resetForTest,
  DEFAULT_ANTHROPIC_MODEL,
} from "./settings-manager.js";

let tempDir: string;
let settingsPath: string;

beforeEach(() => {
  tempDir = mkdtempSync(join(tmpdir(), "settings-manager-test-"));
  settingsPath = join(tempDir, "settings.json");
  _resetForTest(settingsPath);
});

afterEach(() => {
  rmSync(tempDir, { recursive: true, force: true });
  _resetForTest();
});

describe("settings-manager", () => {
  // Review finding: settings.json holds claudeCodeOAuthToken/openaiApiKey but
  // was written with the default umask. It is 0600 now, also when an older
  // version had left it readable.
  it("writes the settings file owner-only", () => {
    writeFileSync(settingsPath, "{}");
    chmodSync(settingsPath, 0o644);
    _resetForTest(settingsPath);
    updateSettings({ openaiApiKey: "sk-secret" });
    expect(statSync(settingsPath).mode & 0o777).toBe(0o600);
  });

  it("returns defaults when file is missing", () => {
    expect(getSettings()).toEqual({
      anthropicApiKey: "",
      anthropicModel: DEFAULT_ANTHROPIC_MODEL,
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
      claudeCodeOAuthToken: "",
      openaiApiKey: "",
      onboardingCompleted: false,
      aiValidationEnabled: false,
      aiValidationAutoApprove: true,
      aiValidationAutoDeny: false,
      publicUrl: "",
      updateChannel: "stable",
      telegramBotToken: "",
      telegramSttUrl: "",
      telegramSttApiKey: "",
      telegramSttModel: "",
      cliBridgeMode: "loopback",
      timeZone: "",
      companionMcpEnabled: true,
      promptSuggestionsEnabled: true,
      localLlmEnabled: false,
      updatedAt: 0,
    });
  });

  it("updates and persists settings", () => {
    const updated = updateSettings({ anthropicApiKey: "sk-ant-key" });
    expect(updated.anthropicApiKey).toBe("sk-ant-key");
    expect(updated.anthropicModel).toBe(DEFAULT_ANTHROPIC_MODEL);
    expect(updated.linearApiKey).toBe("");
    expect(updated.updatedAt).toBeGreaterThan(0);

    const saved = JSON.parse(readFileSync(settingsPath, "utf-8"));
    expect(saved.anthropicApiKey).toBe("sk-ant-key");
    expect(saved.anthropicModel).toBe(DEFAULT_ANTHROPIC_MODEL);
    expect(saved.linearApiKey).toBe("");
  });

  it("loads existing settings from disk", () => {
    writeFileSync(
      settingsPath,
      JSON.stringify({
        anthropicApiKey: "existing",
        anthropicModel: "claude-haiku-3",
        linearApiKey: "lin_api_abc",
        updatedAt: 123,
      }),
      "utf-8",
    );

    _resetForTest(settingsPath);

    expect(getSettings()).toEqual({
      anthropicApiKey: "existing",
      anthropicModel: "claude-haiku-3",
      linearApiKey: "lin_api_abc",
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
      claudeCodeOAuthToken: "",
      openaiApiKey: "",
      onboardingCompleted: false,
      aiValidationEnabled: false,
      aiValidationAutoApprove: true,
      aiValidationAutoDeny: false,
      publicUrl: "",
      updateChannel: "stable",
      telegramBotToken: "",
      telegramSttUrl: "",
      telegramSttApiKey: "",
      telegramSttModel: "",
      cliBridgeMode: "loopback",
      timeZone: "",
      companionMcpEnabled: true,
      promptSuggestionsEnabled: true,
      localLlmEnabled: false,
      updatedAt: 123,
    });
  });

  it("falls back to defaults for invalid JSON", () => {
    writeFileSync(settingsPath, "not-json", "utf-8");
    _resetForTest(settingsPath);

    expect(getSettings().anthropicModel).toBe(DEFAULT_ANTHROPIC_MODEL);
  });

  // Migration: existing users with the old dot-form model ID should be auto-corrected
  it("migrates persisted claude-sonnet-4.6 (dot) to claude-sonnet-4-6 (hyphen)", () => {
    writeFileSync(
      settingsPath,
      JSON.stringify({
        anthropicApiKey: "sk-ant-existing",
        anthropicModel: "claude-sonnet-4.6",
      }),
      "utf-8",
    );
    _resetForTest(settingsPath);

    const settings = getSettings();
    expect(settings.anthropicModel).toBe(DEFAULT_ANTHROPIC_MODEL);
    expect(settings.anthropicApiKey).toBe("sk-ant-existing");
  });

  it("updates only model while preserving existing key", () => {
    updateSettings({ anthropicApiKey: "sk-ant-key" });
    const updated = updateSettings({ anthropicModel: "claude-haiku-3" });

    expect(updated.anthropicApiKey).toBe("sk-ant-key");
    expect(updated.anthropicModel).toBe("claude-haiku-3");
    expect(updated.linearApiKey).toBe("");
  });

  it("uses default model when empty model is provided", () => {
    const updated = updateSettings({ anthropicModel: "" });
    expect(updated.anthropicModel).toBe(DEFAULT_ANTHROPIC_MODEL);
  });

  it("normalizes malformed file shape to defaults", () => {
    writeFileSync(
      settingsPath,
      JSON.stringify({
        anthropicApiKey: 123,
        anthropicModel: null,
        linearApiKey: 123,
        updatedAt: "x",
      }),
      "utf-8",
    );
    _resetForTest(settingsPath);

    expect(getSettings()).toEqual({
      anthropicApiKey: "",
      anthropicModel: DEFAULT_ANTHROPIC_MODEL,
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
      claudeCodeOAuthToken: "",
      openaiApiKey: "",
      onboardingCompleted: false,
      aiValidationEnabled: false,
      aiValidationAutoApprove: true,
      aiValidationAutoDeny: false,
      publicUrl: "",
      updateChannel: "stable",
      telegramBotToken: "",
      telegramSttUrl: "",
      telegramSttApiKey: "",
      telegramSttModel: "",
      cliBridgeMode: "loopback",
      timeZone: "",
      companionMcpEnabled: true,
      promptSuggestionsEnabled: true,
      localLlmEnabled: false,
      updatedAt: 0,
    });
  });

  it("updates linear key without touching anthropic settings", () => {
    updateSettings({ anthropicApiKey: "sk-ant-key", anthropicModel: "claude-sonnet-4-6" });
    const updated = updateSettings({ linearApiKey: "lin_api_123" });

    expect(updated.anthropicApiKey).toBe("sk-ant-key");
    expect(updated.anthropicModel).toBe("claude-sonnet-4-6");
    expect(updated.linearApiKey).toBe("lin_api_123");
  });

  it("ignores undefined patch values and preserves existing keys", () => {
    updateSettings({ anthropicApiKey: "sk-ant-key", linearApiKey: "lin_api_123" });
    const updated = updateSettings({
      anthropicApiKey: undefined,
      anthropicModel: "claude-haiku-3",
      linearApiKey: undefined,
    });

    expect(updated.anthropicApiKey).toBe("sk-ant-key");
    expect(updated.anthropicModel).toBe("claude-haiku-3");
    expect(updated.linearApiKey).toBe("lin_api_123");
  });

  it("updates updateChannel to prerelease", () => {
    const updated = updateSettings({ updateChannel: "prerelease" });
    expect(updated.updateChannel).toBe("prerelease");
  });

  it("defaults updateChannel to stable for invalid values", () => {
    writeFileSync(
      settingsPath,
      JSON.stringify({ updateChannel: "invalid" }),
      "utf-8",
    );
    _resetForTest(settingsPath);
    expect(getSettings().updateChannel).toBe("stable");
  });

  it("preserves updateChannel when updating other settings", () => {
    updateSettings({ updateChannel: "prerelease" });
    const updated = updateSettings({ anthropicModel: "claude-haiku-3" });
    expect(updated.updateChannel).toBe("prerelease");
  });

  // ─── publicUrl tests ────────────────────────────────────────────────────────

  // Default settings include publicUrl as empty string
  it("default settings include publicUrl as empty string", () => {
    expect(getSettings().publicUrl).toBe("");
  });

  // updateSettings saves publicUrl when a valid URL is provided
  it("saves publicUrl via updateSettings", () => {
    const updated = updateSettings({ publicUrl: "https://example.com" });
    expect(updated.publicUrl).toBe("https://example.com");

    const saved = JSON.parse(readFileSync(settingsPath, "utf-8"));
    expect(saved.publicUrl).toBe("https://example.com");
  });

  // updateSettings strips trailing slashes from publicUrl
  it("strips trailing slashes from publicUrl", () => {
    const updated = updateSettings({ publicUrl: "https://example.com///" });
    expect(updated.publicUrl).toBe("https://example.com");
  });

  // Missing publicUrl in raw JSON on disk normalizes to empty string
  it("normalizes missing publicUrl in raw JSON to empty string", () => {
    writeFileSync(
      settingsPath,
      JSON.stringify({
        anthropicApiKey: "key",
        anthropicModel: "claude-sonnet-4-6",
      }),
      "utf-8",
    );
    _resetForTest(settingsPath);

    expect(getSettings().publicUrl).toBe("");
  });

  // Updating other settings preserves an existing publicUrl value
  it("preserves publicUrl when updating other settings", () => {
    updateSettings({ publicUrl: "https://example.com" });
    const updated = updateSettings({ anthropicModel: "claude-haiku-3" });
    expect(updated.publicUrl).toBe("https://example.com");
  });

  // ─── cliBridgeMode tests ───────────────────────────────────────────────────

  // The default value remains "loopback" so existing installs are unaffected
  // by the new "tlsLoopback" option.
  it("default cliBridgeMode is loopback", () => {
    expect(getSettings().cliBridgeMode).toBe("loopback");
  });

  // tlsLoopback is the new opt-in value introduced for Claude Code v2.1.142.
  // updateSettings must accept and persist it round-trip.
  it("accepts and persists cliBridgeMode=tlsLoopback", () => {
    const updated = updateSettings({ cliBridgeMode: "tlsLoopback" });
    expect(updated.cliBridgeMode).toBe("tlsLoopback");

    const saved = JSON.parse(readFileSync(settingsPath, "utf-8"));
    expect(saved.cliBridgeMode).toBe("tlsLoopback");
  });

  // Reading back an existing tlsLoopback selection from disk must not fall
  // back to the default — this protects users who upgrade after toggling
  // the new mode.
  it("loads tlsLoopback from existing settings file", () => {
    writeFileSync(
      settingsPath,
      JSON.stringify({ cliBridgeMode: "tlsLoopback" }),
      "utf-8",
    );
    _resetForTest(settingsPath);
    expect(getSettings().cliBridgeMode).toBe("tlsLoopback");
  });

  // Unknown / malformed values normalize back to the safe default so we
  // never spawn the CLI with an undefined bridge mode.
  it("normalizes unknown cliBridgeMode to loopback", () => {
    writeFileSync(
      settingsPath,
      JSON.stringify({ cliBridgeMode: "wormhole" }),
      "utf-8",
    );
    _resetForTest(settingsPath);
    expect(getSettings().cliBridgeMode).toBe("loopback");
  });

  // "stdio" (the recommended mode) must persist and reload like the other
  // modes — normalization uses the shared CLI_BRIDGE_MODES list.
  it("persists stdio and reloads it from disk", () => {
    expect(updateSettings({ cliBridgeMode: "stdio" }).cliBridgeMode).toBe("stdio");
    _resetForTest(settingsPath);
    expect(getSettings().cliBridgeMode).toBe("stdio");
  });

  // ── timeZone (chat message times / day separators) ───────────────────────

  // Default is "" = Automatic: each viewing device renders in its own zone.
  it("defaults timeZone to empty (Automatic)", () => {
    expect(getSettings().timeZone).toBe("");
  });

  // A chosen zone is saved, persisted to disk and survives a reload.
  it("saves and persists a valid timeZone", () => {
    const updated = updateSettings({ timeZone: "Europe/Rome" });
    expect(updated.timeZone).toBe("Europe/Rome");
    expect(JSON.parse(readFileSync(settingsPath, "utf-8")).timeZone).toBe("Europe/Rome");

    _resetForTest(settingsPath);
    expect(getSettings().timeZone).toBe("Europe/Rome");
  });

  // Updating another field must not reset the zone, and "" switches back to Automatic.
  it("keeps timeZone across unrelated updates and can clear it", () => {
    updateSettings({ timeZone: "Asia/Tokyo" });
    expect(updateSettings({ publicUrl: "https://x.example" }).timeZone).toBe("Asia/Tokyo");
    expect(updateSettings({ timeZone: "" }).timeZone).toBe("");
  });

  // A hand-edited / corrupt settings file with an unknown zone (or a non-string)
  // falls back to Automatic instead of shipping a zone browsers would throw on.
  it("normalizes an invalid timeZone on disk to Automatic", () => {
    writeFileSync(settingsPath, JSON.stringify({ timeZone: "Mars/Olympus_Mons" }), "utf-8");
    _resetForTest(settingsPath);
    expect(getSettings().timeZone).toBe("");

    writeFileSync(settingsPath, JSON.stringify({ timeZone: 42 }), "utf-8");
    _resetForTest(settingsPath);
    expect(getSettings().timeZone).toBe("");
  });

  // ── localLlmEnabled ("Enable local LLM") ─────────────────────────────────
  // Off for everyone until turned on; only a real boolean true turns it on.
  it("keeps local LLM off by default and persists the switch", () => {
    expect(getSettings().localLlmEnabled).toBe(false);
    expect(updateSettings({ localLlmEnabled: true }).localLlmEnabled).toBe(true);
    expect(updateSettings({ publicUrl: "https://x.example" }).localLlmEnabled).toBe(true);
    _resetForTest(settingsPath);
    expect(getSettings().localLlmEnabled).toBe(true);
    writeFileSync(settingsPath, JSON.stringify({ localLlmEnabled: "yes" }), "utf-8");
    _resetForTest(settingsPath);
    expect(getSettings().localLlmEnabled).toBe(false);
  });

  // Prompt suggestions: on by default (also for files written before the
  // option existed); only a real boolean turns them off.
  it("defaults prompt suggestions to on and persists turning them off", () => {
    expect(getSettings().promptSuggestionsEnabled).toBe(true);
    expect(updateSettings({ promptSuggestionsEnabled: false }).promptSuggestionsEnabled).toBe(false);
    _resetForTest(settingsPath);
    expect(getSettings().promptSuggestionsEnabled).toBe(false);
    writeFileSync(settingsPath, JSON.stringify({ promptSuggestionsEnabled: "no" }), "utf-8");
    _resetForTest(settingsPath);
    expect(getSettings().promptSuggestionsEnabled).toBe(true);
  });

  // ── companionMcpEnabled ("Companion MCP tools for sessions") ─────────────

  // On by default — also for settings files written before the option
  // existed — and only a real boolean on disk can turn it off.
  it("defaults the Companion MCP tools to on and persists turning them off", () => {
    expect(getSettings().companionMcpEnabled).toBe(true);
    expect(updateSettings({ companionMcpEnabled: false }).companionMcpEnabled).toBe(false);
    expect(updateSettings({ publicUrl: "https://x.example" }).companionMcpEnabled).toBe(false);
    _resetForTest(settingsPath);
    expect(getSettings().companionMcpEnabled).toBe(false);

    writeFileSync(settingsPath, JSON.stringify({ companionMcpEnabled: "no" }), "utf-8");
    _resetForTest(settingsPath);
    expect(getSettings().companionMcpEnabled).toBe(true);
  });

  // The transcription URL is stored without trailing slashes (the bridge appends the path).
  it("reads the voice-note transcription settings, trimming the URL", () => {
    writeFileSync(settingsPath, JSON.stringify({ telegramSttUrl: " http://stt.example/v1/ ", telegramSttApiKey: "k", telegramSttModel: " m " }));
    _resetForTest(settingsPath);
    expect(getSettings()).toMatchObject({ telegramSttUrl: "http://stt.example/v1", telegramSttApiKey: "k", telegramSttModel: "m" });
  });
});
