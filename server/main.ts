// EnkDG Cockpit server: dashboard and command center, bound to this computer only.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { claudeExe, loadConfig, ROOT, run, tailLines } from './core.ts';
import * as R from './readers.ts';
import { SessionHost } from './sessions.ts';
import { readSettings } from './settings.ts';
import { ticketDetail } from './detail.ts';
import { vmHostInfo, vmOperations } from './vmdetail.ts';
import { repoDetail } from './repodetail.ts';
import { prDetail } from './prdetail.ts';
import { readEditable } from './editor.ts';
import { drainReviews, endClosedTickets, folders, readPending, reviewLock, runCommand } from './commands.ts';
import { hostedRelay, readRelayHost, relayStep } from './relayhost.ts';
import { LabRunner } from './labruns.ts';
import { readHealth } from './health.ts';
import { readProjects } from './projects.ts';
import { readWaits } from './waits.ts';
import { Pusher, pushEvents, pushView } from './push.ts';

const cfg = loadConfig();
const DATA = path.join(ROOT, 'data');
fs.mkdirSync(DATA, { recursive: true });

// Sessions get this machine's normal environment: variables leaked from a parent Claude session are dropped
// and the User/Machine values restored, as Start-Ticket's launcher does.
const LEAK = /^(ANTHROPIC_|CLAUDE|NO_COLOR$|FORCE_COLOR$)/i;
function registryEnv(key: string): Record<string, string> {
  try {
    const out = execFileSync('reg', ['query', key], { encoding: 'utf8', windowsHide: true });
    return Object.fromEntries(out.split(/\r?\n/).map(l => /^\s+(\S+)\s+REG_(?:EXPAND_)?SZ\s+(.*)$/.exec(l)).filter(Boolean).map(m => [m![1], m![2]]));
  } catch { return {}; }
}
const restored = Object.fromEntries(Object.entries({
  ...registryEnv('HKLM\\SYSTEM\\CurrentControlSet\\Control\\Session Manager\\Environment'), ...registryEnv('HKCU\\Environment'),
}).filter(([k]) => LEAK.test(k)));
const baseEnv = () => ({ ...Object.fromEntries(Object.entries(process.env).filter(([k]) => !LEAK.test(k))), ...restored });

/** The last ticket launches from the action log, newest first, so the Tickets view can show what happened. */
function recentLaunches() {
  const file = path.join(DATA, 'actions.jsonl');
  if (!fs.existsSync(file)) return [];
  const out: unknown[] = [];
  for (const line of tailLines(file, 400, 262_144).reverse()) {
    try {
      const a = JSON.parse(line);
      if (a.id !== 'ticket.launch') continue;
      out.push({ at: a.at, ok: a.ok, ticket: a.params?.ticket, resume: a.params?.resume === true, prompt: a.detail?.prompt, output: a.detail?.output, error: a.ok ? undefined : a.detail });
      if (out.length >= 5) break;
    } catch { /* a torn line is skipped */ }
  }
  return out;
}

const script = (file: string, args: string[]) =>
  run('powershell', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', file, ...args],
    { cwd: cfg.devRoot, env: baseEnv(), timeoutMs: 300_000 });

const host = new SessionHost({ dataDir: DATA, claudeExe: claudeExe(cfg), baseEnv, maxLive: cfg.maxLive });
host.on('change', () => publish());
// A review run just posted on GitHub: reread the requests now, not at the next 5-minute poll.
host.on('ended', (s: { kind?: string }) => { if (s.kind === 'review' || s.kind === 'pr-fix') void refreshAsync('requests'); });
const labs = new LabRunner({ dataDir: DATA, devopsDir: path.join(cfg.toolsDir, 'devops'), baseEnv, cwd: cfg.devRoot });
labs.on('change', () => publish());
// Phone push: the first pass only records what is already true; later passes send what is new.
const pusher = new Pusher(DATA);
let pushPrimed = false;
function pushTick() {
  for (const [key, title, body] of pushEvents(state.sessions ?? [], state.queue?.items ?? [])) {
    if (!pushPrimed) pusher.mark(key); else pusher.send(key, title, body).catch(e => console.error('push:', e.message));
  }
  pushPrimed = true;
}
const checkpoints = async (vm: string) => (await vmHostInfo(cfg, vm, true)).checkpoints.map(c => c.name);
const PORT = Number(process.env.ENKDG_PORT ?? cfg.port);
const HOSTS = [`127.0.0.1:${PORT}`, `localhost:${PORT}`];
const WEB = path.join(ROOT, 'web');
const TOKEN = crypto.randomBytes(16).toString('hex'); // required on every POST
const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png',
};

