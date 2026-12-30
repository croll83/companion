import { sessionHash } from "../utils/routing.js";
import { BackendIcon } from "./BackendIcon.js";
import { createContext, useContext, useEffect, useRef, useState, useMemo, type ComponentProps } from "react";
import Markdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import type { ChatMessage, ContentBlock } from "../types.js";
import { ToolBlock, getToolIcon, getToolLabel, getPreview, ToolIcon } from "./ToolBlock.js";
import { CopyButton } from "./CopyButton.js";
import { RefusalBanner } from "./RefusalBanner.js";
import { useStore } from "../store.js";
import { localImagePath, parseLocalFileLink } from "../utils/local-file-link.js";
import { LocalImage } from "./LocalImage.js";
import { copyTextDeferred } from "../utils/clipboard.js";
import {
  formatMessageTime,
  formatMessageTooltip,
  hasKnownTimestamp,
  resolveTimeZone,
} from "../utils/message-time.js";

/**
 * A link in an assistant message.
 *
 * Models write files and then mention them by absolute path. Markdown turns
 * `/home/u/report.md` into an href that the browser resolves against
 * Companion's own origin, so clicking it hits a route that doesn't exist. When
 * a link is really a local path, open it in the viewer instead; everything else
 * behaves like a normal external link.
 */
/** Inside a link: inline code there is the link's text, not something to copy. */
const InLink = createContext(false);

function SmartLink({ href, children }: { href?: string; children?: React.ReactNode }) {
  const openFileViewer = useStore((s) => s.openFileViewer);
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const localPath = parseLocalFileLink(href, origin);

  if (localPath) {
    return (
      <a
        href={href}
        title={localPath}
        onClick={(e) => { e.preventDefault(); openFileViewer(localPath); }}
        className="text-cc-primary hover:underline cursor-pointer"
      >
        <InLink.Provider value={true}>{children}</InLink.Provider>
      </a>
    );
  }

  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className="text-cc-primary hover:underline">
      <InLink.Provider value={true}>{children}</InLink.Provider>
    </a>
  );
}

/**
 * The attachments of a user message, from the history: images as thumbnails,
 * other files as a chip; a click opens the file viewer.
 */
function MessageAttachments({ attachments }: { attachments: NonNullable<ChatMessage["attachments"]> }) {
  const openFileViewer = useStore((s) => s.openFileViewer);
  return (
    <div className="flex gap-2 flex-wrap mb-2">
      {attachments.map((a) =>
        a.media_type.startsWith("image/") ? (
          <LocalImage
            key={a.path}
            path={a.path}
            alt={a.name}
            className="max-w-[150px] sm:max-w-[200px] max-h-[120px] sm:max-h-[150px] rounded-xl object-cover border border-cc-border/30"
          />
        ) : (
          <button
            key={a.path}
            type="button"
            title={a.path}
            onClick={() => openFileViewer(a.path)}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-cc-border/40 bg-cc-bg/40 text-[12px] hover:bg-cc-hover cursor-pointer"
          >
            📎 {a.name}
          </button>
        ),
      )}
    </div>
  );
}

/**
 * Text colour of the send time per surface. `text-cc-muted` meets WCAG AA
 * (4.5:1) on the plain feed background but not, in light mode, on the tinted
 * user-bubble gradient (3.9:1 at its darkest corner) or the error plate
 * (4.2:1); `text-cc-fg/70` stays above 5.9:1 on both, in light and dark mode.
 */
const MESSAGE_TIME_TONE = {
  muted: "text-cc-muted",
  "on-tint": "text-cc-fg/70",
} as const;

/**
 * Small muted send time ("14:05") with the full date, time and zone in the
 * tooltip. Renders nothing while the message is still streaming or when the
 * server never recorded when it was sent — an invented time is worse than none.
 */
