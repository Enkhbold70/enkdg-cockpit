import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { readTickets } from '../server/readers.ts';
import { drainReviews, endClosedTickets, readPending, runCommand, ticketPrompt, type Ctx } from '../server/commands.ts';

function ctx(requests: any[] = []) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'enkdg-cmd-'));
  const stateDir = path.join(root, 'state');
  fs.mkdirSync(stateDir, { recursive: true });
  const started: any[] = [], scripts: any[] = [];
  const host = { sessions: [], isLive: () => false, start: (x: any) => { started.push(x); return { id: 'S1' }; } } as any;
  const cfg = {
    stateDir, toolsDir: path.join(root, 'tools'), ticketLogs: root, devRoot: root,
    models: { default: { model: 'm', effort: 'medium' }, review: { model: 'r', effort: '', permissionMode: 'auto' } },
    modelChoices: [], repos: {}, reviewApprovalsEnough: 2,
  } as any;
  const c: Ctx = {
    cfg, host, dataDir: root, requests: () => requests,
    script: async (file, args) => { scripts.push({ file, args }); return { code: 0, out: 'Opened a terminal tab for RPI-9', err: '' }; },
  };
  return { c, started, scripts, stateDir, root };
}

test('review.run starts one /review-queue session for the named PR and logs the action', async () => {
  const { c, started, root } = ctx([{ pr: 'rp-x#5', enough: false, devApprovals: 1 }]);
  assert.deepEqual(await runCommand(c, 'review.run', { pr: 'rp-x#5' }, true), { session: 'S1' });
  assert.equal(started[0].prompt, '/review-queue rp-x#5');
  assert.equal(started[0].model, 'r');
  assert.equal(started[0].oneShot, true);
  assert.equal(started[0].permissionMode, 'auto');
  assert.match(fs.readFileSync(path.join(root, 'actions.jsonl'), 'utf8'), /"id":"review.run".*"ok":true/);
});

test('review.run refuses a PR with enough approvals, a bad name, no confirmation, or STOP set', async () => {
  const { c, started, stateDir } = ctx([{ pr: 'rp-x#6', enough: true, devApprovals: 2 }]);
  await assert.rejects(runCommand(c, 'review.run', { pr: 'rp-x#6' }, true), /2 developer approvals/);
  await assert.rejects(runCommand(c, 'review.run', { pr: 'rp-x#6; rm' }, true), /not valid/);
  await assert.rejects(runCommand(c, 'review.run', { pr: 'rp-x#7' }, false), /confirmation/);
  fs.writeFileSync(path.join(stateDir, 'bugfix-agent.STOP'), '');
  await assert.rejects(runCommand(c, 'review.run', { pr: 'rp-x#7' }, true), /STOP/);
  assert.equal(started.length, 0);
});

test('review.followup starts /review-queue follow-up for the PR and needs confirmation', async () => {
  const { c, started } = ctx([{ pr: 'rp-x#5', enough: false, devApprovals: 1 }]);
  await assert.rejects(runCommand(c, 'review.followup', { pr: 'rp-x#5' }, false), /confirmation/);
  await assert.rejects(runCommand(c, 'review.followup', { pr: 'rp-x#5 x' }, true), /not valid/);
  assert.deepEqual(await runCommand(c, 'review.followup', { pr: 'rp-x#5' }, true), { session: 'S1' });
  assert.equal(started[0].prompt, '/review-queue follow-up rp-x#5');
  assert.equal(started[0].oneShot, true);
});

