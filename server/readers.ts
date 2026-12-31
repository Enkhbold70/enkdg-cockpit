// Read-only views of the existing tooling state. Nothing here writes outside EnkDG.
import fs from 'node:fs';
import path from 'node:path';
import { claudeSessionsDir, parseCsv, readJson, ROOT, run, tailLines, type Config } from './core.ts';
import { isNetworkError, shortError, type HealthItem } from './health.ts';

export interface Section<T> { at: string; items: T; error?: string }
const now = () => new Date().toISOString();
const minutesSince = (iso?: string) => (iso ? (Date.now() - Date.parse(iso)) / 60_000 : NaN);

// ---------------------------------------------------------------- STOP
export function readStop(cfg: Config) {
  const file = path.join(cfg.stateDir, 'bugfix-agent.STOP');
  return { set: fs.existsSync(file), file };
}

// ---------------------------------------------------------------- CI queue + relay
export const ACTIONABLE = ['PACKAGE_RUNNING', 'READY', 'FAILED', 'NO_RUN', 'INSTALLER_MISSING'];
// RELEASED is handed back to the ticket owner (resume it), so it stays open.
export const CLOSED = ['DONE'];

export interface QueueEntry {
  ticket: string; status: string; handledStatus?: string; prs?: string[]; line?: string; base?: string;
  pushedAt?: string; lastChecked?: string; lastError?: string; reason?: string; headVerified?: boolean;
  package?: { number?: number; result?: string; building?: boolean; url?: string; started?: string } | null;
  check?: { number?: number; result?: string; building?: boolean; url?: string; started?: string } | null;
  installer?: { path?: string; version?: string; written?: string } | null;
  enqueuedAt?: string; log?: string[];
  actionable?: boolean;
  times?: QueueTimes;
}
/** When the entry was queued, its first build started, the installer was written and the handoff finished. */
export interface QueueTimes {
  queued?: string; started?: string; built?: string; done?: string;
  waitMin?: number; buildMin?: number; handoffMin?: number; totalMin?: number;
}

const ms = (s?: string) => (s ? Date.parse(s) : NaN);
const mins = (a?: string, b?: string) => {
  const d = (ms(b) - ms(a)) / 60_000;
  return Number.isFinite(d) && d >= 0 ? Math.round(d) : undefined;
};
export function queueTimes(e: QueueEntry, at = new Date().toISOString()): QueueTimes {
  const queued = e.enqueuedAt ?? e.pushedAt;
  const started = [e.check?.started, e.package?.started].filter((s): s is string => !!s && !isNaN(ms(s))).sort()[0];
  const built = e.installer?.written;
  // A closed entry finished at its last log line (the relay or the session that handled it).
  const done = CLOSED.includes(e.status)
    ? (e.log ?? []).map(l => /^(\d{4}-\d\d-\d\dT[\d:.]+Z)/.exec(l)?.[1]).filter(Boolean).sort().at(-1) ?? e.lastChecked
    : undefined;
  return {
    queued, started, built, done,
    waitMin: mins(queued, started ?? (done ? undefined : at)),
    buildMin: started ? mins(started, built ?? (done ? undefined : at)) : undefined,
    handoffMin: built ? mins(built, done ?? at) : undefined,
    totalMin: mins(queued, done ?? at),
  };
}

export function readQueue(cfg: Config): Section<QueueEntry[]> {
  const r = readJson<QueueEntry[] | QueueEntry>(path.join(cfg.stateDir, 'ci-queue.json'));
  if (r.error) return { at: now(), items: [], error: r.error };
  const list = r.value == null ? [] : Array.isArray(r.value) ? r.value : [r.value];
  for (const e of list) {
    e.actionable = ACTIONABLE.includes(e.status) && e.status !== (e.handledStatus ?? '');
    e.times = queueTimes(e);
  }
  // Open entries first, newest queued on top; finished ones below, most recently finished first.
  const key = (e: QueueEntry) => (CLOSED.includes(e.status) ? ms(e.times?.done) : ms(e.times?.queued)) || 0;
  list.sort((a, b) => Number(CLOSED.includes(a.status)) - Number(CLOSED.includes(b.status)) || key(b) - key(a));
  return { at: now(), items: list };
}

export function readRelay(cfg: Config) {
  const r = readJson<{ session?: string; heartbeat?: string }>(path.join(cfg.stateDir, 'ci-relay.json'));
  if (r.error) return { alive: false, error: r.error };
  if (r.missing || !r.value?.heartbeat) return { alive: false, never: true };
  const age = minutesSince(r.value.heartbeat);
  return { alive: age < cfg.relayStaleMinutes, session: r.value.session, heartbeat: r.value.heartbeat, ageMinutes: Math.round(age) };
}

// ---------------------------------------------------------------- tickets
export interface TicketView {
  ticket: string; status: string; line?: string; vm?: string | null; session?: string;
  created?: string; updated?: string; repos: { name: string; branch?: string; base?: string; path?: string }[];
  audit?: { updated: string; last: string[] }; idleHours?: number; error?: string; lastActivity?: string;
  paused?: string; // when state\tickets\<KEY>.pause was written
  stage?: { name: string; status: string; start?: string; runStarted?: string; mode?: string; done: number; total: number;
    runs?: number; timeline?: { name: string; status: string; start?: string; end?: string; min: number; wait?: string }[] };
}

