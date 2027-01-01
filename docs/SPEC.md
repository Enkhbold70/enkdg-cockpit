# EnkDG Cockpit — specification (draft v0.3, 2026-12-29)

EnkDG Cockpit (EnkDG = Enkhbold Digital): one local web app where I run my whole day: tickets, development sessions, CI,
lab VMs, code review, schedules and the skills/rules that drive the agents. Single user (me), this machine only.

Decisions (2026-12-29): name EnkDG Cockpit, repo and folder `enkdg-cockpit`; starts automatically at logon;
notifications both desktop and phone; `C:\dev\.claude` stays out of git for now (only read by the cockpit);
models are chosen per session type for token efficiency (§6.1).

## 1. Goals and non-goals

Goals
- One place to see everything that is running or waiting on me, without asking in chat.
- One place to start, steer, pause, resume and stop work: ticket runs, CI relay, reviews, lab jobs, free dev sessions.
- Answer agent questions and approvals from the UI instead of a terminal.
- Notify me when something needs me (question, red build, stuck agent, dead heartbeat).
- Edit skills and rules safely (diff, check, commit), never live-patched.

Non-goals
- No new delivery pipeline. `/ticket-work`, `/ci-relay`, `/review-queue`, `/ticket-review` and the devops
  scripts stay the workers. The portal hosts and drives them; it does not reimplement them.
- No new authority. Every write goes through an existing script or skill, under the same CLAUDE.md rules.
- No multi-user, no remote access, no stored credentials.

## 2. Principles

1. **Window, not owner.** The portal never decides a Jira move, push, merge or VM action on its own.
   The skill that owns the step does, exactly as today. The portal starts it and shows the result.
2. **Existing state is the source of truth.** Read `C:\dev\.claude\state\*`, `TicketLogs\*`, git and `gh`.
   The portal keeps only its own UI data (sessions it hosts, alerts, its action log).
3. **Allowlisted commands only.** Every button maps to a registry entry with typed parameters. No free shell box.
4. **Rule-based core.** The server is plain code (no tokens). Claude runs only inside hosted sessions.
5. **Fail closed.** STOP file, unreadable state or a guard error blocks the action and shows why.

## 3. Reference: MyAgenticAI (colleague's project)

Taken from it (proven ideas)
- Node 24 running TypeScript directly, no npm dependencies, no build step.
- Server bound to `127.0.0.1`, Host and Origin header checks (blocks other sites and DNS rebinding), strict CSP.
- Live UI over Server-Sent Events.
- One headless `claude -p --input-format stream-json --output-format stream-json` process per session;
  messages written to stdin, events parsed from stdout; `--session-id` then `--resume` across restarts.
- Watchdog: nudge a session that stopped without a request, recover a silent one, remind on open questions.
- PreToolUse guard hook as a safety net; `cleanEnv()` strips the parent Claude session variables.
- Persisted store with atomic write (`.tmp` + rename); per-session `log.jsonl`.
- Tests with a fake `claude` and temporary repositories; never real tickets.

Not taken (conflicts with my setup)
- Its own ticket pipeline and agent prompt (`prompts/agent.md`). Mine is `/ticket-work` with its stages,
  pre-push review, Jira rules, auto-merge rules and audit. Two pipelines would mean two owners.
- Its own worktrees, VM list and VM locking. Mine are `Start-Ticket.ps1` manifests, `vm-leases.json`,
  `Select-TicketVM.ps1` and `Release-TicketVM.ps1`.
- Push after the user's click, PR after QA. My order and gates are in CLAUDE.md and `/ticket-work`.
- Its copy of the build script. The portal calls the original scripts in place.

### 3.1 Reference: marein/dev-cockpit (public, MIT, Go)

Not usable as is: Linux/macOS only (needs tmux), generic (no ticket, CI queue, VM lease or Jira rules), edits the
global `~/.claude` config, and shares sessions through no-login links and Slack/Telegram bots.
Ideas to borrow, by phase:
- Phase 2: a "job" = a session plus a done criterion; checks run when the session stops and report only done or blocked.
- Phase 2: a readable copy view of a session's conversation.
- Phase 3: triggers (cron or event, such as a red build or a ticket going idle) that run a short session and
  notify; Web Push to the phone.