test('review.cancel stops the session and removes only the PR lock it created', async () => {
  const { c, root } = ctx();
  const created = new Date(Date.now() - 60_000).toISOString();
  const sessions: any = { R1: { id: 'R1', kind: 'review', subject: 'review:rp-x#5', createdAt: created } };
  const stopped: string[] = [];
  c.host = { get: (id: string) => sessions[id], isLive: () => true, stop: (id: string) => stopped.push(id) } as any;
  const dir = path.join(root, 'scratchpad', 'review-queue', 'locks');
  fs.mkdirSync(dir, { recursive: true });
  const lock = path.join(dir, 'rp-x-5.lock');
  fs.writeFileSync(lock, 'target=rp-x#5\n');
  const old = new Date(Date.now() - 10 * 60_000);
  fs.utimesSync(lock, old, old);
  assert.deepEqual(await runCommand(c, 'review.cancel', { id: 'R1' }, true), { lock: 'kept (held by another run)' });
  assert.ok(fs.existsSync(lock));
  fs.writeFileSync(lock, 'target=rp-x#5\n');
  assert.deepEqual(await runCommand(c, 'review.cancel', { id: 'R1' }, true), { lock: 'removed' });
  assert.ok(!fs.existsSync(lock));
  assert.deepEqual(stopped, ['R1', 'R1']);
});

test('reviews run three at once, one per PR; the rest queue and drain as slots free', async () => {
  const reqs = ['rp-x#1', 'rp-x#2', 'rp-x#3', 'rp-x#9'].map(pr => ({ pr, enough: false, devApprovals: 0 }));
  const { c, started, root } = ctx(reqs);
  const dir = path.join(root, 'scratchpad', 'review-queue', 'locks');
  fs.mkdirSync(dir, { recursive: true });
  for (const n of [1, 2, 3]) fs.writeFileSync(path.join(dir, `rp-x-${n}.lock`), `target=rp-x#${n}\n`);
  await assert.rejects(runCommand(c, 'review.run', { pr: 'rp-x#2' }, true), /already being reviewed/);
  assert.deepEqual(await runCommand(c, 'review.run', { pr: 'rp-x#9' }, true), { queued: true, position: 1 });
  assert.deepEqual(readPending(root), ['rp-x#9']);
  assert.equal(drainReviews(c), null);
  fs.unlinkSync(path.join(dir, 'rp-x-1.lock'));
  assert.equal(drainReviews(c), 'rp-x#9');
  assert.equal(started[0].prompt, '/review-queue rp-x#9');
  assert.deepEqual(readPending(root), []);
  fs.unlinkSync(path.join(dir, 'rp-x-2.lock'));
  assert.deepEqual(await runCommand(c, 'review.run', { pr: 'rp-x#1' }, true), { session: 'S1' });
});
test('ticket prompts are built exactly as a terminal types them', () => {
  assert.equal(ticketPrompt({ ticket: '1234' }).prompt, '/ticket-work RPI-1234');
  assert.equal(ticketPrompt({ ticket: 'rpi-12', line: 'Release/2.5.6', repos: ['client', 'client-ng'], vm: 'enk12ora', waitCi: true }).prompt,
    '/ticket-work RPI-12 Release/2.5.6 client,client-ng enk12ora --wait-ci');
  assert.equal(ticketPrompt({ ticket: 'RPI-12', line: 'RPI-43', repos: ['client-ng'], dry: true }).prompt, '/ticket-work RPI-12 RPI-43 client-ng --dry');
  assert.equal(ticketPrompt({ ticket: 'RPI-12', resume: true, line: 'ignored' }).prompt, '/ticket-work RPI-12 --resume');
  assert.throws(() => ticketPrompt({ ticket: 'RPI-12', repos: ['client'] }), /Choose a line/);
  assert.throws(() => ticketPrompt({ ticket: 'RPI-12', line: '2.5.6', repos: ['web'] }), /Unknown repository/);
  assert.throws(() => ticketPrompt({ ticket: 'RPI-12', line: '2.5.6; rm -rf' }), /not valid/);
  assert.throws(() => ticketPrompt({ ticket: 'DT-1' }), /not valid/);
  assert.throws(() => ticketPrompt({ ticket: 'RPI-12', dry: true, waitCi: true }), /dry run/);
});

