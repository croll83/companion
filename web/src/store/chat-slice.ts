import type { StateCreator } from "zustand";
import type { AppState } from "./index.js";
import type { ChatMessage } from "../types.js";

export interface ChatSlice {
  messages: Map<string, ChatMessage[]>;
  streaming: Map<string, string>;
  streamingStartedAt: Map<string, number>;
  streamingOutputTokens: Map<string, number>;

  appendMessage: (sessionId: string, msg: ChatMessage) => void;
  setMessages: (sessionId: string, msgs: ChatMessage[]) => void;
  /** Where the loaded window starts in the session's full history, and its size. */
  historyWindow: Map<string, { startIndex: number; total: number }>;
  setHistoryWindow: (sessionId: string, startIndex: number, total: number) => void;
  updateLastAssistantMessage: (sessionId: string, updater: (msg: ChatMessage) => ChatMessage) => void;
  setStreaming: (sessionId: string, text: string | null) => void;
  setStreamingStats: (sessionId: string, stats: { startedAt?: number; outputTokens?: number } | null) => void;

  promptSuggestions: Map<string, string[]>;
  setPromptSuggestions: (sessionId: string, suggestions: string[]) => void;
  clearPromptSuggestions: (sessionId: string) => void;

  /** Side questions ("/btw") of each session, oldest first; not part of the conversation. */
  sideQuestions: Map<string, SideQuestion[]>;
  addSideQuestion: (sessionId: string, id: string, question: string) => void;
  appendSideQuestionDelta: (sessionId: string, id: string, delta: string) => void;
  finishSideQuestion: (sessionId: string, id: string, result: { answer?: string; error?: string }) => void;
  clearSideQuestions: (sessionId: string) => void;

  /** Passages of the assistant's answers picked with "Quote", waiting for the session's composer to take them. */
  quoteDrafts: Map<string, string[]>;
  addQuote: (sessionId: string, text: string) => void;
  clearQuotes: (sessionId: string) => void;
}

export interface SideQuestion {
  id: string;
  question: string;
  /** The answer so far (streamed by Codex) or final. */
  answer: string;
  status: "pending" | "done" | "error";
  error?: string;
}

/** Side questions kept per session (the oldest drop off). */
const MAX_SIDE_QUESTIONS = 10;

export const createChatSlice: StateCreator<AppState, [], [], ChatSlice> = (set) => ({
  messages: new Map(),
  streaming: new Map(),
  streamingStartedAt: new Map(),
  streamingOutputTokens: new Map(),

  appendMessage: (sessionId, msg) =>
    set((s) => {
      const existing = s.messages.get(sessionId) || [];
      // Deduplicate: skip if a message with same ID already exists
      if (msg.id && existing.some((m) => m.id === msg.id)) {
        return s;
      }
      const messages = new Map(s.messages);
      messages.set(sessionId, [...existing, msg]);
      return { messages };
    }),

  historyWindow: new Map(),

  setHistoryWindow: (sessionId, startIndex, total) =>
    set((s) => {
      const historyWindow = new Map(s.historyWindow);
      historyWindow.set(sessionId, { startIndex, total });
      return { historyWindow };
    }),

  setMessages: (sessionId, msgs) =>
    set((s) => {
      const messages = new Map(s.messages);
      messages.set(sessionId, msgs);
      return { messages };
    }),

  updateLastAssistantMessage: (sessionId, updater) =>
    set((s) => {
      const messages = new Map(s.messages);
      const list = [...(messages.get(sessionId) || [])];
      for (let i = list.length - 1; i >= 0; i--) {
        if (list[i].role === "assistant") {
          list[i] = updater(list[i]);
          break;
        }
      }
      messages.set(sessionId, list);
      return { messages };
    }),

  setStreaming: (sessionId, text) =>
    set((s) => {
      const streaming = new Map(s.streaming);
      if (text === null) {
        streaming.delete(sessionId);
      } else {
        streaming.set(sessionId, text);
      }
      return { streaming };
    }),

  setStreamingStats: (sessionId, stats) =>
    set((s) => {
      const streamingStartedAt = new Map(s.streamingStartedAt);
      const streamingOutputTokens = new Map(s.streamingOutputTokens);
      if (stats === null) {
        streamingStartedAt.delete(sessionId);
        streamingOutputTokens.delete(sessionId);
      } else {
        if (stats.startedAt !== undefined) streamingStartedAt.set(sessionId, stats.startedAt);
        if (stats.outputTokens !== undefined) streamingOutputTokens.set(sessionId, stats.outputTokens);
      }
      return { streamingStartedAt, streamingOutputTokens };
    }),

  promptSuggestions: new Map(),

  setPromptSuggestions: (sessionId, suggestions) =>
    set((s) => {
      const promptSuggestions = new Map(s.promptSuggestions);
      promptSuggestions.set(sessionId, suggestions);
      return { promptSuggestions };
    }),

  clearPromptSuggestions: (sessionId) =>
    set((s) => {
      const promptSuggestions = new Map(s.promptSuggestions);
      promptSuggestions.delete(sessionId);
      return { promptSuggestions };
    }),

  quoteDrafts: new Map(),

  addQuote: (sessionId, text) =>
    set((s) => {
      const quoteDrafts = new Map(s.quoteDrafts);
      quoteDrafts.set(sessionId, [...(s.quoteDrafts.get(sessionId) ?? []), text]);
      return { quoteDrafts };
    }),

  clearQuotes: (sessionId) =>
    set((s) => {
      if (!s.quoteDrafts.has(sessionId)) return s;
      const quoteDrafts = new Map(s.quoteDrafts);
      quoteDrafts.delete(sessionId);
      return { quoteDrafts };
    }),

  sideQuestions: new Map(),

  addSideQuestion: (sessionId, id, question) =>
    set((s) => {
      const sideQuestions = new Map(s.sideQuestions);
      const list = [...(sideQuestions.get(sessionId) ?? []), { id, question, answer: "", status: "pending" as const }];
      sideQuestions.set(sessionId, list.slice(-MAX_SIDE_QUESTIONS));
      return { sideQuestions };
    }),

  appendSideQuestionDelta: (sessionId, id, delta) =>
    set((s) => {
      const list = s.sideQuestions.get(sessionId);
      if (!list?.some((q) => q.id === id && q.status === "pending")) return {};
      const sideQuestions = new Map(s.sideQuestions);
      sideQuestions.set(sessionId, list.map((q) => (q.id === id ? { ...q, answer: q.answer + delta } : q)));
      return { sideQuestions };
    }),

  finishSideQuestion: (sessionId, id, result) =>
    set((s) => {
      const list = s.sideQuestions.get(sessionId);
      if (!list?.some((q) => q.id === id)) return {};
      const sideQuestions = new Map(s.sideQuestions);
      sideQuestions.set(sessionId, list.map((q) => (q.id !== id ? q
        : result.error ? { ...q, status: "error" as const, error: result.error }
        : { ...q, status: "done" as const, answer: result.answer ?? q.answer })));
      return { sideQuestions };
    }),

  clearSideQuestions: (sessionId) =>
    set((s) => {
      const sideQuestions = new Map(s.sideQuestions);
      sideQuestions.delete(sessionId);
      return { sideQuestions };
    }),
});
