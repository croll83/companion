---
title: Sessions & Permissions
description: Create sessions, manage them, and control agent permissions
---

# Sessions & Permissions

A session is a conversation with an agent backed by a CLI subprocess. Each session has its own message history, tool call log, task list, and permission state.

## Creating a session

Click **New Session** on the home page. Configure:

| Option | Description |
|---|---|
| **Backend** | Claude Code or Codex |
| **Working directory** | The folder the agent operates in |
| **Model** (Claude Code) | Which Claude model to use |
| **Branch** (optional) | Git branch to check out or create |
| **Use worktree** (optional) | Create an isolated [git worktree](#/docs/guides/git-worktrees) |
| **Environment** (optional) | Apply an [environment profile](#/docs/guides/environments) |
| **Linear issue** (optional) | Link a [Linear issue](#/docs/guides/linear-integration) for context |

Click **Start** to launch the session.

### What happens at creation

1. The server spawns a CLI subprocess (Claude Code or Codex) with `--sdk-url` pointing back to the server
2. The CLI connects to the server over WebSocket
3. The server bridges messages between the CLI and your browser
4. If a branch is selected, the server checks it out (or creates a worktree)

### Backend differences

**Claude Code** uses the NDJSON WebSocket protocol. It supports model selection, permission modes, and session resumption via `--resume`. Requires an Anthropic API key or Claude Pro/Team/Enterprise subscription.

**Codex** uses a JSON-RPC WebSocket protocol. It has its own authentication (OpenAI account) and supports an internet access toggle. Some features like permission modes may work differently.

The UI adapts to show only the options available for the selected backend.

### Via the REST API

```bash
curl -X POST http://localhost:3456/api/sessions \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -d '{
    "cwd": "/path/to/project",
    "backendType": "claude",
    "branch": "feature/my-branch",
    "useWorktree": true,
    "envSlug": "my-env-profile"
  }'
```

## Working with sessions

### Sidebar

The sidebar lists all active and recent sessions. Each entry shows the session name, backend type, status dot, and working directory. Click a session to switch to it.

The status dot:

- **Empty**: no CLI process is running for the session.
- **Grey**: the CLI is running, idle, and you have seen its last result.
- **Amber, pulsing**: the session is busy. A turn, a tool call or background work it started is running, so stopping its CLI would lose work. An amber pulsing ring means it waits for your approval.
- **Green**: the session delivered a result you have not seen yet, even if its CLI has stopped since.

A result counts as seen once the session is on screen with the Companion window focused. Unread state is kept by the server: it survives a reload and is the same on every device. Each domain header shows a badge with how many of its sessions have an unread result, and a result of a session you are not looking at shows a toast in the top right corner: click it to open the session. The gear next to the domain opens its settings (MCP servers, skills, plugins).

### Chat view

The chat view displays messages in a timeline:

- **User messages**: Your prompts
- **Assistant messages**: Streaming agent responses
- **Tool call blocks**: Expandable blocks showing the tool name, input, and output
- **Permission banners**: Inline approve/deny buttons for sensitive actions

Copying and quoting:

- **Inline code** (a path, an address, a command) copies itself when you click or tap it; it turns green for a moment. Inside a link the link opens instead. Code blocks have their own **Copy code** button.
- **File preview**: next to **Download**, **Copy** copies the text of a text or Markdown file, or the image itself. Copying an image needs Companion opened over HTTPS (or on `localhost`); over plain HTTP the browser allows text only, and the preview says so. Long-press or right-click the image to copy it from the browser's menu instead.
- **Quote**: select part of an answer and press **Quote**. The passage goes into the message box as a quote (`> ...`, colored) with an empty line after it for your comment. You can quote several passages in the same reply. The sent message shows them as quotes, apart from your text. Works with Claude Code and Codex.

### Task panel

The right-side panel shows a structured breakdown of the agent's work. Tasks are automatically extracted from `TodoWrite`, `TaskCreate`, and `TaskUpdate` tool calls. Each task shows its status: pending, in progress, or completed.

At the top of the panel, the **Project** and **User** sections list the configuration files the agent loads:

- **Claude Code sessions**:
  - `CLAUDE.md` and `CLAUDE.local.md`, from the session's directory up to the repository root
  - `.claude/settings.json`, `.claude/settings.local.json` and `.mcp.json`
  - commands, agents and skills, including symlinked skills and skills synced from claude.ai
- **Codex sessions**:
  - `AGENTS.md` from the session's directory up to the repository root
  - `~/.codex/AGENTS.md`. The Companion links it into every Codex session.
  - `~/.codex/config.toml`. The Companion copies it into each Codex session when the session is created, so an edit applies only to sessions created afterwards. Existing and resumed sessions keep their own copy.

Click a file to edit it. JSON and TOML files are checked before they are saved, and an invalid file is not written. Skills synced from claude.ai are read-only. Use the **+** button on a section to create a missing file, or a new command, agent or skill, from a template. The **+** button never overwrites an existing file.

### Session tabs

| Tab | Description |
|---|---|
| **Chat** | Main conversation view |
| **Diff** | File changes made during the session |
| **Editor** | In-app code editor (CodeMirror) |
| **Terminal** | Terminal access to the session's environment |
| **Process** | Raw CLI process output |

### Interrupting the agent

Click the **stop button** in the composer area to interrupt a running agent. This sends an interrupt signal to the CLI subprocess.

### Wake-ups (scheduled messages)

A wake-up sends a message into an existing session at a set time, so the agent picks up the work later with its whole conversation. Open the session's **Context** panel and use **Wake-ups → Schedule**:

- **Once**: a date and time
- **Repeat (cron)**: a 5-field cron expression, such as `0 9 * * 1-5`

Times are read in the time zone set in **Settings** (or the server's local zone when none is set). The panel lists pending wake-ups with their next time and a **Cancel** button. A wake-up that could not run shows why, with a **Dismiss** button.

When a wake-up fires, its message is sent as a user message that starts with `[scheduled wake-up <id>, set <when> by <who>]`, so the agent knows nobody typed it just now. Then:

- **The CLI is not running** (idle-killed, crashed, or the server restarted): the message is queued and the session is relaunched on its saved conversation (`--resume` for Claude Code, `thread/resume` for Codex). The message is delivered once the CLI is back.
- **A turn is running**: the message waits until the turn ends. It is never mixed into the running turn.
- **The session is archived**: a one-time wake-up is skipped. A recurring one skips that time and stays scheduled, in case the session is unarchived.
- **The session was deleted**: its wake-ups are deleted too.

Wake-ups survive restarts (they are stored in `~/.companion/wakeups/`, readable only by you). A one-time wake-up whose time passed while the server was down still fires at startup if it is less than 24 hours late. Otherwise it is shown as **missed**.

Wake-ups work the same for Claude Code and Codex sessions. A session can schedule its own wake-ups with the built-in `schedule_wakeup` tool (see [Companion MCP tools](#/docs/guides/companion-mcp)). From a script, use the REST API:

```bash
curl -X POST http://localhost:3456/api/sessions/SESSION_ID/wakeups \
  -H "Content-Type: application/json" \
  -d '{"message": "Check whether CI passed and fix it if not", "at": "2026-10-06T09:00"}'
```

Send `"cron": "0 9 * * 1-5"` instead of `at` for a repeating wake-up. A wake-up scheduled through the Companion MCP tools is recorded as created by that session (`"createdBy": "session:<id>"`), whatever the request body says.

### Sending a message to a session from outside

`POST /api/sessions/:id/message` with `{"content": "..."}` sends a user message into a session. It works for sessions whose CLI is not running: the message is queued and the session is relaunched on its saved conversation, like a wake-up. The response says `"delivery": "sent"` or `"queued"`. Archived sessions answer `409`.

### Domain name, Linear board

- **Rename**: in **Domains** → the domain → **⋯** → **Rename…**, change the name shown in Companion (sidebar, Home page, Domains page). Only the display name changes: the slug (in URLs such as `#/domains/herd`), the folder `~/companion_domain_<slug>/`, its memory and the sessions in it stay as they are. GLOBAL cannot be renamed. The heading of the domain's `CLAUDE.md` is not rewritten: edit it yourself if you want it to match.
- **Linear**: a domain can be linked to a Linear team or project. It then gets a **Board** tab with the team's issues, a **Take it** action that starts a session in the domain on an issue, and its own status rules for session start and archive. See [Linear Integration](#/docs/guides/linear-integration).

### Private MCP servers (OAuth, API key)

When you add an HTTP server in **Domains** → the domain (or GLOBAL) → **MCP servers** → **Add server**, Companion checks what it needs and shows it on the server's row:

- **open**: nothing to do.
- **OAuth**: sign in once from the row (**Sign in** → **Open the sign-in page**).
  - If the provider lets apps register themselves, Companion does it for you.
  - If not (Google, Microsoft…), register an OAuth client with the provider (type "Web application") with the redirect URI the row shows (`http://localhost:<port>/api/mcp-auth/callback`), then enter its client ID and secret on the row.
  - With the browser on Companion's machine the sign-in finishes by itself. From another device the last page does not load: copy its address and paste it on the row (**Finish**).
- **API key**: enter the key and the header it goes in (default `Authorization`, where a bare token becomes `Bearer <token>`).

Companion keeps the credentials (owner-only files under `~/.companion/mcp-auth/`) and refreshes OAuth tokens by itself. Claude Code and Codex sessions reach the server through Companion's own address (`/mcp-auth/<domain>/<server>`, this machine only, with a token per session), so the credentials never reach a session, its config files or its transcript, and one sign-in serves every session. Servers in GLOBAL share one sign-in for every domain.

Several servers of the same provider share one sign-in: Companion asks for the scopes of all of them at once. For Google Workspace's MCP servers (Drive, Gmail, Calendar, Docs, Sheets, Slides) it asks for the scopes Google documents for each, and for offline access, so the sign-in does not expire after an hour.

Changes apply when a session starts or reloads. A server added before this feature shows **access not checked**: use **Check access**. A server whose credentials you wrote yourself as headers in `mcp.json` is left as it is.

### Migrating a legacy session into a domain

Sessions started before domains show a yellow **legacy memory** badge in the session panel. They keep spawning as before (their own memory, no domain skills, MCP servers or instructions) until you migrate them, one at a time, with **Migrate to domain** → pick a domain (GLOBAL included) → **Migrate and restart**. The CLI restarts on the same conversation and folder, from then on with the domain's memory, skills, MCP servers and instructions.

What happens to the memory depends on the backend:

- **Claude Code** stops reading its folder auto-memory (`~/.claude/projects/<folder>/memory/`, or the folder the session was pinned to). Before migrating, a dialog lists the notes of that folder, each with its type, description and a preview. All are checked by default, except the ones whose file is already in the domain memory (shown as "already in the domain"). **Copy N notes and migrate** copies the checked notes into `~/companion_domain_<slug>/memory/`, adds one line per note to its `MEMORY.md`, then migrates. **Migrate without copying** migrates straight away, and **Cancel** changes nothing. Notes are copied, never moved: the old folder is left as it is. A note whose file name is already in the domain memory is never overwritten: it is reported as skipped. If the copy fails, the session is not migrated. A session with no folder memory migrates directly.
- **Codex** loses nothing: `~/.codex/AGENTS.md` is part of the domain instructions, project `AGENTS.md` files still apply, and the thread is the same. It migrates without a dialog.

### Archiving sessions

Remove sessions from the sidebar by archiving them. This:

- Stops the CLI subprocess
- Removes the session file from disk
- If a [Linear issue](#/docs/guides/linear-integration) is linked, prompts you to choose what happens to the issue status

## Permissions

When an agent wants to perform a sensitive action — writing files, running commands, accessing the network — The Companion intercepts the request and presents it for your approval.

### How it works

1. The CLI sends a permission request (e.g., "can I run `rm -rf node_modules`?")
2. A **permission banner** appears inline in the chat with the tool name and input
3. You click **Allow** or **Deny**
4. Your response is sent back to the CLI, which proceeds or skips accordingly

If you don't respond, the agent waits indefinitely — it will never act without your explicit consent.

### Permission modes

You can set the permission mode per session to control how much approval is required.

| Mode | Behavior |
|---|---|
| **Default** | Every sensitive tool call requires individual approval |
| **Accept Edits** | File edits are auto-approved; commands and network access still need approval |
| **Bypass** | All tool calls are auto-approved without prompting |

> **Warning:** Bypass mode removes all safety gates. Only use this in isolated environments or when you fully trust the agent's task.

You can change the permission mode at any time during a session. The change takes effect immediately for all subsequent tool calls.

### AI validation

AI validation uses a separate model to evaluate tool calls before execution. It categorizes each request as safe, dangerous, or uncertain.

#### Setup

1. Go to **Settings** and enter your **Anthropic API key**
2. Toggle **AI Validation** on

#### Categories

| Category | Behavior |
|---|---|
| **Safe** (read-only, benign commands) | Auto-approved if "auto-approve safe" is enabled |
| **Dangerous** (destructive commands like `rm -rf`) | Auto-denied if "auto-deny dangerous" is enabled |
| **Uncertain** | Shown to you with the AI's recommendation |

#### Per-session override

Click the **shield icon** in the session header to toggle AI validation on or off for that specific session, overriding the global setting.

### When an MCP server asks

An MCP server can ask something in the middle of a tool call (an MCP *elicitation*). Google's Workspace servers do it when an agent reads a file of an owner outside your Workspace domain: "Allow once / Always allow for this owner / Always allow this tool / Don't allow". Left unanswered, the tool call would wait forever, so Companion answers every one, for Claude Code and Codex alike.

What it answers is set per MCP server, in **Domains → MCP → the server's details → When the server asks**:

- **Sessions you use**: *Approve automatically* (default) consents for you, choosing an option that consents once (Google: "Allow once", which leaves Google's saved rules alone). *Ask me* shows the question in the session, with its choices; with no answer in 5 minutes it is declined and the session goes on.
- **Unattended agent runs** (scheduled, webhook, on demand): *Accept everything* (default) or *Reject everything*. An agent run never asks.

A domain's choice overrides GLOBAL's, and *As in GLOBAL* removes it, so GLOBAL holds the default for every domain. The key is the server's name, so it works for a domain's servers, GLOBAL's and the claude.ai connectors.

An automatic consent only fills what the form itself makes clear: a multiple choice with a consent option (allow, approve, accept, yes…), a consent checkbox, or a field with a default. A form that needs anything else (free text, a choice without a consent option) or a page to open is declined, and the reason is written in Companion's log, like every other decision.

## Session recovery

### Automatic persistence

Sessions are saved to disk as JSON files in `$TMPDIR/vibe-sessions/`. Writes are debounced to minimize I/O during streaming. The saved state includes the session configuration, message history, task list, permission state, and CLI process PID.

### What happens on server restart

1. The server reads all persisted session files
2. For each session with a recorded PID, it checks if the CLI process is still running
3. If alive, it gives a grace period for the CLI to reconnect its WebSocket
4. If gone (or no reconnection), the server relaunches the CLI with `--resume` using the session's internal ID

This means you can restart The Companion without losing your work. The agent picks up where it left off.

### Limitations

- If both the server and CLI crash simultaneously, the last few messages may not be persisted (due to write debouncing)
- Runtime state in the CLI process is lost on restart, though conversation history is preserved
