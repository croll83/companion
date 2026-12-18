import { describe, expect, it } from "vitest";
import { matchSessions, words, type MatchableSession } from "./router-match.js";

/**
 * route_command's guess of which session a free-text command is about.
 * Pure functions, so every test passes a fixed `now`: the recency bonus must
 * not depend on when the suite runs.
 */

const NOW = Date.UTC(2026, 11, 18, 12, 0, 0);
const HOUR = 3_600_000;
const DAY = 86_400_000;

/** A session with neutral defaults: no recent activity, not an agent run. */
function session(over: Partial<MatchableSession> & { id: string }): MatchableSession {
  return {
    name: over.id,
    domain: "misc",
    domainName: "Misc",
    cwd: "/home/u/progetti/x",
    lastActivity: 0,
    agentRun: false,
    ...over,
  };
}

describe("words", () => {
  it("lowercases, strips accents and splits on non-alphanumerics", () => {
    // Italian commands are typed with and without accents: "perché" and "perche" must be the same word.
    expect(words("Perché Città-Già_ok")).toEqual(["perche", "citta", "gia", "ok"]);
  });

  it("drops Italian and English stopwords", () => {
    // These say nothing about the target session; if kept they would match names by accident.
    expect(words("chiedi alla sessione del dominio companion")).toEqual(["companion"]);
    expect(words("please ask the session about the router")).toEqual(["router"]);
    // "più" becomes "piu" after accent removal, which is a stopword.
    expect(words("più veloce")).toEqual(["veloce"]);
  });

  it("drops one-letter tokens but keeps two-letter ones and digits", () => {
    // Single letters are noise ("x", "a"); short names like "ui" or "e2e" must survive.
    expect(words("x ui e2e 42 y")).toEqual(["ui", "e2e", "42"]);
  });

  it("returns an empty list for empty or punctuation-only text", () => {
    expect(words("")).toEqual([]);
    expect(words("  ?!, ... ")).toEqual([]);
  });
});