/** Where the latest /ticket-work run is, from TicketLogs\timing\<KEY>.json (Add-TimingRow.ps1). */
export function readStage(cfg: Config, ticket: string): TicketView['stage'] | undefined {
  const r = readJson<any>(path.join(cfg.ticketLogs, 'timing', `${ticket}.json`));
  const run = r.value?.runs?.at(-1), rows: any[] = run?.rows ?? [];
  const row = rows.at(-1);
  if (!row) return undefined;
  // The writer stores "§" as UTF-8 read back as ANSI ("Â§"); show it as written.
  const fix = (s: unknown) => String(s ?? '').replace(/Â§/g, '§');
  const name = fix(row.stage);
  // Every stage of the latest run, for the card's timeline; minutes are work plus logged waiting.
  const timeline = rows.map(x => ({ name: fix(x.stage), status: x.status ?? '', start: x.start, end: x.end,
    min: Math.round((Number(x.execMin) || 0) + (Number(x.waitMin) || 0)), wait: /[a-z]/i.test(String(x.waitReason ?? '')) ? String(x.waitReason).trim() : undefined }));
  return { name, status: row.status ?? '', start: row.start, runStarted: run.started, mode: run.mode,
    done: rows.filter(x => x.status && x.status !== 'OPEN').length, total: rows.length, runs: r.value.runs.length, timeline };
}

// ---------------------------------------------------------------- run metrics (TicketLogs\timing)
export interface RunMetric {
  ticket: string; mode?: string; started: string; ended?: string; execMin: number; waitMin: number; last: string; lastStatus: string;
  /** Part of waitMin spent on a decision or answer from the user. */
  waitMeMin: number;
  /** The stage that took longest in this run (work plus waiting). */
  topStage?: string; topStageMin?: number;
}
export interface RunMetrics {
  runs: RunMetric[]; stages: { name: string; min: number; runs: number; tickets: string[] }[]; waits: { reason: string; min: number; tickets: string[] }[];
}

/** Ticket runs started in the last `days`, with where their time went (work vs waiting, by stage and wait reason). */
export function readRunMetrics(cfg: Config, days = 7, at = Date.now()): Section<RunMetrics> {
  const dir = path.join(cfg.ticketLogs, 'timing'), since = at - days * 86_400_000;
  const out: RunMetrics = { runs: [], stages: [], waits: [] };
  if (!fs.existsSync(dir)) return { at: now(), items: out };
  const stages = new Map<string, { name: string; min: number; runs: Set<string>; tickets: Set<string> }>();
  const waits = new Map<string, { min: number; tickets: Set<string> }>();
  const addWait = (why: string, min: number, ticket: string) => {
    const w = waits.get(why) ?? { min: 0, tickets: new Set<string>() };
    w.min += min; w.tickets.add(ticket); waits.set(why, w);
  };
  for (const f of fs.readdirSync(dir).filter(f => /^RPI-\d+\.json$/i.test(f))) {
    const r = readJson<any>(path.join(dir, f));
    if (r.error) return { at: now(), items: out, error: `${f}: ${r.error}` };
    for (const run of r.value?.runs ?? []) {
      if (!run.started || Date.parse(run.started) < since) continue;
      const rows: any[] = run.rows ?? [], key = `${r.value.ticket}/${run.id ?? run.started}`;
      const m: RunMetric = { ticket: r.value.ticket, mode: run.mode, started: run.started, execMin: 0, waitMin: 0, last: '', lastStatus: '', waitMeMin: 0 };
      const byStage = new Map<string, { name: string; min: number }>();
      const isMe = (why: string) => /user|decision|answer/i.test(why);
      let prev: any = null;
      for (const row of rows) {
        const name = String(row.stage ?? '').replace(/Â§/g, '§'), ex = Number(row.execMin) || 0, wt = Number(row.waitMin) || 0;
        m.execMin += ex; m.waitMin += wt;
        if (row.end && (!m.ended || row.end > m.ended)) m.ended = row.end;
        // Stage names drift in case between runs ("§7 Deploy" / "§7 deploy"); merge them.
        const sk = name.toLowerCase(), s = stages.get(sk) ?? { name, min: 0, runs: new Set<string>(), tickets: new Set<string>() };
        s.min += ex + wt; s.runs.add(key); if (ex + wt > 0) s.tickets.add(m.ticket); stages.set(sk, s);
        const own = byStage.get(sk) ?? { name, min: 0 }; own.min += ex + wt; byStage.set(sk, own);
        const reason = String(row.waitReason ?? '').trim() || 'unknown';
        if (wt > 0) { addWait(reason, wt, m.ticket); if (isMe(reason)) m.waitMeMin += wt; }
        // A stop between stages (BLOCKED, then a resume later) is logged as 0 min; count the gap as waiting.
        const gap = prev?.end && row.start ? (Date.parse(row.start) - Date.parse(prev.end)) / 60_000 : 0;
        if (gap >= 5) {
          const why = prev.status === 'BLOCKED' ? `stopped: ${String(prev.waitReason ?? '').trim() || 'blocked'}` : 'idle between stages';
          m.waitMin += Math.round(gap); addWait(why, Math.round(gap), m.ticket);
          if (isMe(why)) m.waitMeMin += Math.round(gap);
        }
        prev = row;
      }
      const lastRow = rows.at(-1);
      m.last = String(lastRow?.stage ?? '').replace(/Â§/g, '§'); m.lastStatus = lastRow?.status ?? '';
      const top = [...byStage.values()].sort((a, b) => b.min - a.min)[0];
      if (top?.min) { m.topStage = top.name; m.topStageMin = top.min; }
      out.runs.push(m);
    }
  }
  out.runs.sort((a, b) => b.started.localeCompare(a.started));
  out.stages = [...stages.values()].map(s => ({ name: s.name, min: s.min, runs: s.runs.size, tickets: [...s.tickets] })).sort((a, b) => b.min - a.min);
  out.waits = [...waits].map(([reason, w]) => ({ reason, min: w.min, tickets: [...w.tickets] })).sort((a, b) => b.min - a.min);
  return { at: now(), items: out };
}

