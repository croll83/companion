import { describe, expect, it, vi } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { displayLauncher, pairDisplay, forgetDisplay } from "./display-launcher.js";

describe("Standalone Display launcher", () => {
  // A paired browser can only ask to open the list. Never proxy chat or server configuration.
  it("serves the icon and restricts wake requests to one paired device", async () => {
    const home = mkdtempSync(join(tmpdir(), "display-"));
    const wake = vi.fn(async () => {});
    const origin = "https://example.org";
    const app = displayLauncher(origin, home, wake);
    const post = (path: string, body = "", authorization = "") =>
      app.request(path, { method: "POST", body, headers: { origin, authorization } });
    try {
      for (const path of ["/", "/app.js", "/icon.svg", "/.well-known/meta-wearables-manifest.json"])
        expect((await app.request(path)).status).toBe(200);
      expect((await app.request("/api/sessions")).status).toBe(404);
      expect((await app.request("/open", { method: "POST" })).status).toBe(403);
      expect((await post("/open")).status).toBe(401);
      const pin = pairDisplay(home);
      expect((await post("/pair", "invalid")).status).toBe(401);
      const key = "Bearer " + await (await post("/pair", pin)).text();
      expect((await post("/pair", pin)).status).toBe(401);
      expect((await post("/open", "", key)).status).toBe(202);
      expect((await post("/open", "", key)).status).toBe(429);
      forgetDisplay(home);
      expect((await post("/open", "", key)).status).toBe(401);
      expect(wake).toHaveBeenCalledOnce();
    } finally { rmSync(home, { recursive: true, force: true }); }
  });

  // Online guesses and stale pairing codes must not become permanent credentials.
  it("closes pairing after five guesses or five minutes", async () => {
    const home = mkdtempSync(join(tmpdir(), "display-"));
    const origin = "https://example.org";
    const app = displayLauncher(origin, home, async () => {});
    const pair = (body: string) => app.request("/pair", { method: "POST", headers: { origin }, body });
    vi.useFakeTimers();
    try {
      const pin = pairDisplay(home);
      for (let n = 0; n < 5; n++) await pair("wrong");
      expect((await pair(pin)).status).toBe(401);
      const second = pairDisplay(home);
      vi.advanceTimersByTime(301000);
      expect((await pair(second)).status).toBe(401);
    } finally { vi.useRealTimers(); rmSync(home, { recursive: true, force: true }); }
  });
});
