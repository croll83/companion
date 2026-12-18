import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync, chmodSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import {
  ROUTER_MODES,
  _resetRouterConfigForTest,
  getRouterConfig,
  regenerateRouterToken,
  updateRouterConfig,
  verifyRouterToken,
} from "./router-config.js";

/**
 * The router MCP settings file (router-mcp.json). Every test points the
 * module at a fresh temp file with _resetRouterConfigForTest, so nothing
 * ever touches the real COMPANION_HOME, and the in-memory cache is dropped
 * between tests.
 */

let dir: string;
let file: string;

const readFile = () => JSON.parse(readFileSync(file, "utf-8"));
const fileMode = () => statSync(file).mode & 0o777;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "router-config-test-"));
  // Nested so we also check that save() creates the missing parent folder.
  file = join(dir, "nested", "router-mcp.json");
  _resetRouterConfigForTest(file);
});

afterEach(() => {
  vi.useRealTimers();
  // Leave the module pointed at a temp path, never at the real home.
  _resetRouterConfigForTest(join(dir, "unused.json"));
  rmSync(dir, { recursive: true, force: true });
});

describe("getRouterConfig", () => {
  it("creates the file on first read: off, crt_ token, default caller, mode 0600", () => {
    // Secure default: a fresh install must not expose the endpoint, and the
    // token file must be readable by the owner only.
    vi.useFakeTimers({ now: new Date("2026-12-18T10:00:00Z") });
    const config = getRouterConfig();
    expect(config.mode).toBe("off");
    expect(config.token).toMatch(/^crt_[A-Za-z0-9_-]{43}$/);
    expect(config.caller).toBe("Assistant");
    expect(config.createdAt).toBe(Date.parse("2026-12-18T10:00:00Z"));
    expect(existsSync(file)).toBe(true);
    expect(readFile()).toEqual(config);
    expect(fileMode()).toBe(0o600);
  });

  it("returns the cached object without re-reading the file", () => {
    // Callers verify the token on every request; the cache avoids disk IO,
    // so an external edit is not seen until the cache is reset.
    const first = getRouterConfig();
    writeFileSync(file, JSON.stringify({ ...first, mode: "full" }));
    expect(getRouterConfig()).toBe(first);
    expect(getRouterConfig().mode).toBe("off");
  });

  it("loads a valid file as is and does not rewrite it", () => {
    // A valid file must survive restarts unchanged (same token, so the
    // caller keeps working) and is not rewritten (mtime/permissions kept).
    const saved = { mode: "read", token: "crt_" + "a".repeat(43), caller: "Jarvis", createdAt: 123 };
    getRouterConfig(); // creates the folder
    writeFileSync(file, JSON.stringify(saved));
    chmodSync(file, 0o644);
    _resetRouterConfigForTest(file);
    expect(getRouterConfig()).toEqual(saved);
    // Untouched: still the content and mode we wrote.
    expect(readFileSync(file, "utf-8")).toBe(JSON.stringify(saved));
    expect(fileMode()).toBe(0o644);
  });

  it("repairs a file that is not JSON", () => {
    // A corrupted file must not crash the server: it is replaced by defaults.
    getRouterConfig();
    writeFileSync(file, "{not json");
    _resetRouterConfigForTest(file);
    const config = getRouterConfig();
    expect(config.mode).toBe("off");
    expect(config.token.startsWith("crt_")).toBe(true);
    expect(readFile()).toEqual(config);
    expect(fileMode()).toBe(0o600);
  });

  it.each([["null"], ["[]"], ['["full"]'], ["42"], ['"crt_token"'], ["true"]])(
    "repairs a file that is valid JSON but not an object (%s)",
    (content) => {
      // Since 8601cdb: these parse fine, so the catch above does not see
      // them; `null` used to throw a TypeError on `raw.mode` and break every
      // router request. Anything that is not a plain object counts as empty
      // settings and is rewritten with secure defaults (off, new token, 0600).
      getRouterConfig();
      writeFileSync(file, content);
      chmodSync(file, 0o644);
      _resetRouterConfigForTest(file);
      const config = getRouterConfig();
      expect(config.mode).toBe("off");
      expect(config.token).toMatch(/^crt_[A-Za-z0-9_-]{43}$/);
      expect(config.caller).toBe("Assistant");
      expect(typeof config.createdAt).toBe("number");
      expect(readFile()).toEqual(config);
      expect(fileMode()).toBe(0o600);
    },
  );

  it("repairs invalid fields one by one and keeps the valid ones", () => {
    // Unknown mode -> off, a token without prefix or too short -> new token,
    // non-number createdAt -> now; a valid caller is kept (trimmed).
    vi.useFakeTimers({ now: 5000 });
    getRouterConfig();
    writeFileSync(file, JSON.stringify({ mode: "admin", token: "abc", caller: "  Jarvis  ", createdAt: "yesterday" }));
    _resetRouterConfigForTest(file);
    const config = getRouterConfig();
    expect(config.mode).toBe("off");
    expect(config.token).toMatch(/^crt_/);
    expect(config.token).not.toBe("abc");
    expect(config.caller).toBe("Jarvis");
    expect(config.createdAt).toBe(5000);
    expect(readFile()).toEqual(config);
  });

  it("replaces a crt_ token shorter than 40 characters", () => {
    // The length floor rejects hand-written weak tokens even with the prefix.
    getRouterConfig();
    const weak = "crt_" + "x".repeat(35); // 39 chars
    writeFileSync(file, JSON.stringify({ mode: "full", token: weak, caller: "A", createdAt: 1 }));
    _resetRouterConfigForTest(file);
    const config = getRouterConfig();
    expect(config.token).not.toBe(weak);
    expect(config.mode).toBe("full");
    // Exactly 40 is accepted.
    const ok = "crt_" + "x".repeat(36);
    writeFileSync(file, JSON.stringify({ mode: "full", token: ok, caller: "A", createdAt: 1 }));
    _resetRouterConfigForTest(file);
    expect(getRouterConfig().token).toBe(ok);
  });

  it("trims the caller from the file to 40 characters and falls back on blank or non-string", () => {
    // The caller name is put in front of every forwarded message, so it is
    // bounded; an empty or wrong-type value falls back to the default.
    getRouterConfig();
    writeFileSync(file, JSON.stringify({ mode: "off", token: "crt_" + "a".repeat(43), caller: "  " + "N".repeat(60), createdAt: 1 }));
    _resetRouterConfigForTest(file);
    expect(getRouterConfig().caller).toBe("N".repeat(40));

    writeFileSync(file, JSON.stringify({ mode: "off", token: "crt_" + "a".repeat(43), caller: "   ", createdAt: 1 }));
    _resetRouterConfigForTest(file);
    expect(getRouterConfig().caller).toBe("Assistant");

    writeFileSync(file, JSON.stringify({ mode: "off", token: "crt_" + "a".repeat(43), caller: 42, createdAt: 1 }));
    _resetRouterConfigForTest(file);
    expect(getRouterConfig().caller).toBe("Assistant");
  });

  it("re-applies 0600 when it rewrites an existing world-readable file", () => {
    // writeFileSync's mode only applies at creation: the explicit chmod in
    // save() is what tightens an existing file that needs repairing.
    getRouterConfig();
    writeFileSync(file, "garbage");
    chmodSync(file, 0o644);
    _resetRouterConfigForTest(file);
    getRouterConfig();
    expect(fileMode()).toBe(0o600);
  });
});

