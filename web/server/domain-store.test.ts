import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

/**
 * The domain registry (COMPANION_HOME/domains.json) and the domain folders
 * (`<COMPANION_DOMAINS_ROOT>/companion_domain_<slug>`). Everything runs in a
 * temp dir: tests must never touch the real home.
 */

const h = vi.hoisted(() => ({ home: "" }));
vi.mock("./paths.js", () => ({
  get COMPANION_HOME() {
    return h.home;
  },
}));

import {
  GLOBAL_DOMAIN,
  countMemoryNotes,
  createDomain,
  deleteDomain,
  domainDir,
  domainMemoryDir,
  domainsRoot,
  ensureDomainLayout,
  ensureGlobalDomain,
  getDomain,
  isDirectory,
  isValidSlug,
  listDomainSkills,
  listDomains,
  readDomainMcp,
  readMemoryIndex,
  setDomainMcpServer,
  createDomainSkill,
  removeDomainSkill,
  slugify,
  updateDomain,
  effectiveBrainSlug,
  updateDomainsAtomically,
  setDomainLinear,
  clearLinearConnectionFromDomains,
  readLinearLink,
} from "./domain-store.js";

let tmp: string;
const savedRoot = process.env.COMPANION_DOMAINS_ROOT;

beforeEach(() => {
  tmp = mkdtempSync(join(tmpdir(), "domain-store-"));
  h.home = join(tmp, "companion");
  process.env.COMPANION_DOMAINS_ROOT = join(tmp, "home");
});

afterEach(() => {
  if (savedRoot === undefined) delete process.env.COMPANION_DOMAINS_ROOT;
  else process.env.COMPANION_DOMAINS_ROOT = savedRoot;
  rmSync(tmp, { recursive: true, force: true });
});

describe("slugs", () => {
  // Domain names become folder names: only [a-z0-9-], accents folded.
  it("slugifies names into folder-safe slugs", () => {
    expect(slugify("My Herd project!")).toBe("my-herd-project");
    expect(slugify("Città  di Napoli")).toBe("citta-di-napoli");
    expect(slugify("---")).toBe("");
    expect(slugify("a".repeat(80))).toHaveLength(48);
  });

  it("validates slugs", () => {
    expect(isValidSlug("herd")).toBe(true);
    expect(isValidSlug("my-herd-2")).toBe(true);
    expect(isValidSlug("-herd")).toBe(false);
    expect(isValidSlug("Herd")).toBe(false);
    expect(isValidSlug("../x")).toBe(false);
    expect(isValidSlug(3)).toBe(false);
  });
});

describe("paths", () => {
  // COMPANION_DOMAINS_ROOT relocates every domain folder (used by tests and
  // isolated instances); it is read at each call.
  it("puts domain folders under the domains root", () => {
    expect(domainsRoot()).toBe(join(tmp, "home"));
    expect(domainDir("herd")).toBe(join(tmp, "home", "companion_domain_herd"));
    expect(domainMemoryDir("herd")).toBe(join(tmp, "home", "companion_domain_herd", "memory"));
  });

  it("falls back to the user's home without COMPANION_DOMAINS_ROOT", () => {
    delete process.env.COMPANION_DOMAINS_ROOT;
    expect(domainsRoot()).toBe(require("node:os").homedir());
  });
});

describe("GLOBAL domain", () => {
  // Created at server start: registry entry + full folder layout.
  it("is created once with its folder layout", () => {
    const global = ensureGlobalDomain();
    expect(global).toMatchObject({ slug: GLOBAL_DOMAIN, name: "GLOBAL", mcp: {}, chrome: false });
    const dir = domainDir(GLOBAL_DOMAIN);
    for (const f of ["CLAUDE.md", "memory/MEMORY.md", ".claude-plugin/plugin.json", "mcp.json"]) {
      expect(existsSync(join(dir, f))).toBe(true);
    }
    for (const d of ["skills", "commands", "agents"]) expect(isDirectory(join(dir, d))).toBe(true);
    expect(readFileSync(join(dir, "CLAUDE.md"), "utf-8")).toContain("GLOBAL domain");
    // Idempotent: a second call does not duplicate the registry entry.
    ensureGlobalDomain();
    expect(listDomains().filter((d) => d.slug === GLOBAL_DOMAIN)).toHaveLength(1);
  });

  it("cannot be deleted", () => {
    ensureGlobalDomain();
    expect(deleteDomain(GLOBAL_DOMAIN)).toMatchObject({ ok: false, status: 400 });
  });

  // The registry holds no secrets but is private like the rest of COMPANION_HOME state.
  it("writes the registry owner-only", () => {
    ensureGlobalDomain();
    expect(statSync(join(h.home, "domains.json")).mode & 0o777).toBe(0o600);
  });
});

