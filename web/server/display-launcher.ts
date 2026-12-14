import { createHash, randomBytes, randomInt } from "node:crypto";
import { readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { Hono } from "hono";
import { sendAndroidPush } from "./android-fcm.js";
import { COMPANION_HOME } from "./paths.js";

const digest = (value: string) => createHash("sha256").update(value).digest("hex");
const state = (home: string) => join(home, "display-launcher.json");
function store(home: string, value: object) {
  writeFileSync(state(home), JSON.stringify(value), { mode: 0o600 });
}

// Only the private authenticated phone API can open a pairing window or revoke a device.
export function pairDisplay(home: string) {
  const code = String(randomInt(10000000, 100000000));
  store(home, { pin: digest(code), expires: Date.now() + 300000, attempts: 5 });
  return code;
}

export function forgetDisplay(home: string) {
  rmSync(state(home), { force: true });
}

const page = `<!doctype html><html lang="it"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Companion</title><style>
body{background:black;color:white;text-align:center;font:26px system-ui;margin:18px}
h1{font-size:36px;color:#7ce6d1}button{background:#242c30;color:white;padding:14px;
border:0;border-radius:20px;font:bold 29px system-ui;min-width:100px}
button:focus{background:#7ce6d1;color:#102124;outline:3px solid white}
main{display:grid;grid-template-columns:repeat(3,1fr);gap:10px}
</style><h1>Companion</h1><p role="status"></p><main></main><script src="/app.js"></script></html>`;

const script = `const statusLine=document.querySelector("p"), box=document.querySelector("main")
let digits="", busy=false
function button(label, action){
  const b=document.createElement("button")
  b.textContent=label
  b.onclick=action
  box.append(b)
}
function keyboard(){
  box.replaceChildren()
  digits=""
  statusLine.textContent="Codice da Companion sul telefono"
  for(const key of "123456789←0✓")button(key,()=>{
    if(busy)return
    if(key==="✓"){if(digits.length===8)launch(digits);return}
    digits=key==="←"?digits.slice(0,-1):(digits+key).slice(0,8)
    statusLine.textContent=digits.padEnd(8,"·")
  })
  box.firstChild.focus()
}
async function launch(pin){
  if(busy)return
  const token=localStorage.getItem("launch")
  if(!pin&&!token){keyboard();return}
  busy=true
  statusLine.textContent="Connessione…"
  try{
    if(pin){
      const res=await fetch("/pair",{method:"POST",body:pin})
      if(!res.ok){statusLine.textContent="Codice non valido o scaduto";digits="";return}
      localStorage.setItem("launch",await res.text())
    }
    const result=await fetch("/open",{method:"POST",headers:{Authorization:"Bearer "+localStorage.getItem("launch")}})
    if(result.status===401){localStorage.removeItem("launch");keyboard();return}
    statusLine.textContent=result.ok?"Richiesta inviata al telefono":"Riprova tra poco"
  }catch{statusLine.textContent="Telefono non raggiungibile"}
  finally{busy=false}
  box.replaceChildren()
  button("Apri",()=>launch())
  box.firstChild.focus()
}
launch()`;

// Never mount this app inside the Companion API or expose Companion via the launcher proxy.
export function displayLauncher(origin: string, home: string, wake: () => Promise<void>) {
  const app = new Hono();
  let next = 0;
  app.use("*", async (c, nextHandler) => {
    c.header("Cache-Control", "no-store");
    c.header("Content-Security-Policy", "default-src 'self'; style-src 'unsafe-inline'; frame-ancestors 'none'");
    if (c.req.method === "POST" && c.req.header("origin") !== origin) return c.body(null, 403);
    return nextHandler();
  });
  app.get("/", (c) => c.html(page));
  app.get("/app.js", (c) => c.body(script, 200, { "Content-Type": "application/javascript" }));
  app.get("/icon.svg", (c) => c.body('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><path fill="white" d="M4 8h56v38H28L12 58V46H4z"/><path d="M15 20h34v5H15zm0 10h22v5H15z"/></svg>', 200, { "Content-Type": "image/svg+xml" }));
  app.get("/.well-known/meta-wearables-manifest.json", (c) => c.json({
    version: 1, name: "Companion", appearance: { theme_color: "#17786C", icon: { src: "../icon.svg", type: "monochrome" } },
  }));
  function current() {
    try { return JSON.parse(readFileSync(state(home), "utf8")); } catch { return {}; }
  }
  app.post("/pair", async (c) => {
    const pin = await c.req.text();
    const saved = current();
    if (!saved.pin || saved.expires < Date.now() || saved.attempts <= 0) return c.body(null, 401);
    if (digest(pin) !== saved.pin) {
      store(home, { ...saved, attempts: saved.attempts - 1 });
      return c.body(null, 401);
    }
    const token = randomBytes(32).toString("base64url");
    store(home, { token: digest(token) });
    return c.text(token);
  });
  app.post("/open", async (c) => {
    const auth = c.req.header("authorization") ?? "";
    if (!auth.startsWith("Bearer ") || current().token !== digest(auth.slice(7))) return c.body(null, 401);
    if (Date.now() < next) return c.body(null, 429);
    next = Date.now() + 10000;
    try { await wake(); return c.body(null, 202); } catch { return c.body(null, 503); }
  });
  return app;
}

if (import.meta.main) {
  const origin = new URL(process.env.DISPLAY_ORIGIN ?? "");
  if (origin.protocol !== "https:") throw new Error("HTTPS required");
  const read = (file: string) => JSON.parse(readFileSync(join(COMPANION_HOME, file), "utf8"));
  const app = displayLauncher(origin.origin, COMPANION_HOME, () => sendAndroidPush(
    read("android-fcm.json"), { project: read("google-services.json").project_info.project_id },
    read("android-device.json").token, { display: "open" }, "15s",
  ));
  Bun.serve({ hostname: "localhost", port: Number(process.env.DISPLAY_PORT), maxRequestBodySize: 64, fetch: app.fetch });
}
