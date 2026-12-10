import { useId, useRef, useState, type ReactNode } from "react";
import { api } from "../api.js";

type BooleanSetting = "companionMcpEnabled" | "promptSuggestionsEnabled";

/**
 * An on/off setting saved at once (PUT /settings with one boolean field).
 * Only the latest save's answer is applied (fast double clicks); a refused
 * save rolls back and says why.
 */
export function SettingSwitch({
  setting,
  label,
  enabled,
  onChange,
  children,
}: {
  setting: BooleanSetting;
  label: string;
  enabled: boolean;
  onChange: (enabled: boolean) => void;
  /** The explanation under the switch. */
  children: ReactNode;
}) {
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const req = useRef(0);
  const helpId = useId();

  async function toggle() {
    const next = !enabled;
    const id = ++req.current;
    onChange(next);
    setError("");
    setSaving(true);
    try {
      const res = await api.updateSettings({ [setting]: next });
      if (id !== req.current) return;
      const saved = res?.[setting];
      if (typeof saved === "boolean") onChange(saved);
    } catch (err: unknown) {
      if (id !== req.current) return;
      onChange(!next);
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      if (id === req.current) setSaving(false);
    }
  }

  return (
    <div className="pt-3 border-t border-cc-border">
      <button
        type="button"
        role="switch"
        aria-checked={enabled}
        aria-describedby={helpId}
        onClick={toggle}
        disabled={saving}
        className="w-full flex items-center justify-between px-3 py-3 min-h-[44px] rounded-lg text-sm bg-cc-hover text-cc-fg hover:bg-cc-active transition-colors cursor-pointer disabled:cursor-wait"
      >
        <span>{label}</span>
        <span className={`text-xs font-medium ${enabled ? "text-cc-success" : "text-cc-muted"}`}>
          {enabled ? "On" : "Off"}
        </span>
      </button>
      <p id={helpId} className="mt-1 text-xs text-cc-muted px-1">{children}</p>
      {error && (
        <p role="alert" className="mt-1 text-xs text-cc-error px-1">{error}</p>
      )}
    </div>
  );
}