test('ticket.launch runs Start-Ticket -Launch with the prompt; refused under STOP or without confirmation', async () => {
  const { c, scripts, stateDir } = ctx();
  const r: any = await runCommand(c, 'ticket.launch', { ticket: 'RPI-9', line: '2.5.6', repos: ['server'] }, true);
  assert.equal(r.prompt, '/ticket-work RPI-9 2.5.6 server');
  assert.match(scripts[0].file, /Start-Ticket\.ps1$/);
  assert.deepEqual(scripts[0].args, ['RPI-9', '-Launch', '-NewWindow', '-Prompt', '/ticket-work RPI-9 2.5.6 server']);
  await assert.rejects(runCommand(c, 'ticket.launch', { ticket: 'RPI-9' }, false), /confirmation/);
  fs.writeFileSync(path.join(stateDir, 'bugfix-agent.STOP'), '');
  await assert.rejects(runCommand(c, 'ticket.launch', { ticket: 'RPI-9' }, true), /STOP/);
  assert.equal(scripts.length, 1);
});

test('ticket.launch hosted starts the same prompt as a cockpit session with PRISM_TICKET; no terminal opens', async () => {
  const { c, started, scripts } = ctx();
  const r: any = await runCommand(c, 'ticket.launch', { ticket: 'RPI-9', line: '2.5.6', repos: ['server'], hosted: true }, true);
  assert.equal(r.session, 'S1');
  assert.equal(started[0].prompt, '/ticket-work RPI-9 2.5.6 server');
  assert.equal(started[0].kind, 'ticket');
  assert.deepEqual(started[0].env, { PRISM_TICKET: 'RPI-9' });
  await runCommand(c, 'ticket.launch', { ticket: 'RPI-8', resume: true, hosted: true }, true);
  assert.equal(started[1].kind, 'ticket-resume');
  assert.equal(scripts.length, 0);
  // A live hosted run blocks a terminal launch of the same ticket.
  c.host.sessions.push({ ticket: 'RPI-9', kind: 'ticket' }); c.host.isLive = () => true;
  await assert.rejects(runCommand(c, 'ticket.launch', { ticket: 'RPI-9', resume: true }, true), /already runs here/);
});

test('ticket.launch refuses a ticket whose own session is running', async () => {
  const { c, scripts } = ctx();
  c.agents = () => ({ 'RPI-9': { pid: 42 } });
  await assert.rejects(runCommand(c, 'ticket.launch', { ticket: 'RPI-9', resume: true }, true), /already running \(PID 42\)/);
  assert.equal(scripts.length, 0);
});

test('ticket.close hosts /tickets finish only for a CI DONE ticket that is not running', async () => {
  const { c, started, stateDir } = ctx();
  const queue = (status: string) => fs.writeFileSync(path.join(stateDir, 'ci-queue.json'), JSON.stringify([{ ticket: 'RPI-9', status }]));
  queue('READY');
  await assert.rejects(runCommand(c, 'ticket.close', { ticket: 'RPI-9' }, true), /is CI READY; resume it/);
  queue('DONE');
  c.agents = () => ({ 'RPI-9': { pid: 7 } });
  await assert.rejects(runCommand(c, 'ticket.close', { ticket: 'RPI-9' }, true), /still running/);
  c.agents = () => ({});
  await runCommand(c, 'ticket.close', { ticket: 'RPI-9' }, true);
  assert.equal(started[0].kind, 'ticket-close');
  assert.equal(started[0].prompt, '/tickets finish RPI-9');
  assert.equal(started[0].permissionMode, undefined); // prompts come to the cockpit, as in a terminal
  c.host.sessions = [{ id: 'S1', kind: 'ticket-close', ticket: 'RPI-9' }];
  c.host.isLive = () => true;
  await assert.rejects(runCommand(c, 'ticket.close', { ticket: 'RPI-9' }, true), /already closing here/);
  c.agents = () => ({ 'RPI-9': { pid: 8, kind: 'close' } });
  await assert.rejects(runCommand(c, 'ticket.close', { ticket: 'RPI-9' }, true), /already closing .*PID 8/);
  assert.equal(started.length, 1);
});