describe("createDomain", () => {
  it("creates the registry entry and the plugin layout", () => {
    const res = createDomain({ name: "Herd", description: "The herd project" });
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.domain).toMatchObject({ slug: "herd", name: "Herd", description: "The herd project", chrome: false, mcp: {} });
    const dir = domainDir("herd");
    // The domain is a Claude Code plugin named domain-<slug>.
    expect(JSON.parse(readFileSync(join(dir, ".claude-plugin", "plugin.json"), "utf-8"))).toEqual({
      name: "domain-herd",
      version: "1.0.0",
      description: "The herd project",
    });
    // mcp.json, NOT .mcp.json: the plugin must not load the servers itself.
    expect(JSON.parse(readFileSync(join(dir, "mcp.json"), "utf-8"))).toEqual({ mcpServers: {} });
    expect(existsSync(join(dir, ".mcp.json"))).toBe(false);
    expect(readFileSync(join(dir, "memory", "MEMORY.md"), "utf-8")).toBe("");
    expect(readFileSync(join(dir, "CLAUDE.md"), "utf-8")).toContain("# Domain: Herd");
    expect(getDomain("herd")?.name).toBe("Herd");
  });

  // An existing folder (created by hand, or a domain deleted from the
  // registry and created again) keeps every file the user edited.
  it("never overwrites existing files", () => {
    const dir = domainDir("herd");
    mkdirSync(join(dir, "memory"), { recursive: true });
    writeFileSync(join(dir, "CLAUDE.md"), "mine");
    writeFileSync(join(dir, "memory", "MEMORY.md"), "- [x](x.md) — kept");
    writeFileSync(join(dir, "mcp.json"), '{"mcpServers":{"a":{"command":"x"}}}');
    expect(createDomain({ name: "Herd" }).ok).toBe(true);
    expect(readFileSync(join(dir, "CLAUDE.md"), "utf-8")).toBe("mine");
    expect(readFileSync(join(dir, "memory", "MEMORY.md"), "utf-8")).toBe("- [x](x.md) — kept");
    expect(readFileSync(join(dir, "mcp.json"), "utf-8")).toContain('"a"');
    // Missing parts are still added.
    expect(existsSync(join(dir, ".claude-plugin", "plugin.json"))).toBe(true);
  });

  it("rejects empty names, unusable names and duplicates", () => {
    expect(createDomain({ name: "" })).toMatchObject({ ok: false, status: 400 });
    expect(createDomain({ name: "!!!" })).toMatchObject({ ok: false, status: 400 });
    expect(createDomain({ name: "Herd" }).ok).toBe(true);
    expect(createDomain({ name: "herd" })).toMatchObject({ ok: false, status: 409 });
  });

  it("lists GLOBAL first, then by name", () => {
    ensureGlobalDomain();
    createDomain({ name: "Zeta" });
    createDomain({ name: "Alpha" });
    expect(listDomains().map((d) => d.slug)).toEqual(["global", "alpha", "zeta"]);
  });
});