export function MessageTime({
  message,
  className = "",
  tone = "muted",
}: {
  message: ChatMessage;
  className?: string;
  /** "on-tint" inside tinted surfaces (user bubble, error plate). */
  tone?: keyof typeof MESSAGE_TIME_TONE;
}) {
  const timeZoneSetting = useStore((s) => s.timeZone);
  if (message.isStreaming || !hasKnownTimestamp(message)) return null;
  const zone = resolveTimeZone(timeZoneSetting);
  return (
    <time
      dateTime={new Date(message.timestamp).toISOString()}
      title={formatMessageTooltip(message.timestamp, zone)}
      className={`text-[10px] leading-none ${MESSAGE_TIME_TONE[tone]} tabular-nums select-none whitespace-nowrap ${className}`}
    >
      {formatMessageTime(message.timestamp, zone)}
    </time>
  );
}

export function MessageBubble({ message }: { message: ChatMessage }) {
  if (message.refusal) {
    return <RefusalBanner refusal={message.refusal} />;
  }

  // Backend errors (protocol drift, init failures) share role "system" with the
  // decorative separators, so without their own treatment they read as ordinary
  // chatter. Red on a dark plate, with an icon, so they stand out while
  // scrolling.
  if (message.role === "system" && message.isError) {
    return (
      <div className="flex justify-center py-1.5 min-w-0">
        <div
          role="alert"
          className="flex items-start gap-2 max-w-[95%] px-3 py-2 rounded-[10px] bg-cc-error/10 border border-cc-error/40 shadow-sm"
        >
          <span aria-hidden className="shrink-0 text-cc-error text-[13px] leading-5">⚠</span>
          <span className="text-[12px] text-cc-error font-mono-code min-w-0 break-words">
            {message.content}
          </span>
          <MessageTime message={message} tone="on-tint" className="self-end shrink-0 ml-1" />
        </div>
      </div>
    );
  }

  if (message.role === "system" && message.contact) {
    const { peerId, peerName, incoming } = message.contact;
    return (
      <div className="my-1 border-l-2 border-cc-primary bg-cc-card rounded-r-lg px-3 py-2 text-sm text-cc-fg break-words">
        <div className="text-xs mb-1">
          <span className="text-cc-muted">{incoming ? "Message from" : "Message sent to"} </span>
          <a href={sessionHash(peerId)} className="font-medium underline underline-offset-2">{peerName}</a>
        </div>
        {message.content}
      </div>
    );
  }

  if (message.role === "system") {
    return (
      <div className="flex items-center gap-3 py-1 min-w-0">
        <div className="shrink-0 flex-1 h-px bg-cc-border" />
        <span className="text-[11px] text-cc-muted italic font-mono-code px-1 min-w-0 break-words text-center">
          {message.content}
        </span>
        <div className="shrink-0 flex-1 h-px bg-cc-border" />
      </div>
    );
  }

  if (message.role === "user") {
    return (
      <div className="flex justify-end animate-[userSlideIn_0.3s_ease-out]">
        <div className="max-w-[85%] sm:max-w-[80%] px-3.5 sm:px-4 py-2.5 rounded-[16px] rounded-br-[6px] user-bubble-gradient text-cc-fg shadow-[0_1px_3px_rgba(0,0,0,0.04)]">
          {message.images && message.images.length > 0 && (
            <div className="flex gap-2 flex-wrap mb-2">
              {message.images.map((img, i) => img.media_type.startsWith("image/") ? (
                <img
                  key={i}
                  src={`data:${img.media_type};base64,${img.data}`}
                  alt="attachment"
                  className="max-w-[150px] sm:max-w-[200px] max-h-[120px] sm:max-h-[150px] rounded-xl object-cover border border-cc-border/30"
                />
              ) : (
                <span key={i} className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-cc-border/40 bg-cc-bg/40 text-[12px]">
                  📎 {img.name ?? img.media_type}
                </span>
              ))}
            </div>
          )}
          {!message.images?.length && message.attachments && message.attachments.length > 0 && (
            <MessageAttachments attachments={message.attachments} />
          )}
          <div className="text-[13px] sm:text-[14px] leading-relaxed break-words">
            <MarkdownContent text={message.content} />
          </div>
          <div className="mt-1 -mb-0.5 flex justify-end">
            <MessageTime message={message} tone="on-tint" />
          </div>
        </div>
      </div>
    );
  }

  // Assistant message
  return (
    <div className="animate-[fadeSlideIn_0.3s_ease-out]">
      <AssistantMessage message={message} />
    </div>
  );
}

