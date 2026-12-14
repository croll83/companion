import { createSign } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Hono } from "hono";
import { COMPANION_HOME } from "./paths.js";
import { companionBus } from "./event-bus.js";
import { sessionUnread } from "./session-unread.js";

const scope = "https://www.googleapis.com/auth/firebase.messaging";
const oauth = "https://oauth2.googleapis.com/token";
const encode = (obj: object) => Buffer.from(JSON.stringify(obj)).toString("base64url");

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
    // FCM permits a service account from a separate sender project.
    const { account, config } = settings();
    const now = Math.floor(Date.now() / 1000);
    const claims = { iss: account.client_email, scope, aud: oauth, iat: now, exp: now + 3600 };
    const data = encode({ alg: "RS256", typ: "JWT" }) + "." + encode(claims);
    const signature = createSign("RSA-SHA256").update(data).sign(account.private_key, "base64url");
    const response = await fetch(oauth, {
      method: "POST", signal: AbortSignal.timeout(10000), redirect: "error",
      body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: data + "." + signature }),
    });
    if (!response.ok) throw new Error("OAuth failed");
    const { access_token } = await response.json() as { access_token: string };
    if (!access_token || !sessionUnread.isUnread(sessionId)) return;
    const sent = await fetch("https://fcm.googleapis.com/v1/projects/" + encodeURIComponent(config.project) + "/messages:send", {
      method: "POST", signal: AbortSignal.timeout(10000), redirect: "error",
      headers: { authorization: "Bearer " + access_token, "content-type": "application/json" },
      // Nothing from the conversation, including its title, goes through Google.
      body: JSON.stringify({ message: { token: phone, data: { session: sessionId },
        android: { priority: "HIGH", ttl: "300s" } } }),
    });
    if (!sent.ok) throw new Error("FCM failed");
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
