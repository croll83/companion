---
title: CLI & API Reference
description: Complete reference for CLI commands, environment variables, and REST API endpoints
---

# CLI & API Reference

## CLI commands

| Command | Description |
|---|---|
| `the-companion` | Start server in foreground (default) |
| `the-companion serve` | Start server in foreground (explicit) |
| `the-companion install` | Register as a background service (launchd/systemd) |
| `the-companion start` | Start the background service |
| `the-companion stop` | Stop the background service |
| `the-companion restart` | Restart the background service |
| `the-companion uninstall` | Remove the background service |
| `the-companion status` | Show service status |
| `the-companion logs` | Tail service log files |

### Options

| Option | Description | Default |
|---|---|---|
| `--port <n>` | Override the server port | `3456` |

### Examples

```bash
# Custom port
the-companion --port 8080

# Custom auth token
COMPANION_AUTH_TOKEN="my-token" the-companion

# Install and run as service
the-companion install && the-companion start && the-companion status

# View logs
the-companion logs
```

## Environment variables

| Variable | Description | Default |
|---|---|---|
| `COMPANION_AUTH_TOKEN` | Auth token (overrides `~/.companion/auth.json`) | Auto-generated |
| `COMPANION_RECORD` | Set to `0` or `false` to disable protocol recording | `true` |
| `COMPANION_RECORDINGS_DIR` | Override recordings directory | `~/.companion/recordings/` |
| `COMPANION_RECORDINGS_MAX_LINES` | Max total lines before recording rotation | `1,000,000` |

## REST API

All endpoints require `Authorization: Bearer YOUR_TOKEN` header.

Requests made directly on the Companion machine are accepted without a token: they must come from loopback (`127.0.0.0/8` or `::1`), address Companion by a loopback name (`localhost`, `*.localhost`, `127.x.x.x`, `[::1]`), and, when they carry an `Origin` header, come from a page on a loopback name too. So a website open in a browser on the same machine (or one that rebinds its DNS name to `127.0.0.1`) cannot use the API or read the token from `/api/auth/auto`. A reverse proxy or tunnel on the same machine also connects from loopback, but for remote clients: any request carrying `X-Forwarded-For`, `X-Real-IP`, `Forwarded`, `CF-Connecting-IP` or `True-Client-IP` needs the token (header, `companion_auth` cookie, or `?token=` for WebSockets), and `/api/auth/auto` does not hand it out. Configure your proxy to add `X-Forwarded-For` (nginx: `proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;`).

The built-in `companion` MCP server of each session uses its own token (`cmcp_…`). That token identifies the session and opens only the wake-up, agent and run routes its tools use. Companion's auth token (`COMPANION_AUTH_TOKEN`) is not passed to Claude Code or Codex. See [Companion MCP tools](#/docs/guides/companion-mcp).