interface ToolGroupItem {
  id: string;
  name: string;
  input: Record<string, unknown>;
}
interface ToolUseInfo {
  name: string;
  input: Record<string, unknown>;
}

type GroupedBlock =
  | { kind: "content"; block: ContentBlock }
  | { kind: "tool_group"; name: string; items: ToolGroupItem[] };

function groupContentBlocks(blocks: ContentBlock[]): GroupedBlock[] {
  const groups: GroupedBlock[] = [];

  for (const block of blocks) {
    if (block.type === "tool_use") {
      const last = groups[groups.length - 1];
      if (last?.kind === "tool_group" && last.name === block.name) {
        last.items.push({ id: block.id, name: block.name, input: block.input });
      } else {
        groups.push({
          kind: "tool_group",
          name: block.name,
          items: [{ id: block.id, name: block.name, input: block.input }],
        });
      }
    } else {
      groups.push({ kind: "content", block });
    }
  }

  return groups;
}

function mapToolUsesById(blocks: ContentBlock[]): Map<string, ToolUseInfo> {
  const map = new Map<string, ToolUseInfo>();
  for (const block of blocks) {
    if (block.type === "tool_use") {
      map.set(block.id, { name: block.name, input: block.input });
    }
  }
  return map;
}

/**
 * Build copyable plain-text from an assistant message — concatenates all
 * `text` blocks (skipping thinking, tool_use, tool_result). Falls back to
 * `message.content` when no blocks are present (early streaming state).
 */
function buildCopyableText(message: ChatMessage): string {
  const blocks = message.contentBlocks || [];
  const parts: string[] = [];
  for (const b of blocks) {
    if (b.type === "text" && b.text) parts.push(b.text);
  }
  if (parts.length === 0 && message.content) return message.content;
  return parts.join("\n\n");
}

function AssistantMessage({ message }: { message: ChatMessage }) {
  const blocks = message.contentBlocks || [];

  const grouped = useMemo(() => groupContentBlocks(blocks), [blocks]);
  const toolUseById = useMemo(() => mapToolUsesById(blocks), [blocks]);
  const copyText = useMemo(() => buildCopyableText(message), [message]);
  // Don't show copy button while streaming or when there's no text content to copy
  const showCopy = !message.isStreaming && copyText.trim().length > 0;

  if (blocks.length === 0 && message.content) {
    // During streaming thinking phase, render as faded italic inline text
    const isThinkingPhase = message.isStreaming && message.streamingPhase === "thinking";
    return (
      <div className="flex items-start gap-3">
        <BackendIcon size="avatar" busy={message.isStreaming} />
        <div className="flex-1 min-w-0" data-quote-source="">
          {isThinkingPhase ? (
            <ThinkingBlock text={message.content} />
          ) : (
            <MarkdownContent text={message.content} showCursor={!!message.isStreaming} />
          )}
          {showCopy && <MessageActions text={copyText} message={message} />}
        </div>
      </div>
    );
  }

  return (
    <div className="flex items-start gap-3">
      <BackendIcon size="avatar" busy={message.isStreaming} />
      {/* data-quote-source: a selection in here offers "Quote" (QuoteSelectionButton). */}
      <div className="flex-1 min-w-0 space-y-3" data-quote-source="">
        {grouped.map((group, i) => {
          if (group.kind === "content") {
            return <ContentBlockRenderer key={i} block={group.block} toolUseById={toolUseById} />;
          }
          // Single tool_use renders as before
          if (group.items.length === 1) {
            const item = group.items[0];
            return <ToolBlock key={i} name={item.name} input={item.input} toolUseId={item.id} />;
          }
          // Grouped tool_uses
          return <ToolGroupBlock key={i} name={group.name} items={group.items} />;
        })}
        {showCopy && <MessageActions text={copyText} message={message} />}
      </div>
    </div>
  );
}

