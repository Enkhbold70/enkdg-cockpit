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
  assert.match(needs[0].text, /no CI relay/);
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

test('CSV parser handles quotes, commas and doubled quotes', () => {
  const rows = parseCsv('"a","b,c","d ""e"""\r\n"1","2","3"\r\n');
  assert.deepEqual(rows, [['a', 'b,c', 'd "e"'], ['1', '2', '3']]);
});