// ---------------------------------------------------------------- state
const state: Record<string, any> = {
  startedAt: new Date().toISOString(), timeZone: cfg.timeZone, reviewApprovalsEnough: cfg.reviewApprovalsEnough,
};
const busy = new Set<string>();

function refreshFiles() {
  state.stop = R.readStop(cfg);
  state.queue = R.readQueue(cfg);
  state.relay = R.readRelay(cfg);
  state.tickets = R.readTickets(cfg);
  state.metrics = R.readRunMetrics(cfg);
  state.vms = R.readVms(cfg);
  state.reviews = R.readReviewQueue(cfg);
  state.folders = folders(cfg);
  state.reviewLock = reviewLock(cfg);
  state.reviewPending = readPending(DATA);
  state.launches = recentLaunches();
  state.projects = readProjects(DATA);
  state.waits = readWaits(DATA);
  state.push = pushView(DATA);
  state.jiraSite = cfg.jiraSite ?? null;
  state.modelChoices = cfg.modelChoices;
  state.defaultModel = (cfg.models.free ?? cfg.models.default).model;
}
type AsyncKey = 'repos' | 'schedules' | 'prs' | 'requests' | 'settings' | 'agents' | 'lines' | 'health' | 'jira' | 'assigned';
// Tickets the Jira view follows: every ticket manifest, the tickets projects list, links, and the tickets of PRs I review
// (a PR re-fixing a QA failure gets a badge).
const jiraKeys = () => [...new Set([...(state.tickets?.items ?? []).map((t: any) => t.ticket), ...(state.projects?.items ?? []).flatMap((p: any) => p.tickets),
  ...Object.values(state.waits?.items ?? {}).flat().map((w: any) => w.on).filter(Boolean),
  ...(state.requests?.items ?? []).map((r: any) => /\bRPI-\d+\b/i.exec(String(r.title ?? ''))?.[0]?.toUpperCase()).filter(Boolean)])];
const ASYNC: Record<AsyncKey, () => Promise<unknown>> = {
  repos: () => R.readRepos(cfg), schedules: () => R.readSchedules(cfg), prs: () => R.readPrs(cfg), requests: () => R.readReviewRequests(cfg),
  settings: async () => readSettings(cfg), agents: () => R.readTicketAgents(cfg), lines: () => R.readLineBuilds(cfg),
  health: () => readHealth(cfg, state.health?.items), jira: () => R.readJira(cfg, jiraKeys()),
  assigned: () => R.readAssigned(cfg),
};
const EMPTY_OBJECT: AsyncKey[] = ['prs', 'agents', 'lines', 'jira'];
async function refreshAsync(key: AsyncKey) {
  if (busy.has(key)) return;
  busy.add(key); publish();
  const prev = state[key];
  let next: any;
  try {
    next = await ASYNC[key]();
  } catch (e: any) {
    next = { at: new Date().toISOString(), items: EMPTY_OBJECT.includes(key) ? {} : [], error: e.message };
  }
  // A failed read keeps the last good data, marked with when it was read, instead of showing an empty list.
  if (next?.error && prev && prev.items != null && (!prev.error || prev.dataAt)) {
    next = { ...next, items: prev.items, dataAt: prev.dataAt ?? prev.at, ...(prev.opened ? { opened: prev.opened } : {}) };
  }
  state[key] = next;
  busy.delete(key); publish();
}

let lastSent = '';
function snapshot() {
  try { refreshFiles(); } catch (e: any) { state.fileError = e.message; }
  state.labRuns = labs.view();
  state.sessions = host.sessions.map(s => ({ ...s, env: undefined, live: host.isLive(s) }));
  try {
    const rh = readRelayHost(DATA), s = hostedRelay({ cfg, host, dataDir: DATA }, rh);
    state.relayHost = { ...rh, session: s ? { id: s.id, status: s.status, live: host.isLive(s), updatedAt: s.updatedAt } : null };
  } catch (e: any) { state.relayHost = { enabled: false, error: e.message }; }
  state.needs = R.needsMe({ ...(state as any), cfg });
  state.refreshing = [...busy].filter(k => !['agents', 'lines', 'health', 'jira', 'assigned'].includes(k));   // background polls, not worth a banner
  return state;
}
function publish() {
  const s = JSON.stringify(snapshot());
  if (s === lastSent) return;
  lastSent = s;
  for (const c of clients) c.write(`event: state\ndata: ${s}\n\n`);
}