/**
 * Action bar shown at the bottom of a completed assistant message.
 * Always visible on mobile (no hover state); subtle on desktop and brightens
 * when the surrounding message is hovered (via the `group` class on parent).
 * The send time sits at its right end. It shares the copy button's condition
 * (finished, has text), so tool-call-only turns and streaming drafts get none.
 */
function MessageActions({ text, message }: { text: string; message: ChatMessage }) {
  return (
    <div className="mt-1 -ml-2 flex items-center gap-1">
      <CopyButton
        text={text}
        size="sm"
        label="Copy message"
        className="opacity-100 sm:opacity-60 sm:hover:opacity-100"
      />
      <MessageTime message={message} className="ml-auto" />
    </div>
  );
}

/**
 * An image in a markdown text: a file on this machine (absolute path, or
 * relative to `baseDir`) goes through LocalImage, since the browser cannot
 * load a filesystem path from Companion's origin; anything else is a plain
 * <img>.
 */
function MarkdownImage({ src, alt, baseDir }: { src?: string; alt?: string; baseDir?: string }) {
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const local = localImagePath(src, origin, baseDir);
  if (local) return <LocalImage path={local} alt={alt} className="max-w-full max-h-[480px] rounded-lg border border-cc-border" />;
  return <img src={src} alt={alt ?? ""} loading="lazy" className="max-w-full rounded-lg" />;
}

const INLINE_CODE_CLASS = "px-1.5 py-0.5 rounded-md text-[12.5px] font-mono-code border";

/** How long a click waits to see whether it starts a double click (which selects, not copies). */
export const INLINE_CODE_CLICK_DELAY_MS = 250;

/**
 * Inline code (a path, an address, a command): a click or a tap copies it,
 * like in Telegram. Not when it is part of a link (the link wins) or when the
 * click ends a text selection (the user is selecting, maybe to quote). A
 * click waits a moment before copying: a double or triple click selects part
 * of the code and must leave the clipboard alone. The keyboard copies at once.
 */
function InlineCode({ children }: { children?: React.ReactNode }) {
  const inLink = useContext(InLink);
  const [copied, setCopied] = useState(false);
  const pending = useRef<(() => void) | null>(null);
  useEffect(() => () => pending.current?.(), []);
  if (inLink) return <code className={`${INLINE_CODE_CLASS} bg-cc-fg/[0.06] border-cc-border/40`}>{children}</code>;

  const selecting = () => !!window.getSelection?.()?.toString().trim();
  const flash = (ok: boolean) => {
    if (!ok) return;
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };
  const textOf = (target: HTMLElement) => target.closest("code")?.textContent ?? "";

  const onClick = (e: React.MouseEvent<HTMLElement>) => {
    // The second click of a double click: the browser selects a word, cancel the copy.
    if (e.detail > 1) {
      pending.current?.();
      return;
    }
    if (selecting()) return;
    const text = textOf(e.currentTarget);
    if (!text) return;
    pending.current?.();
    let settle: (value: string | null) => void = () => {};
    const later = new Promise<string | null>((resolve) => { settle = resolve; });
    const timer = setTimeout(() => {
      pending.current = null;
      settle(selecting() ? null : text);
    }, INLINE_CODE_CLICK_DELAY_MS);
    pending.current = () => {
      clearTimeout(timer);
      pending.current = null;
      settle(null);
    };
    void copyTextDeferred(later).then(flash);
  };

  return (
    <code
      role="button"
      tabIndex={0}
      title={copied ? "Copied" : "Copy"}
      aria-label={copied ? "Copied" : undefined}
      onClick={onClick}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          const text = textOf(e.currentTarget);
          if (text) void navigator.clipboard.writeText(text).then(() => flash(true));
        }
      }}
      data-copied={copied || undefined}
      className={`${INLINE_CODE_CLASS} cursor-pointer transition-colors ${
        copied
          ? "bg-cc-success/15 border-cc-success/40 text-cc-success"
          : "bg-cc-fg/[0.06] border-cc-border/40 text-cc-fg/80 hover:bg-cc-fg/[0.1]"
      }`}
    >
      {children}
    </code>
  );
}