describe("matchSessions: scoring", () => {
  it("matches by name with 3 points per word plus the whole-name bonus", () => {
    // 1 word of a 1-word name: 3 (name) + 2 (whole name) = 5.
    const r = matchSessions("chiedi a herd lo stato", [session({ id: "s1", name: "Herd" })], { now: NOW });
    expect(r.best?.id).toBe("s1");
    expect(r.best?.score).toBe(5);
    expect(r.best?.reasons).toEqual(["name: herd", "whole name"]);
  });

  it("prefers the session whose whole name is in the command (Router e2e over Router e2e codex)", () => {
    // Both share "router" and "e2e" (6 points each); only "Router e2e" gets the +2 whole-name bonus,
    // which is exactly the margin needed to route instead of asking.
    const sessions = [
      session({ id: "codex", name: "Router e2e codex", lastActivity: NOW - HOUR }),
      session({ id: "plain", name: "Router e2e", lastActivity: NOW - HOUR }),
    ];
    const r = matchSessions("router e2e", sessions, { now: NOW });
    expect(r.best?.id).toBe("plain");
    expect(r.candidates.map((c) => c.id)).toEqual(["plain", "codex"]);
    expect(r.candidates[0].score - r.candidates[1].score).toBe(2);
    expect(r.candidates[1].reasons).not.toContain("whole name");
  });

  it("matches words by prefix only when the shorter one has at least 4 letters", () => {
    // "comp" (4) is a prefix of "companion"; "rou" (3) is too short to count as "router".
    const sessions = [session({ id: "c", name: "Companion" }), session({ id: "r", name: "Router" })];
    expect(matchSessions("comp", sessions, { now: NOW }).best?.id).toBe("c");
    expect(matchSessions("rou", sessions, { now: NOW }).candidates).toEqual([]);
    // The prefix works in both directions: the command word may be the longer one.
    expect(matchSessions("companions", sessions, { now: NOW }).best?.id).toBe("c");
  });

  it("does not prefix-match short words even when one starts with the other", () => {
    // "web" (3 letters) must not be read as "website"; only exact equality counts below 4 letters.
    const r = matchSessions("website", [session({ id: "w", name: "Web" })], { now: NOW });
    expect(r.candidates).toEqual([]);
  });

  it("scores the folder name at 2 points per word", () => {
    // The folder alone (2 per word) needs two words to reach the minimum score of 3.
    const s = session({ id: "f", name: "Altro", cwd: "/home/u/sviluppo/brains-server/" });
    const two = matchSessions("brains server", [s], { now: NOW });
    expect(two.best?.score).toBe(4);
    expect(two.best?.reasons).toEqual(["folder: brains, server"]);
    // One folder word (2 points) is below MIN_SCORE: not a match at all.
    expect(matchSessions("brains", [s], { now: NOW }).candidates).toEqual([]);
  });

  it("does not count a domain folder (companion_domain_*) as the session's folder", () => {
    // Sessions created in the domain root would otherwise score the domain twice (folder + domain).
    const s = session({
      id: "d",
      name: "Varie",
      domain: "edilab",
      domainName: "EDI Lab",
      cwd: "/home/u/companion_domain_edilab",
      lastActivity: NOW - HOUR,
    });
    const r = matchSessions("edilab", [s], { now: NOW });
    // Only the domain (2) and the recency (1): no "folder:" reason.
    expect(r.best?.score).toBe(3);
    expect(r.best?.reasons).toEqual(["domain: EDI Lab", "active today"]);
  });

  it("scores the domain once (2 points) however many of its words the command uses", () => {
    // "edi lab edilab" hits slug and name words, but the domain is one fact: a flat +2.
    const s = session({ id: "d", name: "Report", domain: "edilab", domainName: "EDI Lab Edilab" });
    const r = matchSessions("report edi edilab", [s], { now: NOW });
    // 3 name + 2 whole name + 2 domain.
    expect(r.best?.score).toBe(7);
    expect(r.best?.reasons).toContain("domain: EDI Lab Edilab");
  });

  it("gives +1 for activity in the last day, +0.5 within a week, nothing older", () => {
    const base = { name: "Herd" };
    const r = matchSessions(
      "herd",
      [
        session({ id: "today", ...base, lastActivity: NOW - 2 * HOUR }),
        session({ id: "week", ...base, lastActivity: NOW - 3 * DAY }),
        session({ id: "old", ...base, lastActivity: NOW - 30 * DAY }),
        session({ id: "unknown", ...base, lastActivity: 0 }),
      ],
      { now: NOW },
    );
    const byId = Object.fromEntries(r.candidates.map((c) => [c.id, c]));
    expect(byId.today.score).toBe(6);
    expect(byId.today.reasons).toContain("active today");
    expect(byId.week.score).toBe(5.5);
    expect(byId.week.reasons).not.toContain("active today");
    expect(byId.old.score).toBe(5);
    expect(byId.unknown.score).toBe(5);
  });

  it("does not give the recency bonus to a session that matched nothing", () => {
    // Recency only breaks ties among matches; alone it must not make a session a candidate.
    const r = matchSessions("herd", [session({ id: "busy", name: "Other", lastActivity: NOW - HOUR })], { now: NOW });
    expect(r.candidates).toEqual([]);
    expect(r.best).toBeUndefined();
  });

  it("defaults `now` to the current time", () => {
    // Without opts the recency bonus is computed against Date.now(): a session active a minute ago is "today".
    const r = matchSessions("herd", [session({ id: "h", name: "Herd", lastActivity: Date.now() - 60_000 })]);
    expect(r.best?.reasons).toContain("active today");
  });

  it("returns nothing for a command made only of stopwords", () => {
    const r = matchSessions("chiedi alla sessione", [session({ id: "h", name: "Herd" })], { now: NOW });
    expect(r).toEqual({ candidates: [], domains: [] });
  });
});

