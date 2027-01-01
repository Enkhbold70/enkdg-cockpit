// Allowlisted commands. Every write the cockpit makes goes through here, is validated, and is logged.
import fs from 'node:fs';
import path from 'node:path';
import { type Config, ROOT, readJson } from './core.ts';
import { checkPushUrl, Pusher, readPush, savePush } from './push.ts';
import { checkEdit, saveEdit } from './editor.ts';
import { readRelay, readStop, readVms, type ReviewRequest } from './readers.ts';
import { LAB_ACTIONS, labCommand, lineFolder, type LabAction, type LabParams, type LabRunner } from './labruns.ts';
import type { SessionHost, SessionKind } from './sessions.ts';
import { readRelayHost, relayStep, writeRelayHost } from './relayhost.ts';
import { closeWindow } from './windows.ts';
import { deleteProject, saveProject, toggleMilestone } from './projects.ts';
import { addWait, removeWait } from './waits.ts';

export const pauseFile = (cfg: Config, ticket: string) => path.join(cfg.stateDir, 'tickets', `${ticket}.pause`);
const relayCtx = (ctx: Ctx) => ({ cfg: ctx.cfg, host: ctx.host, dataDir: ctx.dataDir, terminal: ctx.relay });

export interface Ctx {
  cfg: Config; host: SessionHost; dataDir: string; requests?: () => ReviewRequest[];
  /** Runs a PowerShell script with the clean base environment; replaced in tests. */
  script?: (file: string, args: string[]) => Promise<{ code: number; out: string; err: string }>;
  /** Ticket keys whose own Claude process is running (claude -n KEY). */
  agents?: () => Record<string, { pid: number; kind?: string; idle?: boolean }>;
  /** The /ci-relay window's process, if one runs. */
  relay?: () => { pid: number } | undefined;
  /** Lab runs started from the VM drawer, and the VM's checkpoint names from the Hyper-V host. */
  labs?: LabRunner;
  checkpoints?: (vm: string) => Promise<string[]>;
  /** Ends an idle ticket window; replaced in tests. */
  closeWindow?: (pid: number, ticket: string) => Promise<{ pid: number; closed: string }>;
}

const SNAPSHOT = /^[\w .()+-]{1,120}$/;
/**
 * The checks every lab script makes, done first so a click fails with a reason instead of a script exit:
 * no STOP, the ticket is active and names the VM, holds its lease, and nothing else runs on the VM.
 * A restore or install also needs the lab guard file and a snapshot of the ticket's own line (rules\devops.md).
 */
async function labPlan(ctx: Ctx, p: Params) {
  notStopped(ctx);
  if (!ctx.labs) throw new Error('Lab runs are not available.');
  const action = str(p, 'action', /^\w+$/) as LabAction;
  if (!LAB_ACTIONS.includes(action)) throw new Error(`Unknown lab action ${action}.`);
  const vm = str(p, 'vm', VM).toLowerCase(), ticket = ticketKey(p);
  const m = readJsonFile(path.join(ctx.cfg.stateDir, 'tickets', `${ticket}.json`));
  if (!m || m.status !== 'active') throw new Error(`${ticket} is not an active ticket.`);
  if (String(m.vm ?? '').toLowerCase() !== vm) throw new Error(`${ticket} does not name ${vm} as its VM.`);
  const leases = readJsonFile(path.join(ctx.cfg.stateDir, 'vm-leases.json')) ?? {};
  const lease = Object.entries(leases).find(([k]) => k.toLowerCase() === vm)?.[1] as any;
  if (lease?.ticket !== ticket) throw new Error(`${vm} is ${lease ? `leased to ${lease.ticket}` : 'not leased'}; ${ticket} must hold its lease. No forced takeover.`);
  // One owner deploys: while the ticket's own session works, the VM is its to drive (an idle window is not working).
  const agent = ctx.agents?.()[ticket];
  if (agent && agent.kind !== 'close' && !agent.idle) throw new Error(`${ticket}'s own session is working (PID ${agent.pid}) and owns ${vm}; lab actions wait until it stops.`);
  if (readVms(ctx.cfg).items.find(v => v.name === vm)?.busy) throw new Error(`A lab operation is already running on ${vm}.`);
  if (ctx.labs.liveOn(vm)) throw new Error(`A lab run is already going on ${vm}.`);
  const keep = p.keep === true;
  const lp: LabParams = { vm, ticket, keep, test: optStr(p, 'test', /^(ClientNG|Client)$/), full: p.full === true,
    target: optStr(p, 'target', /^(Server|Client)$/), project: optStr(p, 'project', /^\w{2,20}$/), build: p.build === true };
  if (action === 'deploy' && !(m.repos ?? {})[lp.target === 'Client' ? 'client' : 'server']) throw new Error(`${ticket} has no ${lp.target === 'Client' ? 'client' : 'server'} worktree to deploy.`);
  if (action === 'restore' || (action === 'prepare' && !keep)) {
    if (!fs.existsSync(path.join(ctx.cfg.stateDir, 'lab-guard-qualified.json'))) throw new Error('lab-guard-qualified.json is missing: no restore or install.');
    lp.line = lineFolder(m.line);
    if (!lp.line) throw new Error(`${ticket} has no line to take a snapshot from.`);
    lp.snapshot = str(p, 'snapshot', SNAPSHOT);
    if (!lp.snapshot.startsWith(`${lp.line} - `)) throw new Error(`Only a ${lp.line} snapshot may be restored for ${ticket}.`);
    const names = ctx.checkpoints ? await ctx.checkpoints(vm) : [];
    if (!names.includes(lp.snapshot)) throw new Error(`${vm} has no checkpoint named "${lp.snapshot}".`);
  }
  return { action, lp, command: labCommand(action, lp) };
}
type Params = Record<string, unknown>;
interface Command { confirm: boolean; run: (ctx: Ctx, p: Params) => unknown }