describe("updateRouterConfig", () => {
  it("changes the mode and persists it", () => {
    for (const mode of ROUTER_MODES) {
      expect(updateRouterConfig({ mode }).mode).toBe(mode);
      expect(readFile().mode).toBe(mode);
      expect(getRouterConfig().mode).toBe(mode);
    }
    expect(fileMode()).toBe(0o600);
  });

  it("trims the caller and limits it to 40 characters", () => {
    expect(updateRouterConfig({ caller: "  Jarvis  " }).caller).toBe("Jarvis");
    expect(updateRouterConfig({ caller: "x".repeat(100) }).caller).toBe("x".repeat(40));
    expect(readFile().caller).toBe("x".repeat(40));
  });

  it("ignores a blank caller and keeps the previous one", () => {
    // A blank name would leave forwarded messages unattributed.
    updateRouterConfig({ caller: "Jarvis" });
    expect(updateRouterConfig({ caller: "   " }).caller).toBe("Jarvis");
  });

  it("leaves token and createdAt untouched and does not mutate the previous object", () => {
    // Changing the mode must not log the caller out.
    const before = getRouterConfig();
    const after = updateRouterConfig({ mode: "full", caller: "Bob" });
    expect(after.token).toBe(before.token);
    expect(after.createdAt).toBe(before.createdAt);
    expect(before.mode).toBe("off");
    expect(before.caller).toBe("Assistant");
  });

  it("with an empty patch only rewrites the same values", () => {
    const before = getRouterConfig();
    expect(updateRouterConfig({})).toEqual(before);
  });
});

