import { pairDisplay, forgetDisplay } from "./display-launcher.js";
import { sendAndroidPush } from "./android-fcm.js";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Hono } from "hono";
import { COMPANION_HOME } from "./paths.js";
import { companionBus } from "./event-bus.js";
import { sessionUnread } from "./session-unread.js";

// Private single-phone installation. Both Firebase exports stay outside the package.
export function registerAndroidPush(api: Hono, home = COMPANION_HOME) {
  const read = (file: string) => JSON.parse(readFileSync(join(home, file), "utf8"));
  const device = join(home, "android-device.json");
  let phone = "";
  try { phone = read("android-device.json").token; } catch { /* not paired */ }

  function settings() {
    const account = read("android-fcm.json");
    const app = read("google-services.json");
    const client = app.client.find((entry: { client_info: { android_client_info: { package_name: string } } }) =>
      entry.client_info.android_client_info.package_name === "app.companion.mobile");
    if (!client || !app.project_info.project_id) throw new Error("Android app missing");
    return { account, config: {
      project: app.project_info.project_id, sender: app.project_info.project_number,
      app: client.client_info.mobilesdk_app_id, key: client.api_key[0].current_key,
    } };
  }

  api.post("/android/display/pair", (c) => {
    c.header("Cache-Control", "no-store");
    if (!phone) return c.json({ error: "No phone registered" }, 409);
    return c.json({ code: pairDisplay(home) });
  });
  api.post("/android/display/revoke", (c) => {
    forgetDisplay(home);
    return c.json({ ok: true });
  });
  api.get("/android/config", (c) => {
    try { return c.json(settings().config); }
    catch { return c.json({ error: "Android push not configured" }, 503); }
  });
  api.post("/android/device", async (c) => {
    const { token } = await c.req.json().catch(() => ({})) ?? {};
    if (typeof token !== "string" || !/^[\w:.-]{20,4096}$/.test(token)) return c.json({ error: "Invalid device" }, 400);
    writeFileSync(device, JSON.stringify({ token }), { mode: 0o600 });
    phone = token;
    return c.json({ ok: true });
  });

  async function notify(sessionId: string) {
    if (!phone || !sessionUnread.isUnread(sessionId)) return;
    const { account, config } = settings();
    await sendAndroidPush(account, config, phone, { session: sessionId }, "300s", () => sessionUnread.isUnread(sessionId));
  }

  const result = ({ sessionId }: { sessionId: string }) => {
    // Let a visible web client mark the result read before delivering an alert.
    if (phone) setTimeout(() => {
      void notify(sessionId).catch(() => console.warn("[android] Could not send notification"));
    }, 2500);
  };
  companionBus.on("message:result", result);
  return () => companionBus.off("message:result", result);
}
