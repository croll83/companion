import { SettingSwitch } from "./SettingSwitch.js";

/**
 * Settings switch "Companion MCP tools for sessions": whether every Claude
 * Code and Codex session gets the built-in `companion` MCP server (schedule
 * wake-ups into itself, create and manage agents). Saved at once; the server
 * reads it at each spawn, so it applies to sessions started or restarted
 * afterwards. A refused save rolls back and says why.
 */
export function CompanionMcpToggle({ enabled, onChange }: { enabled: boolean; onChange: (enabled: boolean) => void }) {
  return (
    <SettingSwitch setting="companionMcpEnabled" label="Companion MCP tools for sessions" enabled={enabled} onChange={onChange}>
      Gives every Claude Code and Codex session the <code>companion</code> tools, so it can schedule wake-ups into
      itself and create, run and manage agents on its own. Applies to sessions started or restarted after the
      change.{" "}
      <a href="#/docs/guides/companion-mcp" className="text-cc-primary hover:underline">
        How it works
      </a>
    </SettingSwitch>
  );
}

/**
 * Settings switch "Prompt suggestions": after each turn the CLI predicts the
 * next prompt and Companion shows it as a chip above the composer. Claude Code
 * only: Codex declares the request but does not implement it yet (codex-cli
 * 0.175 answers "not implemented"). One more small model call per turn.
 */
export function PromptSuggestionsToggle({ enabled, onChange }: { enabled: boolean; onChange: (enabled: boolean) => void }) {
  return (
    <SettingSwitch setting="promptSuggestionsEnabled" label="Prompt suggestions" enabled={enabled} onChange={onChange}>
      After each turn Claude Code predicts your next prompt and shows it above the composer; tap it to send it. It costs one
      small extra model call per turn, reading the conversation from the cache. Requires Claude Code: Codex does not offer it
      yet. Applies to sessions started or restarted after the change.
    </SettingSwitch>
  );
}
