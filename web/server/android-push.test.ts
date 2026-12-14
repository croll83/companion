import { generateKeyPairSync } from "node:crypto";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Hono } from "hono";
import { expect, it, vi } from "vitest";
import { registerAndroidPush } from "./android-push.js";
import { companionBus } from "./event-bus.js";
import { sessionUnread } from "./session-unread.js";

// Exercise the signing path with ephemeral keys. Never contact Google or use real devices.
it("pairs a phone, hides server credentials and alerts only for unread turns", async () => {
  const home = mkdtempSync(join(tmpdir(), "android-push-"));
  const app = new Hono();
  const stop = registerAndroidPush(app, home);
  vi.useFakeTimers();
  const unread = vi.spyOn(sessionUnread, "isUnread").mockReturnValue(false);
  const post = (token: string) => app.request("/android/device", {
    method: "POST", body: JSON.stringify({ token }),
  });
  const result = () => companionBus.emit("message:result", { sessionId: "example", message: { type: "result" } as never });
  const send = vi.fn().mockResolvedValueOnce(Response.json({ access_token: "mock" }))
    .mockResolvedValueOnce(Response.json({}));
  vi.stubGlobal("fetch", send);
  try {
    expect((await app.request("/android/config")).status).toBe(503);
    const key = generateKeyPairSync("rsa", { modulusLength: 2048 }).privateKey.export({ type: "pkcs8", format: "pem" });
    writeFileSync(join(home, "android-fcm.json"), JSON.stringify({ project_id: "sender", private_key: key }));
    writeFileSync(join(home, "google-services.json"), JSON.stringify({
      project_info: { project_id: "sample", project_number: "123" },
      client: [{ client_info: { android_client_info: { package_name: "app.companion.mobile" },
        mobilesdk_app_id: "mobile" }, api_key: [{ current_key: "client" }] }],
    }));
    expect(await (await app.request("/android/config")).json()).toEqual({
      project: "sample", sender: "123", app: "mobile", key: "client",
    });
    expect((await post("invalid")).status).toBe(400);
    const token = "device".repeat(10);
    expect((await post(token)).ok).toBe(true);
    // Pairing opens a short window on the private phone interface only.
    const pair = await app.request("/android/display/pair", { method: "POST" });
    expect((await pair.json()).code).toMatch(/^\d{8}$/);
    expect((await app.request("/android/display/revoke", { method: "POST" })).ok).toBe(true);
    result();
    await vi.advanceTimersByTimeAsync(3000);
    expect(send).not.toHaveBeenCalled();
    unread.mockReturnValue(true);
    result();
    await vi.advanceTimersByTimeAsync(3000);
    expect(send).toHaveBeenCalledTimes(2);
    // The credentials may belong to another project. Always target the Android app.
    expect(send.mock.calls[1][0]).toBe("https://fcm.googleapis.com/v1/projects/sample/messages:send");
    expect(JSON.parse(send.mock.calls[1][1].body).message).toEqual({
      token, data: { session: "example" }, android: { priority: "HIGH", ttl: "300s" },
    });
  } finally {
    stop();
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    rmSync(home, { recursive: true, force: true });
  }
});
