import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { readRelayHost, relayStep, writeRelayHost } from '../server/relayhost.ts';

function setup(queue: any[], relay?: any) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'enkdg-relay-'));
  const stateDir = path.join(root, 'state');
  fs.mkdirSync(stateDir, { recursive: true });
  fs.writeFileSync(path.join(stateDir, 'ci-queue.json'), JSON.stringify(queue));
  if (relay) fs.writeFileSync(path.join(stateDir, 'ci-relay.json'), JSON.stringify(relay));
  const started: any[] = [], sent: any[] = [];
  const sessions: any[] = [];
  const host = {
    sessions, isLive: () => false, liveCount: () => 0,
    start: (x: any) => { started.push(x); const s = { id: `S${started.length}`, claudeSessionId: `C${started.length}` }; sessions.push(s); return s; },
    send: (id: string, text: string) => sent.push({ id, text }),
  } as any;
  const cfg = { stateDir, relayStaleMinutes: 15, maxLive: 3, devRoot: root,
    models: { default: { model: 'm', effort: '' }, relay: { model: 'r', effort: '', permissionMode: 'auto' } } } as any;
  writeRelayHost(root, { enabled: true });
  return { ctx: { cfg, host, dataDir: root }, started, sent, root, stateDir };
}
const ready = [{ ticket: 'RPI-1', status: 'READY', handledStatus: '' }];

test('relay tick starts /ci-relay tick when an entry is actionable and no relay is alive', () => {
  const { ctx, started } = setup(ready);
  assert.deepEqual(relayStep(ctx), { ticked: 'S1' });
  assert.equal(started[0].prompt, '/ci-relay tick');
  assert.equal(started[0].model, 'r');
  assert.equal(started[0].permissionMode, 'auto');
  assert.equal(started[0].oneShot, true);
});

test('relay tick waits: off, nothing actionable, STOP, terminal relay, another live relay, interval', () => {
  let s = setup(ready); writeRelayHost(s.root, { enabled: false });
  assert.equal(relayStep(s.ctx).skip, 'off');
  s = setup([{ ticket: 'RPI-1', status: 'READY', handledStatus: 'READY' }]);
  assert.equal(relayStep(s.ctx).skip, 'nothing actionable');
  s = setup(ready); fs.writeFileSync(path.join(s.stateDir, 'bugfix-agent.STOP'), '');
  assert.match(relayStep(s.ctx).skip!, /STOP/);
  s = setup(ready);
  assert.match(relayStep({ ...s.ctx, terminal: () => ({ pid: 7 }) }).skip!, /terminal/);
  s = setup(ready, { session: 'other', heartbeat: new Date().toISOString() });
  assert.match(relayStep(s.ctx).skip!, /another relay/);
  assert.equal(s.started.length, 0);
  s = setup(ready); relayStep(s.ctx);
  assert.match(relayStep(s.ctx).skip!, /next 10-minute tick/);
  assert.equal(s.started.length, 1);
});

test('relay tick resumes its own session while its heartbeat is fresh, else starts a fresh one', () => {
  const s = setup(ready);
  relayStep(s.ctx);
  const st = readRelayHost(s.root);
  writeRelayHost(s.root, { ...st, lastTick: new Date(Date.now() - 11 * 60_000).toISOString() });
  fs.writeFileSync(path.join(s.stateDir, 'ci-relay.json'), JSON.stringify({ session: 'C1', heartbeat: new Date().toISOString() }));
  assert.deepEqual(relayStep(s.ctx), { ticked: 'S1' });
  assert.deepEqual(s.sent, [{ id: 'S1', text: '/ci-relay tick' }]);
  writeRelayHost(s.root, { ...readRelayHost(s.root), lastTick: new Date(Date.now() - 30 * 60_000).toISOString() });
  fs.writeFileSync(path.join(s.stateDir, 'ci-relay.json'), JSON.stringify({ session: 'C1', heartbeat: new Date(Date.now() - 20 * 60_000).toISOString() }));
  assert.deepEqual(relayStep(s.ctx), { ticked: 'S2' });
});

test('Run a tick now skips only the interval', () => {
  const s = setup(ready);
  relayStep(s.ctx);
  fs.writeFileSync(path.join(s.stateDir, 'ci-relay.json'), JSON.stringify({ session: 'C1', heartbeat: new Date().toISOString() }));
  assert.deepEqual(relayStep(s.ctx, true), { ticked: 'S1' });
  fs.writeFileSync(path.join(s.stateDir, 'bugfix-agent.STOP'), '');
  assert.match(relayStep(s.ctx, true).skip!, /STOP/);
});