const LINE = /^(Release\/\d+\.\d+\.\d+|\d+\.\d+\.\d+|RPI-\d+|main|Feature\/[\w.-]{1,60})$/;
const REPOS = ['server', 'client', 'client-ng', 'build', 'translations'];
const VM = /^[A-Za-z0-9-]{2,32}$/;

const str = (p: Params, k: string, re?: RegExp, max = 8000) => {
  const v = typeof p[k] === 'string' ? (p[k] as string).trim() : '';
  if (!v) throw new Error(`${k} is required.`);
  if (v.length > max) throw new Error(`${k} is too long.`);
  if (re && !re.test(v)) throw new Error(`${k} is not valid.`);
  return v;
};
const optStr = (p: Params, k: string, re: RegExp) => (p[k] == null || p[k] === '' ? undefined : str(p, k, re));
const ticketKey = (p: Params) => str(p, 'ticket', /^(?:RPI-)?\d{1,6}$/i).toUpperCase().replace(/^(\d+)$/, 'RPI-$1');

/** A JSON file that must parse; a missing file reads as null. */
function readJsonFile(file: string): any {
  const r = readJson<any>(file);
  if (r.error) throw new Error(r.error);
  return r.value ?? null;
}

/** A new terminal window running one Claude prompt, with the same clean environment Start-Ticket gives. */
async function openClaude(ctx: Ctx, title: string, prompt: string) {
  const r = await ctx.script!(path.join(ROOT, 'scripts', 'Open-ClaudeWindow.ps1'),
    ['-Title', title, '-Prompt', prompt, '-LaunchFile', path.join(ctx.dataDir, `${title}.launch.ps1`), '-DevRoot', ctx.cfg.devRoot]);
  const out = `${r.out}\n${r.err}`.trim().split(/\r?\n/).slice(-4).join('\n');
  if (r.code) throw new Error(`Opening the window failed: ${out}`);
  return out;
}

function notStopped(ctx: Ctx) {
  if (readStop(ctx.cfg).set) throw new Error('bugfix-agent.STOP is set. Clear it before starting agent work.');
}
const model = (ctx: Ctx, kind: string) => ctx.cfg.models[kind] ?? ctx.cfg.models.default;

const launched = new Map<string, number>();

/** The /ticket-work prompt exactly as a terminal would type it. */
/** A live /ticket-work session this cockpit hosts for the ticket (a close session does not count). */
const hostedTicket = (ctx: Ctx, ticket: string) =>
  ctx.host.sessions.find(s => s.ticket === ticket && /^ticket(-dry|-resume)?$/.test(s.kind) && ctx.host.isLive(s));
export function ticketPrompt(p: Params): { ticket: string; prompt: string } {
  const ticket = ticketKey(p);
  if (p.resume === true) return { ticket, prompt: `/ticket-work ${ticket} --resume` };
  const line = optStr(p, 'line', LINE);
  const repos = Array.isArray(p.repos) ? p.repos.map(String) : [];
  if (repos.some(r => !REPOS.includes(r))) throw new Error('Unknown repository.');
  const vm = optStr(p, 'vm', VM);
  if ((vm || repos.length) && !line) throw new Error('Choose a line when you choose repositories or a VM.');
  if (p.dry === true && p.waitCi === true) throw new Error('A dry run has no CI to wait for.');
  const args = [line, repos.length ? repos.join(',') : undefined, vm, p.dry === true ? '--dry' : undefined, p.waitCi === true ? '--wait-ci' : undefined];
  return { ticket, prompt: ['/ticket-work', ticket, ...args.filter((x): x is string => !!x)].join(' ') };
}

