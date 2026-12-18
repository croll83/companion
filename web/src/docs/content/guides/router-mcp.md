---
title: Router MCP
description: Let an assistant on your tailnet find sessions, send them messages and read the answers
---

# Router MCP

The router is an MCP server built into Companion. An assistant that runs on another machine of your tailnet (for example a voice assistant) uses it to work with your sessions: find the right one, send it a message, wait for the answer, or create a new session in a domain.

It is not the [`companion` MCP of each session](#/docs/guides/companion-mcp): that one lets a session schedule its own wake-ups and agents. The router is for a caller outside Companion.

## Turn it on

Open **Settings → Router MCP**:

- **Access**: `Off` (the default: every call is refused), `Read only` (list and read), or `Full` (also send messages, create sessions and stop turns).
- **Address**: `http://<this host's tailnet IP>:<port>/mcp`. Give it to the MCP client.
- **Caller name**: who the forwarded messages say they come from.
- **Token**: the router's own bearer token. **Copy** it into the client's secrets. **Regenerate** makes a new one at once; the old one stops working.

The settings are saved in `~/.companion/router-mcp.json` (readable only by you).

### Client configuration

The transport is MCP streamable HTTP (JSON answers, no server stream). For a Hermes profile:

```yaml
mcp_servers:
  companion:
    url: http://<tailnet-ip>:3456/mcp
    headers:
      Authorization: "Bearer ${COMPANION_ROUTER_TOKEN}"
    timeout: 300
```

Store the token as a secret of the one profile that should use it: any client holding it gets the router's tools. Set the client's tool timeout above the longest `wait_s` you use (the maximum is 280 seconds).

## Security

- **Its own token.** The router never accepts the main Companion token, and the caller never sees it. The main API's localhost exception does not apply: a request relayed by a local reverse proxy still needs the router token.
- **Tailnet only.** Requests must come from loopback or a Tailscale address, and so must every address in forwarding headers (`X-Forwarded-For` and similar). A public domain in front of Companion cannot reach the router.
- **What Full means.** There is no tool to delete or archive sessions, change settings or restart Companion. But sessions the router creates run tools without asking (like sessions created in the UI), and `cwd` can be any existing folder: with Full access the caller can have commands run on this host as your user. Give the token only to a client you trust that much.
- **Settings stay on the tailnet.** **Settings → Router MCP** (and `/api/router-mcp`) answers only when the browser and any proxy in between are on loopback or the tailnet, because it shows the token.
- **Turning it down stops the queue.** Messages queued with `if_busy: "queue"` are dropped when access goes below Full or the token is regenerated.
- **Marked messages.** Every message the router forwards starts with `[message from <caller>, sent to this session through the Companion router]`, so the session knows who is writing. Set the caller's name in **Settings → Router MCP** (default `Assistant`).
- **Domain policies apply.** Router sessions are interactive sessions: the [MCP question policy](#/docs/guides/sessions-and-permissions) of their domain applies as usual. A session stopped on a question or an approval reports `needs_input`; answer it in Companion.
- **Rate limits.** 120 calls a minute; 30 messages, creations or interrupts every 10 minutes; 10 new sessions an hour. Over a limit, the answer says how long to wait.
- **Call log.** Every call (time, address, tool, arguments cut to 200 characters, outcome, duration) is appended, and refused requests at most once a minute per address, to `~/.companion/logs/router-mcp.jsonl`. Past 5 MB the file moves to `router-mcp.jsonl.1`.

## Tools

Every result is JSON text with `"ok": true`, or `"ok": false` with an `error` code and a `message` to relay. Errors are never returned as MCP tool errors, because some clients turn a server off after a few of those.

| Tool | Access | What it does |
|---|---|---|
| `list_domains` | read | Domains with their number of open sessions and how many are busy |
| `list_sessions` | read | Open sessions, newest activity first: id, name, domain, backend (`claude`, `codex`, `local`), status, last activity, folder. Filters: `domain`, `query` (text in name or folder), `backend`, `status`, `limit` (30, max 100). Agent runs only with `include_agent_runs` |
| `get_session` | read | One session, with what it waits for (`needs_input`) and its last answer |
| `get_messages` | read | The last `last_n` messages (10, max 50) of the chat: user and assistant text only, at most 4,000 characters each and 24,000 in all (`truncated: true` when cut) |
| `get_reply` | read | A ticket's status and answer (optionally waiting `wait_s` for it; `session_status` while it runs), or a session's last answer |
| `send_message` | full | Send `text` to `session_id` and wait up to `wait_s` seconds (90 by default, 0 to return at once) for the answer |
| `create_session` | full | New session in `domain`: `backend` (claude by default), `cwd` (an existing folder; default the domain folder) or `folder` (a new folder in the domain), `name`, `model`, `effort`, and an optional first `prompt` handled like `send_message` |
| `interrupt_session` | full | Stop the running turn, like the Stop button. Router messages queued for that session are dropped |
| `route_command` | full | Find the session a free-text command is about and send it there (see below) |

Session ids can be given in full or as their first 8 characters.

### Statuses

`idle`, `busy` (a turn is running), `needs_input` (waiting for an approval or an MCP question in Companion), `stopped` (its CLI is not running: a message restarts it on the same conversation), `starting`. Background work that outlives its turn (a background shell, a monitor) does not make a session busy: it shows as `background_tasks`, and the session takes messages meanwhile.

### Sending and waiting

A message is never pushed into a running turn, nor sent while other messages wait for the session's CLI to start (they run first: the router starts the CLI for them). In those cases, and while the session waits for an approval or an MCP question, `send_message` answers `busy` (or `needs_input`), unless `if_busy: "queue"`: then the message waits (up to 30 minutes) and goes out when the session is free, one at a time.

The answer is the assistant's text written after the message, up to the end of the turn. If someone else writes to the session meanwhile (from the web UI, for example), part of it may answer them: the result then has `"mixed": true`. If the turn takes longer than `wait_s`, the result has `"status": "sent"` (or `"waiting_for_session"` while queued) and a `ticket`: ask again with `get_reply`. Final statuses are `done` (with `reply`), `failed` (with `error`: the turn ended with an error, the CLI exited, or no answer came within 6 hours) and `interrupted`. Tickets live in memory for 24 hours and are lost when Companion restarts; the answer itself stays in the chat (`get_reply` with `session_id`, or `get_messages`).

With `spoken: true` the message also asks for a short answer in plain sentences, because it will be read aloud.

### Routing a command

`route_command` matches the words of `text` against each open session's name, folder and domain, with a bonus when the command contains a session's whole name and a small one for recent activity. `domain_hint` (a slug or name) limits the search to that domain. It sends only when one session clearly wins, and returns it as `routed_to` with the reasons. Otherwise nothing is sent:

- `ambiguous`: several sessions fit; the `candidates` come back, so ask which one and use `send_message`.
- `no_match`: nothing fits; when the command names a domain, its recent sessions come back as candidates. Use `list_sessions` or `create_session`.

`text` is what is matched and, unless `message` is given, also what is sent. Pass `message` to send something cleaner, for example without the words that name the session.

### Error codes

`not_found` (no such session, domain or ticket), `archived`, `busy`, `needs_input`, `invalid_argument`, `create_failed`, `ambiguous`, `no_match`, `forbidden` (the access level does not allow the tool), `rate_limited` (with `retry_after_s`), `internal`. A CLI that exits during the turn makes the ticket `failed` with an error starting with `backend_dead`.
