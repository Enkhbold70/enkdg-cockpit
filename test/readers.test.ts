import { queueTimes, ticketOfPr } from '../server/readers.ts';
// Readers against a temporary state folder; never touches the real .claude state.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { parseCsv, type Config } from '../server/core.ts';
import * as R from '../server/readers.ts';

function fixture() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'enkdg-'));
  const stateDir = path.join(root, 'state'), toolsDir = path.join(root, 'tools'), ticketLogs = path.join(root, 'logs');
  for (const d of [stateDir, toolsDir, ticketLogs, path.join(stateDir, 'tickets')]) fs.mkdirSync(d, { recursive: true });
  const cfg: Config = {
    port: 0, timeZone: 'America/Los_Angeles', stateDir, toolsDir, ticketLogs, repos: {}, scheduledTasks: [],
    refreshSeconds: { files: 15, repos: 60, schedules: 60, prs: 600 }, relayStaleMinutes: 15, ticketIdleHours: 24,
  };
  const write = (p: string, v: unknown, bom = false) =>
    fs.writeFileSync(p, (bom ? '\ufeff' : '') + (typeof v === 'string' ? v : JSON.stringify(v)));
  return { cfg, write };
}

test('queue marks unhandled READY as actionable and flags missing relay', () => {
  const { cfg, write } = fixture();
  write(path.join(cfg.stateDir, 'ci-queue.json'), [
    { ticket: 'RPI-1', status: 'READY', handledStatus: '' },
    { ticket: 'RPI-2', status: 'DONE', handledStatus: 'READY' },
    { ticket: 'RPI-3', status: 'READY', handledStatus: 'READY' },
  ], true);
  const queue = R.readQueue(cfg), relay = R.readRelay(cfg);
  assert.deepEqual(queue.items.map(e => e.actionable), [true, false, false]);
  assert.equal(relay.alive, false);
  const needs = R.needsMe({ stop: R.readStop(cfg), queue, relay, tickets: R.readTickets(cfg), cfg });
  assert.equal(needs.length, 1);
  assert.match(needs[0].text, /CI handoff \(\/ci-relay\) is not running/);
});

test('a fresh relay heartbeat silences the relay warning; FAILED stays red', () => {
  const { cfg, write } = fixture();
  write(path.join(cfg.stateDir, 'ci-queue.json'), [{ ticket: 'RPI-1', status: 'READY' }, { ticket: 'RPI-2', status: 'FAILED' }]);
  write(path.join(cfg.stateDir, 'ci-relay.json'), { session: 's', heartbeat: new Date().toISOString() });
  const needs = R.needsMe({ stop: R.readStop(cfg), queue: R.readQueue(cfg), relay: R.readRelay(cfg), tickets: R.readTickets(cfg), cfg });
  assert.deepEqual(needs.map(n => [n.ticket, n.level]), [['RPI-2', 'red']]);
});

test('unreadable state is reported, not shown as empty', () => {
  const { cfg, write } = fixture();
  write(path.join(cfg.stateDir, 'ci-queue.json'), '{ not json');
  write(path.join(cfg.stateDir, 'tickets', 'RPI-9.json'), '{');
  const queue = R.readQueue(cfg), tickets = R.readTickets(cfg);
  assert.ok(queue.error);
  assert.equal(tickets.items[0].status, 'unreadable');
  const needs = R.needsMe({ stop: R.readStop(cfg), queue, relay: R.readRelay(cfg), tickets, cfg });
  assert.ok(needs.some(n => n.area === 'Reader'));
  assert.ok(needs.some(n => n.ticket === 'RPI-9'));
});

test('tickets read manifest, audit tail and idle time; STOP is detected', () => {
  const { cfg, write } = fixture();
  const old = new Date(Date.now() - 30 * 3_600_000);
  write(path.join(cfg.stateDir, 'tickets', 'RPI-5.json'), {
    ticket: 'RPI-5', status: 'active', line: 'Release/2.5.6', repos: { server: { branch: 'RPI-5', base: 'Release/2.5.6' } },
    updated: old.toISOString(),
  });
  const audit = path.join(cfg.ticketLogs, 'RPI-5.md');
  write(audit, '# RPI-5\n\nfirst\nlast line\n');
  fs.utimesSync(audit, old, old);
  write(path.join(cfg.stateDir, 'bugfix-agent.STOP'), '');
  const tickets = R.readTickets(cfg);
  assert.equal(tickets.items[0].repos[0].branch, 'RPI-5');
  assert.equal(tickets.items[0].audit?.last.at(-1), 'last line');
  assert.ok((tickets.items[0].idleHours ?? 0) >= 29);
  const needs = R.needsMe({ stop: R.readStop(cfg), queue: R.readQueue(cfg), relay: R.readRelay(cfg), tickets, cfg });
  assert.equal(needs[0].area, 'STOP');
  assert.ok(needs.some(n => n.ticket === 'RPI-5' && /idle/.test(n.text)));
});