describe("updateDomain mcpElicitation", () => {
  // What sessions answer when an MCP server asks during a tool call, per
  // server: fields merge one at a time, null goes back to GLOBAL's choice,
  // bad values are refused, and the choices survive a reload of the registry.
  it("merges, clears and validates the elicitation choices", () => {
    createDomain({ name: "Edi" });
    expect(updateDomain("edi", { mcpElicitation: { "acme-gdrive": { interactive: "ask" } } })).toMatchObject({ ok: true, domain: { mcpElicitation: { "acme-gdrive": { interactive: "ask" } } } });
    updateDomain("edi", { mcpElicitation: { "acme-gdrive": { agent: "reject" }, "acme-gmail": { agent: "accept" } } });
    expect(getDomain("edi")?.mcpElicitation).toEqual({ "acme-gdrive": { interactive: "ask", agent: "reject" }, "acme-gmail": { agent: "accept" } });
    updateDomain("edi", { mcpElicitation: { "acme-gdrive": { interactive: null }, "acme-gmail": null } });
    expect(getDomain("edi")?.mcpElicitation).toEqual({ "acme-gdrive": { agent: "reject" } });
    updateDomain("edi", { mcpElicitation: { "acme-gdrive": { agent: null } } });
    expect(getDomain("edi")?.mcpElicitation).toBeUndefined();
    for (const bad of [{ x: { interactive: "maybe" } }, { x: { agent: "sometimes" } }, { x: "ask" }, { "": {} }, ["x"], "x"]) {
      expect(updateDomain("edi", { mcpElicitation: bad })).toMatchObject({ ok: false, status: 400 });
    }
    ensureGlobalDomain();
    expect(updateDomain("global", { mcpElicitation: { "claude.ai Google Drive": { interactive: "ask" } } })).toMatchObject({ ok: true });
    expect(getDomain("global")?.mcpElicitation).toEqual({ "claude.ai Google Drive": { interactive: "ask" } });
  });
});

describe("updateDomain", () => {
  it("updates toggles and text fields", () => {
    createDomain({ name: "Herd" });
    const res = updateDomain("herd", {
      name: "Herd 2",
      description: "  new  ",
      mcpDisabled: ["a", "a", "b"],
      chrome: true,
      plugins: { "p@m": true },
      skillGroups: { user: false },
    });
    expect(res).toMatchObject({
      ok: true,
      domain: { name: "Herd 2", description: "new", mcp: { a: false, b: false }, chrome: true, plugins: { "p@m": true }, skillGroups: { user: false } },
    });
    // A value that is not true/false/null is refused (it used to be dropped silently).
    expect(updateDomain("herd", { plugins: { bad: "x" } })).toMatchObject({ ok: false, status: 400 });
    // skillGroups merge: setting one group keeps the others.
    const res2 = updateDomain("herd", { skillGroups: { design: false }, description: "" });
    expect(res2).toMatchObject({ ok: true, domain: { skillGroups: { user: false, design: false } } });
    expect(getDomain("herd")?.description).toBeUndefined();
  });

  // The page sends one change at a time: maps merge, null removes a choice
  // (back to GLOBAL's), so two quick changes never undo each other.
  it("merges partial on/off maps, null going back to the inherited state", () => {
    createDomain({ name: "Herd" });
    updateDomain("herd", { mcp: { a: false }, skillChoices: { "user:x": false }, plugins: { "p@m": true } });
    updateDomain("herd", { mcp: { b: true }, skillChoices: { "design:y": true } });
    expect(getDomain("herd")).toMatchObject({ mcp: { a: false, b: true }, skillChoices: { "user:x": false, "design:y": true }, plugins: { "p@m": true } });
    updateDomain("herd", { mcp: { a: null, " ": true }, skillChoices: { "user:x": null, "design:y": null }, plugins: { "p@m": null } });
    const herd = getDomain("herd")!;
    expect(herd.mcp).toEqual({ b: true });
    expect(herd.skillChoices).toBeUndefined();
    expect(herd.plugins).toBeUndefined();
    expect(updateDomain("herd", { mcp: { a: "off" } })).toMatchObject({ ok: false, status: 400, error: expect.stringContaining('"a"') });
    expect(updateDomain("herd", { mcp: ["a"] })).toMatchObject({ ok: false, status: 400 });
    expect(updateDomain("herd", { skillChoices: 3 })).toMatchObject({ ok: false, status: 400 });
    // The older list form replaces every "off" choice and keeps the "on" ones.
    updateDomain("herd", { mcp: { c: false } });
    updateDomain("herd", { mcpDisabled: ["d"] });
    expect(getDomain("herd")?.mcp).toEqual({ b: true, d: false });
  });

  // Which Chrome browser the domain's sessions drive: "local" by default, a
  // trimmed deviceId otherwise, persisted across reads.
  it("defaults chromeBrowser to \"local\" and stores a chosen deviceId", () => {
    createDomain({ name: "Herd" });
    expect(getDomain("herd")?.chromeBrowser).toBe("local");
    expect(updateDomain("herd", { chromeBrowser: "  dev-mac  " })).toMatchObject({ ok: true, domain: { chromeBrowser: "dev-mac" } });
    expect(getDomain("herd")?.chromeBrowser).toBe("dev-mac");
    expect(updateDomain("herd", { chromeBrowser: "local" })).toMatchObject({ ok: true, domain: { chromeBrowser: "local" } });
  });

  it("validates every field", () => {
    createDomain({ name: "Herd" });
    expect(updateDomain("nope", {})).toMatchObject({ ok: false, status: 404 });
    expect(updateDomain("herd", { name: " " })).toMatchObject({ ok: false, status: 400 });
    expect(updateDomain("herd", { description: 3 })).toMatchObject({ ok: false, status: 400 });
    expect(updateDomain("herd", { mcpDisabled: "a" })).toMatchObject({ ok: false, status: 400 });
    expect(updateDomain("herd", { chrome: "yes" })).toMatchObject({ ok: false, status: 400 });
    expect(updateDomain("herd", { chromeBrowser: 7 })).toMatchObject({ ok: false, status: 400 });
    expect(updateDomain("herd", { chromeBrowser: "  " })).toMatchObject({ ok: false, status: 400 });
    expect(updateDomain("herd", { plugins: null })).toMatchObject({ ok: false, status: 400 });
    expect(updateDomain("herd", { skillGroups: 1 })).toMatchObject({ ok: false, status: 400 });
  });

  // The Domains page sends one plugin at a time: the others keep their choice.
  it("merges plugin choices instead of replacing them", () => {
    createDomain({ name: "Herd" });
    updateDomain("herd", { plugins: { "a@m": true } });
    updateDomain("herd", { plugins: { "b@m": false } });
    expect(getDomain("herd")?.plugins).toEqual({ "a@m": true, "b@m": false });
    updateDomain("herd", { plugins: { "a@m": false } });
    expect(getDomain("herd")?.plugins).toEqual({ "a@m": false, "b@m": false });
  });
});

