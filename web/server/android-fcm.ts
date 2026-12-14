import { createSign } from "node:crypto";

const scope = "https://www.googleapis.com/auth/firebase.messaging";
const oauth = "https://oauth2.googleapis.com/token";
const encode = (obj: object) => Buffer.from(JSON.stringify(obj)).toString("base64url");

// Shared by the private server and the optional, separately hosted Display launcher.
export async function sendAndroidPush(
  account: { client_email: string; private_key: string },
  config: { project: string },
  phone: string,
  payload: { session: string } | { display: "open" },
  ttl: string,
  stillNeeded: () => boolean = () => true,
) {
  // FCM permits a service account from a separate sender project.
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
  if (!access_token) throw new Error("OAuth denied");
  if (!stillNeeded()) return;
  const sent = await fetch("https://fcm.googleapis.com/v1/projects/" + encodeURIComponent(config.project) + "/messages:send", {
    method: "POST", signal: AbortSignal.timeout(10000), redirect: "error",
    headers: { authorization: "Bearer " + access_token, "content-type": "application/json" },
    // Nothing from the conversation, including its title, goes through Google.
    body: JSON.stringify({ message: { token: phone, data: payload,
      android: { priority: "HIGH", ttl } } }),
  });
  if (!sent.ok) throw new Error("FCM failed");
}