// ---------------------------------------------------------------- http
const clients = new Set<http.ServerResponse>();
const json = (res: http.ServerResponse, code: number, data: unknown) =>
  res.writeHead(code, { 'content-type': 'application/json', 'cache-control': 'no-store' }).end(JSON.stringify(data));

const server = http.createServer(async (req, res) => {
  try {
    // Only this machine's own page may talk to us: blocks other sites and DNS rebinding.
    if (!HOSTS.includes(req.headers.host ?? '')) return json(res, 403, { error: 'forbidden host' });
    const origin = req.headers.origin;
    if (origin && !HOSTS.some(h => origin === `http://${h}`)) return json(res, 403, { error: 'forbidden origin' });
    const url = new URL(req.url ?? '/', `http://${HOSTS[0]}`);

    if (url.pathname === '/api/health') return json(res, 200, { app: 'enkdg', startedAt: state.startedAt });
    if (url.pathname === '/api/state') return json(res, 200, { ...snapshot(), token: TOKEN });
    if (url.pathname === '/api/events') {
      res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache' });
      res.write(`event: state\ndata: ${JSON.stringify(snapshot())}\n\n`);
      clients.add(res);
      req.on('close', () => clients.delete(res));
      return;
    }
    if (url.pathname === '/api/refresh' && req.method === 'POST') {
      if (req.headers['x-enkdg-token'] !== TOKEN) return json(res, 403, { error: 'bad token' });
      const what = url.searchParams.get('what') as AsyncKey;
      if (what in ASYNC) void refreshAsync(what);
      publish();
      return json(res, 200, { ok: true });
    }
    if (url.pathname === '/api/command' && req.method === 'POST') {
      if (req.headers['x-enkdg-token'] !== TOKEN) return json(res, 403, { error: 'bad token' });
      if (!/^application\/json/.test(req.headers['content-type'] ?? '')) return json(res, 415, { error: 'JSON only' });
      let body = '';
      for await (const c of req) { body += c; if (body.length > 900_000) return json(res, 413, { error: 'too large' }); }   // an edited skill file can be large
      let b: any;
      try { b = JSON.parse(body); } catch { return json(res, 400, { error: 'bad JSON' }); }
      try {
        const r = await runCommand({ cfg, host, dataDir: DATA, requests: () => state.requests?.items ?? [], script,
          agents: () => (state.agents as any)?.items ?? {}, relay: () => (state.agents as any)?.relay, labs, checkpoints },
          String(b.id ?? ''), b.params ?? {}, b.confirmed === true);
        // A project's new ticket gets its Jira status at once; a closed window drops off at the next scan.
        if (String(b.id).startsWith('project.') || b.id === 'ticket.wait.add') void refreshAsync('jira');
        if (b.id === 'ticket.closeWindow') void refreshAsync('agents');
        publish();
        return json(res, 200, r);
      } catch (e: any) {
        return json(res, 400, { error: e.message });
      }
    }
    const ticketMatch = /^\/api\/tickets\/([A-Z]+-\d+)$/.exec(url.pathname);
    if (ticketMatch) {
      try { return json(res, 200, ticketDetail(cfg, ticketMatch[1])); } catch (e: any) { return json(res, 404, { error: e.message }); }
    }
    const repoMatch = /^\/api\/repos\/([\w.-]{1,60})$/.exec(url.pathname);
    if (repoMatch) {
      try { return json(res, 200, await repoDetail(cfg, repoMatch[1])); } catch (e: any) { return json(res, 404, { error: e.message }); }
    }
    if (url.pathname === '/api/edit') {
      try { return json(res, 200, readEditable(cfg, url.searchParams.get('file') ?? '')); } catch (e: any) { return json(res, 400, { error: e.message }); }
    }
    if (url.pathname === '/api/pr') {
      const known = (pr: string) => [...((state.prs as any)?.items?.mine ?? []).map((x: any) => x.PR), ...(state.requests?.items ?? []).map((x: any) => x.pr)].includes(pr);
      try { return json(res, 200, await prDetail(cfg, url.searchParams.get('url') ?? '', known)); } catch (e: any) { return json(res, 400, { error: e.message }); }
    }
    const vmMatch = /^\/api\/vms\/([\w.-]{1,40})$/.exec(url.pathname);
    if (vmMatch) {
      const name = vmMatch[1].toLowerCase();
      const vm = (state.vms as any)?.items?.find((v: any) => v.name === name);
      if (!vm) return json(res, 404, { error: `No VM ${name}.` });
      try {
        return json(res, 200, { vm, operations: vmOperations(cfg, name),
          host: await vmHostInfo(cfg, name, url.searchParams.get('fresh') === '1') });
      } catch (e: any) { return json(res, 400, { error: e.message }); }
    }
    const labMatch = /^\/api\/labruns\/([a-f0-9-]{36})\/log$/.exec(url.pathname);
    if (labMatch) {
      try { return json(res, 200, { text: labs.tail(labMatch[1]) }); } catch (e: any) { return json(res, 404, { error: e.message }); }
    }
    const logMatch = /^\/api\/sessions\/([\w-]{36})\/log$/.exec(url.pathname);
    if (logMatch) {
      try { return json(res, 200, host.readLog(logMatch[1])); } catch (e: any) { return json(res, 404, { error: e.message }); }
    }
    if (url.pathname.startsWith('/api/')) return json(res, 404, { error: 'not found' });

    const file = path.join(WEB, path.normalize(url.pathname === '/' ? 'index.html' : url.pathname));
    if (!file.startsWith(WEB + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) return void res.writeHead(404).end('Not found');
    res.writeHead(200, {
      'content-type': MIME[path.extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-cache',
      'content-security-policy': "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:",
      'x-content-type-options': 'nosniff',
    });
    fs.createReadStream(file).pipe(res);
  } catch (e: any) {
    if (!res.headersSent) json(res, 500, { error: e.message }); else res.end();
  }
});

for (const sig of ['SIGINT', 'SIGTERM'] as const) process.on(sig, () => { host.stopAll(); process.exit(0); });

server.on('error', (e: any) => {
  console.error(e.code === 'EADDRINUSE' ? `Port ${PORT} is already in use (EnkDG Cockpit may already be running).` : e);
  process.exit(1);
});
server.listen(PORT, '127.0.0.1', () => {
  console.log(`EnkDG Cockpit is running at http://localhost:${PORT}`);
  const s = cfg.refreshSeconds;
  setInterval(publish, s.files * 1000);
  void refreshAsync('repos'); setInterval(() => void refreshAsync('repos'), s.repos * 1000);
  void refreshAsync('schedules'); setInterval(() => void refreshAsync('schedules'), s.schedules * 1000);
  void refreshAsync('prs'); setInterval(() => void refreshAsync('prs'), s.prs * 1000);
  void refreshAsync('requests'); setInterval(() => void refreshAsync('requests'), (s.reviews ?? 300) * 1000);
  void refreshAsync('agents'); setInterval(() => void refreshAsync('agents'), s.files * 1000);
  void refreshAsync('lines'); setInterval(() => void refreshAsync('lines'), 120_000);
  void refreshAsync('settings'); setInterval(() => void refreshAsync('settings'), s.repos * 1000);
  void refreshAsync('health'); setInterval(() => void refreshAsync('health'), (s.health ?? 120) * 1000);
  // After the first file read, so the ticket list is known.
  void refreshAsync('assigned'); setInterval(() => void refreshAsync('assigned'), (s.jira ?? 300) * 1000);
  setTimeout(() => void refreshAsync('jira'), 3_000); setInterval(() => void refreshAsync('jira'), (s.jira ?? 300) * 1000);
  setInterval(() => { for (const c of clients) c.write(': ping\n\n'); }, 25_000);
  setInterval(() => {
    try { if (drainReviews({ cfg, host, dataDir: DATA, requests: () => state.requests?.items ?? [] })) publish(); }
    catch (e: any) { console.error('review queue:', e.message); }
    try { endClosedTickets({ cfg, host, dataDir: DATA }); }
    catch (e: any) { console.error('close sessions:', e.message); }
    try { pushTick(); } catch (e: any) { console.error('push:', e.message); }
    try { if (relayStep({ cfg, host, dataDir: DATA, terminal: () => (state.agents as any)?.relay }).ticked) publish(); }
    catch (e: any) { console.error('relay host:', e.message); }
  }, 20_000);
});