test('review.approve runs /review-queue approve only for a queued approval', async () => {
  const { c, started, root } = ctx();
  const dir = path.join(root, 'scratchpad', 'review-queue');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'state.json'), JSON.stringify({ approvals: { 'rp-x#28': { sha: 'abc' } } }));
  await assert.rejects(runCommand(c, 'review.approve', { pr: 'rp-x#29' }, true), /no queued approval/);
  await assert.rejects(runCommand(c, 'review.approve', { pr: 'rp-x#28' }, false), /confirmation/);
  await runCommand(c, 'review.approve', { pr: 'rp-x#28' }, true);
  assert.equal(started[0].prompt, '/review-queue approve rp-x#28');
  assert.equal(started[0].permissionMode, 'auto');
});

test('ticket.close takes a ticket that never reached CI only after a day idle', async () => {
  const { c, started, stateDir } = ctx();
  fs.mkdirSync(path.join(stateDir, 'tickets'));
  const file = path.join(stateDir, 'tickets', 'RPI-7.json');
  fs.writeFileSync(file, JSON.stringify({ status: 'active', updated: new Date().toISOString() }));
  await assert.rejects(runCommand(c, 'ticket.close', { ticket: 'RPI-7' }, true), /last 24 hours/);
  const old = new Date(Date.now() - 3 * 86400_000);
  fs.writeFileSync(file, JSON.stringify({ status: 'active', updated: old.toISOString() }));
  fs.utimesSync(file, old, old);
  await runCommand(c, 'ticket.close', { ticket: 'RPI-7' }, true);
  assert.equal(started[0].prompt, '/tickets finish RPI-7');
});

test('a hosted close session ends once its turn is over and the manifest says done', () => {
  const { c, stateDir } = ctx();
  const stopped: string[] = [];
  c.host.sessions = [{ id: 'S1', kind: 'ticket-close', ticket: 'RPI-9', status: 'waiting' }, { id: 'S2', kind: 'ticket-close', ticket: 'RPI-8', status: 'working' }];
  c.host.isLive = () => true;
  c.host.stop = (id: string) => stopped.push(id);
  fs.mkdirSync(path.join(stateDir, 'tickets'));
  fs.writeFileSync(path.join(stateDir, 'tickets', 'RPI-9.json'), JSON.stringify({ status: 'active' }));
  fs.writeFileSync(path.join(stateDir, 'tickets', 'RPI-8.json'), JSON.stringify({ status: 'done' }));
  assert.deepEqual(endClosedTickets(c), []);
  fs.writeFileSync(path.join(stateDir, 'tickets', 'RPI-9.json'), JSON.stringify({ status: 'done' }));
  assert.deepEqual(endClosedTickets(c), ['RPI-9']);
  assert.deepEqual(stopped, ['S1']);
});

test('relay.launch refuses while a relay heartbeat is fresh, and opens one otherwise', async () => {
  const { c, scripts, stateDir } = ctx();
  c.cfg.relayStaleMinutes = 15;
  fs.writeFileSync(path.join(stateDir, 'ci-relay.json'), JSON.stringify({ heartbeat: new Date().toISOString() }));
  await assert.rejects(runCommand(c, 'relay.launch', {}, true), /already live/);
  fs.writeFileSync(path.join(stateDir, 'ci-relay.json'), JSON.stringify({ heartbeat: '2020-01-01T00:00:00Z' }));
  await runCommand(c, 'relay.launch', {}, true);
  assert.match(scripts[0].file, /Open-ClaudeWindow\.ps1$/);
  assert.deepEqual(scripts[0].args.slice(0, 4), ['-Title', 'ci-relay', '-Prompt', '/ci-relay']);
  await assert.rejects(runCommand(c, 'relay.launch', {}, true), /less than 2 minutes/);
});