/** Claude processes that work a ticket: started as `claude -n RPI-n ...` by Start-Ticket's launcher. */
export async function readTicketAgents(cfg: Config): Promise<Section<Record<string, { pid: number; started: string }>>> {
  const ps = "Get-CimInstance Win32_Process -Filter \"Name='claude.exe'\" | ForEach-Object { [pscustomobject]@{ pid = $_.ProcessId; started = $_.CreationDate.ToUniversalTime().ToString('o'); cmd = $_.CommandLine } } | ConvertTo-Json -Compress";
  const r = await run('powershell', ['-NoProfile', '-NonInteractive', '-Command', ps], { timeoutMs: 30_000 });
  if (r.code) return { at: now(), items: {}, error: `process list: ${(r.err || r.out).trim().slice(0, 200)}` };
  const list = r.out.trim() ? [JSON.parse(r.out)].flat() : [];
  const items = ticketAgents(list);
  for (const a of Object.values(items)) Object.assign(a, sessionIdle(claudeSessionsDir(cfg), a.pid));
  return { at: now(), items, relay: relayProcess(list) } as any;
}

/**
 * Claude Code keeps ~/.claude/sessions/<pid>.json with the prompt status. A window idle at its prompt for
 * at least `minMinutes` is open but not working, so it must not block Close or hide the next step.
 */
export function sessionIdle(dir: string | undefined, pid: number, minMinutes = 5) {
  if (!dir) return { idle: false };
  const r = readJson<any>(path.join(dir, `${pid}.json`));
  const s = r.value;
  if (!s || s.pid !== pid || s.status !== 'idle' || typeof s.statusUpdatedAt !== 'number') return { idle: false };
  const since = new Date(s.statusUpdatedAt).toISOString();
  return { idle: minutesSince(since) >= minMinutes, idleSince: since };
}

/**
 * Newest process per ticket key, from the session name (-n): "RPI-n" works the ticket, "close-RPI-n" is the
 * /tickets finish window the cockpit opened. A working session wins over a closing one.
 */
export function ticketAgents(list: { pid: number; started: string; cmd: string }[]) {
  const items: Record<string, { pid: number; started: string; kind: 'work' | 'close'; dry?: boolean; idle?: boolean; idleSince?: string }> = {};
  for (const p of list) {
    const m = /\s-n\s+'?"?(close-)?([A-Z]+-\d+)\b/i.exec(p.cmd ?? '');
    if (!m) continue;
    const key = m[2].toUpperCase(), kind = m[1] ? 'close' : 'work';
    const cur = items[key];
    const dry = kind === 'work' && /\s--dry\b/.test(p.cmd ?? '');
    if (!cur || (cur.kind === kind ? cur.started < p.started : kind === 'work')) items[key] = { pid: p.pid, started: p.started, kind, ...(dry ? { dry } : {}) };
  }
  return items;
}

