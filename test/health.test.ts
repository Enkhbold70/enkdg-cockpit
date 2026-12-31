import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { isNetworkError, shortError } from '../server/health.ts';
import { windowTree, type Proc } from '../server/windows.ts';
import { cleanProject, deleteProject, readProjects, saveProject, toggleMilestone } from '../server/projects.ts';
import * as R from '../server/readers.ts';

test('outage text is recognised and PowerShell traces are cut to one line', () => {
  assert.ok(isNetworkError('gh --paginate: error connecting to api.github.com\ncheck your internet connection'));
  assert.ok(!isNetworkError('HTTP 404: Not Found'));
  const ps = 'gh api user --jq .login failed (1) At C:\\dev\\.claude\\tools\\Get-PrStatus.ps1:37 char:30\n+ ... TCODE -ne 0) { throw }\n    + CategoryInfo : OperationStopped';
  assert.equal(shortError(ps), 'gh api user --jq .login failed (1)');
});

test('closing a window ends the launcher tab above the claude process, and only that ticket', () => {
  const list: Proc[] = [
    { pid: 10, parent: 1, name: 'powershell.exe', cmd: 'powershell.exe -NoExit -ExecutionPolicy Bypass -File C:\\s\\tickets\\RPI-7.launch.ps1' },
    { pid: 11, parent: 10, name: 'cmd.exe', cmd: 'cmd /c claude.cmd -n RPI-7 "/ticket-work RPI-7"' },
    { pid: 12, parent: 11, name: 'claude.exe', cmd: 'claude.exe --model x -n RPI-7 "/ticket-work RPI-7"' },
    { pid: 22, parent: 5, name: 'claude.exe', cmd: 'claude.exe -n RPI-8 x' },
  ];
  const t = windowTree(list, 12, 'RPI-7');
  assert.equal(t.root.pid, 10);
  assert.throws(() => windowTree(list, 22, 'RPI-7'), /not RPI-7/);
  assert.throws(() => windowTree(list, 99, 'RPI-7'), /no longer/);
  // A terminal you opened yourself (no launcher file): only the claude process.
  assert.equal(windowTree([{ ...list[0], cmd: 'powershell.exe' }, list[1], list[2]], 12, 'RPI-7').root.pid, 12);
});

test('projects validate links and tickets, save, tick and delete', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'enkdg-proj-'));
  assert.throws(() => cleanProject({ name: 'x', links: [{ url: 'javascript:alert(1)' }] }, []), /http/);
  assert.throws(() => cleanProject({ name: 'x', tickets: ['nope'] }, []), /ticket key/);
  assert.throws(() => cleanProject({ name: '' }, []), /Name/);
  const p = saveProject(dir, { name: 'RFID', tickets: ['2112'], milestones: [{ text: 'demo' }], links: [{ label: 'Spec', url: 'https://x/wiki/1' }] }, []);
  assert.deepEqual(p.tickets, ['RPI-2112']);
  toggleMilestone(dir, p.id, 0);
  assert.equal(readProjects(dir).items[0].milestones[0].done, true);
  saveProject(dir, { id: p.id, name: 'RFID gate', status: 'done' }, []);
  assert.equal(readProjects(dir).items[0].name, 'RFID gate');
  deleteProject(dir, p.id);
  assert.equal(readProjects(dir).items.length, 0);
});

test('a GitHub outage is one Needs me row; other reader errors are one short line each', () => {
  const cfg: any = { ticketIdleHours: 24, timeZone: 'America/Los_Angeles' };
  const base = { stop: { set: false, file: '' }, queue: { at: '', items: [] }, relay: { alive: true } as any, tickets: { at: '', items: [] }, cfg };
  const needs = R.needsMe({ ...base,
    prs: { at: '', items: {}, error: 'gh api user failed (1) At C:\\x.ps1:37 char:30', dataAt: '2026-12-30T18:00:00Z' } as any,
    requests: { at: '', items: [], error: 'error connecting to api.github.com' },
    schedules: { at: '', items: [], error: 'Get-ScheduledTask: Access is denied.\n+ CategoryInfo' },
    health: { items: [{ name: 'GitHub', ok: false, detail: 'unreachable (network)', downSince: '2026-12-30T19:05:00Z' }] } });
  const rows = needs.map(n => `${n.area}: ${n.text}`);
  assert.deepEqual(rows, ['Health: GitHub unreachable (network) since 11:05 AM: PR lists show data from 10:00 AM', 'Reader: Schedules: Get-ScheduledTask: Access is denied.']);
});

