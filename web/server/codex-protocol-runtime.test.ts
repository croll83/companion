import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

/**
 * The protocol of the INSTALLED Codex CLI (codex-protocol-runtime.ts): read
 * from its schema once per version and cached, fed to the known-method check
 * (so a CLI update does not turn new notifications into drift banners), and
 * compared with the committed list to show what Companion does not use yet.
 * The CLI is replaced by a fake generator writing schema bundles.
 */

const h = vi.hoisted(() => ({ home: `/tmp/codex-protocol-runtime-test-${process.pid}-${Date.now()}` }));
vi.mock("./paths.js", () => ({
  get COMPANION_HOME() {
    return h.home;
  },
}));

import { codexProtocolNews, loadCodexProtocol, methodsFromBundles, methodsOf, resetCodexProtocol, runtimeCodexMethods } from "./codex-protocol-runtime.js";
import { isKnownServerNotification, isKnownServerRequest } from "./codex-protocol-known.js";
import { CODEX_KNOWN_VERSION } from "./protocol/codex-known-methods.generated.js";

const variant = (method: string) => ({ properties: { method: { enum: [method] } } });
const bundle = (defs: Record<string, string[]>) => ({ definitions: Object.fromEntries(Object.entries(defs).map(([k, ms]) => [k, { oneOf: ms.map(variant) }])) });

/** A fake `codex app-server generate-json-schema`: the v1 and v2 bundles. */
function generator(v1: Record<string, string[]>, v2: Record<string, string[]>) {
  return vi.fn(async (_bin: string, out: string) => {
    writeFileSync(join(out, "codex_app_server_protocol.schemas.json"), JSON.stringify(bundle(v1)));
    writeFileSync(join(out, "codex_app_server_protocol.v2.schemas.json"), JSON.stringify(bundle(v2)));
  });
}

beforeEach(() => {
  rmSync(h.home, { recursive: true, force: true });
  mkdirSync(h.home, { recursive: true });
  resetCodexProtocol();
});
afterAll(() => rmSync(h.home, { recursive: true, force: true }));

describe("codex protocol of the installed CLI", () => {
  it("extracts method names from a schema union, sorted and unique", () => {
    expect(methodsOf(bundle({ ServerNotification: ["b", "a", "a"] }), "ServerNotification")).toEqual(["a", "b"]);
    expect(methodsOf({ definitions: { X: { anyOf: [variant("z")] } } }, "X")).toEqual(["z"]);
    expect(methodsOf(null, "ServerNotification")).toEqual([]);
    expect(methodsFromBundles("1.0.0", [bundle({ ServerNotification: ["n1"] }), bundle({ ServerNotification: ["n2"], ClientRequest: ["c1"] })]))
      .toEqual({ version: "1.0.0", notifications: ["n1", "n2"], requests: [], clientRequests: ["c1"] });
  });

  // A notification of a newer CLI is "known, not handled" (quiet), not drift.
  it("makes the installed CLI's methods known, caches them per version and leaves no scratch files", async () => {
    expect(isKnownServerNotification("thread/teleport/engaged")).toBe(false);
    const gen = generator({ ServerNotification: ["turn/completed"], ServerRequest: ["future/request"] }, { ServerNotification: ["thread/teleport/engaged"], ClientRequest: ["thread/teleport"] });
    const m = await loadCodexProtocol("9.9.9", { bin: "/fake/codex", generate: gen });
    expect(m?.notifications).toEqual(["thread/teleport/engaged", "turn/completed"]);
    expect(isKnownServerNotification("thread/teleport/engaged")).toBe(true);
    expect(isKnownServerRequest("future/request")).toBe(true);
    expect(readdirSync(join(h.home, "codex-protocol"))).toEqual(["9.9.9.json"]);
    // Same version again: from memory, the CLI is not asked twice.
    await loadCodexProtocol("9.9.9", { bin: "/fake/codex", generate: gen });
    expect(gen).toHaveBeenCalledTimes(1);
    // After a restart: from the cache file.
    resetCodexProtocol();
    await loadCodexProtocol("9.9.9", { bin: "/fake/codex", generate: gen });
    expect(gen).toHaveBeenCalledTimes(1);
    expect(runtimeCodexMethods()?.version).toBe("9.9.9");
  });

  it("lists what the installed CLI offers beyond the committed list", async () => {
    await loadCodexProtocol("9.9.9", { bin: "/x", generate: generator({ ServerNotification: ["turn/completed", "brand/new"], ClientRequest: ["thread/start", "thread/teleport"] }, {}) });
    expect(codexProtocolNews()).toEqual({ version: "9.9.9", since: CODEX_KNOWN_VERSION, notifications: ["brand/new"], requests: [], clientRequests: ["thread/teleport"] });
    expect(codexProtocolNews(null)).toBeNull();
  });

  it("returns null without a version, without a codex binary, or when the schema cannot be read", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(await loadCodexProtocol(null)).toBeNull();
    expect(await loadCodexProtocol("1.0.0", { bin: null })).toBeNull();
    expect(await loadCodexProtocol("1.0.0", { bin: "/x", generate: async () => { throw new Error("no schema"); } })).toBeNull();
    expect(await loadCodexProtocol("1.0.1", { bin: "/x", generate: async () => {} })).toBeNull();
    expect(warn).toHaveBeenCalled();
    expect(existsSync(join(h.home, "codex-protocol", "1.0.0.json"))).toBe(false);
    warn.mockRestore();
  });
});