/** The /ci-relay window, if one runs on this machine (its heartbeat file says whether it is still working). */
export function relayProcess(list: { pid: number; started: string; cmd: string }[]) {
  return list.filter(p => /\s-n\s+'?"?ci-relay\b/i.test(p.cmd ?? '')).sort((a, b) => b.started.localeCompare(a.started))
    .map(p => ({ pid: p.pid, started: p.started }))[0];
}

export function readTickets(cfg: Config): Section<TicketView[]> {
  const dir = path.join(cfg.stateDir, 'tickets');
  if (!fs.existsSync(dir)) return { at: now(), items: [], error: `missing ${dir}` };
  const items: TicketView[] = [];
  for (const f of fs.readdirSync(dir).filter(f => /^[A-Z]+-\d+\.json$/i.test(f))) {
    const ticket = f.replace(/\.json$/i, '');
    const r = readJson<any>(path.join(dir, f));
    if (!r.value) { items.push({ ticket, status: 'unreadable', repos: [], error: r.error }); continue; }
    const m = r.value;
    const v: TicketView = {
      ticket: m.ticket ?? ticket, status: m.status ?? 'unknown', line: m.line, vm: m.vm, session: m.session,
      created: m.created, updated: m.updated,
      repos: Object.entries(m.repos ?? {}).map(([name, x]: [string, any]) => ({ name, branch: x?.branch, base: x?.base, path: x?.path })),
    };
    const audit = path.join(cfg.ticketLogs, `${v.ticket}.md`);
    if (fs.existsSync(audit)) {
      const st = fs.statSync(audit);
      v.audit = { updated: st.mtime.toISOString(), last: tailLines(audit, 3) };
    }
    v.stage = readStage(cfg, v.ticket);
    const pause = path.join(dir, `${v.ticket}.pause`);
    if (fs.existsSync(pause)) v.paused = fs.statSync(pause).mtime.toISOString();
    // Compare as times: the manifest stores local time without a zone, the audit and timing logs UTC.
    const last = Math.max(Date.parse(v.updated ?? '') || 0, Date.parse(v.audit?.updated ?? '') || 0, Date.parse(v.stage?.start ?? '') || 0);
    if (last) { v.idleHours = Math.round((Date.now() - last) / 3_600_000); v.lastActivity = new Date(last).toISOString(); }
    items.push(v);
  }
  items.sort((a, b) => (b.lastActivity ?? '').localeCompare(a.lastActivity ?? ''));
  return { at: now(), items };
}

// ---------------------------------------------------------------- lab VMs
export interface VmView {
  name: string; inventory: Record<string, unknown>; lease: { ticket?: string; since?: string } | null;
  busy: boolean; busySince?: string; assigned: string[];
}

// The .busy file is a mutex: it stays on disk, and a lab operation holds it open exclusively while it runs.
function heldOpen(file: string): boolean {
  try { fs.closeSync(fs.openSync(file, 'r+')); return false; }
  catch (e: any) { return e?.code === 'EBUSY' || e?.code === 'EPERM' || e?.code === 'EACCES'; }
}

export function readVms(cfg: Config): Section<VmView[]> {
  const inv = readJson<Record<string, Record<string, unknown>>>(path.join(cfg.toolsDir, '.vm-inventory.json'));
  const leases = readJson<Record<string, any>>(path.join(cfg.stateDir, 'vm-leases.json'));
  const lease = (n: string) => Object.entries(leases.value ?? {}).find(([k]) => k.toLowerCase() === n)?.[1] ?? null;
  const markers = new Map<string, string>();
  if (fs.existsSync(cfg.stateDir)) for (const f of fs.readdirSync(cfg.stateDir)) {
    const n = /^vm-(.+)\.busy$/i.exec(f)?.[1]; if (n) markers.set(n.toLowerCase(), path.join(cfg.stateDir, f));
  }
  // Active manifests that name a VM: the ticket plans to use it even before it takes the lease.
  const assigned = new Map<string, string[]>();
  for (const t of readTickets(cfg).items) {
    if (!t.vm || t.status === 'done') continue;
    const k = t.vm.toLowerCase(); assigned.set(k, [...(assigned.get(k) ?? []), t.ticket]);
  }
  const names = new Set([...Object.keys(inv.value ?? {}), ...Object.keys(leases.value ?? {})].map(n => n.toLowerCase()));
  const items = [...names].sort().map(name => {
    const marker = markers.get(name);
    const busy = !!marker && heldOpen(marker);
    return {
      name, inventory: Object.entries(inv.value ?? {}).find(([k]) => k.toLowerCase() === name)?.[1] ?? {}, lease: lease(name), busy,
      busySince: busy ? fs.statSync(marker!).mtime.toISOString() : undefined, assigned: assigned.get(name) ?? [],
    };
  });
  const error = [inv.error, leases.error].filter(Boolean).join('; ') || undefined;
  return { at: now(), items, error };
}

// ---------------------------------------------------------------- scheduled tasks
export interface TaskView { name: string; label: string; view?: string; status: string; lastRun: string; lastResult: string; nextRun: string; ok: boolean; error?: string }

// 0 = success, 0x41301 = running, 0x41303 = has not run yet, 0xC000013A = console window closed by the user,
// 0x80070420 = trigger skipped because the previous run was still going.
const OK_RESULTS = new Set(['0', '267009', '267011', '-1073741510', '-2147020576']);

/** A failing task in words: "Prism Nightly Build Install: last run failed (exit 1) · 12/29/2026 2:00:00 AM". */
export function scheduleProblem(t: TaskView): string {
  const name = t.label || t.name;
  if (t.status === 'not found') return `${name}: task not found`;
  if (t.status === 'Disabled') return `${name}: disabled`;
  const r = t.lastResult;
  const what = !r ? 'no result yet' : r === '267011' ? 'never ran' : /^\d+$/.test(r) ? `last run failed (exit ${r})`
    : /^0x/i.test(r) ? `last run failed (${r})` : `last result ${r}`;
  return `${name}: ${what}${t.lastRun && !/N\/A|never/i.test(t.lastRun) ? ` · ${t.lastRun}` : ''}`;
}

export async function readSchedules(cfg: Config): Promise<Section<TaskView[]>> {
  const items = await Promise.all(cfg.scheduledTasks.map(async (entry): Promise<TaskView> => {
    const t = typeof entry === 'string' ? { task: entry } : entry;
    const tn = t.task, base = { name: tn, label: t.label ?? tn.split('\\').pop()!, view: t.view };
    const r = await run('schtasks', ['/query', '/fo', 'csv', '/v', '/tn', tn], { timeoutMs: 20_000 });
    const rows = parseCsv(r.out);
    if (r.code || rows.length < 2) {
      return { ...base, status: 'not found', lastRun: '', lastResult: '', nextRun: '', ok: false, error: (r.err || r.out).trim().slice(0, 300) };
    }
    const h = rows[0], v = rows[1], get = (k: string) => v[h.indexOf(k)] ?? '';
    const lastResult = get('Last Result');
    return {
      ...base, status: get('Status'), lastRun: get('Last Run Time'), nextRun: get('Next Run Time'), lastResult,
      ok: get('Scheduled Task State') !== 'Disabled' && OK_RESULTS.has(lastResult),
    };
  }));
  return { at: now(), items };
}

// ---------------------------------------------------------------- repos
export interface RepoView { name: string; path: string; branch: string; dirty: number; ahead?: number; behind?: number; error?: string }

export async function readRepos(cfg: Config): Promise<Section<RepoView[]>> {
  const items = await Promise.all(Object.entries(cfg.repos).map(async ([name, p]): Promise<RepoView> => {
    if (!fs.existsSync(p)) return { name, path: p, branch: '', dirty: 0, error: 'folder missing' };
    const git = (...a: string[]) => run('git', ['-c', 'core.quotepath=off', '-C', p, ...a], { timeoutMs: 30_000 });
    const [b, s, ab] = await Promise.all([
      git('rev-parse', '--abbrev-ref', 'HEAD'),
      git('status', '--porcelain=v1', '--untracked-files=normal'),
      git('rev-list', '--left-right', '--count', '@{upstream}...HEAD'),
    ]);
    if (b.code) return { name, path: p, branch: '', dirty: 0, error: b.err.trim().slice(0, 300) };
    const v: RepoView = { name, path: p, branch: b.out.trim(), dirty: s.out.split('\n').filter(Boolean).length };
    const m = /^(\d+)\s+(\d+)/.exec(ab.out.trim());
    if (!ab.code && m) { v.behind = +m[1]; v.ahead = +m[2]; }
    return v;
  }));
  return { at: now(), items };
}

// ---------------------------------------------------------------- pull requests
export async function readPrs(cfg: Config): Promise<Section<Record<string, any>>> {
  const script = path.join(cfg.toolsDir, 'Get-PrStatus.ps1');
  const r = await run('powershell', ['-NoProfile', '-NonInteractive', '-File', script, '-Json'], { timeoutMs: 180_000 });
  const start = r.out.indexOf('{');
  if (r.code || start < 0) return { at: now(), items: {}, error: (r.err || r.out).trim().slice(-500) || `exit ${r.code}` };
  try {
    return { at: now(), items: JSON.parse(r.out.slice(start)) };
  } catch (e: any) {
    return { at: now(), items: {}, error: `Get-PrStatus JSON: ${e.message}` };
  }
}

// ---------------------------------------------------------------- Jira (read-only, via scripts\Get-Jira.ps1)
export interface JiraIssue { status?: string; category?: string; summary?: string; failedQa?: number; lastFailedQa?: string;
  comment?: { author: string; at: string; text: string } | null; error?: string }

export async function readJira(cfg: Config, keys: string[]): Promise<Section<Record<string, JiraIssue>> & { setup?: boolean }> {
  if (!cfg.jiraSite) return { at: now(), items: {}, setup: false };
  const list = [...new Set(keys.filter(k => /^[A-Z]+-\d+$/.test(k)))].slice(0, 60);
  if (!list.length) return { at: now(), items: {}, setup: true };
  return jiraSection(await getJira(cfg.jiraSite, ['-Keys', list.join(',')]), {} as Record<string, JiraIssue>);
}
const getJira = (site: string, args: string[]) => run('powershell', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass',
  '-File', path.join(ROOT, 'scripts', 'Get-Jira.ps1'), '-Site', site, ...args], { timeoutMs: 120_000 });