- Phase 3: cost panel: spend per session type, model and ticket (from the stream's usage events).
- Phase 5: message templates with `{{placeholders}}`; `/` skill picker in the message box.
- Any phase: a setup checklist of what is not configured yet (push, gh account, relay).

## 4. Architecture

```
 Browser (localhost:4520)
      │  SSE + JSON API (Host/Origin + per-launch token)
 ┌────▼────────────── EnkDG Cockpit server (Node 24, rule-based) ───────────────────┐
 │ Readers          Command registry      Session host            Watchdog/Notifier │
 │ state, logs,     typed, allowlisted    claude -p stream-json   timers, toasts    │
 │ git, gh, Jenkins → scripts & skills    one per session         phone push (opt.) │
 │                                         + guard hook                              │
 │ Action log (every click, args, result)          Store (data\cockpit.json)        │
 └───────┬───────────────────┬───────────────────────┬──────────────────────────────┘
         │ read              │ run                   │ spawn
  .claude\state\*      .claude\tools\*.ps1      claude.exe  (/ticket-work, /ci-relay,
  TicketLogs\*         .claude\tools\devops\*    /ticket-review, /review-queue, free sessions)
  rp-* repos, gh, Jenkins
```

- Location: `C:\dev\enkdg-cockpit` (own git repo). Data under `C:\dev\enkdg-cockpit\data` (gitignored).
- Port 4520 (MyAgenticAI uses 4517; both may run).
- Autostart: Windows scheduled task "EnkDG Cockpit" at logon (hidden window, restart on failure);
  `enkdg-cockpit.cmd` starts it by hand.
- UI language English. A per-launch random token is required on every POST (in addition to Host/Origin).

## 5. Modules (screens)

### 5.1 Today (home)
- "Needs me" list first: open questions, approvals, red builds, stuck sessions, review requests, PRs waiting on me.
- Running now: hosted sessions with stage and last message; CI queue; lab jobs.
- Morning brief panel (output of `/morning-brief`, refreshed on demand or at 08:00).
- Big **STOP** button: writes `C:\dev\.claude\state\bugfix-agent.STOP` (confirm dialog). **Clear STOP** is separate.

### 5.2 Tickets
Data: `state\tickets\<KEY>.json` manifests, `Get-TicketBoard.ps1`, `TicketLogs\<KEY>.md`,
`TicketLogs\scratchpad\<KEY>-notes.md`, Jira status (read-only, cached).

Card per ticket: key, title, line, repos, VM, stage, session state, Jira status, PRs, CI status, last audit line.
Actions:
| Action | Runs | Confirm |
|---|---|---|
| New run | `Start-Ticket.ps1` (manifest, worktree) then hosted session `/ticket-work RPI-n <line> <repos> <vm>` | Form review |
| Dry run | hosted `/ticket-work RPI-n --dry` | none |
| Resume | hosted `/ticket-work RPI-n --resume` | none |
| Answer / give task | message into the ticket's session | none |
| Pause | stop the session process (manifest stays) | none |
| Stop ticket | `Stop-Ticket.ps1` | yes, shows what it releases |
| Open | worktree in VS Code / Explorer, audit, diff vs base, PR links | none |

Detail tabs: Activity (session events), Audit (`<KEY>.md` rendered), Diff, Notes, CI, Jira.

### 5.3 Development (free sessions)
- Start a Claude session in a chosen repo or worktree with a title and first instruction; chat with it in the UI.
  This replaces most of my ad-hoc terminal chat.
- Repo state panel (as `/repo-state`): branch, dirty, ahead/behind for the five rp-dev-* repos plus
  rp-prism-backend.
- Quick actions: open in editor, run the repo's linter on changed files, single-unit Delphi compile.

### 5.4 CI and builds
Data: `state\ci-queue.json`, `ci-relay.json` heartbeat, `watch-alerts.json`, Jenkins (read).
- Queue table: ticket, PRs, build branch, status, handled status, age, installer.
- Relay: heartbeat age; **the portal can host the relay** by running `claude -p "/ci-relay tick"` every 10 minutes
  instead of a terminal `/loop`. Only one relay: the portal checks the heartbeat before each tick.
- Known-failure tags on red builds (CrowdStrike quarantine, Inno 6-only call, ISCC missing file).
- Start a build only through a hosted `/prism-build` session (confirm, shows BASE and branches).

### 5.5 Lab VMs
Data: `.vm-inventory.json`, `vm-leases.json`, `vm-*.busy`, `lab-guard-qualified.json`.
- Grid: VM, DB, line/build installed, lease owner, busy flag, last action.
- Actions map to devops scripts: Manage-VM (restore/checkpoint), Install-Prism, Deploy-Prism, Test-Prism,
  Analyze-Prism, Deploy-Prism `-Target AutoLogin`, **Prepare for test** (new chain script, see §10).
- Every lab action shows the exact script, VM and ticket before running (this click is the explicit
  confirmation the DevOps rule asks for). Lab changes require a live ticket and its reserved VM; no forced takeover.

### 5.6 Code review
- Review queue (from `Run-ReviewQueue.ps1` / `/review-queue` output): PR, author, verdict draft.
- **Approve queued** button runs `/review-queue approve` (my one-word OK, now a click).
- My PRs (from `Get-PrStatus.ps1`): whose move, red CI, conflicts, unanswered notes, auto-merge state.
- Review a PR or worktree: hosted `/ticket-review <target>`, report shown in the UI.

### 5.7 Schedules
- Windows tasks: `Prism CI Queue Watcher`, `Prism Review Queue`, `Prism Nightly Build Install`,
  `Claude Code - Client`: last run, result, next run. Run now / disable (confirm).
- Portal timers: relay tick, morning brief, Jira refresh. Heartbeats and their age.

### 5.8 Skills and rules
- Browse `C:\dev\.claude\skills\*`, `.claude\rules\*`, `.claude\docs\*`, `C:\dev\CLAUDE.md`.
- Edit in the UI → saved to a scratch copy → diff shown → **Check** (a hosted session reads the diff and
  reports conflicts with other rules, broken references, BOM) → **Apply** writes the file and commits it to the
  rules repo. No apply while any ticket session is running.
- Read-only for hosted ticket sessions (guard hook denies edits under `.claude\`).

### 5.9 Activity log
Every portal action: time (shown in Pacific), action id, parameters, exit code, duration, output file.

### 5.10 Connections (health row) and outages (2026-12-30)
- A dot per service in the header: GitHub (`gh api rate_limit`), Jira (`scripts\Get-Jira.ps1 -Probe`), and the
  `health` entries of config.local.json (any HTTP answer counts as up; an untrusted internal certificate too).
- A reader that fails keeps its last good items with `dataAt`; the page says "showing data from <time>".
  GitHub down folds every GitHub reader error into one Needs me row. Errors show their first line only.
- Never present unknown data as a state: no PR data reads "PR status unknown", never "all merged".

### 5.11 Jira (read-only)
- `scripts\Set-JiraToken.ps1` (run by the user) stores email + API token with DPAPI in %LOCALAPPDATA%\EnkDG.
  `Get-Jira.ps1` reads status, the Failed QA count and the latest comment per ticket; it never writes.
- Ticket cards show the Jira status and the round (Failed QA count + 1). Failed QA is a red Needs me row and
  the card offers "Start round N": `/ticket-work KEY --resume`, which the skill treats as a QA rework round.
- The Tickets page lists my unfinished RPI issues that have no ticket file here (`Get-Jira.ps1 -Assigned`), apart from
  the active tickets: a ticket enters the main list only when a run starts or its file is written.
- A ticket file without a session (registered by hand) shows its PRs, line builds and Jira status, and "Mark completed"
  (`ticket.complete`: Stop-Ticket directly, after confirmation). PRs are also found under the key its branches carry.
- "Finish run" (Stop-Ticket via /tickets finish) is enabled only after the PRs merge and Jira says QA passed.

### 5.12 Projects
`data\projects.json`: longer work (Shift4, RFID, a demo) or an idea without a ticket. Name, goal, tickets
(with Jira status), VMs, links (Confluence specs), milestones, open questions, notes, a folder. "Work on it"
fills the New session form with the project as context; an idea's session is told to stay local.

## 6. Session host

- Spawn: `claude.exe -p --input-format stream-json --output-format stream-json --verbose --model <m>
  --name "EnkDG <title>" --settings <session settings> --session-id <id>` (later `--resume <id>`),
  `cwd` = worktree or repo, env cleaned of parent session variables.
- `--model` is always passed explicitly: managed settings otherwise force Haiku.
- First message is the skill command (`/ticket-work …`, `/ci-relay tick`, `/ticket-review …`) or my text.
- Questions: headless sessions cannot open a question dialog. When a run ends with a decision request or a
  blocked state (final message or audit), the portal raises an alert; my answer is sent as the next message.
- Session states: queued, working, waiting-for-me, paused, done, failed. Max parallel sessions configurable (default 4).
- Watchdog (config): nudge after a turn ends with no result; recover after N silent minutes (longer while a tool
  runs); give up after 2 recoveries and alert; remind open questions every 15 minutes.
- Guard hook (settings file per session): denies edits under `C:\dev\.claude\` and outside the session's roots;
  everything else is left to the skill's own rules and the user's permission settings.
- Usage: show the session's token use and the account's 5-hour / 7-day usage when the stream reports it.

### 6.1 Model per session type

Rule: plain code first (no tokens); the cheapest model that holds the quality bar; Opus where code
correctness or a public write is at stake. Prices per 1M tokens in/out (cached 2026-12-10): Fable 5.2 $8/$40,
Opus 5.6 $4/$20, Sonnet 5.6 $2/$10, Haiku 5.5 $0.10/$0.50.

| Session type | Model | Effort | Why |
|---|---|---|---|
| `/ticket-work` (incl. --resume) | Opus 5.6 | high | Code changes, pre-push review, Jira/GitHub writes |
| `/ticket-work --dry` | Opus 5.6 | medium | Same reasoning, no publication |
| Hard ticket (manual toggle on the card) | Fable 5.2 | high | Only when Opus failed or the ticket is cross-version/replication-heavy |
| `/ticket-review`, skills/rules **Check** | Opus 5.6 | high | Independent judgment; rare |
| `/review-queue` | Opus 5.5 | CLI default | Same as the scheduled Run-ReviewQueue.ps1 (`--permission-mode auto`); never differ |
| `/ci-relay` tick | Sonnet 5.6 | medium | Rule-following Jira/GitHub steps; started only when the queue has an actionable entry |
| Free dev session | Opus 5.6 (selectable) | medium | Per session; I can switch |
| Morning brief, summaries, Jira status refresh, unknown build failure first pass | Haiku 5.5 | low | Read and summarize only, no writes |

Token savers built into the server (no model at all):
- The relay is spawned only when `ci-queue.json` has an actionable entry (most 10-minute ticks cost nothing).
- Board, CI, PR, VM, schedule and repo views are read by code, not by a session.
- Known build failures are tagged by pattern; a model looks only at unknown ones.
- Jira status is refreshed only while the UI is open and at most every 15 minutes.
Note: IT managed settings force Haiku for sub-agents inside sessions; the top-level `--model` is ours.

## 7. Command registry

```ts
{ id: 'vm.deploy', label: 'Deploy to VM', kind: 'script',
  exe: 'C:/dev/.claude/tools/devops/Deploy-Prism.ps1',
  params: { VM: vmName, Project: enum(...), Ticket: ticketKey },
  confirm: 'always', needs: ['noStop', 'liveTicket', 'leaseHeldByTicket'] }
```
- Params are validated (regex/enum) and passed as arguments, never concatenated into a shell string.
- `needs` are precondition checks run by the server before the command (STOP absent, lease, ticket live…).
- Output goes to `data\runs\<id>.log`; the UI shows the tail and a filtered error view.

Implemented (server/commands.ts, every call appended to `data\actions.jsonl`):
- `review.run {pr}`: one-shot `/review-queue <repo#n>` session run exactly as Run-ReviewQueue.ps1 runs it. Refused when STOP is set or
  the PR already has `reviewApprovalsEnough` (2) developer approvals. The skill keeps its own posting rules.
  While the skill's `run.lock` is held (or a cockpit review runs) the PR waits in `data\review-pending.json`;
  a 20 s timer starts the next one when the lock is free. `review.cancel` stops a review and removes only the
  lock that review took; `review.unqueue` drops a waiting PR.
- `ticket.launch {ticket, line?, repos[], vm?, dry, waitCi, resume}`: runs `Start-Ticket.ps1 <KEY> -Launch -Prompt
  "/ticket-work ..."`, the same terminal-tab path as today. The cockpit never hosts a /ticket-work run itself.
- `session.free`, `session.send`, `session.permission`, `session.stop`, `session.remove`: in-cockpit Claude
  sessions (stream-json, `--resume` after a stop). Permission prompts are answered only by a click in the UI.
- `stop.set`, `stop.clear`: write or delete `bugfix-agent.STOP`.

Rule (user, 2026-12-29): a cockpit action that has an existing flow runs that flow exactly (same script, model,
permission mode). The cockpit adds a button and a view, never a second variant.

Pull requests view: tabs To review (open requests with developer approvals; Review now), Mine, Auto-review history
(`/review-queue` state.json and review-queue.md). Machine-specific values (`devTeam`) live in the untracked
`config.local.json`.

## 8. Safety

- Bound to 127.0.0.1; Host/Origin checks; per-launch token on POST; CSP `default-src 'self'`.
- STOP file checked before every command and session start.
- No secrets: never read `config.ps1` values into the UI or logs; output is shown as produced by the scripts,
  which already redact.
- Jira, GitHub and audit text produced by sessions stays English; the portal adds none of its own.
- One owner: the portal never runs a second delivery flow for a ticket that has a live session elsewhere
  (manifest session check via `ListAgents`/manifest before start).
- Adoption of a stale manifest only after my explicit approval in the UI (mirrors the CLAUDE.md rule).

## 9. Data

`data\cockpit.json` (sessions, alerts, settings), `data\sessions\<id>\log.jsonl`, `data\runs\<id>.log`,
`data\actions.jsonl`. Atomic writes. Nothing from here is required by the existing tools.

## 10. New helper scripts (outside the portal, usable from a terminal too)

- `Prepare-TestVM.ps1`: install or restore → AutoLogin → ClientNG debug flag → hosts pins → health check.
- `Classify-BuildFailure.ps1`: tags a Jenkins console with known causes.
- `Start-Ticket.ps1 -NoTerminal` (or equivalent) so the portal can host the session instead of a new terminal.

## 11. Testing

- `npm test` with a fake `claude` (stream-json script), temporary git repos and a temporary state folder.
- Never touch real tickets, Jira, GitHub or VMs in tests. Command registry tested with dry stubs.

## 12. Phases

| Phase | Scope | Done when |
|---|---|---|
| 1 | Read-only: Today, Tickets, CI, VMs, Schedules, My PRs | Shows the same facts as Get-TicketBoard, CiQueue List, Get-PrStatus |
| 2 | Session host + ticket actions (new, dry, resume, answer, pause), STOP | A dry run goes end to end from the UI |
| 3 | Relay tick and review queue hosted; notifications | No terminal `/loop` needed for the relay |
| 4 | Lab actions + Prepare-TestVM | A VM is test-ready in one click |
| 5 | Free dev sessions, code review screen | My daily chat moves into the portal |
| 6 | Skills and rules editor with check and commit | A rule change goes diff → check → commit |

Status (2027-01-01): phases 1-4 done; ticket runs can be hosted here (questions answered on the card).
Phase 3 phone push via an ntfy topic (data\push.json). Phase 5: PR review screen (diff, reviews, my runs).
Phase 6: Markdown under .claude\skills, agents, rules, docs, commands and C:\dev\CLAUDE.md is edited with
diff → check → save; `.claude` has no git, so "commit" is a backup under data\backups plus data\edits.jsonl.
Settings, hooks, config, tools and state are never editable here.

## 13. Notifications

Desktop toast and phone push for: question waiting, red build, stuck session, dead relay heartbeat, STOP set.
Phone push only for the first three and for anything waiting more than 30 minutes; no ticket text beyond the key.

## 14. Open items

1. Remote for `enkdg-cockpit` on the personal GitHub account (Enkhbold70): an empty private repo is created by
   hand on github.com and pushed through the `github-personal` SSH alias, so `gh` stays on the work account.
   The code holds local paths and the Jira site name; no credentials.