describe("regenerateRouterToken", () => {
  it("issues a new token, persists it and invalidates the old one at once", () => {
    // Regeneration is how a leaked token is revoked: the old one must fail
    // on the very next check, without a restart.
    vi.useFakeTimers({ now: 1000 });
    const old = getRouterConfig();
    updateRouterConfig({ mode: "full", caller: "Jarvis" });
    vi.setSystemTime(9000);
    const next = regenerateRouterToken();
    expect(next.token).toMatch(/^crt_/);
    expect(next.token).not.toBe(old.token);
    expect(next.createdAt).toBe(9000);
    // Mode and caller survive.
    expect(next.mode).toBe("full");
    expect(next.caller).toBe("Jarvis");
    expect(readFile().token).toBe(next.token);
    expect(verifyRouterToken(old.token)).toBe(false);
    expect(verifyRouterToken(next.token)).toBe(true);
    // Also after a reload from disk (restart).
    _resetRouterConfigForTest(file);
    expect(verifyRouterToken(next.token)).toBe(true);
    expect(verifyRouterToken(old.token)).toBe(false);
  });
});

describe("verifyRouterToken", () => {
  it("accepts the exact token", () => {
    expect(verifyRouterToken(getRouterConfig().token)).toBe(true);
  });

  it("rejects empty, null and undefined without throwing", () => {
    getRouterConfig();
    expect(verifyRouterToken("")).toBe(false);
    expect(verifyRouterToken(null)).toBe(false);
    expect(verifyRouterToken(undefined)).toBe(false);
  });

  it("rejects a different length without throwing", () => {
    // timingSafeEqual throws on buffers of different length; the length
    // check must come first so a short/long guess is a plain false.
    const { token } = getRouterConfig();
    expect(verifyRouterToken(token.slice(0, -1))).toBe(false);
    expect(verifyRouterToken(token + "x")).toBe(false);
    expect(verifyRouterToken("crt_")).toBe(false);
  });

  it("rejects a same-length token that differs in one character", () => {
    const { token } = getRouterConfig();
    const last = token.at(-1) === "A" ? "B" : "A";
    expect(verifyRouterToken(token.slice(0, -1) + last)).toBe(false);
  });

  it("compares bytes, so multi-byte input of equal char length is a plain false", () => {
    // Buffer.from(utf-8) length differs from string length for non-ASCII:
    // this must not reach timingSafeEqual with mismatched buffers.
    const { token } = getRouterConfig();
    expect(verifyRouterToken("é".repeat(token.length))).toBe(false);
  });

  it("creates the config on first use if nothing read it before", () => {
    // verify may be the first call after startup: it must not fail on a
    // missing file, and the freshly generated token is then the valid one.
    expect(verifyRouterToken("crt_whatever")).toBe(false);
    expect(existsSync(file)).toBe(true);
    expect(verifyRouterToken(readFile().token)).toBe(true);
  });
});

describe("_resetRouterConfigForTest", () => {
  it("without a path points back at COMPANION_HOME (no IO until the next read)", () => {
    // Only exercises the default branch; we immediately re-point at the temp
    // file so nothing reads or writes the real home.
    _resetRouterConfigForTest();
    _resetRouterConfigForTest(file);
    expect(getRouterConfig().mode).toBe("off");
    expect(existsSync(file)).toBe(true);
  });
});