// Add/remove one server from the Domains page form, without touching the
// rest of mcp.json (other servers, env, extra keys).
describe("setDomainMcpServer", () => {
  const mcpPath = () => join(domainDir("herd"), "mcp.json");

  it("adds HTTP and stdio servers, creating mcp.json, written 0600", () => {
    createDomain({ name: "Herd" });
    expect(setDomainMcpServer("herd", "brain", { url: " http://100.1.2.3:7421/mcp " })).toEqual({ ok: true, servers: ["brain"] });
    expect(setDomainMcpServer("herd", "tool", { command: "npx", args: ["-y", "", "srv"] })).toEqual({ ok: true, servers: ["brain", "tool"] });
    expect(setDomainMcpServer("herd", "bare", { command: "srv" })).toMatchObject({ ok: true });
    expect(readDomainMcp("herd").servers).toEqual({
      brain: { type: "http", url: "http://100.1.2.3:7421/mcp" },
      tool: { type: "stdio", command: "npx", args: ["-y", "srv"] },
      bare: { type: "stdio", command: "srv" },
    });
    expect(statSync(mcpPath()).mode & 0o777).toBe(0o600);
  });

  it("replaces a server and keeps the others, their env and any extra key", () => {
    createDomain({ name: "Herd" });
    writeFileSync(mcpPath(), JSON.stringify({ note: "keep", mcpServers: { a: { command: "a", env: { TOKEN: "t" } }, b: { command: "b" } } }));
    expect(setDomainMcpServer("herd", "b", { url: "https://b/mcp" })).toEqual({ ok: true, servers: ["a", "b"] });
    const doc = JSON.parse(readFileSync(mcpPath(), "utf-8"));
    expect(doc).toEqual({ note: "keep", mcpServers: { a: { command: "a", env: { TOKEN: "t" } }, b: { type: "http", url: "https://b/mcp" } } });
  });

  it("removes a server, and reports one that is not there", () => {
    createDomain({ name: "Herd" });
    setDomainMcpServer("herd", "a", { command: "a" });
    expect(setDomainMcpServer("herd", "a", null)).toEqual({ ok: true, servers: [] });
    expect(setDomainMcpServer("herd", "a", null)).toMatchObject({ ok: false, status: 404 });
  });

  it("works for GLOBAL", () => {
    ensureGlobalDomain();
    expect(setDomainMcpServer(GLOBAL_DOMAIN, "g", { url: "http://g/mcp" })).toEqual({ ok: true, servers: ["g"] });
  });

  it("validates the domain, the name and the server", () => {
    createDomain({ name: "Herd" });
    const before = readFileSync(mcpPath(), "utf-8");
    expect(setDomainMcpServer("nope", "a", { command: "a" })).toMatchObject({ ok: false, status: 404 });
    expect(setDomainMcpServer("herd", "bad.name", { command: "a" })).toMatchObject({ ok: false, status: 400 });
    expect(setDomainMcpServer("herd", 3, { command: "a" })).toMatchObject({ ok: false, status: 400 });
    expect(setDomainMcpServer("herd", "a", {})).toMatchObject({ ok: false, status: 400, error: "Give either a URL or a command" });
    expect(setDomainMcpServer("herd", "a", { url: "http://x", command: "c" })).toMatchObject({ ok: false, status: 400 });
    expect(setDomainMcpServer("herd", "a", { url: "ftp://x" })).toMatchObject({ ok: false, status: 400 });
    expect(setDomainMcpServer("herd", "a", { command: "c", args: "x y" })).toMatchObject({ ok: false, status: 400 });
    expect(setDomainMcpServer("herd", "a", { command: "c", args: [1] })).toMatchObject({ ok: false, status: 400 });
    // A refused change leaves the file as it was.
    expect(readFileSync(mcpPath(), "utf-8")).toBe(before);
  });

  // A hand-edited file with a syntax error is never overwritten from the form.
  it("refuses to touch an mcp.json that is not valid JSON", () => {
    createDomain({ name: "Herd" });
    writeFileSync(mcpPath(), "{ broken");
    expect(setDomainMcpServer("herd", "a", { command: "a" })).toMatchObject({ ok: false, status: 409 });
    expect(readFileSync(mcpPath(), "utf-8")).toBe("{ broken");
  });
});