describe("matchSessions: agent runs", () => {
  it("never picks an agent run by domain or folder alone", () => {
    // A scheduled run in the named domain is not where a person wants to talk.
    const run = session({ id: "run", name: "Nightly sync", domain: "herd", domainName: "Herd", agentRun: true });
    const r = matchSessions("herd", [run], { now: NOW });
    expect(r.candidates).toEqual([]);
    // The domain is still reported, even though no session matched.
    expect(r.domains).toEqual(["herd"]);
  });

  it("picks an agent run when the command names it", () => {
    const run = session({ id: "run", name: "Nightly sync", agentRun: true });
    const r = matchSessions("nightly sync status", [run], { now: NOW });
    expect(r.best?.id).toBe("run");
  });

  it("zeros an agent run even when a chosen domain gave it the +1", () => {
    // The domain bonus is added before the agent-run check, which must still win.
    const run = session({ id: "run", name: "Nightly", domain: "herd", domainName: "Herd", agentRun: true, cwd: "/x/herd-api" });
    const r = matchSessions("herd api", [run], { now: NOW, domain: "herd" });
    expect(r.candidates).toEqual([]);
  });
});

/**
 * Since 8601cdb the matcher no longer interprets a free-text hint: the router
 * service resolves `domain_hint` (slug, display name or unique partial) to a
 * slug, answers unknown_domain itself when it cannot, and passes the slug as
 * `opts.domain`. The matcher only filters on it exactly. The old word-based
 * tests ("EDI Lab" as hint, stopword-only hint, unknown hint ignored) tested
 * behaviour that was removed on purpose; their replacements are below.
 */
describe("matchSessions: opts.domain", () => {
  const sessions = [
    session({ id: "c-ui", name: "UI work", domain: "companion", domainName: "Companion" }),
    session({ id: "e-ui", name: "UI work", domain: "edilab", domainName: "EDI Lab" }),
  ];

  it("restricts the pool to the given domain slug and adds +1", () => {
    // Without a domain the two "UI work" sessions tie and nothing is routed.
    const none = matchSessions("ui work", sessions, { now: NOW });
    expect(none.best).toBeUndefined();
    expect(none.candidates).toHaveLength(2);

    const r = matchSessions("ui work", sessions, { now: NOW, domain: "edilab" });
    expect(r.best?.id).toBe("e-ui");
    expect(r.candidates.map((c) => c.id)).toEqual(["e-ui"]);
    // 2 name words (6) + whole name (2) + chosen domain (1).
    expect(r.best?.score).toBe(9);
  });

  it("filters by exact slug only: a display name or a partial slug is not a slug", () => {
    // Resolving names is the service's job now; the matcher must not widen
    // or guess, or a resolved "edilab" and a raw "EDI Lab" would behave alike
    // and an unresolved hint could silently route elsewhere.
    expect(matchSessions("ui work", sessions, { now: NOW, domain: "EDI Lab" }).candidates).toEqual([]);
    expect(matchSessions("ui work", sessions, { now: NOW, domain: "edi" }).candidates).toEqual([]);
    expect(matchSessions("ui work", sessions, { now: NOW, domain: "Edilab" }).candidates).toEqual([]);
  });

  it("gives no candidates for a domain with no sessions, instead of searching every domain", () => {
    // Before 8601cdb an unmatched hint fell back to all sessions, so a command
    // meant for one domain could be sent to a same-named session elsewhere.
    const r = matchSessions("ui work", sessions, { now: NOW, domain: "herd" });
    expect(r.candidates).toEqual([]);
    expect("best" in r).toBe(false);
    // The chosen domain is still reported, so the caller can say it is empty.
    expect(r.domains).toEqual(["herd"]);
  });

  it("lets the single session of the chosen domain win by the +1", () => {
    // Domain named in the text (2) + chosen domain (1) = 3 reaches MIN_SCORE:
    // "ask edilab" routes to its only session.
    const r = matchSessions("edilab", sessions, { now: NOW, domain: "edilab" });
    expect(r.best?.id).toBe("e-ui");
    expect(r.best?.score).toBe(3);
  });

  it("does not let the +1 alone reach the minimum score", () => {
    // A command that says nothing about the session (score 0 + 1) must not
    // be routed just because the domain was chosen.
    const r = matchSessions("deploy", sessions, { now: NOW, domain: "edilab" });
    expect(r.candidates).toEqual([]);
  });

  it("reports only the chosen domain in `domains`, even when the text names others", () => {
    // `domains` used to be text matches plus hint words; with a resolved slug
    // it is exactly [slug], so the caller is not told about a domain it ruled out.
    const r = matchSessions("ui work companion", sessions, { now: NOW, domain: "edilab" });
    expect(r.domains).toEqual(["edilab"]);
    expect(r.candidates.map((c) => c.id)).toEqual(["e-ui"]);
  });

  it("treats an empty string as no domain (no filter, no bonus)", () => {
    // The service passes undefined when there is no hint; an empty slug must
    // not filter everything out either.
    const r = matchSessions("ui work", sessions, { now: NOW, domain: "" });
    expect(r.candidates.map((c) => c.score)).toEqual([8, 8]);
    expect(r.domains).toEqual([]);
  });
});