test('VMs merge inventory, lease holder and manifest; a leftover .busy file is not busy', () => {
  const { cfg, write } = fixture();
  write(path.join(cfg.toolsDir, '.vm-inventory.json'), { vm1: { Prism: '2.5.6.1' }, vm2: {}, VM3: {} });
  write(path.join(cfg.stateDir, 'vm-leases.json'), { vm2: { ticket: 'RPI-7', since: '2026-12-29T08:00:00' } });
  write(path.join(cfg.stateDir, 'vm-vm1.busy'), '');
  write(path.join(cfg.stateDir, 'tickets', 'RPI-8.json'), { ticket: 'RPI-8', status: 'active', vm: 'vm3', repos: {} });
  write(path.join(cfg.stateDir, 'tickets', 'RPI-9.json'), { ticket: 'RPI-9', status: 'done', vm: 'vm1', repos: {} });
  const vms = R.readVms(cfg).items;
  assert.deepEqual(vms.map(v => v.name), ['vm1', 'vm2', 'vm3']);
  assert.deepEqual(vms.map(v => v.lease?.ticket ?? null), [null, 'RPI-7', null]);
  assert.deepEqual(vms.map(v => v.busy), [false, false, false]);
  assert.deepEqual(vms.map(v => v.assigned), [[], [], ['RPI-8']]);
});

test('review queue reads verdicts, held, approvals and recent runs; a missing state is an error', () => {
  const { cfg, write } = fixture();
  assert.match(R.readReviewQueue(cfg).error ?? '', /missing/);
  const dir = path.join(cfg.ticketLogs, 'scratchpad', 'review-queue');
  fs.mkdirSync(dir, { recursive: true });
  write(path.join(dir, 'state.json'), {
    reviewed: { 'repo-a#1': { sha: 'abc', verdict: 'REQUEST_CHANGES', url: 'https://example.test/r/1' },
                'repo-a#2': { sha: 'def', verdict: 'APPROVE', url: 'posted on user OK' } },
    approvals: { 'repo-b#3': { sha: '1234567890' } }, held: { 'repo-c#4': 'frozen base' },
  });
  write(path.join(cfg.ticketLogs, 'review-queue.md'),
    '# Log\n## 2026-12-28 run\n| PR | Verdict |\n| --- | --- |\n| repo-a#1 | Request changes |\n## 2026-12-29 run\n| PR | Author | Verdict |\n| --- | --- | --- |\n| repo-a#2 | x | Comment |\nNotes: fine.\n');
  const r = R.readReviewQueue(cfg);
  assert.equal(r.error, undefined);
  assert.deepEqual(r.items.reviewed.map(x => [x.pr, x.verdict, x.url ?? x.note]),
    [['repo-a#1', 'REQUEST_CHANGES', 'https://example.test/r/1'], ['repo-a#2', 'APPROVE', 'posted on user OK']]);
  assert.deepEqual(r.items.approvals, [{ pr: 'repo-b#3', detail: '12345678' }]);
  assert.deepEqual(r.items.held, [{ pr: 'repo-c#4', reason: 'frozen base' }]);
  assert.deepEqual(r.items.runs.map(x => x.title), ['2026-12-29 run', '2026-12-28 run']);
  assert.deepEqual(r.items.runs[0].rows, [{ PR: 'repo-a#2', Author: 'x', Verdict: 'Comment' }]);
  assert.deepEqual(r.items.runs[0].notes, ['Notes: fine.']);
  const needs = R.needsMe({ stop: { set: false, file: '' }, queue: { at: '', items: [] }, relay: { alive: true } as any,
    tickets: { at: '', items: [] }, reviews: r, cfg });
  assert.equal(needs.filter(n => n.area === 'Review').length, 2);
});

test('CSV parser handles quotes, commas and doubled quotes', () => {
  const rows = parseCsv('"a","b,c","d ""e"""\r\n"1","2","3"\r\n');
  assert.deepEqual(rows, [['a', 'b,c', 'd "e"'], ['1', '2', '3']]);
});