describe("deleteDomain", () => {
  // Only the registry entry goes: files on disk are never deleted.
  it("removes the registry entry and keeps the folder", () => {
    createDomain({ name: "Herd" });
    expect(deleteDomain("herd")).toMatchObject({ ok: true });
    expect(getDomain("herd")).toBeUndefined();
    expect(existsSync(join(domainDir("herd"), "CLAUDE.md"))).toBe(true);
    expect(deleteDomain("herd")).toMatchObject({ ok: false, status: 404 });
  });
});

describe("registry robustness", () => {
  it("ignores a corrupt registry and invalid entries", () => {
    mkdirSync(h.home, { recursive: true });
    writeFileSync(join(h.home, "domains.json"), "{not json");
    expect(listDomains()).toEqual([]);
    writeFileSync(join(h.home, "domains.json"), JSON.stringify({ domains: [{ slug: "../x" }, { slug: "ok", mcpDisabled: [1, "a"] }, null] }));
    // A registry from before the on/off map: its mcpDisabled list becomes "off" choices.
    expect(listDomains()).toEqual([expect.objectContaining({ slug: "ok", name: "ok", mcp: { a: false }, chrome: false })]);
    writeFileSync(join(h.home, "domains.json"), JSON.stringify({ domains: "x" }));
    expect(listDomains()).toEqual([]);
  });
});

