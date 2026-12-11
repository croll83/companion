import type { StateCreator } from "zustand";
import type { AppState } from "./index.js";
import type { PermissionRequest } from "../types.js";
import type { ElicitationRequestView } from "../api.js";

/** An MCP server's question shown in a session (its server is set to "ask"), until the time it is declined by itself. */
export interface PendingElicitation extends ElicitationRequestView {
  expires_at?: number;
}

export interface PermissionsSlice {
  pendingPermissions: Map<string, Map<string, PermissionRequest>>;
  aiResolvedPermissions: Map<string, Array<{
    request: PermissionRequest;
    behavior: "allow" | "deny";
    reason: string;
    timestamp: number;
  }>>;

  /** MCP elicitations waiting for the user, per session. */
  pendingElicitations: Map<string, PendingElicitation[]>;
  addElicitation: (sessionId: string, request: PendingElicitation) => void;
  removeElicitation: (sessionId: string, requestId: string) => void;

  addPermission: (sessionId: string, perm: PermissionRequest) => void;
  removePermission: (sessionId: string, requestId: string) => void;
  addAiResolvedPermission: (sessionId: string, entry: { request: PermissionRequest; behavior: "allow" | "deny"; reason: string; timestamp: number }) => void;
  clearAiResolvedPermissions: (sessionId: string) => void;
}

export const createPermissionsSlice: StateCreator<AppState, [], [], PermissionsSlice> = (set) => ({
  pendingPermissions: new Map(),
  aiResolvedPermissions: new Map(),
  pendingElicitations: new Map(),

  addElicitation: (sessionId, request) =>
    set((s) => {
      const pendingElicitations = new Map(s.pendingElicitations);
      const list = (pendingElicitations.get(sessionId) ?? []).filter((r) => r.request_id !== request.request_id);
      pendingElicitations.set(sessionId, [...list, request]);
      return { pendingElicitations };
    }),

  removeElicitation: (sessionId, requestId) =>
    set((s) => {
      const list = s.pendingElicitations.get(sessionId);
      if (!list?.some((r) => r.request_id === requestId)) return {};
      const pendingElicitations = new Map(s.pendingElicitations);
      pendingElicitations.set(sessionId, list.filter((r) => r.request_id !== requestId));
      return { pendingElicitations };
    }),

  addPermission: (sessionId, perm) =>
    set((s) => {
      const pendingPermissions = new Map(s.pendingPermissions);
      const sessionPerms = new Map(pendingPermissions.get(sessionId) || []);
      sessionPerms.set(perm.request_id, perm);
      pendingPermissions.set(sessionId, sessionPerms);
      return { pendingPermissions };
    }),

  removePermission: (sessionId, requestId) =>
    set((s) => {
      const pendingPermissions = new Map(s.pendingPermissions);
      const sessionPerms = pendingPermissions.get(sessionId);
      if (sessionPerms) {
        const updated = new Map(sessionPerms);
        updated.delete(requestId);
        pendingPermissions.set(sessionId, updated);
      }
      return { pendingPermissions };
    }),

  addAiResolvedPermission: (sessionId, entry) =>
    set((s) => {
      const aiResolvedPermissions = new Map(s.aiResolvedPermissions);
      const sessionEntries = [...(aiResolvedPermissions.get(sessionId) || []), entry];
      // Keep only the last 50 entries per session to avoid unbounded growth
      if (sessionEntries.length > 50) sessionEntries.splice(0, sessionEntries.length - 50);
      aiResolvedPermissions.set(sessionId, sessionEntries);
      return { aiResolvedPermissions };
    }),

  clearAiResolvedPermissions: (sessionId) =>
    set((s) => {
      const aiResolvedPermissions = new Map(s.aiResolvedPermissions);
      aiResolvedPermissions.delete(sessionId);
      return { aiResolvedPermissions };
    }),
});
