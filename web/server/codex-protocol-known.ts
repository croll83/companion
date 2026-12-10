/**
 * Is a Codex app-server method part of the protocol we know?
 *
 * The adapter deliberately handles only a subset of what Codex can send. Until
 * now anything outside that subset was reported as "protocol drift" and shown
 * to the user as an error — so a perfectly normal notification we simply don't
 * act on (thread/goal/updated, thread/settings/updated, …) produced a red
 * banner on every turn, and each one had to be silenced by hand.
 *
 * Splitting the two cases removes that whole class of false alarms:
 *   - KNOWN to the protocol, unhandled  → informational, log once, stay quiet.
 *   - NOT known                         → real drift: Codex gained something
 *                                         after our snapshot; worth telling the user.
 *
 * Two sources: the list committed with Companion (generated from the CLI it
 * was built against, see `scripts/sync-codex-known-methods.sh`), and the one
 * read at runtime from the CLI actually installed (codex-protocol-runtime.ts),
 * so updating Codex does not turn every new notification into a red banner.
 */
import {
  CODEX_SERVER_NOTIFICATIONS,
  CODEX_SERVER_REQUESTS,
} from "./protocol/codex-known-methods.generated.js";

const NOTIFICATIONS = new Set(CODEX_SERVER_NOTIFICATIONS);
const REQUESTS = new Set(CODEX_SERVER_REQUESTS);

/** Methods the installed CLI declares (set by codex-protocol-runtime.ts). */
let runtime: { notifications: Set<string>; requests: Set<string> } = { notifications: new Set(), requests: new Set() };

export function setRuntimeKnownMethods(methods: { notifications: readonly string[]; requests: readonly string[] }): void {
  runtime = { notifications: new Set(methods.notifications), requests: new Set(methods.requests) };
}

/** A server -> client notification the committed or the installed schema declares. */
export function isKnownServerNotification(method: string): boolean {
  return NOTIFICATIONS.has(method) || runtime.notifications.has(method);
}

/** A server -> client request the committed or the installed schema declares. */
export function isKnownServerRequest(method: string): boolean {
  return REQUESTS.has(method) || runtime.requests.has(method);
}

/** Counts, for the compatibility tests (a truncated generation must not pass). */
export function knownMethodCounts(): { notifications: number; requests: number } {
  return { notifications: NOTIFICATIONS.size, requests: REQUESTS.size };
}