describe("domain contents", () => {
  it("reads mcp.json servers and reports a broken file", () => {
    ensureDomainLayout({ slug: "herd", name: "Herd" });
    const path = join(domainDir("herd"), "mcp.json");
    writeFileSync(path, JSON.stringify({ mcpServers: { a: { command: "x" }, bad: "nope" } }));
    expect(readDomainMcp("herd")).toEqual({ servers: { a: { command: "x" } } });
    writeFileSync(path, "{");
    expect(readDomainMcp("herd").error).toMatch(/Invalid JSON/);
    writeFileSync(path, JSON.stringify({ mcpServers: [] }));
    expect(readDomainMcp("herd").error).toMatch(/must be an object/);
    writeFileSync(path, JSON.stringify({}));
    expect(readDomainMcp("herd")).toEqual({ servers: {} });
    expect(readDomainMcp("missing")).toEqual({ servers: {} });
  });

  it("lists skills that have a SKILL.md", () => {
    const dir = ensureDomainLayout({ slug: "herd", name: "Herd" });
    mkdirSync(join(dir, "skills", "b-skill"), { recursive: true });
    writeFileSync(join(dir, "skills", "b-skill", "SKILL.md"), "---\nname: b\n---\n");
    mkdirSync(join(dir, "skills", "a-skill"), { recursive: true });
    writeFileSync(join(dir, "skills", "a-skill", "SKILL.md"), "x");
    mkdirSync(join(dir, "skills", "empty"), { recursive: true });
    expect(listDomainSkills("herd")).toEqual(["a-skill", "b-skill"]);
    expect(listDomainSkills("missing")).toEqual([]);
  });

  it("counts memory notes and reads the index (capped)", () => {
    const mem = join(ensureDomainLayout({ slug: "herd", name: "Herd" }), "memory");
    writeFileSync(join(mem, "fact-a.md"), "a");
    writeFileSync(join(mem, "fact-b.md"), "b");
    writeFileSync(join(mem, "notes.txt"), "c");
    expect(countMemoryNotes(mem)).toBe(2);
    expect(countMemoryNotes(join(tmp, "none"))).toBe(0);
    writeFileSync(join(mem, "MEMORY.md"), "x".repeat(50));
    expect(readMemoryIndex(mem)).toBe("x".repeat(50));
    expect(readMemoryIndex(mem, 10)).toContain("index truncated");
    expect(readMemoryIndex(join(tmp, "none"))).toBe("");
  });
});

// Skills of the domain's own, created from the Domains page; removing one
// moves its folder aside instead of deleting it.
describe("domain skills", () => {
  it("creates a skill with its frontmatter and lists it", () => {
    createDomain({ name: "Herd" });
    const res = createDomainSkill("herd", "deploy-check", "  Check a deploy\n before merging ");
    expect(res).toMatchObject({ ok: true });
    const text = readFileSync(join(domainDir("herd"), "skills", "deploy-check", "SKILL.md"), "utf-8");
    expect(text.startsWith('---\nname: deploy-check\ndescription: "Check a deploy before merging"\n---\n')).toBe(true);
    expect(listDomainSkills("herd")).toEqual(["deploy-check"]);
    expect(createDomainSkill(GLOBAL_DOMAIN, "shared", "For everyone")).toMatchObject({ ok: true });
  });

  it("validates the domain, the name and the description, and refuses duplicates", () => {
    createDomain({ name: "Herd" });
    expect(createDomainSkill("nope", "a", "d")).toMatchObject({ ok: false, status: 404 });
    expect(createDomainSkill("herd", "Bad Name", "d")).toMatchObject({ ok: false, status: 400 });
    expect(createDomainSkill("herd", "../x", "d")).toMatchObject({ ok: false, status: 400 });
    expect(createDomainSkill("herd", "ok", " ")).toMatchObject({ ok: false, status: 400 });
    expect(createDomainSkill("herd", "ok", 3)).toMatchObject({ ok: false, status: 400 });
    createDomainSkill("herd", "ok", "d");
    expect(createDomainSkill("herd", "ok", "d")).toMatchObject({ ok: false, status: 409 });
  });

  it("removes a skill by moving it to .removed-skills, never deleting it", () => {
    createDomain({ name: "Herd" });
    createDomainSkill("herd", "old", "Old one");
    const res = removeDomainSkill("herd", "old");
    expect(res.ok).toBe(true);
    expect(listDomainSkills("herd")).toEqual([]);
    expect(existsSync(join((res as { path: string }).path, "SKILL.md"))).toBe(true);
    expect(removeDomainSkill("herd", "old")).toMatchObject({ ok: false, status: 404 });
    expect(removeDomainSkill("herd", "../etc")).toMatchObject({ ok: false, status: 404 });
    expect(removeDomainSkill("nope", "old")).toMatchObject({ ok: false, status: 404 });
  });
});