test('unknown commands are rejected', async () => {
  const { c } = ctx();
  await assert.rejects(runCommand(c, 'shell.exec', {}, true), /Unknown command/);
});

test('pr.fix hosts /pr-status fix; question answers are checked before they reach the session', async () => {
  const { c, started } = ctx();
  await assert.rejects(runCommand(c, 'pr.fix', {}, false), /confirmation/);
  await runCommand(c, 'pr.fix', {}, true);
  assert.equal(started[0].prompt, '/pr-status fix');
  assert.equal(started[0].kind, 'pr-fix');
  const got: any[] = [];
  c.host.answer = (...a: any[]) => got.push(a);
  await assert.rejects(runCommand(c, 'session.permission', { id: 'S1', requestId: 'r1', allow: true, answers: { 'Post it?': ' ' } }, false), /needs an answer/);
  await runCommand(c, 'session.permission', { id: 'S1', requestId: 'r1', allow: true, answers: { 'Post it?': 'Yes' } }, false);
  assert.deepEqual(got[0], ['S1', 'r1', true, '', { 'Post it?': 'Yes' }]);
});

test('ticket.pause writes the pause file the run checks; unpause removes it; the reader shows it', async () => {
  const { c, stateDir } = ctx();
  await assert.rejects(runCommand(c, 'ticket.pause', { ticket: 'RPI-4' }, true), /ticket state folder/);
  fs.mkdirSync(path.join(stateDir, 'tickets'));
  fs.writeFileSync(path.join(stateDir, 'tickets', 'RPI-4.json'), JSON.stringify({ ticket: 'RPI-4', status: 'active', repos: {} }));
  await assert.rejects(runCommand(c, 'ticket.pause', { ticket: 'RPI-4' }, false), /confirm/i);
  await runCommand(c, 'ticket.pause', { ticket: '4' }, true);
  const file = path.join(stateDir, 'tickets', 'RPI-4.pause');
  assert.ok(fs.existsSync(file));
  assert.ok(readTickets(c.cfg).items[0].paused);
  await runCommand(c, 'ticket.unpause', { ticket: 'RPI-4' }, false);
  assert.ok(!fs.existsSync(file));
  assert.equal(readTickets(c.cfg).items[0].paused, undefined);
});
test('ticket.complete runs Stop-Ticket only for an active ticket without a session or open CI', async () => {
  const { c, scripts, started, stateDir } = ctx();
  fs.mkdirSync(path.join(stateDir, 'tickets'));
  const save = (m: any) => fs.writeFileSync(path.join(stateDir, 'tickets', 'RPI-7.json'), JSON.stringify(m));
  const go = (confirm = true) => runCommand(c, 'ticket.complete', { ticket: 'RPI-7' }, confirm);
  await assert.rejects(go(), /no readable manifest/);
  save({ status: 'done' });
  await assert.rejects(go(), /already done/);
  save({ status: 'active', session: 'abc' });
  await assert.rejects(go(), /use Finish run/);
  save({ status: 'active', session: null });
  await assert.rejects(go(false), /confirmation/);
  c.agents = () => ({ 'RPI-7': { pid: 7, idle: true } });
  await assert.rejects(go(), /window open/);
  c.agents = () => ({});
  fs.writeFileSync(path.join(stateDir, 'ci-queue.json'), JSON.stringify([{ ticket: 'RPI-7', status: 'READY' }]));
  await assert.rejects(go(), /is CI READY/);
  fs.rmSync(path.join(stateDir, 'ci-queue.json'));
  assert.equal(scripts.length, 0);
  await go();
  assert.match(scripts[0].file, /Stop-Ticket\.ps1$/);
  assert.deepEqual(scripts[0].args, ['RPI-7']);
  assert.equal(started.length, 0);
  c.script = async () => ({ code: 1, out: '', err: 'Reconcile leases before finalization.' });
  await assert.rejects(go(), /Reconcile leases/);
});
