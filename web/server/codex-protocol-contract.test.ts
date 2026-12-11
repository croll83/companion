import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { CODEX_APPROVAL_POLICY } from "./codex-adapter.js";

function readSnapshot(relativePath: string): string {
  return readFileSync(resolve(process.cwd(), relativePath), "utf-8");
}

function extractMethods(tsSource: string): string[] {
  const methods = [...tsSource.matchAll(/"method": "([^"]+)"/g)].map((m) => m[1]);
  return Array.from(new Set(methods));
}

describe("Codex protocol compatibility (offline snapshot)", () => {
  it("includes all Codex notifications handled by codex-adapter", () => {
    const serverNotification = readSnapshot("server/protocol/codex-upstream/ServerNotification.ts.txt");
    const methods = extractMethods(serverNotification);

    for (const method of [
      "item/started",
      "item/agentMessage/delta",
      "item/commandExecution/outputDelta",
      "item/fileChange/outputDelta",
      "item/reasoning/textDelta",
      "item/reasoning/summaryTextDelta",
      "item/reasoning/summaryPartAdded",
      "item/mcpToolCall/progress",
      "item/plan/delta",
      "item/completed",
      "rawResponseItem/completed",
      "turn/started",
      "turn/completed",
      "turn/plan/updated",
      "turn/diff/updated",
      "thread/started",
      "thread/tokenUsage/updated",
      "account/updated",
      "account/rateLimits/updated",
      "account/login/completed",
    ]) {
      expect(methods).toContain(method);
    }
  });

  it("includes all client methods used by codex-adapter", () => {
    const clientRequest = readSnapshot("server/protocol/codex-upstream/ClientRequest.ts.txt");
    const methods = extractMethods(clientRequest);

    for (const method of [
      "initialize",
      "thread/start",
      "thread/resume",
      "thread/fork",
      "turn/start",
      "turn/interrupt",
      "account/rateLimits/read",
    ]) {
      expect(methods).toContain(method);
    }
  });

  it("includes the client initialized notification used by codex-adapter", () => {
    const clientNotification = readSnapshot("server/protocol/codex-upstream/ClientNotification.ts.txt");
    const methods = extractMethods(clientNotification);
    expect(methods).toContain("initialized");
  });

  it("includes all server requests handled by codex-adapter", () => {
    const serverRequest = readSnapshot("server/protocol/codex-upstream/ServerRequest.ts.txt");
    const methods = extractMethods(serverRequest);

    for (const method of [
      "item/commandExecution/requestApproval",
      "item/fileChange/requestApproval",
      "item/tool/requestUserInput",
      "item/tool/call",
      "applyPatchApproval",
      "execCommandApproval",
      "account/chatgptAuthTokens/refresh",
    ]) {
      expect(methods).toContain(method);
    }
  });

  it("keeps DynamicToolCallParams shape expected by the adapter", () => {
    const paramsType = readSnapshot("server/protocol/codex-upstream/v2/DynamicToolCallParams.ts.txt");
    for (const field of ["threadId", "turnId", "callId", "tool", "arguments"]) {
      expect(paramsType).toContain(`${field}:`);
    }
  });

  // Agent "fork" runs call thread/fork with these fields (codex-adapter
  // forkThread) and read the new thread id from the response.
  it("keeps ThreadForkParams shape expected by the adapter", () => {
    const paramsType = readSnapshot("server/protocol/codex-upstream/v2/ThreadForkParams.ts.txt");
    for (const field of ["threadId", "model?", "cwd?", "approvalPolicy?", "sandbox?", "developerInstructions?", "excludeTurns?"]) {
      expect(paramsType).toContain(`${field}:`);
    }
  });

  // turn/start's sandboxPolicy keeps sandboxed agents in their sandbox on
  // every turn (codex-adapter mapSandboxPolicyObject sends these fields).
  it("keeps the SandboxPolicy variants the adapter sends", () => {
    const policyType = readSnapshot("server/protocol/codex-upstream/v2/SandboxPolicy.ts.txt");
    expect(policyType).toContain('{ "type": "dangerFullAccess" }');
    expect(policyType).toMatch(
      /\{ "type": "workspaceWrite", writableRoots: Array<AbsolutePathBuf>, networkAccess: boolean, excludeTmpdirEnvVar: boolean, excludeSlashTmp: boolean, \}/,
    );
  });

  it("keeps ThreadForkResponse shape expected by the adapter", () => {
    const responseType = readSnapshot("server/protocol/codex-upstream/v2/ThreadForkResponse.ts.txt");
    expect(responseType).toContain("thread: Thread");
  });

  it("keeps DynamicToolCallResponse shape expected by the adapter", () => {
    const responseType = readSnapshot("server/protocol/codex-upstream/v2/DynamicToolCallResponse.ts.txt");
    expect(responseType).toContain("contentItems:");
    expect(responseType).toContain("success: boolean");
  });
});

// MCP elicitations: with approvalPolicy "never" Codex declined them by
// itself; the granular policy forwards them (mcpServer/elicitation/request)
// and Companion answers {action, content}. Checked against an excerpt of the
// schema of codex-cli 0.177.1.
describe("Codex MCP elicitation contract", () => {
  const schema = JSON.parse(readFileSync(resolve(process.cwd(), "server/protocol/codex-upstream/elicitation.schema.json.txt"), "utf-8"));

  it("reads the request fields the adapter uses", () => {
    const params = schema.McpServerElicitationRequestParams;
    expect(params.required).toEqual(expect.arrayContaining(["serverName", "threadId"]));
    const variants = params.oneOf as { properties: Record<string, { enum?: string[] }> }[];
    const modes = variants.flatMap((v) => v.properties.mode?.enum ?? []);
    expect(modes).toEqual(expect.arrayContaining(["form", "url", "openai/form", "openaiForm"]));
    const form = variants.find((v) => v.properties.mode?.enum?.includes("form"))!;
    expect(Object.keys(form.properties)).toEqual(expect.arrayContaining(["message", "requestedSchema", "_meta"]));
  });

  it("answers {action, content} with the actions Codex accepts", () => {
    expect(schema.McpServerElicitationAction.enum).toEqual(["accept", "decline", "cancel"]);
    expect(schema.McpServerElicitationRequestResponse.required).toEqual(["action"]);
    expect(Object.keys(schema.McpServerElicitationRequestResponse.properties)).toEqual(expect.arrayContaining(["action", "content"]));
  });

  it("accepts the granular approval policy Companion sends", () => {
    const granular = (schema.AskForApproval.oneOf as { properties?: { granular?: { properties: Record<string, unknown>; required: string[] } } }[])
      .find((v) => v.properties?.granular)!.properties!.granular!;
    for (const key of Object.keys(CODEX_APPROVAL_POLICY.granular)) expect(granular.properties).toHaveProperty(key);
    for (const key of granular.required) expect(CODEX_APPROVAL_POLICY.granular).toHaveProperty(key);
  });
});