describe("matchSessions: ambiguity, domains, ordering, limit", () => {
  it("returns no best when the leader is ahead by less than 2", () => {
    // 6 vs 5 (one has the recency bonus): too close, so the caller must ask the person.
    const sessions = [
      session({ id: "a", name: "Herd api", lastActivity: NOW - HOUR }),
      session({ id: "b", name: "Herd web" }),
    ];
    const r = matchSessions("herd", sessions, { now: NOW });
    expect(r.best).toBeUndefined();
    expect(r.candidates.map((c) => [c.id, c.score])).toEqual([
      ["a", 4],
      ["b", 3],
    ]);
  });

  it("returns the best when the margin is exactly 2", () => {
    const sessions = [session({ id: "a", name: "Herd" }), session({ id: "b", name: "Herd api" })];
    const r = matchSessions("herd", sessions, { now: NOW });
    // "Herd" = 3 + 2 whole name; "Herd api" = 3.
    expect(r.best?.id).toBe("a");
  });

  it("breaks score ties by most recent activity", () => {
    // Same score (old activity gives no bonus): the more recently used session is listed first.
    const sessions = [
      session({ id: "older", name: "Herd", lastActivity: NOW - 40 * DAY }),
      session({ id: "newer", name: "Herd", lastActivity: NOW - 10 * DAY }),
    ];
    const r = matchSessions("herd", sessions, { now: NOW });
    expect(r.candidates.map((c) => c.id)).toEqual(["newer", "older"]);
    expect(r.best).toBeUndefined();
  });

  it("lists every domain the text names, deduplicated, even with no matching session", () => {
    const sessions = [
      session({ id: "1", name: "Alpha", domain: "companion", domainName: "Companion" }),
      session({ id: "2", name: "Beta", domain: "companion", domainName: "Companion" }),
      session({ id: "3", name: "Gamma", domain: "edilab", domainName: "EDI Lab" }),
      session({ id: "4", name: "Delta", domain: "herd", domainName: "Herd" }),
    ];
    const r = matchSessions("confronta companion e edi lab", sessions, { now: NOW });
    expect(r.domains).toEqual(["companion", "edilab"]);
  });

  it("caps candidates at 5 by default and at `limit` when given, while best still uses all scores", () => {
    const sessions = Array.from({ length: 8 }, (_, i) => session({ id: `s${i}`, name: `Herd ${i}0` }));
    expect(matchSessions("herd", sessions, { now: NOW }).candidates).toHaveLength(5);
    const limited = matchSessions("herd", sessions, { now: NOW, limit: 2 });
    expect(limited.candidates).toHaveLength(2);
    expect(limited.best).toBeUndefined();

    // A clear winner is still found with limit 1, and the runner-up is not hidden from the margin check.
    const withWinner = [session({ id: "w", name: "Herd" }), session({ id: "x", name: "Herd extra" })];
    const one = matchSessions("herd", withWinner, { now: NOW, limit: 1 });
    expect(one.best?.id).toBe("w");
    expect(one.candidates.map((c) => c.id)).toEqual(["w"]);
  });

  it("omits the `best` key entirely when there is no winner", () => {
    // Callers check `"best" in result`; an explicit undefined would serialize differently in JSON tool output.
    const r = matchSessions("nothing", [session({ id: "h", name: "Herd" })], { now: NOW });
    expect("best" in r).toBe(false);
  });
});