/** Get-Jira.ps1 output as a section; a failed read reports its error, never an empty list alone. */
export function jiraSection<T>(r: { code: number; out: string; err: string }, none: T): Section<T> & { setup?: boolean } {
  const start = r.out.indexOf('{');
  let j: any = null;
  try { if (start >= 0) j = JSON.parse(r.out.slice(start)); } catch { /* reported below */ }
  if (j?.setup === false) return { at: now(), items: none, setup: false };
  if (r.code || !j?.items) return { at: now(), items: none, setup: true, error: `Jira: ${shortError(r.err || r.out) || `exit ${r.code}`}` };
  return { at: now(), items: j.items, setup: true };
}

export interface AssignedIssue { key: string; summary: string; status: string; category: string; type?: string; priority?: string; updated: string; fixVersions: string[] }
/** Unfinished RPI issues assigned to me, started here or not. */
export async function readAssigned(cfg: Config): Promise<Section<AssignedIssue[]> & { setup?: boolean }> {
  if (!cfg.jiraSite) return { at: now(), items: [], setup: false };
  return jiraSection(await getJira(cfg.jiraSite, ['-Assigned']), [] as AssignedIssue[]);
}

// ---------------------------------------------------------------- /review-queue results
export interface ReviewRun { title: string; rows: Record<string, string>[]; notes: string[] }
export interface ReviewQueueView {
  reviewed: { pr: string; verdict: string; sha?: string; url?: string; note?: string }[];
  approvals: { pr: string; detail: string }[];
  held: { pr: string; reason: string }[];
  runs: ReviewRun[];
  lastRun?: { file: string; at: string; bytes: number };
}