test('ticket stage comes from the latest timing run; agents are matched by session name', () => {
  const { cfg, write } = fixture();
  fs.mkdirSync(path.join(cfg.ticketLogs, 'timing'));
  write(path.join(cfg.ticketLogs, 'timing', 'RPI-7.json'), { runs: [{ started: 'a', rows: [{ stage: 'old', status: 'PASS' }] },
    { started: 'b', mode: 'resume', rows: [{ stage: '\u00c2\u00a75 Build', status: 'PASS' }, { stage: '\u00c2\u00a76 Commit', status: 'OPEN', start: 's' }] }] });
  const { timeline, ...st } = R.readStage(cfg, 'RPI-7')!;
  assert.deepEqual(st, { name: '\u00a76 Commit', status: 'OPEN', start: 's', runStarted: 'b', mode: 'resume', done: 1, total: 2, runs: 2 });
  assert.deepEqual(timeline!.map(x => [x.name, x.status, x.min]), [['\u00a75 Build', 'PASS', 0], ['\u00a76 Commit', 'OPEN', 0]]);
  assert.equal(R.readStage(cfg, 'RPI-8'), undefined);
  const a = R.ticketAgents([
    { pid: 1, started: '2026-01-01T00:00:00Z', cmd: 'claude.exe --model x -n RPI-7 "/ticket-work RPI-7 --resume"' },
    { pid: 2, started: '2026-01-01T01:00:00Z', cmd: "claude -n 'rpi-7' '/ticket-work RPI-7'" },
    { pid: 3, started: '2026-01-01T00:00:00Z', cmd: 'claude.exe -p --output-format stream-json' },
  ]);
  assert.deepEqual(a, { 'RPI-7': { pid: 2, started: '2026-01-01T01:00:00Z', kind: 'work' } });
  const b = R.ticketAgents([
    { pid: 4, started: '2026-01-01T02:00:00Z', cmd: 'claude.exe -n close-RPI-8 "/tickets finish RPI-8"' },
    { pid: 5, started: '2026-01-01T00:00:00Z', cmd: 'claude.exe -n RPI-9 x' },
    { pid: 6, started: '2026-01-01T03:00:00Z', cmd: 'claude.exe -n close-RPI-9 y' },
  ]);
  assert.deepEqual(b, { 'RPI-8': { pid: 4, started: '2026-01-01T02:00:00Z', kind: 'close' }, 'RPI-9': { pid: 5, started: '2026-01-01T00:00:00Z', kind: 'work' } });
  assert.deepEqual(R.ticketAgents([{ pid: 7, started: 's', cmd: 'claude.exe -n RPI-5 "/ticket-work RPI-5 R/2.5.6 --dry"' }]),
    { 'RPI-5': { pid: 7, started: 's', kind: 'work', dry: true } });
  assert.deepEqual(R.relayProcess([{ pid: 9, started: 's', cmd: 'claude.exe --model m -n ci-relay /ci-relay' }]), { pid: 9, started: 's' });
});

test('CI queue times: waited, built, handed off; an open entry counts up to now', () => {
  const done = queueTimes({ ticket: 'RPI-1', status: 'DONE', enqueuedAt: '2026-01-01T10:00:00Z',
    package: { started: '2026-01-01T10:12:00Z' }, check: { started: '2026-01-01T10:05:00Z' },
    installer: { written: '2026-01-01T11:05:00Z' }, log: ['2026-01-01T11:20:00Z s handled READY', '2026-01-01T11:00:00Z s older'] });
  assert.deepEqual([done.started, done.done, done.waitMin, done.buildMin, done.handoffMin, done.totalMin],
    ['2026-01-01T10:05:00Z', '2026-01-01T11:20:00Z', 5, 60, 15, 80]);
  const open = queueTimes({ ticket: 'RPI-2', status: 'WAITING', enqueuedAt: '2026-01-01T10:00:00Z' }, '2026-01-01T10:30:00Z');
  assert.deepEqual([open.waitMin, open.buildMin, open.done, open.totalMin], [30, undefined, undefined, 30]);
});

test('a merged PR belongs to the ticket named by its branch, else its title', () => {
  assert.equal(ticketOfPr('RPI-12: fix', 'RPI-999-2.5.7'), 'RPI-999');
  assert.equal(ticketOfPr('rpi-12: fix', 'feature/x'), 'RPI-12');
  assert.equal(ticketOfPr('Fix thing', 'main'), undefined);
});

