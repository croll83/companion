import { useState, useRef, useEffect, useLayoutEffect, useCallback, useMemo } from "react";
import { appendQuotes, isQuoteLine } from "../utils/quote.js";
import { QuoteHighlight, DRAFT_TEXT_CLASS } from "./QuoteHighlight.js";
import { useStore } from "../store.js";
import { createClientMessageId, sendToSession } from "../ws.js";
import { CLAUDE_MODES, CODEX_MODES } from "../utils/backends.js";
import { api, type SavedPrompt } from "../api.js";
import type { ModeOption } from "../utils/backends.js";
import { ModelSwitcher } from "./ModelSwitcher.js";
import { EffortSwitcher } from "./EffortSwitcher.js";
import { UltracodeToggle } from "./UltracodeToggle.js";
import { MentionMenu } from "./MentionMenu.js";
import { useMentionMenu } from "../utils/use-mention-menu.js";

import { attachmentsBytes, readAttachments, type ImageAttachment } from "../utils/image.js";
import { SideQuestionPanel, sideQuestionText } from "./SideQuestionPanel.js";

/** Stable reference to avoid infinite re-renders in Zustand selectors. */
const emptyStringArray: string[] = [];

interface CommandItem {
  name: string;
  type: "command" | "skill";
}

export function Composer({ sessionId }: { sessionId: string }) {
  const [text, setText] = useState("");
  const [images, setImages] = useState<ImageAttachment[]>([]);
  // Picked or pasted images still being scaled down: sending waits for them.
  const [preparing, setPreparing] = useState(0);
  // The side question panel (btw button): open with its own field.
  const [sideOpen, setSideOpen] = useState(false);
  // Files left out of the last pick (too large), said under the previews.
  const [attachError, setAttachError] = useState("");
  const [slashMenuOpen, setSlashMenuOpen] = useState(false);
  const [slashMenuIndex, setSlashMenuIndex] = useState(0);
  const [savePromptOpen, setSavePromptOpen] = useState(false);
  const [savePromptName, setSavePromptName] = useState("");
  const [savePromptScope, setSavePromptScope] = useState<"global" | "project">("global");
  const [savePromptError, setSavePromptError] = useState<string | null>(null);
  const [caretPos, setCaretPos] = useState(0);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const highlightRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const pendingSelectionRef = useRef<number | null>(null);
  const cliConnected = useStore((s) => s.cliConnected);
  const sessionData = useStore((s) => s.sessions.get(sessionId));
  const previousMode = useStore((s) => s.previousPermissionMode.get(sessionId) || "acceptEdits");

  const isConnected = cliConnected.get(sessionId) ?? false;
  const currentMode = sessionData?.permissionMode || "acceptEdits";
  const isPlan = currentMode === "plan";
  const isCodex = sessionData?.backend_type === "codex";
  const modes: ModeOption[] = isCodex ? CODEX_MODES : CLAUDE_MODES;
  const modeLabel = modes.find((m) => m.value === currentMode)?.label?.toLowerCase() || currentMode;

  const mention = useMentionMenu({
    text,
    caretPos,
    cwd: sessionData?.cwd,
    enabled: !slashMenuOpen,
  });

  // Build command list from session data. The CLI lists every skill in BOTH
  // slash_commands and skills, so a name that is a skill is shown once, as a skill.
  const allCommands = useMemo<CommandItem[]>(() => {
    const cmds: CommandItem[] = [];
    const skillNames = new Set(sessionData?.skills ?? []);
    if (sessionData?.slash_commands) {
      for (const cmd of new Set(sessionData.slash_commands)) {
        if (!skillNames.has(cmd)) cmds.push({ name: cmd, type: "command" });
      }
    }
    if (sessionData?.skills) {
      for (const skill of skillNames) {
        cmds.push({ name: skill, type: "skill" });
      }
    }
    return cmds;
  }, [sessionData?.slash_commands, sessionData?.skills]);

  // Filter commands based on what the user typed after /
  const filteredCommands = useMemo(() => {
    if (!slashMenuOpen) return [];
    // Extract the slash query: text starts with / and we match the part after /
    const match = text.match(/^\/(\S*)$/);
    if (!match) return [];
    const query = match[1].toLowerCase();
    if (query === "") return allCommands;
    return allCommands.filter((cmd) => cmd.name.toLowerCase().includes(query));
  }, [text, slashMenuOpen, allCommands]);

  // Open/close slash menu based on text
  useEffect(() => {
    const shouldOpen = text.startsWith("/") && /^\/\S*$/.test(text) && allCommands.length > 0;
    if (shouldOpen && !slashMenuOpen) {
      setSlashMenuOpen(true);
      setSlashMenuIndex(0);
    } else if (!shouldOpen && slashMenuOpen) {
      setSlashMenuOpen(false);
    }
  }, [text, allCommands.length, slashMenuOpen]);

  // Keep slash menu selected index in bounds
  useEffect(() => {
    if (slashMenuIndex >= filteredCommands.length) {
      setSlashMenuIndex(Math.max(0, filteredCommands.length - 1));
    }
  }, [filteredCommands.length, slashMenuIndex]);

  // Scroll slash menu selected item into view
  useEffect(() => {
    if (!menuRef.current || !slashMenuOpen) return;
    const items = menuRef.current.querySelectorAll("[data-cmd-index]");
    const selected = items[slashMenuIndex];
    if (selected) {
      selected.scrollIntoView({ block: "nearest" });
    }
  }, [slashMenuIndex, slashMenuOpen]);

  useEffect(() => {
    if (pendingSelectionRef.current === null || !textareaRef.current) return;
    const next = pendingSelectionRef.current;
    textareaRef.current.setSelectionRange(next, next);
    pendingSelectionRef.current = null;
  }, [text]);

  // Passages picked with "Quote" in the chat (QuoteSelectionButton): added to
  // the draft as blockquotes, the caret after them for the comment.
  const hasQuote = text.split("\n").some(isQuoteLine);
  // The colored copy shows the lines the textarea shows: copy its scroll
  // after every render, before paint. onScroll alone misses the copy
  // appearing on an already scrolled draft (a "> " typed at the end).
  useLayoutEffect(() => {
    const mirror = highlightRef.current;
    const ta = textareaRef.current;
    if (mirror && ta && mirror.scrollTop !== ta.scrollTop) mirror.scrollTop = ta.scrollTop;
  });
  const queuedQuotes = useStore((s) => s.quoteDrafts.get(sessionId));
  useEffect(() => {
    if (!queuedQuotes?.length) return;
    useStore.getState().clearQuotes(sessionId);
    const next = appendQuotes(text, queuedQuotes);
    pendingSelectionRef.current = next.length;
    setText(next);
    setCaretPos(next.length);
    const ta = textareaRef.current;
    if (ta) {
      ta.focus();
      requestAnimationFrame(() => {
        ta.style.height = "auto";
        ta.style.height = Math.min(ta.scrollHeight, 200) + "px";
        ta.scrollTop = ta.scrollHeight;
      });
    }
    // Runs when quotes arrive and reads the draft of that moment (not on every keystroke).
  }, [queuedQuotes, sessionId]);

  const selectCommand = useCallback((cmd: CommandItem) => {
    setText(`/${cmd.name} `);
    setSlashMenuOpen(false);
    textareaRef.current?.focus();
  }, []);

  const selectPrompt = useCallback((prompt: SavedPrompt) => {
    const result = mention.selectPrompt(prompt);
    pendingSelectionRef.current = result.nextCursor;
    setText(result.nextText);
    mention.setMentionMenuOpen(false);
    setCaretPos(result.nextCursor);
    textareaRef.current?.focus();
    // Auto-resize textarea after prompt insertion
    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
      textareaRef.current.style.height = Math.min(textareaRef.current.scrollHeight, 200) + "px";
    }
  }, [mention]);

  /**
   * "/btw <question>": a side question, answered from the session's context
   * without entering the conversation or stopping the agent. Earlier answered
   * side questions go along so a follow-up works.
   */
  function askSideQuestion(question: string) {
    const store = useStore.getState();
    const history = (store.sideQuestions.get(sessionId) ?? [])
      .filter((q) => q.status === "done" && q.answer)
      .map((q) => ({ question: q.question, response: q.answer }));
    const id = createClientMessageId();
    store.addSideQuestion(sessionId, id, question);
    sendToSession(sessionId, { type: "side_question", request_id: id, question, ...(history.length ? { history } : {}) });
    setSideOpen(true);
  }

  function handleSend() {
    const msg = text.trim();
    if (!msg || !isConnected || preparing > 0) return;
    // "/btw <question>" in the main field: a shortcut to the side question panel.
    const side = sideQuestionText(msg);
    if (side !== null) {
      if (side) askSideQuestion(side);
      else setSideOpen(true);
      setText("");
      if (textareaRef.current) textareaRef.current.style.height = "auto";
      return;
    }
    const clientMsgId = createClientMessageId();

    sendToSession(sessionId, {
      type: "user_message",
      content: msg,
      session_id: sessionId,
      images: images.length > 0 ? images.map((img) => ({ media_type: img.mediaType, data: img.base64, name: img.name })) : undefined,
      client_msg_id: clientMsgId,
    });

    useStore.getState().appendMessage(sessionId, {
      id: clientMsgId,
      role: "user",
      content: msg,
      images: images.length > 0 ? images.map((img) => ({ media_type: img.mediaType, data: img.base64, name: img.name })) : undefined,
      timestamp: Date.now(),
    });

    setText("");
    setImages([]);
    setAttachError("");
    setSlashMenuOpen(false);
    mention.setMentionMenuOpen(false);

    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
    }
    textareaRef.current?.focus();
  }

  // Detect if we're on a mobile device
  const isMobile = () => {
    return /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);
  };

  function handleKeyDown(e: React.KeyboardEvent) {
    // Slash menu navigation
    if (slashMenuOpen && filteredCommands.length > 0) {
      if (e.key === "ArrowDown") {
        e.preventDefault();
        setSlashMenuIndex((i) => (i + 1) % filteredCommands.length);
        return;
      }
      if (e.key === "ArrowUp") {
        e.preventDefault();
        setSlashMenuIndex((i) => (i - 1 + filteredCommands.length) % filteredCommands.length);
        return;
      }
      if (e.key === "Tab" && !e.shiftKey) {
        e.preventDefault();
        selectCommand(filteredCommands[slashMenuIndex]);
        return;
      }
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        selectCommand(filteredCommands[slashMenuIndex]);
        return;
      }
      if (e.key === "Escape") {
        e.preventDefault();
        setSlashMenuOpen(false);
        return;
      }
    }

    // @ prompt menu: Escape/arrows/Tab, and Enter only for an explicit pick
    // (navigated or exact name). Anything else falls through, so a message
    // ending in "@something" still sends.
    if (mention.handleMentionKeyDown(e, selectPrompt)) return;

    if (e.key === "Tab" && e.shiftKey) {
      e.preventDefault();
      toggleMode();
      return;
    }
    // Enter behavior: Mobile vs Desktop
    if (e.key === "Enter") {
      if (isMobile()) {
        // On mobile: Enter creates newline (don't preventDefault), only send with button
        return;
      } else {
        // On desktop: Enter sends (unless Shift is held for newline)
        if (!e.shiftKey) {
          e.preventDefault();
          handleSend();
        }
      }
    }
  }

  function handleInput(e: React.ChangeEvent<HTMLTextAreaElement>) {
    setText(e.target.value);
    setCaretPos(e.target.selectionStart ?? e.target.value.length);
    const ta = e.target;
    ta.style.height = "auto";
    ta.style.height = Math.min(ta.scrollHeight, 200) + "px";
  }

  function syncCaret() {
    if (!textareaRef.current) return;
    setCaretPos(textareaRef.current.selectionStart ?? 0);
  }

  function handleInterrupt() {
    sendToSession(sessionId, { type: "interrupt" });
  }

  /** Add picked or pasted files, any type: images are scaled down first (utils/image.ts). */
  async function addAttachments(files: File[]) {
    setPreparing((n) => n + 1);
    setAttachError("");
    try {
      const { attachments, rejected } = await readAttachments(files, {
        fallbackName: (f) => `pasted-${Date.now()}.${(f.type.split("/")[1] || "bin").replace(/[^\w]/g, "")}`,
        alreadyBytes: attachmentsBytes(images),
      });
      setImages((prev) => [...prev, ...attachments]);
      if (rejected.length) setAttachError(`Not attached: ${rejected.join("; ")}`);
    } finally {
      setPreparing((n) => n - 1);
    }
  }

  async function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const files = e.target.files ? Array.from(e.target.files) : [];
    e.target.value = "";
    if (files.length) await addAttachments(files);
  }

  function removeImage(index: number) {
    setImages((prev) => prev.filter((_, i) => i !== index));
  }

  async function handlePaste(e: React.ClipboardEvent) {
    const items = e.clipboardData?.items;
    if (!items) return;
    const files = Array.from(items)
      .filter((item) => item.kind === "file")
      .map((item) => item.getAsFile())
      .filter((f): f is File => !!f);
    if (files.length === 0) return;
    e.preventDefault();
    await addAttachments(files);
  }

  function toggleMode() {
    if (!isConnected) return;
    const store = useStore.getState();
    if (!isPlan) {
      store.setPreviousPermissionMode(sessionId, currentMode);
      sendToSession(sessionId, { type: "set_permission_mode", mode: "plan" });
      store.updateSession(sessionId, { permissionMode: "plan" });
    } else {
      const restoreMode = previousMode || (isCodex ? "bypassPermissions" : "acceptEdits");
      sendToSession(sessionId, { type: "set_permission_mode", mode: restoreMode });
      store.updateSession(sessionId, { permissionMode: restoreMode });
    }
  }

  async function handleCreatePrompt() {
    const content = text.trim();
    const name = savePromptName.trim();
    if (!content || !name) return;
    if (savePromptScope === "project" && !sessionData?.cwd) {
      setSavePromptError("No project folder available for this session");
      return;
    }
    const payload: { name: string; content: string; scope: "global" | "project"; projectPaths?: string[] } = {
      name,
      content,
      scope: savePromptScope,
    };
    if (savePromptScope === "project") {
      payload.projectPaths = [sessionData!.cwd!];
    }
    try {
      await api.createPrompt(payload);
      await mention.refreshPrompts();
      setSavePromptOpen(false);
      setSavePromptName("");
      setSavePromptScope("global");
      setSavePromptError(null);
    } catch (error) {
      const message = error instanceof Error && error.message ? error.message : "Could not save prompt.";
      setSavePromptError(message);
    }
  }

  const promptSuggestionsRaw = useStore((s) => s.promptSuggestions.get(sessionId));
  const promptSuggestions = promptSuggestionsRaw ?? emptyStringArray;
  const clearPromptSuggestions = useStore((s) => s.clearPromptSuggestions);

  const sessionStatus = useStore((s) => s.sessionStatus);
  const isRunning = sessionStatus.get(sessionId) === "running";
  // Both backends fold new input into the turn already running: Codex through
  // turn/steer, Claude because the adapter writes the message straight to the
  // CLI's stdin and the CLI picks it up mid-turn. Nothing is queued on our side.
  const willSteer = isRunning;
  const canSend = text.trim().length > 0 && isConnected && preparing === 0;
  // While a turn runs the send button stays next to stop: on a phone Enter only
  // inserts a newline, so without it there is no way to steer mid-turn.
  const sendTitle = willSteer ? "Add to what it's doing now" : "Send message";

  return (
    <div className="shrink-0 px-0 sm:px-6 pt-0 sm:pt-3 pb-5 sm:pb-4 bg-cc-input-bg sm:bg-transparent">
      <div className="max-w-3xl mx-auto">
        {preparing > 0 && (
          <p role="status" className="mb-2 px-3 sm:px-0 text-[12px] text-cc-muted">Preparing images…</p>
        )}
        {attachError && (
          <p role="alert" className="mb-2 px-3 sm:px-0 text-[12px] text-cc-error">{attachError}</p>
        )}
        {/* Attachment previews: image thumbnail, or a file chip for any other file */}
        {images.length > 0 && (
          <div className="flex items-center gap-2 mb-2 px-3 sm:px-0 flex-wrap">
            {images.map((att, i) => (
              <div key={i} className="relative group">
                {!att.mediaType.startsWith("image/") ? (
                  <div
                    title={att.name}
                    className="h-12 max-w-[10rem] px-2 rounded-lg border border-cc-border bg-cc-bg flex items-center gap-1.5"
                  >
                    <svg viewBox="0 0 16 16" fill="currentColor" className="w-4 h-4 text-cc-error shrink-0">
                      <path d="M4 1.5A1.5 1.5 0 0 1 5.5 0h4.09a1.5 1.5 0 0 1 1.06.44l2.91 2.91a1.5 1.5 0 0 1 .44 1.06V14.5A1.5 1.5 0 0 1 12.5 16h-7A1.5 1.5 0 0 1 4 14.5v-13Z" />
                    </svg>
                    <span className="text-[10px] text-cc-fg truncate">{att.name}</span>
                  </div>
                ) : (
                  <img
                    src={`data:${att.mediaType};base64,${att.base64}`}
                    alt={att.name}
                    className="w-12 h-12 rounded-lg object-cover border border-cc-border"
                  />
                )}
                <button
                  onClick={() => removeImage(i)}
                  aria-label="Remove attachment"
                  className="absolute -top-1.5 -right-1.5 w-6 h-6 rounded-full bg-cc-error text-white flex items-center justify-center text-[10px] opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity cursor-pointer"
                >
                  <svg viewBox="0 0 16 16" fill="currentColor" className="w-2.5 h-2.5">
                    <path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" strokeWidth="2" strokeLinecap="round" fill="none" />
                  </svg>
                </button>
              </div>
            ))}
          </div>
        )}

        {/* Hidden file input */}
        <input
          ref={fileInputRef}
          type="file"
          // Any file: images and PDFs go to the model inline, the rest as files it reads.
          multiple
          onChange={handleFileSelect}
          className="hidden"
          aria-label="Attach files"
        />

        <SideQuestionPanel
          sessionId={sessionId}
          open={sideOpen}
          canAsk={isConnected}
          onAsk={askSideQuestion}
          onClose={() => setSideOpen(false)}
        />

        {/* Prompt suggestion chips */}
        {promptSuggestions.length > 0 && (
          <div className="flex flex-wrap gap-1.5 px-2 sm:px-4 pb-2">
            {promptSuggestions.map((suggestion, i) => (
              <button
                key={i}
                onClick={() => {
                  if (!isConnected || isRunning) return;
                  const clientMsgId = createClientMessageId();
                  sendToSession(sessionId, {
                    type: "user_message",
                    content: suggestion,
                    session_id: sessionId,
                    client_msg_id: clientMsgId,
                  });
                  useStore.getState().appendMessage(sessionId, {
                    id: clientMsgId,
                    role: "user",
                    content: suggestion,
                    timestamp: Date.now(),
                  });
                  clearPromptSuggestions(sessionId);
                }}
                disabled={!isConnected || isRunning}
                className="text-xs px-2.5 py-1.5 rounded-lg bg-cc-hover hover:bg-cc-active text-cc-fg border border-cc-border transition-colors cursor-pointer truncate max-w-[280px]"
                title={suggestion}
              >
                {suggestion}
              </button>
            ))}
          </div>
        )}

        {/* Input container: flat separator on mobile, card on desktop */}
        <div className={`relative overflow-visible transition-all duration-200 border-t border-cc-separator sm:border sm:border-cc-border sm:bg-cc-input-bg/95 sm:rounded-[16px] sm:backdrop-blur-sm composer-card ${
          isPlan
            ? "sm:border-cc-primary/40 sm:shadow-[0_10px_30px_rgba(217,119,87,0.08)]"
            : "sm:focus-within:border-cc-primary/25"
        }`}>
          {/* Slash command menu */}
          {slashMenuOpen && filteredCommands.length > 0 && (
            <div
              ref={menuRef}
              className="absolute left-2 right-2 bottom-full mb-1 max-h-[240px] overflow-y-auto bg-cc-card border border-cc-border rounded-[10px] shadow-lg z-20 py-1"
            >
              {filteredCommands.map((cmd, i) => (
                <button
                  key={`${cmd.type}-${cmd.name}`}
                  data-cmd-index={i}
                  onClick={() => selectCommand(cmd)}
                  className={`w-full px-3 py-2 text-left flex items-center gap-2.5 transition-colors cursor-pointer ${
                    i === slashMenuIndex
                      ? "bg-cc-hover"
                      : "hover:bg-cc-hover/50"
                  }`}
                >
                  <span className="flex items-center justify-center w-6 h-6 rounded-md bg-cc-hover text-cc-muted shrink-0">
                    {cmd.type === "skill" ? (
                      <svg viewBox="0 0 16 16" fill="currentColor" className="w-3.5 h-3.5">
                        <path d="M8 1l1.796 3.64L14 5.255l-3 2.924.708 4.126L8 10.5l-3.708 1.805L5 8.18 2 5.255l4.204-.615L8 1z" />
                      </svg>
                    ) : (
                      <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" className="w-3.5 h-3.5">
                        <path d="M5 12L10 4" strokeLinecap="round" />
                      </svg>
                    )}
                  </span>
                  <div className="flex-1 min-w-0">
                    <span className="text-[13px] font-medium text-cc-fg">/{cmd.name}</span>
                    <span className="ml-2 text-[11px] text-cc-muted">{cmd.type}</span>
                  </div>
                </button>
              ))}
            </div>
          )}

          {/* @ prompt menu */}
          <MentionMenu
            open={mention.mentionMenuOpen}
            loading={mention.promptsLoading}
            prompts={mention.filteredPrompts}
            selectedIndex={mention.mentionMenuIndex}
            onSelect={selectPrompt}
            onHover={mention.hoverPrompt}
            enterPrompt={mention.enterPrompt}
            menuRef={mention.mentionMenuRef}
            className="absolute left-2 right-2 bottom-full mb-1"
          />

          {savePromptOpen && (
            <div className="absolute left-2 right-2 bottom-full mb-1 bg-cc-card border border-cc-border rounded-[10px] shadow-lg z-20 p-3 space-y-2">
              <div className="text-xs font-semibold text-cc-fg">Save prompt</div>
              <input
                value={savePromptName}
                onChange={(e) => {
                  setSavePromptName(e.target.value);
                  if (savePromptError) setSavePromptError(null);
                }}
                placeholder="Prompt title"
                aria-label="Prompt title"
                className="w-full px-2 py-1.5 text-sm bg-cc-input-bg border border-cc-border rounded-md text-cc-fg focus:outline-none focus:border-cc-primary/40"
              />
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  aria-pressed={savePromptScope === "global"}
                  onClick={() => setSavePromptScope("global")}
                  className={`px-2 py-0.5 text-[11px] rounded border transition-colors cursor-pointer ${
                    savePromptScope === "global"
                      ? "border-cc-primary/40 text-cc-primary bg-cc-primary/8"
                      : "border-cc-border text-cc-muted hover:text-cc-fg"
                  }`}
                >
                  Global
                </button>
                <button
                  type="button"
                  aria-pressed={savePromptScope === "project"}
                  onClick={() => setSavePromptScope("project")}
                  className={`px-2 py-0.5 text-[11px] rounded border transition-colors cursor-pointer ${
                    savePromptScope === "project"
                      ? "border-cc-primary/40 text-cc-primary bg-cc-primary/8"
                      : "border-cc-border text-cc-muted hover:text-cc-fg"
                  }`}
                >
                  This project
                </button>
              </div>
              {savePromptScope === "project" && sessionData?.cwd && (
                <div className="text-[10px] text-cc-muted font-mono-code truncate" title={sessionData.cwd}>
                  {sessionData.cwd}
                </div>
              )}
              {savePromptError ? (
                <div className="text-[11px] text-cc-error">{savePromptError}</div>
              ) : null}
              <div className="flex items-center gap-1.5 justify-end">
                <button
                  onClick={() => {
                    setSavePromptOpen(false);
                    setSavePromptScope("global");
                    setSavePromptError(null);
                  }}
                  className="px-2 py-1 text-[11px] rounded-md border border-cc-border text-cc-muted hover:text-cc-fg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  onClick={handleCreatePrompt}
                  disabled={!savePromptName.trim() || !text.trim()}
                  className={`px-2 py-1 text-[11px] rounded-md border ${
                    savePromptName.trim() && text.trim()
                      ? "border-cc-primary/40 text-cc-primary bg-cc-primary/8 cursor-pointer"
                      : "border-cc-border text-cc-muted cursor-not-allowed"
                  }`}
                >
                  Save
                </button>
              </div>
            </div>
          )}

          {/* Mobile toolbar: mode toggle + model switcher + secondary actions (hidden on sm+) */}
          {/* Never wider than the screen: on a narrow phone (a folded Fold) it scrolls sideways instead. */}
          <div className="flex items-center gap-1.5 px-3 pt-1.5 pb-0.5 sm:hidden overflow-x-auto min-w-0 [scrollbar-width:none] [&>*]:shrink-0">
            <button
              onClick={toggleMode}
              disabled={!isConnected}
              className={`flex items-center gap-1.5 px-2 py-1 rounded-md text-[12px] font-semibold transition-all border select-none shrink-0 ${
                !isConnected
                  ? "opacity-30 cursor-not-allowed text-cc-muted border-transparent"
                  : isPlan
                    ? "text-cc-primary border-cc-primary/30 bg-cc-primary/8"
                    : "text-cc-muted border-cc-border"
              }`}
              title="Toggle mode (Shift+Tab)"
            >
              {isPlan ? (
                <svg viewBox="0 0 16 16" fill="currentColor" className="w-3.5 h-3.5">
                  <rect x="3" y="3" width="3.5" height="10" rx="0.75" />
                  <rect x="9.5" y="3" width="3.5" height="10" rx="0.75" />
                </svg>
              ) : (
                <svg viewBox="0 0 16 16" fill="currentColor" className="w-3.5 h-3.5">
                  <path d="M2.5 4l4 4-4 4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" fill="none" />
                  <path d="M8.5 4l4 4-4 4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" fill="none" />
                </svg>
              )}
              <span>{modeLabel}</span>
            </button>

            <ModelSwitcher sessionId={sessionId} />
            <EffortSwitcher sessionId={sessionId} />
            <UltracodeToggle sessionId={sessionId} />

            <div className="flex-1" />

            {/* Side question ("btw"): opens its own panel, apart from the conversation */}
            <button
              type="button"
              onClick={() => setSideOpen((o) => !o)}
              aria-pressed={sideOpen}
              className={`flex items-center justify-center h-8 px-1.5 rounded-md text-[11px] font-semibold transition-colors shrink-0 cursor-pointer ${
                sideOpen ? "text-cc-primary bg-cc-primary/10" : "text-cc-muted hover:text-cc-fg hover:bg-cc-hover"
              }`}
              title="Side question: ask without adding to the conversation (/btw)"
              aria-label="Side question"
            >
              btw
            </button>

            <button
              onClick={() => {
                const defaultName = text.trim().slice(0, 32);
                setSavePromptName(defaultName || "");
                setSavePromptError(null);
                setSavePromptOpen((v) => !v);
              }}
              // Saving a prompt only needs text; it works with the CLI disconnected.
              disabled={!text.trim()}
              className={`flex items-center justify-center w-8 h-8 rounded-md transition-colors ${
                text.trim()
                  ? "text-cc-muted hover:text-cc-fg hover:bg-cc-hover cursor-pointer"
                  : "text-cc-muted opacity-30 cursor-not-allowed"
              }`}
              title="Save as prompt"
            >
              <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" className="w-4 h-4">
                <path d="M4 2.75h8A1.25 1.25 0 0113.25 4v9.25L8 10.5l-5.25 2.75V4A1.25 1.25 0 014 2.75z" />
              </svg>
            </button>

          </div>

          {/* Textarea row */}
          <div className="px-3 sm:px-3 pt-1 sm:pt-2.5">
            <div className="relative">
              {hasQuote && <QuoteHighlight ref={highlightRef} text={text} />}
              <textarea
                ref={textareaRef}
                value={text}
                onChange={handleInput}
                onScroll={(e) => { if (highlightRef.current) highlightRef.current.scrollTop = e.currentTarget.scrollTop; }}
                onKeyDown={handleKeyDown}
                onClick={syncCaret}
                onKeyUp={syncCaret}
                onPaste={handlePaste}
                aria-label="Message input"
                // Stays editable while the CLI is disconnected: drafting and
                // "Save as prompt" need only text. Sending is still blocked
                // (canSend / handleSend check isConnected).
                placeholder={!isConnected
                  ? "Waiting for CLI connection... (you can type, sending waits)"
                  : willSteer
                    ? "Add to what it's doing now... (/ + @)"
                    : "Type a message... (/ + @)"}
                rows={1}
                className={`relative block w-full ${DRAFT_TEXT_CLASS} bg-transparent resize-none outline-none placeholder:text-cc-muted overflow-y-auto ${
                  hasQuote ? "text-transparent caret-cc-fg [scrollbar-gutter:stable]" : "text-cc-fg"
                }`}
                style={{ minHeight: "36px", maxHeight: "200px" }}
              />
            </div>
          </div>

          {/* Mobile action row (hidden on sm+): + to attach on the left, stop and send on the right */}
          <div className="flex items-center gap-1 px-3 pb-1 sm:hidden">
            <button
              onClick={() => fileInputRef.current?.click()}
              disabled={!isConnected}
              className={`flex items-center justify-center w-10 h-10 rounded-full border transition-colors ${
                isConnected
                  ? "border-cc-border text-cc-muted hover:text-cc-fg hover:bg-cc-hover cursor-pointer"
                  : "border-transparent text-cc-muted opacity-30 cursor-not-allowed"
              }`}
              title="Attach files"
              aria-label="Attach files"
            >
              <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.75" className="w-4 h-4">
                <path d="M8 3v10M3 8h10" strokeLinecap="round" />
              </svg>
            </button>
            <div className="flex-1" />
            {/* Stop while running, send always — see sendTitle */}
            {isRunning && (
              <button
                onClick={handleInterrupt}
                className="flex items-center justify-center w-10 h-10 rounded-lg bg-cc-error/10 hover:bg-cc-error/20 text-cc-error transition-colors cursor-pointer"
                title="Stop generation"
                aria-label="Stop generation"
              >
                <svg viewBox="0 0 16 16" fill="currentColor" className="w-3.5 h-3.5">
                  <rect x="3" y="3" width="10" height="10" rx="1" />
                </svg>
              </button>
            )}
            <button
              onClick={handleSend}
              disabled={!canSend}
              className={`flex items-center justify-center w-10 h-10 rounded-full transition-all duration-200 ${
                canSend
                  ? "bg-cc-primary hover:bg-cc-primary-hover active:scale-95 text-white cursor-pointer shadow-[0_4px_16px_rgba(217,119,87,0.25)]"
                  : "bg-cc-hover text-cc-muted cursor-not-allowed"
              }`}
              title={sendTitle}
              aria-label={sendTitle}
            >
              <svg viewBox="0 0 16 16" fill="currentColor" className="w-3.5 h-3.5">
                <path d="M3 2l11 6-11 6V9.5l7-1.5-7-1.5V2z" />
              </svg>
            </button>
          </div>

          {/* Desktop action bar: + bookmark mode spacer model send (hidden on mobile) */}
          <div className="hidden sm:flex items-center gap-1.5 px-2.5 pb-2">
            {/* + button (image upload) */}
            <button
              onClick={() => fileInputRef.current?.click()}
              disabled={!isConnected}
              className={`flex items-center justify-center w-8 h-8 rounded-md transition-colors ${
                isConnected
                  ? "text-cc-muted hover:text-cc-fg hover:bg-cc-hover cursor-pointer"
                  : "text-cc-muted opacity-30 cursor-not-allowed"
              }`}
              title="Attach files"
            >
              <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" className="w-4 h-4">
                <path d="M8 3v10M3 8h10" strokeLinecap="round" />
              </svg>
            </button>

            {/* Save prompt (bookmark) */}
            {/* Side question ("btw"): opens its own panel, apart from the conversation */}
            <button
              type="button"
              onClick={() => setSideOpen((o) => !o)}
              aria-pressed={sideOpen}
              className={`flex items-center justify-center h-8 px-1.5 rounded-md text-[11px] font-semibold transition-colors shrink-0 cursor-pointer ${
                sideOpen ? "text-cc-primary bg-cc-primary/10" : "text-cc-muted hover:text-cc-fg hover:bg-cc-hover"
              }`}
              title="Side question: ask without adding to the conversation (/btw)"
              aria-label="Side question"
            >
              btw
            </button>

            <button
              onClick={() => {
                const defaultName = text.trim().slice(0, 32);
                setSavePromptName(defaultName || "");
                setSavePromptError(null);
                setSavePromptOpen((v) => !v);
              }}
              // Saving a prompt only needs text; it works with the CLI disconnected.
              disabled={!text.trim()}
              className={`flex items-center justify-center w-8 h-8 rounded-md transition-colors ${
                text.trim()
                  ? "text-cc-muted hover:text-cc-fg hover:bg-cc-hover cursor-pointer"
                  : "text-cc-muted opacity-30 cursor-not-allowed"
              }`}
              title="Save as prompt"
            >
              <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" className="w-4 h-4">
                <path d="M4 2.75h8A1.25 1.25 0 0113.25 4v9.25L8 10.5l-5.25 2.75V4A1.25 1.25 0 014 2.75z" />
              </svg>
            </button>

            {/* Mode toggle */}
            <button
              onClick={toggleMode}
              disabled={!isConnected}
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-[12px] font-semibold transition-all border select-none shrink-0 ${
                !isConnected
                  ? "opacity-30 cursor-not-allowed text-cc-muted border-transparent"
                  : isPlan
                    ? "text-cc-primary border-cc-primary/30 bg-cc-primary/8 hover:bg-cc-primary/12 cursor-pointer"
                    : "text-cc-muted border-cc-border hover:text-cc-fg hover:bg-cc-hover cursor-pointer"
              }`}
              title="Toggle mode (Shift+Tab)"
            >
              {isPlan ? (
                <svg viewBox="0 0 16 16" fill="currentColor" className="w-3.5 h-3.5">
                  <rect x="3" y="3" width="3.5" height="10" rx="0.75" />
                  <rect x="9.5" y="3" width="3.5" height="10" rx="0.75" />
                </svg>
              ) : (
                <svg viewBox="0 0 16 16" fill="currentColor" className="w-3.5 h-3.5">
                  <path d="M2.5 4l4 4-4 4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" fill="none" />
                  <path d="M8.5 4l4 4-4 4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" fill="none" />
                </svg>
              )}
              <span>{modeLabel}</span>
            </button>

            {/* Spacer */}
            <div className="flex-1" />

            {/* Model switcher */}
            <ModelSwitcher sessionId={sessionId} />
            <EffortSwitcher sessionId={sessionId} />
            <UltracodeToggle sessionId={sessionId} />

            {/* Stop while running, send always — see sendTitle */}
            {isRunning && (
              <button
                onClick={handleInterrupt}
                className="flex items-center justify-center w-9 h-9 rounded-lg bg-cc-error/10 hover:bg-cc-error/20 text-cc-error transition-colors cursor-pointer"
                title="Stop generation"
                aria-label="Stop generation"
              >
                <svg viewBox="0 0 16 16" fill="currentColor" className="w-3.5 h-3.5">
                  <rect x="3" y="3" width="10" height="10" rx="1" />
                </svg>
              </button>
            )}
            <button
              onClick={handleSend}
              disabled={!canSend}
              className={`flex items-center justify-center w-9 h-9 rounded-full transition-all duration-200 ${
                canSend
                  ? "bg-cc-primary hover:bg-cc-primary-hover hover:scale-105 text-white cursor-pointer shadow-[0_4px_16px_rgba(217,119,87,0.25)]"
                  : "bg-cc-hover text-cc-muted cursor-not-allowed"
              }`}
              title={sendTitle}
              aria-label={sendTitle}
            >
              <svg viewBox="0 0 16 16" fill="currentColor" className="w-3.5 h-3.5">
                <path d="M3 2l11 6-11 6V9.5l7-1.5-7-1.5V2z" />
              </svg>
            </button>
          </div>

        </div>
      </div>
    </div>
  );
}