function parseReviewLog(text: string, keep: number): ReviewRun[] {
  const sections = text.split(/^## /m).slice(1).slice(-keep);
  return sections.reverse().map(s => {
    const lines = s.split(/\r?\n/);
    const run: ReviewRun = { title: lines[0].trim(), rows: [], notes: [] };
    let head: string[] | null = null;
    for (const l of lines.slice(1)) {
      if (/^\s*\|/.test(l)) {
        const cells = l.trim().replace(/^\||\|$/g, '').split('|').map(c => c.trim());
        if (cells.every(c => /^:?-+:?$/.test(c))) continue;
        if (!head) { head = cells; continue; }
        run.rows.push(Object.fromEntries(head.map((h, i) => [h, cells[i] ?? ''])));
      } else if (l.trim()) { head = null; run.notes.push(l.trim()); }
    }
    return run;
  });
}

export function readReviewQueue(cfg: Config): Section<ReviewQueueView> {
  const dir = path.join(cfg.ticketLogs, 'scratchpad', 'review-queue');
  const st = readJson<{ reviewed?: Record<string, any>; approvals?: Record<string, any>; held?: Record<string, any> }>(path.join(dir, 'state.json'));
  const items: ReviewQueueView = { reviewed: [], approvals: [], held: [], runs: [] };
  const errors: string[] = [];
  if (st.error) errors.push(`review state: ${st.error}`);
  else if (st.missing) errors.push(`missing ${path.join(dir, 'state.json')}`);
  const v = st.value ?? {};
  for (const [pr, x] of Object.entries(v.reviewed ?? {})) {
    const url = typeof x?.url === 'string' && /^https:\/\//.test(x.url) ? x.url : undefined;
    items.reviewed.push({ pr, verdict: String(x?.verdict ?? 'UNKNOWN'), sha: x?.sha, url, note: url ? undefined : x?.url });
  }
  for (const [pr, x] of Object.entries(v.approvals ?? {})) {
    items.approvals.push({ pr, detail: typeof x === 'string' ? x : [x?.sha?.slice(0, 8), x?.reason ?? x?.note].filter(Boolean).join(' · ') });
  }
  for (const [pr, x] of Object.entries(v.held ?? {})) items.held.push({ pr, reason: typeof x === 'string' ? x : JSON.stringify(x) });

  const log = path.join(cfg.ticketLogs, 'review-queue.md');
  try { items.runs = parseReviewLog(fs.readFileSync(log, 'utf8'), 6); }
  catch (e: any) { errors.push(`review log: ${e.code === 'ENOENT' ? `missing ${log}` : e.message}`); }

  const runs = path.join(cfg.ticketLogs, 'review-queue-runs');
  if (fs.existsSync(runs)) {
    const f = fs.readdirSync(runs).filter(n => /^\d{4}-\d{2}-\d{2}_\d{4}\.log$/.test(n)).sort().pop();
    if (f) { const s = fs.statSync(path.join(runs, f)); items.lastRun = { file: f, at: s.mtime.toISOString(), bytes: s.size }; }
  }
  return { at: now(), items, error: errors.join('; ') || undefined };
}

// ---------------------------------------------------------------- open review requests with their approvals
export interface ReviewRequest {
  pr: string; repo: string; number: number; title: string; url: string; author: string; head: string; createdAt: string; updatedAt: string;
  authorName?: string; base?: string; branch?: string; additions?: number; deletions?: number; files?: number;
  /** Combined check state of the head commit (SUCCESS, FAILURE, ERROR, PENDING, EXPECTED), null when none ran. */
  ci?: string | null; conflict?: boolean;
  approvedBy: string[]; changesBy: string[]; commentedBy: string[]; devApprovals: number; enough: boolean;
  /** My latest review on GitHub, dismissed ones included (a push dismisses stale approvals). */
  myLast?: { state: string; at: string; commit: string };
  /** Latest comment or review by the author, to see a reply that came after my review. */
  authorAt?: string;
  myCommentAt?: string;
  /** False for an open PR I am neither requested on nor reviewed (the All open tab). */
  involved?: boolean;
  /** My team (cfg.devTeam) was asked to review; GitHub drops that request once any member reviews. */
  viaTeam?: string;
  /** GitHub drops me from the requests when I review, so still being requested after a review means a re-request. */
  rerequested?: boolean;
}

const REQUESTS_QUERY = `query($q: String!, $after: String) { viewer { login }
  search(query: $q, type: ISSUE, first: 40, after: $after) { pageInfo { hasNextPage endCursor } nodes { ... on PullRequest {
    number title url isDraft headRefOid headRefName baseRefName additions deletions changedFiles mergeable createdAt updatedAt
    author { login ... on User { name } } repository { name owner { login } }
    commits(last: 1) { nodes { commit { statusCheckRollup { state } } } }
    latestOpinionatedReviews(first: 50) { nodes { state author { login } } }
    comments(last: 30) { nodes { createdAt author { login } } }
    reviewRequests(first: 20) { nodes { requestedReviewer { ... on User { login } } } }
    timelineItems(itemTypes: [REVIEW_REQUESTED_EVENT], last: 20) { nodes { ... on ReviewRequestedEvent { createdAt requestedReviewer { ... on Team { slug } ... on User { login } } } } }
    reviews(last: 100) { nodes { state submittedAt author { login } commit { oid } } } } } } }`;

let teamCache: { at: number; members: Set<string> } | null = null;

async function gh(cfg: Config, args: string[]) {
  const r = await run(cfg.ghExe, args, { timeoutMs: 60_000 });
  if (r.code) throw new Error(`gh ${args[1] ?? args[0]}: ${(r.err || r.out).trim().slice(0, 300)}`);
  return JSON.parse(r.out);
}

/** Developers per cfg.devTeam; without it every approver other than the author counts. Cached for an hour. */
async function developers(cfg: Config): Promise<Set<string> | null> {
  if (!cfg.devTeam) return null;
  if (teamCache && Date.now() - teamCache.at < 3_600_000) return teamCache.members;
  const [org, slug] = cfg.devTeam.split('/');
  const list: { login: string }[] = await gh(cfg, ['api', '--paginate', `orgs/${org}/teams/${slug}/members`]);
  teamCache = { at: Date.now(), members: new Set(list.map(m => m.login.toLowerCase())) };
  return teamCache.members;
}

// One big page of PRs with their reviews and timelines makes GitHub answer 502; read 40 at a time, at most 4 pages.
async function allPages(cfg: Config, q: string) {
  const nodes: any[] = [];
  let after: string | undefined, viewer: unknown;
  for (let i = 0; i < 4; i++) {
    const r = await gh(cfg, ['api', 'graphql', '-f', `query=${REQUESTS_QUERY}`, '-f', `q=${q}`, ...(after ? ['-f', `after=${after}`] : [])]);
    viewer ??= r.data?.viewer;
    nodes.push(...(r.data?.search?.nodes ?? []));
    const p = r.data?.search?.pageInfo;
    if (!p?.hasNextPage) break;
    after = p.endCursor;
  }
  return { data: { viewer, search: { nodes } } };
}

/** The latest request naming me came after my review and after my last PR comment (a follow-up reply answers it). */
function rerequestedAfter(n: any, me: string, reviewedAt: string): boolean {
  const asked = (n.timelineItems?.nodes ?? []).filter((x: any) => x.requestedReviewer?.login === me).map((x: any) => x.createdAt).sort().pop();
  const answered = [reviewedAt, ...(n.comments?.nodes ?? []).filter((x: any) => x.author?.login === me).map((x: any) => x.createdAt)].sort().pop();
  return !asked || !answered || asked > answered;
}

export async function readReviewRequests(cfg: Config): Promise<Section<ReviewRequest[]> & { opened?: Record<string, string>; allError?: string }> {
  const org = cfg.reviewOrg ?? cfg.devTeam?.split('/')[0], team = cfg.devTeam?.split('/')[1]?.toLowerCase();
  try {
    // GitHub drops my review request once I review, so open PRs I reviewed are read too.
    const [res, reviewedRes, mineRes, devs, allRes] = await Promise.all([
      allPages(cfg, 'is:pr is:open review-requested:@me archived:false'),
      allPages(cfg, 'is:pr is:open reviewed-by:@me -author:@me archived:false'),
      gh(cfg, ['api', 'graphql', '-f', `query=${REQUESTS_QUERY}`, '-f', 'q=is:pr is:open author:@me archived:false']),
      developers(cfg),
      // Every other open PR in the org, so one I am not requested on can still be found (All open tab).
      org ? allPages(cfg, `is:pr is:open draft:false org:${org} -author:@me archived:false`).catch((e: Error) => ({ error: e.message })) : Promise.resolve(null),
    ]);
    // Opened time of my own PRs, which the Mine tab (Get-PrStatus) does not carry.
    const opened: Record<string, string> = {};
    for (const n of mineRes.data?.search?.nodes ?? []) if (n?.number) opened[`${n.repository.name}#${n.number}`] = n.createdAt;
    const items: ReviewRequest[] = [];
    const seen = new Set<string>();
    const involved = (res.data?.search?.nodes ?? []).length + (reviewedRes.data?.search?.nodes ?? []).length;
    const nodes = [...(res.data?.search?.nodes ?? []), ...(reviewedRes.data?.search?.nodes ?? []), ...(allRes?.data?.search?.nodes ?? [])];
    for (const [i, n] of nodes.entries()) {
      if (!n?.number || n.isDraft) continue;
      const key = `${n.repository?.owner?.login}/${n.repository?.name}#${n.number}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const author = n.author?.login ?? '';
      const viaTeam = team && (n.timelineItems?.nodes ?? []).some((x: any) => x.requestedReviewer?.slug?.toLowerCase() === team) ? team : undefined;
      const reviews: { state: string; author?: { login: string } }[] = n.latestOpinionatedReviews?.nodes ?? [];
      const by = (s: string) => reviews.filter(r => r.state === s && r.author?.login && r.author.login !== author).map(r => r.author!.login);
      const approvedBy = by('APPROVED');
      const devApprovals = approvedBy.filter(l => !devs || devs.has(l.toLowerCase())).length;
      const me = res.data?.viewer?.login;
      const my = (n.reviews?.nodes ?? []).filter((x: any) => x.author?.login === me && x.state !== 'PENDING').pop();
      // A comment-only review is not an approval; name it so a "0/2" row is not read as a dismissed approval.
      const opinion = new Set(reviews.map(r => r.author?.login));
      const commentedBy = [...new Set<string>((n.reviews?.nodes ?? [])
        .filter((x: any) => x.state === 'COMMENTED' && x.author?.login && x.author.login !== author && x.author.login !== me && !opinion.has(x.author.login))
        .map((x: any) => x.author.login))];
      items.push({
        pr: `${n.repository.name}#${n.number}`, repo: `${n.repository.owner.login}/${n.repository.name}`, number: n.number,
        title: n.title, url: n.url, author, head: n.headRefOid, createdAt: n.createdAt, updatedAt: n.updatedAt,
        approvedBy, changesBy: by('CHANGES_REQUESTED'), commentedBy, devApprovals, enough: devApprovals >= cfg.reviewApprovalsEnough,
        myLast: my ? { state: my.state, at: my.submittedAt, commit: my.commit?.oid ?? '' } : undefined,
        // My own PR comment answers the author too, so a reply before it is not waiting on me.
        myCommentAt: (n.comments?.nodes ?? []).filter((x: any) => x.author?.login === me).map((x: any) => x.createdAt).sort().pop(),
        authorAt: [...(n.comments?.nodes ?? []).filter((x: any) => x.author?.login === author).map((x: any) => x.createdAt),
          ...(n.reviews?.nodes ?? []).filter((x: any) => x.author?.login === author && x.submittedAt).map((x: any) => x.submittedAt)].sort().pop(),
        involved: i < involved || !!viaTeam, viaTeam,
        rerequested: !!my && (n.reviewRequests?.nodes ?? []).some((x: any) => x.requestedReviewer?.login === me) && rerequestedAfter(n, me, my.submittedAt),
        authorName: n.author?.name || undefined, base: n.baseRefName, branch: n.headRefName,
        additions: n.additions, deletions: n.deletions, files: n.changedFiles,
        ci: n.commits?.nodes?.[0]?.commit?.statusCheckRollup?.state ?? null, conflict: n.mergeable === 'CONFLICTING',
      });
    }
    items.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    return { at: now(), items, opened, ...(allRes?.error ? { allError: `All open: ${allRes.error}` } : {}) };
  } catch (e: any) {
    return { at: now(), items: [], error: e.message };
  }
}