/**
 * The element overrides of MarkdownContent, built once per base folder. They
 * must keep the same identity across renders: new component functions at
 * every render made React remount the whole rendered text on each update of
 * the chat, reloading its images (the chat jumped).
 */
const componentsByDir = new Map<string, Components>();
function markdownComponents(baseDir?: string): Components {
  const key = baseDir ?? "";
  let components = componentsByDir.get(key);
  if (!components) {
    components = {
      ...({
          p: ({ children }) => (
            <p className="mb-3 last:mb-0">{children}</p>
          ),
          strong: ({ children }) => (
            <strong className="font-semibold text-cc-fg">{children}</strong>
          ),
          em: ({ children }) => (
            <em className="italic">{children}</em>
          ),
          h1: ({ children }) => (
            <h1 className="text-xl font-bold text-cc-fg mt-4 mb-2">{children}</h1>
          ),
          h2: ({ children }) => (
            <h2 className="text-lg font-bold text-cc-fg mt-3 mb-2">{children}</h2>
          ),
          h3: ({ children }) => (
            <h3 className="text-base font-semibold text-cc-fg mt-3 mb-1">{children}</h3>
          ),
          ul: ({ children }) => (
            <ul className="list-disc pl-5 mb-3 space-y-1">{children}</ul>
          ),
          ol: ({ children }) => (
            <ol className="list-decimal pl-5 mb-3 space-y-1">{children}</ol>
          ),
          li: ({ children }) => (
            <li className="text-cc-fg">{children}</li>
          ),
          a: ({ href, children }) => <SmartLink href={href}>{children}</SmartLink>,
          blockquote: ({ children }) => (
            <blockquote className="border-l-2 border-cc-primary/30 pl-3 my-2 text-cc-muted italic">
              {children}
            </blockquote>
          ),
          hr: () => (
            <hr className="border-cc-border my-4" />
          ),
          code: (props: ComponentProps<"code">) => {
            const { children, className } = props;
            const match = /language-(\w+)/.exec(className || "");
            const isBlock = match || (typeof children === "string" && children.includes("\n"));

            if (isBlock) {
              const lang = match?.[1] || "";
              return (
                <div className="my-2.5 rounded-xl overflow-hidden border border-cc-border shadow-[0_2px_8px_rgba(0,0,0,0.04)]">
                  <div className="px-3 py-1.5 bg-cc-code-bg border-b border-cc-border flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <div className="flex gap-1">
                        <span className="w-2 h-2 rounded-full bg-cc-muted/20" />
                        <span className="w-2 h-2 rounded-full bg-cc-muted/20" />
                        <span className="w-2 h-2 rounded-full bg-cc-muted/20" />
                      </div>
                      {lang && (
                        <span className="text-[10px] text-cc-muted/70 font-mono-code uppercase tracking-wider">
                          {lang}
                        </span>
                      )}
                    </div>
                    <CopyButton
                      text={String(children).replace(/\n$/, '')}
                      size="sm"
                      label="Copy code"
                      className="opacity-100 sm:opacity-70 sm:hover:opacity-100"
                    />
                  </div>
                  <pre className="px-3 sm:px-4 py-2.5 sm:py-3 bg-cc-code-bg text-cc-code-fg text-[12px] sm:text-[13px] font-mono-code leading-relaxed overflow-x-auto">
                    <code>{children}</code>
                  </pre>
                </div>
              );
            }

            return <InlineCode>{children}</InlineCode>;
          },
          pre: ({ children }) => <>{children}</>,
          table: ({ children }) => (
            <div className="overflow-x-auto my-2">
              <table className="min-w-full text-sm border border-cc-border rounded-lg overflow-hidden">
                {children}
              </table>
            </div>
          ),
          thead: ({ children }) => (
            <thead className="bg-cc-code-bg/50">{children}</thead>
          ),
          th: ({ children }) => (
            <th className="px-3 py-1.5 text-left text-xs font-semibold text-cc-fg border-b border-cc-border">
              {children}
            </th>
          ),
          td: ({ children }) => (
            <td className="px-3 py-1.5 text-xs text-cc-fg border-b border-cc-border">
              {children}
            </td>
          ),
        } satisfies Components),
      img: ({ src, alt }) => <MarkdownImage src={typeof src === "string" ? src : undefined} alt={alt} baseDir={baseDir} />,
    };
    componentsByDir.set(key, components);
  }
  return components;
}

