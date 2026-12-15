import { createContext, useContext } from "react";
import type { BackendType } from "../types.js";

type BackendMark = BackendType | "local";

// Scope the identity to this feed, including nested tool groups and parallel chat tabs.
export const FeedBackend = createContext<BackendMark>("claude");

const marks = {
  claude: { label: "Anthropic · Claude Code", file: "anthropic" },
  codex: { label: "Codex", file: "codex" },
  local: { label: "Local · vLLM", file: "vllm" },
};

interface BackendIconProps {
  backend?: BackendMark;
  title?: string;
  busy?: boolean;
  size?: "badge" | "avatar" | "status";
}

export function BackendIcon({ backend, title, busy, size = "badge" }: BackendIconProps) {
  const feed = useContext(FeedBackend);
  const identity = backend ?? feed;
  const mark = marks[identity];
  const label = title ?? mark.label;
  const dimensions = size === "avatar" ? "size-6 mt-0.5" : size === "status" ? "size-4" : "size-[18px]";
  const file = `/backends/${mark.file}.svg`;
  return (
    <span
      className={`inline-grid place-items-center shrink-0 ${dimensions}`}
      role={size === "badge" ? "img" : undefined}
      aria-label={size === "badge" ? label : undefined}
      aria-hidden={size !== "badge" || undefined}
      title={label}
      data-backend-icon={identity}
    >
      {busy ? (
        <svg className="reply-burst size-full" viewBox="0 0 24 24" fill="none" stroke="currentColor"
          strokeWidth="2.3" strokeLinecap="round" aria-hidden="true">
          {Array.from({ length: 12 }, (_, i) => (
            <path key={i} transform={`rotate(${i * 30} 12 12)`} d="M12 9V2" />
          ))}
        </svg>
      ) : identity === "local" ? (
        <img src={file} alt="" className="size-full" />
      ) : (
        <span className="size-full bg-current" style={{ mask: `url(${file}) center / contain no-repeat` }} />
      )}
    </span>
  );
}