describe("brain choice", () => {
  // One brain per domain: a slug replaces the previous one, null opts out
  // of GLOBAL's default, "inherit" goes back to it.
  it("sets, replaces, turns off and inherits a domain's brain", () => {
    ensureGlobalDomain();
    createDomain({ name: "Herd" });
    expect(updateDomain("herd", { brain: "jarvis" })).toMatchObject({ ok: true, domain: { brain: "jarvis" } });
    expect(updateDomain("herd", { brain: "team" })).toMatchObject({ ok: true, domain: { brain: "team" } });
    expect(getDomain("herd")?.brain).toBe("team");
    expect(updateDomain("herd", { brain: null })).toMatchObject({ ok: true, domain: { brain: null } });
    expect(getDomain("herd")?.brain).toBeNull();
    expect(updateDomain("herd", { brain: "inherit" }).ok).toBe(true);
    expect(getDomain("herd")).not.toHaveProperty("brain");
    expect(updateDomain("herd", { brain: "Bad Slug" })).toMatchObject({ ok: false, status: 400 });
    expect(updateDomain("herd", { brain: 3 })).toMatchObject({ ok: false, status: 400 });
  });

  // GLOBAL has nothing to inherit from; for it, null simply means none.
  it("for GLOBAL: a default brain or none, never inherit", () => {
    ensureGlobalDomain();
    expect(updateDomain(GLOBAL_DOMAIN, { brain: "jarvis" })).toMatchObject({ ok: true, domain: { brain: "jarvis" } });
    expect(updateDomain(GLOBAL_DOMAIN, { brain: "inherit" })).toMatchObject({ ok: false, status: 400 });
    expect(updateDomain(GLOBAL_DOMAIN, { brain: null }).ok).toBe(true);
    expect(getDomain(GLOBAL_DOMAIN)).not.toHaveProperty("brain");
  });

  // "New sessions of this domain run Local · X": a provider id, an optional
  // model, null to go back to the Anthropic account; junk is refused.
  it("sets and clears a domain's default local provider", () => {
    ensureGlobalDomain();
    createDomain({ name: "Herd" });
    expect(updateDomain("herd", { localDefault: { provider: "lab", model: " my-model " } }))
      .toMatchObject({ ok: true, domain: { localDefault: { provider: "lab", model: "my-model" } } });
    expect(updateDomain("herd", { localDefault: { provider: "lab" } })).toMatchObject({ ok: true, domain: { localDefault: { provider: "lab" } } });
    expect(getDomain("herd")?.localDefault).toEqual({ provider: "lab" });
    expect(updateDomain("herd", { localDefault: { provider: "Bad Id" } })).toMatchObject({ ok: false, status: 400 });
    expect(updateDomain("herd", { localDefault: "lab" })).toMatchObject({ ok: false, status: 400 });
    expect(updateDomain("herd", { localDefault: null }).ok).toBe(true);
    expect(getDomain("herd")).not.toHaveProperty("localDefault");
  });

  it("resolves the effective brain: domain > GLOBAL > none", () => {
    expect(effectiveBrainSlug(undefined, {})).toBeNull();
    expect(effectiveBrainSlug(undefined, { brain: "g" })).toBe("g");
    expect(effectiveBrainSlug({}, { brain: "g" })).toBe("g");
    expect(effectiveBrainSlug({ brain: null }, { brain: "g" })).toBeNull();
    expect(effectiveBrainSlug({ brain: "d" }, { brain: "g" })).toBe("d");
  });

  // Several domains change in one registry write (adopt / delete a brain);
  // a hand-edited invalid value is dropped when read back.
  it("updates several domains at once, normalizing what it writes", () => {
    ensureGlobalDomain();
    createDomain({ name: "Herd" });
    const written = updateDomainsAtomically((domains) => {
      for (const d of domains) d.brain = d.slug === "herd" ? "jarvis" : ("../bad" as string);
    });
    expect(written.map((d) => d.brain)).toEqual([undefined, "jarvis"]);
    expect(getDomain("herd")?.brain).toBe("jarvis");
    expect(getDomain(GLOBAL_DOMAIN)).not.toHaveProperty("brain");
  });
});