/**
 * Markdown with the app's styling applied element by element.
 *
 * Tailwind's preflight strips the browser defaults for headings, lists and
 * emphasis, so a bare <Markdown> renders as flat body text (tables survive
 * because the browser lays them out natively). Every consumer must go through
 * here, or it silently loses that formatting.
 */
export function MarkdownContent({ text, showCursor = false, baseDir }: { text: string; showCursor?: boolean; baseDir?: string }) {
  return (
    <div className="markdown-body text-[14px] sm:text-[15px] text-cc-fg leading-relaxed overflow-hidden">
      <Markdown
        remarkPlugins={[remarkGfm]}
        components={markdownComponents(baseDir)}
      >
        {text}
      </Markdown>
      {showCursor && (
        <span
          data-testid="assistant-stream-cursor"
          className="inline-block w-[3px] h-[18px] bg-cc-primary rounded-full ml-0.5 align-middle animate-[pulse-dot_1s_ease-in-out_infinite]"
        />
      )}
    </div>
  );
}

function ContentBlockRenderer({
  block,
  toolUseById,
}: {
  block: ContentBlock;
  toolUseById: Map<string, ToolUseInfo>;
}) {
  if (block.type === "text") {
    return <MarkdownContent text={block.text} />;
  }

  if (block.type === "thinking") {
    return <ThinkingBlock text={block.thinking} />;
  }

  if (block.type === "tool_use") {
    return <ToolBlock name={block.name} input={block.input} toolUseId={block.id} />;
  }

  if (block.type === "tool_result") {
    const content = typeof block.content === "string" ? block.content : JSON.stringify(block.content);
    const linkedTool = toolUseById.get(block.tool_use_id);
    const toolName = linkedTool?.name;
    const isError = block.is_error ?? false;
    if (toolName === "Bash") {
      return <BashResultBlock text={content} isError={isError} />;
    }
    return (
      <div className="rounded-lg bg-cc-code-bg overflow-hidden">
        <pre className={`text-[12px] font-mono-code px-3 py-2 whitespace-pre-wrap leading-relaxed max-h-60 overflow-y-auto ${
          isError ? "text-cc-error" : "text-cc-code-fg/60"
        }`}>
          {content}
        </pre>
      </div>
    );
  }

  return null;
}