export const COMMANDS: Record<string, Command> = {
  // Same path as a terminal run: Start-Ticket.ps1 -Launch opens a tab with a clean environment running
  // `claude -n KEY '/ticket-work ...'`. The cockpit only watches the manifest and audit afterwards.
  'ticket.launch': {
    confirm: true,
    async run(ctx, p) {
      notStopped(ctx);
      const { ticket, prompt } = ticketPrompt(p);
      const running = ctx.agents?.()[ticket];
      if (running) throw new Error(`${ticket} is already running (PID ${running.pid}); a second session would be a second owner.`);
      if (hostedTicket(ctx, ticket)) throw new Error(`${ticket} already runs here under Sessions; a second session would be a second owner.`);
      // Hosted: the same prompt in a cockpit session with the launcher's clean environment and PRISM_TICKET, so its
      // questions and permission prompts arrive here as buttons instead of in a terminal window.
      if (p.hosted === true) {
        const kind = / --dry\b/.test(prompt) ? 'ticket-dry' : p.resume === true ? 'ticket-resume' : 'ticket';
        const m = model(ctx, kind);
        const s = ctx.host.start({ kind, title: `${ticket}${kind === 'ticket-dry' ? ' dry' : kind === 'ticket-resume' ? ' resume' : ''}`, ticket,
          cwd: ctx.cfg.devRoot, model: m.model, effort: m.effort, prompt, env: { PRISM_TICKET: ticket } });
        return { ticket, prompt, session: s.id, hosted: true };
      }
      // A double click must not open two owners for one ticket.
      const last = launched.get(ticket);
      if (last && Date.now() - last < 120_000) throw new Error(`${ticket} was opened ${Math.round((Date.now() - last) / 1000)} s ago; check its terminal tab.`);
      launched.set(ticket, Date.now());
      const file = path.join(ctx.cfg.toolsDir, 'Start-Ticket.ps1');
      // Its own window: a tab added to "the last window" can land behind another tab and look lost.
      const r = await ctx.script!(file, [ticket, '-Launch', '-NewWindow', '-Prompt', prompt]);
      const out = `${r.out}\n${r.err}`.trim().split(/\r?\n/).slice(-6).join('\n');
      if (r.code) { launched.delete(ticket); throw new Error(`Start-Ticket failed: ${out}`); }
      return { ticket, prompt, output: out };
    },
  },
  // A ticket whose CI is DONE. Stop-Ticket only runs from the session that owns the ticket, and taking over
  // a finished owner's ticket needs your yes in chat, so this opens /tickets finish KEY in its own window.
  'ticket.close': {
    confirm: true,
    async run(ctx, p) {
      const ticket = ticketKey(p);
      const running = ctx.agents?.()[ticket];
      if (running?.kind === 'close') throw new Error(`${ticket} is already closing in its own window (PID ${running.pid}).`);
      // A window idle at its prompt is not working; /tickets finish asks before taking its session over.
      if (running && !running.idle) throw new Error(`${ticket} is still running (PID ${running.pid}); close it only after its session ends.`);
      const here = ctx.host.sessions.find(s => s.kind === 'ticket-close' && s.ticket === ticket && ctx.host.isLive(s));
      if (here) throw new Error(`${ticket} is already closing here; answer it under Sessions.`);
      const own = hostedTicket(ctx, ticket);
      if (own && own.status !== 'waiting') throw new Error(`${ticket} is still running here under Sessions; close it only after its turn ends.`);
      const q = readJsonFile(path.join(ctx.cfg.stateDir, 'ci-queue.json'));
      const entry = [q ?? []].flat().find((e: any) => e?.ticket === ticket);
      // CI DONE, or a ticket that never reached CI and has sat idle for a day (an abandoned run).
      if (entry && entry.status !== 'DONE') throw new Error(`${ticket} is CI ${entry.status}; resume it, or close it once CI is DONE.`);
      if (!entry) {
        const file = path.join(ctx.cfg.stateDir, 'tickets', `${ticket}.json`);
        const m = readJsonFile(file);
        if (!m) throw new Error(`${ticket} has no readable manifest.`);
        if (m.status !== 'active') throw new Error(`${ticket} is already ${m.status}.`);
        const last = Math.max(Date.parse(m.updated ?? '') || 0, fs.statSync(file).mtimeMs);
        if (Date.now() - last < 24 * 3600_000) throw new Error(`${ticket} is not in the CI queue and moved in the last 24 hours; resume it instead.`);
      }
      // Hosted, not a terminal: the takeover question is answered in the cockpit, by you, and the
      // session is ended once the manifest says done (endClosedTickets).
      const prompt = `/tickets finish ${ticket}`;
      // Its own hosted session sits idle at a finished turn (like an idle window): end that process first.
      if (own) ctx.host.stop(own.id, 'Ended so /tickets finish can close the ticket');
      const m = model(ctx, 'close');
      const s = ctx.host.start({ kind: 'ticket-close', title: `close ${ticket}`, ticket, cwd: ctx.cfg.devRoot, model: m.model, effort: m.effort, prompt });
      return { ticket, prompt, session: s.id };
    },
  },
  // A ticket registered by hand has no session to take over, so Stop-Ticket runs directly, on your confirmation.
  'ticket.complete': {
    confirm: true,
    async run(ctx, p) {
      const ticket = ticketKey(p);
      const m = readJsonFile(path.join(ctx.cfg.stateDir, 'tickets', `${ticket}.json`));
      if (!m) throw new Error(`${ticket} has no readable manifest.`);
      if (m.status !== 'active') throw new Error(`${ticket} is already ${m.status}.`);
      if (m.session) throw new Error(`${ticket} belongs to a /ticket-work session; use Finish run.`);
      const running = ctx.agents?.()[ticket];
      if (running) throw new Error(`${ticket} has a window open (PID ${running.pid}); close it first.`);
      const q = readJsonFile(path.join(ctx.cfg.stateDir, 'ci-queue.json'));
      const entry = [q ?? []].flat().find((e: any) => e?.ticket === ticket);
      if (entry && entry.status !== 'DONE') throw new Error(`${ticket} is CI ${entry.status}; complete it once CI is DONE.`);
      const r = await ctx.script!(path.join(ctx.cfg.toolsDir, 'Stop-Ticket.ps1'), [ticket]);
      if (r.code) throw new Error(`Stop-Ticket failed: ${`${r.out}\n${r.err}`.trim().split(/\r?\n/).slice(-4).join('\n')}`);
      return { ticket };
    },
  },
  // CI READY waits for /ci-relay (§10-§11). One live relay only: refused while its heartbeat is fresh.
  'relay.launch': {
    confirm: true,
    async run(ctx) {
      notStopped(ctx);
      const relay: any = readRelay(ctx.cfg);
      if (relay.error) throw new Error(`Cannot tell whether a relay is live: ${relay.error}`);
      if (relay.alive) throw new Error(`A /ci-relay session is already live (heartbeat ${relay.ageMinutes} min ago).`);
      const proc = ctx.relay?.();
      if (proc) throw new Error(`A /ci-relay window is already open (PID ${proc.pid}).`);
      if (readRelayHost(ctx.dataDir).enabled) throw new Error('The cockpit hosts the relay; turn hosting off before opening a terminal relay.');
      const last = launched.get('ci-relay');
      if (last && Date.now() - last < 120_000) throw new Error('/ci-relay was opened less than 2 minutes ago; check its window.');
      launched.set('ci-relay', Date.now());
      try { return { prompt: '/ci-relay', output: await openClaude(ctx, 'ci-relay', '/ci-relay') }; }
      catch (e) { launched.delete('ci-relay'); throw e; }
    },
  },
  // The cockpit runs "/ci-relay tick" itself every 10 minutes while the queue has work (relayhost.ts).
  'relay.host': {
    confirm: true,
    run(ctx, p) {
      const on = p.on === true;
      if (on) {
        notStopped(ctx);
        const proc = ctx.relay?.();
        if (proc) throw new Error(`A terminal /ci-relay window is open (PID ${proc.pid}); close it first so only one relay runs.`);
      }
      writeRelayHost(ctx.dataDir, { ...readRelayHost(ctx.dataDir), enabled: on, lastSkip: undefined });
      return { enabled: on, step: on ? relayStep(relayCtx(ctx)) : undefined };
    },
  },
  'relay.tick': {
    confirm: true,
    run(ctx) {
      notStopped(ctx);
      const r = relayStep(relayCtx(ctx), true);
      if (r.skip) throw new Error(`No tick: ${r.skip}.`);
      return { session: r.ticked };
    },
  },
  'session.free': {
    confirm: false,
    run(ctx, p) {
      notStopped(ctx);
      const cwd = str(p, 'cwd', undefined, 400);
      if (!folders(ctx.cfg).some(a => path.resolve(a).toLowerCase() === path.resolve(cwd).toLowerCase())) throw new Error('Pick a folder from the list.');
      const m = model(ctx, 'free');
      const chosen = typeof p.model === 'string' && ctx.cfg.modelChoices.includes(p.model) ? p.model : m.model;
      const s = ctx.host.start({ kind: 'free', title: str(p, 'title', /^[\w .#:-]{1,80}$/), cwd, model: chosen, effort: m.effort, prompt: str(p, 'prompt') });
      return { session: s.id };
    },
  },
  // One PR through /review-queue, run exactly as Run-ReviewQueue.ps1 runs it (config models.review mirrors its
  // model and permission mode). The skill owns the posting rules; Approve is only ever queued for my OK.
  'review.run': {
    confirm: true,
    run(ctx, p) {
      notStopped(ctx);
      const pr = str(p, 'pr', /^[\w.-]{1,100}#\d{1,6}$/);
      const req = ctx.requests?.().find(r => r.pr === pr);
      if (req?.enough) throw new Error(`${pr} already has ${req.devApprovals} developer approvals; no review needed.`);
      if (prBusy(ctx, pr)) throw new Error(`${pr} is already being reviewed.`);
      // Up to MAX_REVIEWS run at once, one per PR; past that the PR waits in the cockpit queue.
      if (reviewBusy(ctx)) {
        const q = readPending(ctx.dataDir);
        if (!q.includes(pr)) writePending(ctx.dataDir, [...q, pr]);
        return { queued: true, position: readPending(ctx.dataDir).indexOf(pr) + 1 };
      }
      return { session: startReview(ctx, pr) };
    },
  },
  // The author answered a review of mine on the same head: /review-queue follow-up checks the answers and
  // queues an approval for my OK or posts a Comment-only reply (SKILL.md §3a).
  'review.followup': {
    confirm: true,
    run(ctx, p) {
      notStopped(ctx);
      const pr = str(p, 'pr', /^[\w.-]{1,100}#\d{1,6}$/);
      if (prBusy(ctx, pr)) throw new Error(`${pr} is already being reviewed.`);
      if (reviewBusy(ctx)) throw new Error(`${MAX_REVIEWS} review runs are in progress; follow up when one finishes.`);
      return { session: startReview(ctx, pr, 'follow-up ') };
    },
  },
  'review.unqueue': {
    confirm: false,
    run(ctx, p) { const pr = str(p, 'pr', /^[\w.-]{1,100}#\d{1,6}$/); writePending(ctx.dataDir, readPending(ctx.dataDir).filter(x => x !== pr)); },
  },
  // Stops a review and removes the review-queue run.lock it took, so the scheduled job is not blocked for 3 hours.
  'review.cancel': {
    confirm: true,
    run(ctx, p) {
      const s = ctx.host.get(str(p, 'id'));
      if (s.kind !== 'review' || !s.subject) throw new Error('Not a review session.');
      if (ctx.host.isLive(s)) ctx.host.stop(s.id, 'Cancelled by you');
      const pr = s.subject.replace(/^(review|approve):/, '');
      const lock = prLockFile(ctx.cfg, pr);
      if (!fs.existsSync(lock)) return { lock: 'none' };
      // Only the lock this run created: one written before it started belongs to another run.
      if (fs.statSync(lock).mtimeMs < Date.parse(s.createdAt) - 1000) return { lock: 'kept (held by another run)' };
      fs.unlinkSync(lock);
      return { lock: 'removed' };
    },
  },
  // Your OK for one queued approval: runs `/review-queue approve <pr>` exactly as typed; the skill posts
  // it pinned to the reviewed SHA. Only a PR already in the skill's approvals list is accepted.
  'review.approve': {
    confirm: true,
    run(ctx, p) {
      notStopped(ctx);
      const pr = str(p, 'pr', /^[\w.-]{1,100}#\d{1,6}$/);
      const st = readJsonFile(path.join(ctx.cfg.ticketLogs, 'scratchpad', 'review-queue', 'state.json'));
      if (!st?.approvals?.[pr]) throw new Error(`${pr} has no queued approval.`);
      if (prBusy(ctx, pr)) throw new Error(`A review run has ${pr}; approve when it finishes.`);
      if (reviewBusy(ctx)) throw new Error(`${MAX_REVIEWS} review runs are in progress; approve when one finishes.`);
      const m = model(ctx, 'review');
      const s = ctx.host.start({ kind: 'review', title: `approve ${pr}`, subject: `approve:${pr}`, cwd: ctx.cfg.devRoot,
        model: m.model, effort: m.effort, prompt: `/review-queue approve ${pr}`, oneShot: true, permissionMode: m.permissionMode });
      return { session: s.id };
    },
  },
  'session.send': { confirm: false, run(ctx, p) { ctx.host.send(str(p, 'id'), str(p, 'text')); } },
  'session.permission': {
    confirm: false,
    run(ctx, p) {
      let answers: Record<string, string> | undefined;
      if (p.answers != null) {
        const a = p.answers as Record<string, unknown>;
        if (typeof a !== 'object' || Array.isArray(a) || Object.keys(a).length > 8) throw new Error('Bad answers.');
        answers = Object.fromEntries(Object.entries(a).map(([q, v]) => {
          if (typeof v !== 'string' || !v.trim()) throw new Error('Every question needs an answer.');
          return [q.slice(0, 500), v.slice(0, 2000)];
        }));
      }
      ctx.host.answer(str(p, 'id'), str(p, 'requestId', /^[\w-]{1,100}$/), p.allow === true, typeof p.note === 'string' ? p.note.slice(0, 500) : '', answers);
    },
  },
  // `/pr-status fix` as typed: it works my PRs whose move is mine, one at a time, and asks before every
  // commit, push, comment or ready. Its questions are answered in the cockpit, by the user.
  'pr.fix': {
    confirm: true,
    run(ctx) {
      notStopped(ctx);
      const m = model(ctx, 'pr-fix');
      const s = ctx.host.start({ kind: 'pr-fix', title: 'pr-status fix', subject: 'pr-fix', cwd: ctx.cfg.devRoot, model: m.model, effort: m.effort, prompt: '/pr-status fix' });
      return { session: s.id };
    },
  },
  'session.stop': { confirm: true, run(ctx, p) { ctx.host.stop(str(p, 'id')); } },
  // Phone push: save or clear the topic URL (kept in data\push.json, outside git), or send one test message.
  // Phase 6: skills, agents, rules and docs. Check returns the diff and problems; Save needs your confirmation.
  'edit.check': { confirm: false, run(ctx, p) { return checkEdit(ctx.cfg, str(p, 'file', undefined, 400), String(p.text ?? ''), str(p, 'hash', /^[a-f0-9]{16}$/)); } },
  'edit.save': { confirm: true, run(ctx, p) { return saveEdit(ctx.cfg, ctx.dataDir, str(p, 'file', undefined, 400), String(p.text ?? ''), str(p, 'hash', /^[a-f0-9]{16}$/)); } },  'push.set': {
    confirm: false,
    run(ctx, p) {
      const url = typeof p.url === 'string' ? p.url.trim() : '';
      if (!url) { savePush(ctx.dataDir, {}); return { message: 'Phone push turned off.' }; }
      savePush(ctx.dataDir, { url: checkPushUrl(url), enabled: true });
      return { message: 'Phone push saved. Send a test to check it.' };
    },
  },
  'push.test': {
    confirm: false,
    async run(ctx) {
      if (!readPush(ctx.dataDir).url) throw new Error('Save a push URL first.');
      await new Pusher(ctx.dataDir).send(`test:${Date.now()}`, 'Dev Cockpit test', 'Phone push works.');
      return { message: 'Test sent: check your phone.' };
    },
  },  'session.remove': { confirm: false, run(ctx, p) { ctx.host.remove(str(p, 'id')); } },
  // Tidy the list: drop every finished session (stopped or failed), and with stale=true also stop and drop the ones
  // that have waited for a reply more than a day. Live sessions and the hosted relay are never touched.
  'session.clear': {
    confirm: true,
    run(ctx, p) {
      const stale = p.stale === true, day = Date.now() - 86_400_000;
      let n = 0;
      for (const s of [...ctx.host.sessions]) {
        if (s.kind === 'relay' || ctx.host.isLive(s) && !(stale && s.status === 'waiting' && Date.parse(s.updatedAt) < day)) continue;
        const old = ['stopped', 'failed'].includes(s.status) || (stale && ['waiting', 'permission'].includes(s.status) && Date.parse(s.updatedAt) < day);
        if (!old) continue;
        if (ctx.host.isLive(s)) ctx.host.stop(s.id, 'Cleared: waited more than a day');
        ctx.host.remove(s.id); n++;
      }
      return { message: `Cleared ${n} session(s).` };
    },
  },
  // Pause one ticket run: /ticket-work checks state\tickets\<KEY>.pause before each stage and stops cleanly
  // (stages.md). Unpause only removes the file; Resume then continues the run.
  'ticket.pause': {
    confirm: true,
    run(ctx, p) {
      const ticket = ticketKey(p);
      const f = pauseFile(ctx.cfg, ticket);
      if (!fs.existsSync(path.dirname(f))) throw new Error('No ticket state folder.');
      fs.writeFileSync(f, `Paused from EnkDG Cockpit at ${new Date().toISOString()}\n`);
      return { ticket, paused: true };
    },
  },
  'ticket.unpause': {
    confirm: false,
    run(ctx, p) { const ticket = ticketKey(p); const f = pauseFile(ctx.cfg, ticket); if (fs.existsSync(f)) fs.unlinkSync(f); return { ticket, paused: false }; },
  },
  // Lab actions from the VM drawer: the click is the explicit per-VM, per-ticket yes the DevOps rule asks for.
  // The exact command a lab click would run, for its confirmation; changes nothing.
  'lab.plan': {
    confirm: false,
    async run(ctx, p) { const { command } = await labPlan(ctx, p); return command; },
  },
  'lab.run': {
    confirm: true,
    async run(ctx, p) {
      const { action, lp } = await labPlan(ctx, p);
      const r = ctx.labs!.start(action, lp);
      return { id: r.id, vm: r.vm, script: r.script, args: r.args };
    },
  },
  'lab.stop': {
    confirm: true,
    run(ctx, p) {
      if (!ctx.labs) throw new Error('Lab runs are not available.');
      const r = ctx.labs.stop(str(p, 'id', /^[a-f0-9-]{36}$/));
      return { id: r.id, vm: r.vm };
    },
  },
  // The idle terminal window of a ticket session: only when its prompt has sat idle (nothing running), so
  // no owner is cut off mid-step. Ends the claude process and the launcher tab above it.
  'ticket.closeWindow': {
    confirm: true,
    async run(ctx, p) {
      const ticket = ticketKey(p);
      const a = ctx.agents?.()[ticket];
      if (!a) throw new Error(`${ticket} has no open window.`);
      if (!a.idle) throw new Error(`${ticket}'s session is working (PID ${a.pid}); close its window only when it is idle.`);
      return { ticket, ...(await (ctx.closeWindow ?? closeWindow)(a.pid, ticket)) };
    },
  },
  'ticket.wait.add': { confirm: false, run(ctx, p) { return addWait(ctx.dataDir, p); } },
  'ticket.wait.remove': { confirm: true, run(ctx, p) { removeWait(ctx.dataDir, ticketKey(p), Number(p.index)); } },
  'project.save': {
    confirm: false,
    run(ctx, p) { const r = saveProject(ctx.dataDir, p, folders(ctx.cfg)); return { id: r.id }; },
  },
  'project.delete': {
    confirm: true,
    run(ctx, p) { deleteProject(ctx.dataDir, str(p, 'id', /^[\w-]{1,60}$/)); },
  },
  'project.milestone': {
    confirm: false,
    run(ctx, p) { toggleMilestone(ctx.dataDir, str(p, 'id', /^[\w-]{1,60}$/), Number(p.index)); },
  },
  'stop.set': {
    confirm: true,
    run(ctx) { fs.writeFileSync(readStop(ctx.cfg).file, `Set from EnkDG Cockpit at ${new Date().toISOString()}\n`); },
  },
  'stop.clear': {
    confirm: true,
    run(ctx) { const f = readStop(ctx.cfg).file; if (fs.existsSync(f)) fs.unlinkSync(f); },
  },
};

// ---------------------------------------------------------------- review queue (one /review-queue run at a time)
const LOCK_FRESH_MS = 3 * 3_600_000; // the skill treats a younger lock as a live run

export const MAX_REVIEWS = 3;
const queueDir = (cfg: Config) => path.join(cfg.ticketLogs, 'scratchpad', 'review-queue');
export const prLockFile = (cfg: Config, pr: string) => path.join(queueDir(cfg), 'locks', `${pr.replace('#', '-')}.lock`);

/** Review runs holding a fresh lock: one per PR under locks\, plus the legacy run.lock of a sweep. */
export function reviewLocks(cfg: Config): { pr?: string; since: string }[] {
  const out: { pr?: string; since: string }[] = [];
  const fresh = (f: string) => { const st = fs.statSync(f); return Date.now() - st.mtimeMs <= LOCK_FRESH_MS ? st.mtime.toISOString() : null; };
  const dir = path.join(queueDir(cfg), 'locks');
  if (fs.existsSync(dir)) for (const f of fs.readdirSync(dir).filter(f => f.endsWith('.lock'))) {
    const since = fresh(path.join(dir, f));
    if (since) out.push({ pr: f.replace(/\.lock$/, '').replace(/-(\d+)$/, '#$1'), since });
  }
  const legacy = path.join(queueDir(cfg), 'run.lock');
  if (fs.existsSync(legacy)) { const since = fresh(legacy); if (since) out.push({ since }); }
  return out;
}
/** Kept for the UI: whether any review run holds a lock, and which PRs. */
export function reviewLock(cfg: Config): { held: boolean; target?: string; since?: string; count: number } {
  const l = reviewLocks(cfg);
  return { held: l.length > 0, target: l.map(x => x.pr ?? 'a sweep').join(', ') || undefined, since: l[0]?.since, count: l.length };
}
/** Reviews in flight: live review sessions here plus locks held by runs elsewhere (the scheduler). */
function reviewSlotsUsed(ctx: Ctx): number {
  const live = ctx.host.sessions.filter(s => s.kind === 'review' && ctx.host.isLive(s)).map(s => s.subject?.replace(/^(review|approve):/, ''));
  const elsewhere = reviewLocks(ctx.cfg).filter(l => !l.pr || !live.includes(l.pr));
  return live.length + elsewhere.length;
}
const prBusy = (ctx: Ctx, pr: string) =>
  reviewLocks(ctx.cfg).some(l => l.pr === pr) || ctx.host.sessions.some(s => s.kind === 'review' && ctx.host.isLive(s) && s.subject?.endsWith(`:${pr}`));
const reviewBusy = (ctx: Ctx, pr?: string) => (pr ? prBusy(ctx, pr) : false) || reviewSlotsUsed(ctx) >= MAX_REVIEWS;

const pendingFile = (dataDir: string) => path.join(dataDir, 'review-pending.json');
export function readPending(dataDir: string): string[] {
  try { return JSON.parse(fs.readFileSync(pendingFile(dataDir), 'utf8')); } catch { return []; }
}
function writePending(dataDir: string, list: string[]) { fs.writeFileSync(pendingFile(dataDir), JSON.stringify(list)); }

function startReview(ctx: Ctx, pr: string, mode = ''): string {
  const m = model(ctx, 'review');
  return ctx.host.start({
    kind: 'review', title: `review ${pr}`, subject: `review:${pr}`, cwd: ctx.cfg.devRoot, model: m.model, effort: m.effort,
    prompt: `/review-queue ${mode}${pr}`, oneShot: true, permissionMode: m.permissionMode,
  }).id;
}

/** Ends hosted close sessions whose ticket the manifest now marks done, once their turn has finished. */
export function endClosedTickets(ctx: Ctx): string[] {
  const ended: string[] = [];
  for (const s of ctx.host.sessions) {
    if (s.kind !== 'ticket-close' || !s.ticket || s.status !== 'waiting' || !ctx.host.isLive(s)) continue;
    const m = readJsonFile(path.join(ctx.cfg.stateDir, 'tickets', `${s.ticket}.json`));
    if (m?.status !== 'done') continue;
    ctx.host.stop(s.id, `${s.ticket} is closed; session ended.`);
    ended.push(s.ticket);
  }
  return ended;
}

/** Called on a timer: starts the next queued review once the lock is free. Returns the started PR, if any. */
export function drainReviews(ctx: Ctx): string | null {
  const q = readPending(ctx.dataDir);
  if (!q.length || readStop(ctx.cfg).set || reviewBusy(ctx)) return null;
  // The first queued PR nobody is reviewing yet; one that another run holds stays queued.
  const pr = q.find(x => !prBusy(ctx, x));
  if (!pr) return null;
  writePending(ctx.dataDir, q.filter(x => x !== pr));
  const req = ctx.requests?.().find(r => r.pr === pr);
  if (req?.enough) return drainReviews(ctx);
  const id = startReview(ctx, pr);
  fs.appendFileSync(path.join(ctx.dataDir, 'actions.jsonl'), JSON.stringify({ at: new Date().toISOString(), id: 'review.run', params: { pr }, ok: true, detail: { session: id, fromQueue: true } }) + '\n');
  return pr;
}

/** Ticket worktrees under C:\dev\.worktrees, offered as folders for free sessions. */
export function worktrees(cfg: Config): string[] {
  const root = path.join(cfg.devRoot, '.worktrees');
  return fs.existsSync(root) ? fs.readdirSync(root).map(d => path.join(root, d)).filter(d => fs.statSync(d).isDirectory()) : [];
}
export const folders = (cfg: Config) => [cfg.devRoot, ...Object.values(cfg.repos), ...worktrees(cfg)];

export async function runCommand(ctx: Ctx, id: string, params: Params, confirmed: boolean) {
  const c = COMMANDS[id];
  if (!c) throw new Error('Unknown command.');
  if (c.confirm && !confirmed) throw new Error('This command needs confirmation.');
  const at = new Date().toISOString();
  const record = (ok: boolean, detail: unknown) =>
    fs.appendFileSync(path.join(ctx.dataDir, 'actions.jsonl'), JSON.stringify({ at, id, params: redact(params), ok, detail }) + '\n');
  try {
    const r = await c.run(ctx, params);
    // A large result (an edit's diff) is logged by size only.
    const s = JSON.stringify(r ?? null);
    record(true, s.length > 4000 ? `${s.length} chars` : r ?? null);
    return r ?? { ok: true };
  } catch (e: any) {
    record(false, e.message);
    throw e;
  }
}
const redact = (p: Params) => ({ ...p, ...(typeof p.text === 'string' ? { text: `${p.text.length} chars` } : {}), ...(typeof p.prompt === 'string' ? { prompt: `${p.prompt.length} chars` } : {}) });
