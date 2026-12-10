/**
 * The Codex app-server protocol as the INSTALLED CLI declares it.
 *
 * Companion ships a list of known methods generated from the CLI it was built
 * against. When the CLI is updated (codex-cli-updater.ts) it gains methods:
 * without this module every new notification became a "protocol drift" banner
 * until a new Companion release. Here the installed CLI's own schema
 * (`codex app-server generate-json-schema --experimental`) is read once per
 * CLI version, cached under COMPANION_HOME/codex-protocol/<version>.json, fed
 * to the known-method check, and compared with the committed list to show
 * what the CLI offers that Companion does not use yet.
 */
import { execFile, type ExecFileOptions } from "node:child_process";
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { promisify } from "node:util";
import { COMPANION_HOME } from "./paths.js";
import { getEnrichedPath, resolveBinary } from "./path-resolver.js";
import { setRuntimeKnownMethods } from "./codex-protocol-known.js";
import {
  CODEX_CLIENT_REQUESTS,
  CODEX_KNOWN_VERSION,
  CODEX_SERVER_NOTIFICATIONS,
  CODEX_SERVER_REQUESTS,
} from "./protocol/codex-known-methods.generated.js";

/** Resolved at call time: tests replace node:child_process without execFile. */
const run = (file: string, args: string[], opts: ExecFileOptions): Promise<unknown> => promisify(execFile)(file, args, opts);

export interface CodexProtocolMethods {
  version: string;
  notifications: string[];
  requests: string[];
  clientRequests: string[];
}

/** What the installed CLI offers beyond the list Companion was built against. */
export interface CodexProtocolNews {
  version: string;
  /** The CLI version Companion was built and reviewed against. */
  since: string;
  notifications: string[];
  requests: string[];
  clientRequests: string[];
}

function cacheDir(): string {
  return join(COMPANION_HOME, "codex-protocol");
}

function cachePath(version: string): string {
  return join(cacheDir(), `${version.replace(/[^\w.-]/g, "_")}.json`);
}

/** Method names of one union definition (`ServerNotification`, ...) in a schema bundle. */
export function methodsOf(bundle: unknown, definition: string): string[] {
  const defs = (bundle as { definitions?: Record<string, { oneOf?: unknown[]; anyOf?: unknown[] }> })?.definitions ?? {};
  const variants = defs[definition]?.oneOf ?? defs[definition]?.anyOf ?? [];
  const found = new Set<string>();
  for (const v of variants) {
    const e = (v as { properties?: { method?: { enum?: unknown[] } } })?.properties?.method?.enum ?? [];
    for (const m of e) if (typeof m === "string" && m) found.add(m);
  }
  return [...found].sort();
}

/** The methods of the v1 and v2 bundles together (the same union the sync script makes). */
export function methodsFromBundles(version: string, bundles: unknown[]): CodexProtocolMethods {
  const union = (def: string) => [...new Set(bundles.flatMap((b) => methodsOf(b, def)))].sort();
  return { version, notifications: union("ServerNotification"), requests: union("ServerRequest"), clientRequests: union("ClientRequest") };
}

let current: CodexProtocolMethods | null = null;

/** The installed CLI's methods, once loaded. */
export function runtimeCodexMethods(): CodexProtocolMethods | null {
  return current;
}

function apply(methods: CodexProtocolMethods): CodexProtocolMethods {
  current = methods;
  setRuntimeKnownMethods(methods);
  return methods;
}

export type SchemaGenerator = (bin: string, outDir: string) => Promise<void>;

const generateWithCli: SchemaGenerator = async (bin, outDir) => {
  await run(bin, ["app-server", "generate-json-schema", "--out", outDir, "--experimental"], {
    timeout: 60_000,
    maxBuffer: 16 * 1024 * 1024,
    env: { ...process.env, PATH: getEnrichedPath() },
  });
};

/**
 * Load the methods of a CLI version: from the cache, else from the CLI's
 * schema (written to a scratch folder under COMPANION_HOME, parsed, removed).
 * Null when there is no codex binary or the schema cannot be read: the
 * committed list still applies.
 */
export async function loadCodexProtocol(
  version: string | null,
  opts: { bin?: string | null; generate?: SchemaGenerator } = {},
): Promise<CodexProtocolMethods | null> {
  if (!version) return null;
  if (current?.version === version) return current;
  try {
    const cached = JSON.parse(readFileSync(cachePath(version), "utf-8")) as CodexProtocolMethods;
    if (cached.version === version && cached.notifications?.length) return apply(cached);
  } catch {
    /* not cached yet */
  }
  const bin = opts.bin === undefined ? resolveBinary("codex") : opts.bin;
  if (!bin) return null;
  mkdirSync(cacheDir(), { recursive: true });
  const scratch = mkdtempSync(join(cacheDir(), "schema-"));
  try {
    await (opts.generate ?? generateWithCli)(bin, scratch);
    const bundles = ["codex_app_server_protocol.schemas.json", "codex_app_server_protocol.v2.schemas.json"].flatMap((f) => {
      try {
        return [JSON.parse(readFileSync(join(scratch, f), "utf-8"))];
      } catch {
        return [];
      }
    });
    const methods = methodsFromBundles(version, bundles);
    if (!methods.notifications.length) return null;
    writeFileSync(cachePath(version), `${JSON.stringify(methods, null, 2)}\n`);
    return apply(methods);
  } catch (err) {
    console.warn(`[codex-protocol] could not read the schema of codex ${version}:`, err instanceof Error ? err.message : err);
    return null;
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}

/** What the installed CLI declares beyond the committed list. */
export function codexProtocolNews(methods: CodexProtocolMethods | null = current): CodexProtocolNews | null {
  if (!methods) return null;
  const minus = (a: string[], b: readonly string[]) => {
    const known = new Set(b);
    return a.filter((m) => !known.has(m));
  };
  return {
    version: methods.version,
    since: CODEX_KNOWN_VERSION,
    notifications: minus(methods.notifications, CODEX_SERVER_NOTIFICATIONS),
    requests: minus(methods.requests, CODEX_SERVER_REQUESTS),
    clientRequests: minus(methods.clientRequests, CODEX_CLIENT_REQUESTS),
  };
}

/** Forget the loaded methods (tests). */
export function resetCodexProtocol(): void {
  current = null;
  setRuntimeKnownMethods({ notifications: [], requests: [] });
}