test('a session that ended its turn with a question is something that needs me; a one-shot is not', async () => {
  const { needsMe } = await import('../server/readers.ts');
  const base: any = { stop: { set: false }, queue: { items: [] }, relay: { alive: true }, tickets: { items: [] }, cfg: {} };
  const at = new Date().toISOString();
  const out = needsMe({ ...base, sessions: [
    { id: 'S9', title: 'pr-status fix', status: 'waiting', updatedAt: at },
    { title: 'review x', status: 'waiting', oneShot: true, updatedAt: at },
    { title: 'old', status: 'waiting', updatedAt: '2020-01-01T00:00:00Z' }] });
  assert.deepEqual(out.filter(n => n.area === 'Session').map(n => [n.text, n.session]), [['pr-status fix waits for your reply (Sessions)', 'S9']]);
});

test('sessionIdle: idle at the prompt for 5 min counts, busy or fresh does not', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'enkdg-sess-'));
  const put = (pid: number, status: string, minsAgo: number) =>
    fs.writeFileSync(path.join(dir, `${pid}.json`), JSON.stringify({ pid, status, statusUpdatedAt: Date.now() - minsAgo * 60_000 }));
  put(1, 'idle', 30); put(2, 'busy', 30); put(3, 'idle', 1);
  assert.equal(R.sessionIdle(dir, 1).idle, true);
  assert.equal(R.sessionIdle(dir, 2).idle, false);
  assert.equal(R.sessionIdle(dir, 3).idle, false);
  assert.equal(R.sessionIdle(dir, 4).idle, false);
  assert.equal(R.sessionIdle(undefined, 1).idle, false);
});

test('a failing scheduled task reads in words', () => {
  const t = { name: '\\X\\Nightly', label: 'Nightly', status: 'Ready', lastRun: '12/29/2026 2:00:00 AM', lastResult: '1', nextRun: '', ok: false };
  assert.equal(R.scheduleProblem(t), 'Nightly: last run failed (exit 1) · 12/29/2026 2:00:00 AM');
  assert.equal(R.scheduleProblem({ ...t, status: 'not found', lastResult: '' }), 'Nightly: task not found');
  assert.equal(R.scheduleProblem({ ...t, lastResult: '', lastRun: 'N/A' }), 'Nightly: no result yet');
});
test('run metrics sum work and waiting per run, stage and reason within the window', () => {
  const { cfg, write } = fixture();
  fs.mkdirSync(path.join(cfg.ticketLogs, 'timing'));
  const at = Date.parse('2026-12-30T08:00:00Z');
  write(path.join(cfg.ticketLogs, 'timing', 'RPI-1.json'), { ticket: 'RPI-1', runs: [
    { id: 'old', started: '2026-12-01T00:00:00Z', rows: [{ stage: 'x', execMin: 99, waitMin: 0 }] },
    { id: 'a', mode: 'auto', started: '2026-12-29T05:00:00Z', rows: [
      { stage: '\u00c2\u00a70 Scope', start: '2026-12-29T05:00:00Z', end: '2026-12-29T05:02:00Z', execMin: 2, waitMin: 0, status: 'PASS' },
      { stage: '\u00c2\u00a74 Review', start: '2026-12-29T05:02:00Z', end: '2026-12-29T05:12:00Z', execMin: 1, waitMin: 9, waitReason: 'review agent', status: 'PASS' },
      { stage: '\u00c2\u00a78.1 Publish', start: '2026-12-29T05:15:00Z', end: '2026-12-29T05:20:00Z', execMin: 0, waitMin: 5, waitReason: 'user decision', status: 'BLOCKED' },
      { stage: '\u00c2\u00a74 review', start: '2026-12-29T07:20:00Z', end: '2026-12-29T07:21:00Z', execMin: 1, waitMin: 0, status: 'PASS' }] }] }, true);
  const m = R.readRunMetrics(cfg, 7, at).items;
  assert.equal(m.runs.length, 1);
  // 3 min idle before Publish (under 5, ignored) and 120 min after the BLOCKED stage until the resume.
  assert.deepEqual([m.runs[0].execMin, m.runs[0].waitMin, m.runs[0].ended, m.runs[0].last, m.runs[0].lastStatus],
    [4, 134, '2026-12-29T07:21:00Z', '\u00a74 review', 'PASS']);
  // Waiting for the user: the 120 min stop plus the 5 min logged on the BLOCKED stage.
  assert.deepEqual([m.runs[0].waitMeMin, m.runs[0].topStage, m.runs[0].topStageMin], [125, '\u00a74 Review', 11]);
  assert.deepEqual(m.stages[0], { name: '\u00a74 Review', min: 11, runs: 1, tickets: ['RPI-1'] });
  assert.deepEqual(m.waits, [{ reason: 'stopped: user decision', min: 120, tickets: ['RPI-1'] }, { reason: 'review agent', min: 9, tickets: ['RPI-1'] }, { reason: 'user decision', min: 5, tickets: ['RPI-1'] }]);
});