// ---------------------------------------------------------------- line builds of merged ticket PRs
// After a ticket PR merges, the package build runs on its line (Release/*), not the ticket branch, so the
// CI queue loses it. Jenkins posts each build as a commit status on the merge commit; read those.
export interface LineBuild { context: string; state: string; url?: string; number?: number; description?: string; at: string }
export interface MergedPr { pr: string; base: string; mergedAt: string; sha: string; url: string; builds: LineBuild[] }

const MERGED_QUERY = `query($q: String!) { search(query: $q, type: ISSUE, first: 50) { nodes { ... on PullRequest {
  number title url headRefName baseRefName mergedAt repository { name }
  mergeCommit { oid status { contexts { context state targetUrl description createdAt } } } } } } }`;

export function ticketOfPr(title: string, head: string): string | undefined {
  return (/^(RPI-\d+)\b/i.exec(head) ?? /^(RPI-\d+)\b/i.exec(title))?.[1].toUpperCase();
}

export async function readLineBuilds(cfg: Config, days = 14): Promise<Section<Record<string, MergedPr[]>>> {
  try {
    const since = new Date(Date.now() - days * 86400_000).toISOString().slice(0, 10);
    const res = await gh(cfg, ['api', 'graphql', '-f', `query=${MERGED_QUERY}`, '-f', `q=is:pr is:merged author:@me merged:>=${since} archived:false`]);
    const items: Record<string, MergedPr[]> = {};
    for (const n of res.data?.search?.nodes ?? []) {
      const key = n?.number && ticketOfPr(n.title ?? '', n.headRefName ?? '');
      if (!key || !n.mergeCommit) continue;
      const builds: LineBuild[] = (n.mergeCommit.status?.contexts ?? [])
        .filter((c: any) => /^Jenkins\b/i.test(c.context))
        .map((c: any) => ({ context: c.context, state: c.state, url: c.targetUrl ?? undefined, description: c.description ?? undefined,
          at: c.createdAt, number: Number(/\/(\d+)\/?$/.exec(c.targetUrl ?? '')?.[1]) || undefined }));
      (items[key] ??= []).push({ pr: `${n.repository.name}#${n.number}`, base: n.baseRefName, mergedAt: n.mergedAt, sha: n.mergeCommit.oid, url: n.url, builds });
    }
    for (const list of Object.values(items)) list.sort((a, b) => a.base.localeCompare(b.base));
    return { at: now(), items };
  } catch (e: any) {
    return { at: now(), items: {}, error: e.message };
  }
}