test('Failed QA in Jira asks for the next round', () => {
  const cfg: any = { ticketIdleHours: 24, timeZone: 'UTC' };
  const needs = R.needsMe({ stop: { set: false, file: '' }, queue: { at: '', items: [] }, relay: { alive: true } as any, cfg,
    tickets: { at: '', items: [{ ticket: 'RPI-9', status: 'active', repos: [] }] },
    jira: { at: '', items: { 'RPI-9': { status: 'Failed QA', failedQa: 1, comment: { author: 'QA', at: '', text: 'still blank' } } } } });
  assert.equal(needs[0].text, 'Failed QA (QA: still blank): start round 2 from its card');
});

test('the audit yields the Jira writes in order, skipping moves that were only named', async () => {
  const { parseJiraEvents } = await import('../server/detail.ts');
  const ev = parseJiraEvents([
    '## Run 20261230T050215Z (auto)',
    '### §8.1 BLOCKED (UTC ~05:50)',
    '- listJiraIssueTransitions RPI-1 (status Failed QA): only id 891 "Repair" -> In Development.',
    '- Decision needed from the user: approve "Repair"; then resume',
    '  (In Development -> In Code Review, dev result, push).',
    '### Resume (UTC 07:49-07:56)',
    '- Repair: changelog shows Failed QA -> In Development at 07:49:13Z by the user\'s account.',
    '- Transition 5 "Ready For Review": read back In Code Review.',
    '- Development-result comment 973118 posted (English).',
    '## CI relay',
    '- 2026-12-30T09:13:19Z READY: build note 973123 edited to Ready; Jira In Code Review -> Pending QA (transition 6).',
  ].join('\n'));
  assert.deepEqual(ev.map(e => [e.text, e.by, e.approx]), [
    ['Status Failed QA → In Development', 'you', false],
    ['Status → In Code Review', '/ticket-work', true],
    ['Development result comment posted', '/ticket-work', true],
    ['Status In Code Review → Pending QA', 'CI handoff', false],
    ['Build note updated: Ready', 'CI handoff', false],
  ]);
  assert.equal(ev[1].at, '2026-12-30T07:49:13Z'); // never before the line above it
});

test('a ticket can wait on another ticket or PR, and the wait can be removed', async () => {
  const { addWait, readWaits, removeWait } = await import('../server/waits.ts');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'enkdg-wait-'));
  assert.throws(() => addWait(dir, { ticket: '2228', on: '2228', why: 'x' }), /itself/);
  assert.throws(() => addWait(dir, { ticket: '2228', why: 'x' }), /Name the ticket or PR/);
  assert.throws(() => addWait(dir, { ticket: '2228', pr: 'not a pr', why: 'x' }), /repo#123/);
  addWait(dir, { ticket: '2228', on: 'rpi-2089', pr: 'rp-dev-server#66', why: 'fix is on RPI-2089' });
  assert.deepEqual(Object.keys(readWaits(dir).items), ['RPI-2228']);
  assert.equal(readWaits(dir).items['RPI-2228'][0].on, 'RPI-2089');
  removeWait(dir, 'RPI-2228', 0);
  assert.deepEqual(readWaits(dir).items, {});
  addWait(dir, { ticket: '2300', on: '2301' }); // the note is optional
  assert.equal(readWaits(dir).items['RPI-2300'][0].why, '');
});

test('askKind offers Yes/No only for a plain yes/no question', async () => {
  const { askKind } = await import('../server/sessions.ts');
  assert.equal(askKind('Draft is above.\n\nPost it on rp-x#66?'), 'yesno');
  assert.equal(askKind('All set. Reply "yes" to go ahead.'), 'yesno');
  assert.equal(askKind('I can draft the release note or start on RPI-845 next if you want either.'), 'choice');
  assert.equal(askKind('1. Post?\n2. Request review?\n\nReply "yes to all" or give the numbers.'), 'yesall');
  assert.equal(askKind('Done. The PR is merged.'), 'open');
});

test('askKind does not read a to-do list as a question', async () => {
  const { askKind } = await import('../server/sessions.ts');
  assert.equal(askKind('Before publishing:\n- **Ops** should confirm both upgrade notes.\n- **#66 must be merged** first.'), 'open');
  assert.equal(askKind('Draft:\n> text\n\n**Post it on #66?**'), 'yesno');
});

test('a Jira read reports a failure or a missing setup, never an empty list alone', async () => {
  const { jiraSection } = await import('../server/readers.ts');
  const ok = jiraSection({ code: 0, out: 'noise {"setup":true,"items":[{"key":"RPI-1"}]}', err: '' }, [] as any[]);
  assert.deepEqual([ok.items, ok.setup, ok.error], [[{ key: 'RPI-1' }], true, undefined]);
  assert.equal(jiraSection({ code: 0, out: '{"setup":false}', err: '' }, []).setup, false);
  assert.match(jiraSection({ code: 1, out: '', err: 'Jira refused the saved token' }, []).error!, /refused/);
  assert.match(jiraSection({ code: 0, out: 'not json', err: '' }, []).error!, /^Jira: /);
});
