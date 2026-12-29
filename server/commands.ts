// Allowlisted commands. Every write the cockpit makes goes through here, is validated, and is logged.
import fs from 'node:fs';
import path from 'node:path';
import type { Config } from './core.ts';
import { readStop, type ReviewRequest } from './readers.ts';
import type { SessionHost, SessionKind } from './sessions.ts';

export interface Ctx { cfg: Config; host: SessionHost; dataDir: string; requests?: () => ReviewRequest[] }
type Params = Record<string, unknown>;
interface Command { confirm: boolean; run: (ctx: Ctx, p: Params) => unknown }

const TICKET = /^RPI-\d{1,6}$/;
const LINE = /^(Release\/\d+\.\d+\.\d+|\d+\.\d+\.\d+|RPI-\d+|main)$/;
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

function notStopped(ctx: Ctx) {
  if (readStop(ctx.cfg).set) throw new Error('bugfix-agent.STOP is set. Clear it before starting agent work.');
}
const model = (ctx: Ctx, kind: string) => ctx.cfg.models[kind] ?? ctx.cfg.models.default;

function startTicket(ctx: Ctx, kind: SessionKind, ticket: string, args: string[]) {
  notStopped(ctx);
  const m = model(ctx, kind);
  return ctx.host.start({
    kind, ticket, title: `${ticket}${kind === 'ticket' ? '' : kind === 'ticket-dry' ? ' dry' : ' resume'}`,
    cwd: ctx.cfg.devRoot, model: m.model, effort: m.effort,
    prompt: ['/ticket-work', ticket, ...args].join(' '),
    env: { PRISM_TICKET: ticket },
  }).id;
}

export const COMMANDS: Record<string, Command> = {
  'ticket.run': {
    confirm: true,
    run(ctx, p) {
      const ticket = ticketKey(p), dry = p.dry === true;
      const line = optStr(p, 'line', LINE);
      const repos = Array.isArray(p.repos) ? p.repos.map(String) : [];
      if (repos.some(r => !REPOS.includes(r))) throw new Error('Unknown repository.');
      const vm = optStr(p, 'vm', VM);
      if (vm && !line) throw new Error('Choose a line when you choose a VM.');
      if (repos.length && !line) throw new Error('Choose a line when you choose repositories.');
      const args = [line, repos.length ? repos.join(',') : undefined, vm, dry ? '--dry' : undefined].filter((x): x is string => !!x);
      return { session: startTicket(ctx, dry ? 'ticket-dry' : 'ticket', ticket, args) };
    },
  },
  'ticket.resume': {
    confirm: true,
    run(ctx, p) { const ticket = ticketKey(p); return { session: startTicket(ctx, 'ticket-resume', ticket, ['--resume']) }; },
  },
  'session.free': {
    confirm: false,
    run(ctx, p) {
      notStopped(ctx);
      const cwd = str(p, 'cwd', undefined, 400);
      const allowed = [ctx.cfg.devRoot, ...Object.values(ctx.cfg.repos), ...worktrees(ctx)];
      if (!allowed.some(a => path.resolve(a).toLowerCase() === path.resolve(cwd).toLowerCase())) throw new Error('Pick a folder from the list.');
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
      const m = model(ctx, 'review');
      const s = ctx.host.start({
        kind: 'review', title: `review ${pr}`, subject: `review:${pr}`, cwd: ctx.cfg.devRoot, model: m.model, effort: m.effort,
        prompt: `/review-queue ${pr}`, oneShot: true, permissionMode: m.permissionMode,
      });
      return { session: s.id };
    },
  },
  // Stops a review and removes the review-queue run.lock it took, so the scheduled job is not blocked for 3 hours.
  'review.cancel': {
    confirm: true,
    run(ctx, p) {
      const s = ctx.host.get(str(p, 'id'));
      if (s.kind !== 'review' || !s.subject) throw new Error('Not a review session.');
      if (ctx.host.isLive(s)) ctx.host.stop(s.id, 'Cancelled by you');
      const pr = s.subject.replace(/^review:/, '');
      const lock = path.join(ctx.cfg.ticketLogs, 'scratchpad', 'review-queue', 'run.lock');
      if (!fs.existsSync(lock)) return { lock: 'none' };
      const text = fs.readFileSync(lock, 'utf8');
      const ours = new RegExp(`target=${pr.replace(/[.#-]/g, '\\$&')}(\\s|$)`).test(text) && fs.statSync(lock).mtimeMs >= Date.parse(s.createdAt) - 1000;
      if (!ours) return { lock: 'kept (held by another run)' };
      fs.unlinkSync(lock);
      return { lock: 'removed' };
    },
  },
  'session.send': { confirm: false, run(ctx, p) { ctx.host.send(str(p, 'id'), str(p, 'text')); } },
  'session.permission': {
    confirm: false,
    run(ctx, p) { ctx.host.answer(str(p, 'id'), str(p, 'requestId', /^[\w-]{1,100}$/), p.allow === true, typeof p.note === 'string' ? p.note.slice(0, 500) : ''); },
  },
  'session.stop': { confirm: true, run(ctx, p) { ctx.host.stop(str(p, 'id')); } },
  'session.remove': { confirm: false, run(ctx, p) { ctx.host.remove(str(p, 'id')); } },
  'stop.set': {
    confirm: true,
    run(ctx) { fs.writeFileSync(readStop(ctx.cfg).file, `Set from EnkDG Cockpit at ${new Date().toISOString()}\n`); },
  },
  'stop.clear': {
    confirm: true,
    run(ctx) { const f = readStop(ctx.cfg).file; if (fs.existsSync(f)) fs.unlinkSync(f); },
  },
};

/** Ticket worktrees under C:\dev\.worktrees, offered as folders for free sessions. */
export function worktrees(ctx: Ctx): string[] {
  const root = path.join(ctx.cfg.devRoot, '.worktrees');
  return fs.existsSync(root) ? fs.readdirSync(root).map(d => path.join(root, d)).filter(d => fs.statSync(d).isDirectory()) : [];
}

export function runCommand(ctx: Ctx, id: string, params: Params, confirmed: boolean) {
  const c = COMMANDS[id];
  if (!c) throw new Error('Unknown command.');
  if (c.confirm && !confirmed) throw new Error('This command needs confirmation.');
  const at = new Date().toISOString();
  const record = (ok: boolean, detail: unknown) =>
    fs.appendFileSync(path.join(ctx.dataDir, 'actions.jsonl'), JSON.stringify({ at, id, params: redact(params), ok, detail }) + '\n');
  try {
    const r = c.run(ctx, params);
    record(true, r ?? null);
    return r ?? { ok: true };
  } catch (e: any) {
    record(false, e.message);
    throw e;
  }
}
const redact = (p: Params) => ({ ...p, ...(typeof p.text === 'string' ? { text: `${p.text.length} chars` } : {}), ...(typeof p.prompt === 'string' ? { prompt: `${p.prompt.length} chars` } : {}) });