// ---------------------------------------------------------------- what needs me
export interface NeedItem { level: 'red' | 'amber'; area: string; text: string; ticket?: string; url?: string; session?: string }

export function needsMe(s: {
  stop: ReturnType<typeof readStop>; queue: Section<QueueEntry[]>; relay: ReturnType<typeof readRelay>;
  tickets: Section<TicketView[]>; schedules?: Section<TaskView[]>; prs?: Section<Record<string, any>>;
  reviews?: Section<ReviewQueueView>; requests?: Section<ReviewRequest[]>;
  sessions?: { id?: string; title: string; status: string; live?: boolean; oneShot?: boolean; updatedAt?: string; pending?: { tool: string } | null }[]; cfg: Config;
  health?: { items: HealthItem[] }; jira?: Section<Record<string, JiraIssue>>;
}): NeedItem[] {
  const out: NeedItem[] = [];
  if (s.stop.set) out.push({ level: 'red', area: 'STOP', text: 'bugfix-agent.STOP is set: all agent work is halted.' });
  for (const x of s.sessions ?? []) {
    if (x.status === 'permission') out.push({ level: 'red', area: 'Session', text: `${x.title} needs your permission: ${x.pending?.tool ?? 'tool'}`, session: x.id });
    // A session whose turn ended asks you something in text (resumable after a restart); one-shots just exit.
    // A reply that asks nothing (askKind open) does not wait for me.
    else if (x.status === 'waiting' && !x.oneShot && x.ask !== 'open' && Date.now() - Date.parse(x.updatedAt ?? '') < 86400_000) out.push({ level: 'red', area: 'Session', text: `${x.title} waits for your reply (Sessions)`, session: x.id });
    else if (x.status === 'failed') out.push({ level: 'amber', area: 'Session', text: `${x.title} ended unexpectedly` });
  }
  for (const a of s.reviews?.items.approvals ?? []) {
    out.push({ level: 'amber', area: 'Review', text: `${a.pr}: approval queued, waiting for your OK (/review-queue approve)` });
  }
  for (const h of s.reviews?.items.held ?? []) out.push({ level: 'amber', area: 'Review', text: `${h.pr} held: ${h.reason}` });
  // An outage is one row, not one PowerShell trace per reader: GitHub down folds every GitHub reader into it.
  const clock = (iso?: string) => (iso ? new Date(iso).toLocaleTimeString('en-US', { timeZone: s.cfg.timeZone, hour: 'numeric', minute: '2-digit' }) : '?');
  for (const h of s.health?.items ?? []) {
    if (h.ok !== false) continue;
    const kept = h.name === 'GitHub' ? [s.prs, s.requests].map(x => (x as any)?.dataAt).filter(Boolean).sort()[0] : undefined;
    out.push({ level: 'amber', area: 'Health', text: `${h.name} ${h.detail} since ${clock(h.downSince)}${kept ? `: PR lists show data from ${clock(kept)}` : ''}` });
  }
  const ghDown = s.health?.items.some(h => h.name === 'GitHub' && h.ok === false);
  const readers: [string, Section<any> | undefined, boolean][] = [['CI queue', s.queue, false], ['Tickets', s.tickets, false], ['Schedules', s.schedules, false],
    ['My PRs', s.prs, true], ['Review requests', s.requests, true], ['Review queue', s.reviews, false], ['Jira', s.jira, false]];
  for (const [name, sec, github] of readers) {
    if (!sec?.error || (github && ghDown)) continue;
    const why = isNetworkError(sec.error) ? 'cannot reach the server (network)' : shortError(sec.error);
    const kept = (sec as any).dataAt ? ` · showing data from ${clock((sec as any).dataAt)}` : '';
    out.push({ level: 'amber', area: 'Reader', text: `${name}: ${why}${kept}` });
  }
  for (const e of s.queue.items.filter(x => x.actionable)) {
    if (e.status === 'FAILED') {
      out.push({ level: 'red', area: 'CI', ticket: e.ticket, text: `Build failed (${e.prs?.join(', ') ?? ''})`, url: e.package?.url ?? e.check?.url });
    } else if (!s.relay.alive) {
      out.push({ level: 'amber', area: 'CI', ticket: e.ticket, text: `${e.status} is waiting, but the CI handoff (/ci-relay) is not running` });
    }
  }
  for (const t of s.tickets.items) {
    if (t.error) out.push({ level: 'amber', area: 'Ticket', ticket: t.ticket, text: t.error });
    else if (t.status === 'active' && (t.idleHours ?? 0) >= s.cfg.ticketIdleHours) {
      out.push({ level: 'amber', area: 'Ticket', ticket: t.ticket, text: `Active but idle for ${t.idleHours} h` });
    }
  }
  for (const t of s.tickets.items) {
    const j = s.jira?.items?.[t.ticket];
    if (j?.status === 'Failed QA') out.push({ level: 'red', area: 'Ticket', ticket: t.ticket, url: '#tickets',
      text: `Failed QA${j.comment ? ` (${j.comment.author}: ${j.comment.text.slice(0, 120)})` : ''}: start round ${(j.failedQa ?? 1) + 1} from its card` });
  }
  for (const t of s.schedules?.items ?? []) {
    if (!t.ok) out.push({ level: 'amber', area: 'Schedule', url: '#schedules', text: scheduleProblem(t) });
  }
  for (const p of (s.prs?.items?.mine ?? []) as any[]) {
    if (p.WaitingOn === 'me') out.push({ level: 'amber', area: 'PR', ticket: p.Ticket, text: `${p.PR}: ${p.Next ?? p.Action ?? 'my move'}`, url: p.Url });
  }
  return out;
}