describe("Linear link", () => {
  // The link keeps ids and display names only, and survives the registry's
  // normalization (every read re-normalizes the file).
  it("sets, reads back and clears a domain's link (GLOBAL too)", () => {
    ensureGlobalDomain();
    createDomain({ name: "Herd" });
    const res = setDomainLinear("herd", {
      connectionId: "conn-bskts",
      teamId: "team-bsk",
      teamKey: "BSK",
      projectId: "p1",
      projectName: "Bskts",
      autoTransition: { enabled: true, stateId: "st-progress", stateName: "In Progress" },
    });
    expect(res.ok).toBe(true);
    expect(getDomain("herd")?.linear).toEqual({
      connectionId: "conn-bskts",
      teamId: "team-bsk",
      teamKey: "BSK",
      projectId: "p1",
      projectName: "Bskts",
      autoTransition: { enabled: true, stateId: "st-progress", stateName: "In Progress" },
    });
    expect(setDomainLinear(GLOBAL_DOMAIN, { connectionId: "c", teamId: "t" }).ok).toBe(true);
    expect(getDomain(GLOBAL_DOMAIN)?.linear).toEqual({ connectionId: "c", teamId: "t" });
    expect(setDomainLinear("herd", null).ok).toBe(true);
    expect(getDomain("herd")?.linear).toBeUndefined();
  });

  it("refuses unknown domains and links without connection or team", () => {
    expect(setDomainLinear("nope", { connectionId: "c", teamId: "t" })).toMatchObject({ ok: false, status: 404 });
    createDomain({ name: "Herd" });
    expect(setDomainLinear("herd", { connectionId: "c", teamId: " " })).toMatchObject({ ok: false, status: 400 });
  });

  // A hand-edited registry must not produce a half link or a rule without state.
  it("drops malformed links and rules when reading", () => {
    expect(readLinearLink(undefined)).toEqual({});
    expect(readLinearLink({ connectionId: "c" })).toEqual({});
    expect(readLinearLink({
      connectionId: " c ",
      teamId: "t",
      projectName: "orphan name",
      autoTransition: { enabled: true, stateId: "" },
      archiveTransition: { enabled: false, stateId: "ignored", stateName: "x" },
    })).toEqual({ linear: { connectionId: "c", teamId: "t", archiveTransition: { enabled: false, stateId: "", stateName: "" } } });
    expect(readLinearLink({ connectionId: "c", teamId: "t", autoTransition: "yes" })).toEqual({ linear: { connectionId: "c", teamId: "t" } });
  });

  // Deleting a connection unlinks exactly the domains that used it.
  it("clears the link of every domain on a deleted connection", () => {
    ensureGlobalDomain();
    createDomain({ name: "Herd" });
    createDomain({ name: "Jarvis" });
    setDomainLinear("herd", { connectionId: "conn-bskts", teamId: "team-bsk" });
    setDomainLinear(GLOBAL_DOMAIN, { connectionId: "conn-bskts", teamId: "team-bsk" });
    setDomainLinear("jarvis", { connectionId: "conn-croll83", teamId: "team-cro" });
    expect(clearLinearConnectionFromDomains("conn-bskts").sort()).toEqual(["global", "herd"]);
    expect(getDomain("herd")?.linear).toBeUndefined();
    expect(getDomain("jarvis")?.linear?.teamId).toBe("team-cro");
    expect(clearLinearConnectionFromDomains("conn-bskts")).toEqual([]);
  });

  // Renaming changes the display name only: slug, folder and link stay.
  it("renames a domain without touching its slug, folder or link", () => {
    createDomain({ name: "Herd" });
    setDomainLinear("herd", { connectionId: "conn-bskts", teamId: "team-bsk" });
    const res = updateDomain("herd", { name: "Baskets" });
    expect(res.ok && res.domain).toMatchObject({ slug: "herd", name: "Baskets", linear: { teamId: "team-bsk" } });
    expect(existsSync(domainDir("herd"))).toBe(true);
    expect(getDomain("herd")?.name).toBe("Baskets");
  });
});