The [router MCP](#/docs/guides/router-mcp) at `/mcp` (outside `/api`) has its own token too (`crt_…`, from **Settings → Router MCP**), answers only on loopback and the tailnet, and never accepts the main token.

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/api/router-mcp` | Router settings: `mode` (`off`, `read`, `full`), `caller`, `token`, `url` |
| `PUT` | `/api/router-mcp` | Change `mode` and/or `caller` |
| `POST` | `/api/router-mcp/regenerate` | New router token; the old one stops working |

### Sessions

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/api/sessions` | List all sessions |
| `POST` | `/api/sessions` | Create a new session |
| `GET` | `/api/sessions/:id` | Get session details |
| `DELETE` | `/api/sessions/:id` | Archive a session |
| `POST` | `/api/sessions/:id/message` | Send a user message (`{"content": "..."}`). A stopped CLI is relaunched on its conversation and gets the message queued (`"delivery": "queued"`); archived sessions get `409` |
| `GET` | `/api/sessions/:id/legacy-memory` | Legacy session (from before domains): the notes of the Claude folder memory it would stop reading once migrated (`{backend, dir, notes}`); `?domain=<slug>` flags each note already in that domain's memory (`existsInDomain`). Codex sessions answer `{"backend": "codex", "notes": []}`. `404` unknown session, `409` not legacy |
| `POST` | `/api/sessions/:id/legacy-memory/copy` | Copy notes of that folder memory into a domain's memory: `{"domain": "herd", "files": ["note.md"]}`. Never moves, deletes or overwrites; returns `{copied, skipped}` |
| `POST` | `/api/sessions/:id/migrate-domain` | Migrate a legacy session into a domain (`{"domain": "herd"}`); its CLI restarts on the same conversation |
| `GET` | `/api/sessions/:id/wakeups` | List the session's wake-ups (pending and recently skipped, missed or delivered) |
| `POST` | `/api/sessions/:id/wakeups` | Schedule a wake-up: `{"message": "...", "at": "2026-10-06T09:00"}` or `{"message": "...", "cron": "0 9 * * 1-5"}`, optional `"createdBy": "session:<id>"` |
| `DELETE` | `/api/sessions/:id/wakeups/:wakeupId` | Cancel (or dismiss) a wake-up |

### Domains and Linear

| Method | Endpoint | Description |
|---|---|---|
| `PATCH` | `/api/domains/:slug` | Change a domain; `{"name": "Baskets"}` renames its display name only (the slug never changes) |
| `GET` | `/api/domains/:slug/linear` | The domain's Linear link (`{link: null}` when none) and the transition rules that apply (`rules.start`, `rules.archive`, each with its `source`: `domain`, `connection` or `settings`). Never returns an API key |
| `PUT` | `/api/domains/:slug/linear` | Link the domain: `{"connectionId": "...", "teamId": "...", "projectId": "..."}` (`projectId` optional = whole team), optional `autoTransition` / `archiveTransition`: `null` (connection default), `{"enabled": false}` or `{"enabled": true, "stateId": "..."}`. Team, project and states are checked with Linear |
| `DELETE` | `/api/domains/:slug/linear` | Unlink the domain |
| `GET` | `/api/linear/teams/:teamId/projects?connectionId=` | Projects of a team (for the link picker) |
| `GET` | `/api/domains/:slug/linear/board` | The board: `states` (ordered, `hidden` for canceled/duplicate), `issues`, `viewer`, `sessions` (issue id → linked sessions). `?refresh=1` skips the 30 s cache. `404` with `reason: "not_linked"`, `409` with `connection_missing` or `team_missing` |
| `POST` | `/api/domains/:slug/linear/issues/:issueId/state` | Move an issue: `{"stateId": "..."}` (a state of the linked team) |
| `POST` | `/api/domains/:slug/linear/issues/:issueId/take` | Assign the issue to the connection's user and, if not started, move it to the team's first started state. Returns the issue, `moved` and `connectionId` |

### Prompts

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/api/prompts` | List all prompts (`?cwd=` and `?scope=` filters) |
| `GET` | `/api/prompts/:id` | Get a single prompt |
| `POST` | `/api/prompts` | Create a prompt |
| `PUT` | `/api/prompts/:id` | Update a prompt |
| `DELETE` | `/api/prompts/:id` | Delete a prompt |

### Agents

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/api/agents` | List all agents |
| `GET` | `/api/agents/:slug` | Get agent details |
| `POST` | `/api/agents` | Create an agent |
| `PUT` | `/api/agents/:slug` | Update an agent |
| `DELETE` | `/api/agents/:slug` | Delete an agent |
| `GET` | `/api/agents/:slug/export` | Export agent as JSON |
| `POST` | `/api/agents/import` | Import an agent from JSON |
| `POST` | `/api/agents/:slug/toggle` | Enable or disable an agent |
| `POST` | `/api/agents/:slug/run` | Run now (`{"input": "..."}` optional; `409` while a run is in progress). The response has the run's `sessionId` |
| `GET` | `/api/agents/:slug/executions` | Recent runs of an agent (since the server started) |
| `GET` | `/api/executions` | All runs (`?agentId=`, `?triggerType=`, `?status=running\|success\|error`, `?limit=`, `?offset=`) |
| `GET` | `/api/executions/:sessionId/result` | A run's status and final answer (`?maxChars=`, default 4000, at most 20000) |
| `POST` | `/api/agents/:slug/webhook/:secret` | Trigger agent via webhook. Needs no token, but only answers loopback and Tailscale addresses (see [Agents](#/docs/guides/agents)) |

### Environments

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/api/envs` | List all profiles |
| `GET` | `/api/envs/:slug` | Get a single profile |
| `POST` | `/api/envs` | Create a profile |
| `PUT` | `/api/envs/:slug` | Update a profile |
| `DELETE` | `/api/envs/:slug` | Delete a profile |

### Git

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/git/repo-info?path=` | Check if a path is a git repo |
| `GET` | `/git/branches?repoRoot=` | List all branches with metadata |
| `POST` | `/git/fetch` | Run `git fetch --prune` |
| `GET` | `/git/worktrees?repoRoot=` | List all worktrees |
| `POST` | `/git/worktree` | Create or reuse a worktree |
| `DELETE` | `/git/worktree` | Remove a worktree |
| `POST` | `/git/pull` | Run `git pull` |

### Recordings

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/api/recordings` | List all recording files |
| `GET` | `/api/sessions/:id/recording/status` | Check if a session is recording |
| `POST` | `/api/sessions/:id/recording/start` | Start recording for a session |
| `POST` | `/api/sessions/:id/recording/stop` | Stop recording for a session |