function BashResultBlock({ text, isError }: { text: string; isError: boolean }) {
  const lines = text.split(/\r?\n/);
  const hasMore = lines.length > 20;
  const [showFull, setShowFull] = useState(false);
  const rendered = showFull || !hasMore ? text : lines.slice(-20).join("\n");

  return (
    <div className="rounded-lg bg-cc-code-bg overflow-hidden">
      <pre className={`text-[12px] font-mono-code px-3 py-2 whitespace-pre-wrap leading-relaxed ${
        isError ? "text-cc-error" : "text-cc-code-fg/60"
      }`}>
        {rendered}
      </pre>
      {hasMore && (
        <div className="px-3 pb-1.5 flex items-center justify-between">
          <span className={`text-[10px] ${isError ? "text-cc-error/50" : "text-cc-muted/40"}`}>
            {showFull ? `${lines.length} lines` : `last 20 of ${lines.length}`}
          </span>
          <button
            onClick={() => setShowFull(!showFull)}
            className="text-[10px] text-cc-muted/40 hover:text-cc-muted/70 transition-colors cursor-pointer"
          >
            {showFull ? "Show tail" : "Show all"}
          </button>
        </div>
      )}
    </div>
  );
}

function ToolGroupBlock({ name, items }: { name: string; items: ToolGroupItem[] }) {
  const [open, setOpen] = useState(false);
  const iconType = getToolIcon(name);
  const label = getToolLabel(name);

  return (
    <div className="border border-cc-border rounded-[10px] overflow-hidden bg-cc-card tool-card">
      <button
        onClick={() => setOpen(!open)}
        className="w-full flex items-center gap-2.5 px-3 py-2 text-left hover:bg-cc-hover transition-colors cursor-pointer"
      >
        <svg
          viewBox="0 0 16 16"
          fill="currentColor"
          className={`w-3 h-3 text-cc-muted transition-transform shrink-0 ${open ? "rotate-90" : ""}`}
        >
          <path d="M6 4l4 4-4 4" />
        </svg>
        <ToolIcon type={iconType} />
        <span className="text-xs font-medium text-cc-fg">{label}</span>
        <span className="text-[10px] text-cc-muted bg-cc-hover rounded-full px-1.5 py-0.5 tabular-nums">
          {items.length}
        </span>
      </button>

      {open && (
        <div className="border-t border-cc-border px-3 py-1.5">
          {items.map((item, i) => {
            const preview = getPreview(item.name, item.input);
            return (
              <div key={item.id || i} className="flex items-center gap-2 py-1 text-xs text-cc-muted font-mono-code truncate">
                <span className="w-1 h-1 rounded-full bg-cc-muted/40 shrink-0" />
                <span className="truncate">{preview || JSON.stringify(item.input).slice(0, 80)}</span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function ThinkingBlock({ text }: { text: string }) {
  const normalized = text.trim();
  const [expanded, setExpanded] = useState(false);
  const lines = normalized.split("\n");
  const isLong = lines.length > 8 || normalized.length > 600;
  const displayed = isLong && !expanded
    ? lines.slice(0, 8).join("\n")
    : normalized;

  return (
    <div>
      <div className="markdown-body text-[13px] text-cc-fg/40 leading-relaxed italic">
        <Markdown
          remarkPlugins={[remarkGfm]}
          components={{
            p: ({ children }) => <p className="mb-2 last:mb-0">{children}</p>,
            ul: ({ children }) => <ul className="list-disc pl-4 mb-2 space-y-0.5">{children}</ul>,
            ol: ({ children }) => <ol className="list-decimal pl-4 mb-2 space-y-0.5">{children}</ol>,
            li: ({ children }) => <li>{children}</li>,
            code: ({ children }) => (
              <code className="px-1 py-0.5 rounded bg-cc-fg/[0.03] text-cc-fg/40 font-mono-code text-[12px] not-italic">
                {children}
              </code>
            ),
          }}
        >
          {displayed || "No thinking text captured."}
        </Markdown>
      </div>
      {isLong && !expanded && (
        <button
          onClick={() => setExpanded(true)}
          className="text-[11px] text-cc-muted/40 hover:text-cc-muted/70 cursor-pointer transition-colors"
        >
          Show more
        </button>
      )}
    </div>
  );
}
