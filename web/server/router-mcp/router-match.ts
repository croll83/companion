/**
 * route_command's guess: which session a free-text command is about.
 *
 * Deliberately simple and explainable: words of the command are matched
 * against each session's name, folder and domain, with a small bonus for
 * recent activity. It routes only on a clear winner; anything close returns
 * the candidates, so the caller asks the person instead of guessing.
 */

export interface MatchableSession {
  id: string;
  name: string;
  domain: string;
  domainName: string;
  cwd: string;
  /** ms epoch of the last message, 0 if unknown. */
  lastActivity: number;
  /** A scheduled or webhook agent run: never picked unless named. */
  agentRun: boolean;
}

export interface ScoredSession {
  id: string;
  score: number;
  reasons: string[];
}

export interface MatchResult {
  /** The session to use, when one clearly wins. */
  best?: ScoredSession;
  /** Close contenders (best included), most likely first. */
  candidates: ScoredSession[];
  /** Domains the text names, even when no session in them matched. */
  domains: string[];
}

/** Scores below this are not a match at all. */
const MIN_SCORE = 3;
/** The winner must lead the runner-up by this much. */
const MIN_MARGIN = 2;
const DAY = 86_400_000;

// Words that say nothing about which session is meant (Italian and English).
const STOPWORDS = new Set([
  "a", "ad", "al", "alla", "alle", "allo", "ai", "agli", "anche", "che", "chi", "con", "cosa", "come", "da", "dal", "dalla",
  "dei", "del", "della", "delle", "di", "e", "ed", "fa", "fai", "gli", "ha", "hai", "il", "in", "io", "la", "le", "lo", "ma",
  "mi", "ne", "nel", "nella", "non", "o", "per", "piu", "puoi", "se", "si", "su", "sul", "sulla", "ti", "tu", "un", "una",
  "uno", "vai", "e'", "chiedi", "di'", "dici", "dire", "scrivi", "manda", "sessione", "sessioni", "dominio",
  "the", "an", "and", "or", "to", "of", "on", "for", "with", "is", "it", "this", "that", "be", "do", "ask", "tell", "say",
  "send", "please", "session", "domain", "about", "what", "how", "can", "you", "me", "my",
]);

/** Lowercase words without accents, stopwords or one-letter noise. */
export function words(text: string): string[] {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 2 && !STOPWORDS.has(w));
}

/** Same word, or one is a prefix (4+ letters) of the other: "companion" ~ "companions". */
function sameWord(a: string, b: string): boolean {
  if (a === b) return true;
  const [short, long] = a.length <= b.length ? [a, b] : [b, a];
  return short.length >= 4 && long.startsWith(short);
}

function overlap(query: string[], target: string[]): string[] {
  return query.filter((q) => target.some((t) => sameWord(q, t)));
}

function lastSegment(path: string): string {
  const parts = path.split("/").filter(Boolean);
  return parts[parts.length - 1] ?? "";
}

function scoreSession(query: string[], s: MatchableSession, now: number): ScoredSession {
  const reasons: string[] = [];
  let score = 0;
  const nameWords = words(s.name);
  const byName = overlap(query, nameWords);
  if (byName.length) {
    score += 3 * byName.length;
    reasons.push(`name: ${byName.join(", ")}`);
    // Every word of the name is in the command: "router e2e" means "Router e2e", not "Router e2e codex".
    if (nameWords.every((n) => query.some((q) => sameWord(q, n)))) {
      score += 2;
      reasons.push("whole name");
    }
  }
  // The folder's own name, not the domain folder it sits in (that would double the domain score).
  const folder = lastSegment(s.cwd);
  const byFolder = folder.startsWith("companion_domain_") ? [] : overlap(query, words(folder));
  if (byFolder.length) {
    score += 2 * byFolder.length;
    reasons.push(`folder: ${byFolder.join(", ")}`);
  }
  const byDomain = overlap(query, words(`${s.domain} ${s.domainName}`));
  if (byDomain.length) {
    score += 2;
    reasons.push(`domain: ${s.domainName}`);
  }
  if (score > 0 && s.lastActivity > 0) {
    const age = now - s.lastActivity;
    if (age < DAY) {
      score += 1;
      reasons.push("active today");
    } else if (age < 7 * DAY) {
      score += 0.5;
    }
  }
  return { id: s.id, score, reasons };
}

/**
 * Rank `sessions` for `text`. `domainHint` (slug or name) restricts the
 * search to that domain when it names one.
 */
export function matchSessions(
  text: string,
  sessions: MatchableSession[],
  opts: { domainHint?: string; now?: number; limit?: number } = {},
): MatchResult {
  const now = opts.now ?? Date.now();
  const query = words(text);
  const hint = opts.domainHint ? words(opts.domainHint) : [];

  let pool = sessions;
  if (hint.length) {
    const inDomain = sessions.filter((s) => overlap(hint, words(`${s.domain} ${s.domainName}`)).length > 0);
    if (inDomain.length) pool = inDomain;
  }

  const domainSet = new Map<string, string>();
  for (const s of sessions) domainSet.set(s.domain, s.domainName);
  const domains = [...domainSet.entries()]
    .filter(([slug, name]) => overlap([...query, ...hint], words(`${slug} ${name}`)).length > 0)
    .map(([slug]) => slug);

  const scored = pool
    .map((s) => {
      const r = scoreSession(query, s, now);
      // A domain hint already chose the domain: count it, so its single session can win.
      if (hint.length && pool !== sessions) r.score += 1;
      // Agent runs only when the command names them, never as a by-domain guess.
      if (s.agentRun && !r.reasons.some((x) => x.startsWith("name:"))) r.score = 0;
      return r;
    })
    .filter((r) => r.score >= MIN_SCORE)
    .sort((a, b) => b.score - a.score || (lastActivityOf(sessions, b.id) - lastActivityOf(sessions, a.id)));

  const candidates = scored.slice(0, opts.limit ?? 5);
  const [top, second] = scored;
  const best = top && (!second || top.score - second.score >= MIN_MARGIN) ? top : undefined;
  return { ...(best ? { best } : {}), candidates, domains };
}

function lastActivityOf(sessions: MatchableSession[], id: string): number {
  return sessions.find((s) => s.id === id)?.lastActivity ?? 0;
}
