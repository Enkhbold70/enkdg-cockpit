import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { checkPushUrl, Pusher, pushEvents, pushView, savePush } from '../server/push.ts';

test('push URL must be https, credential-free and carry a long topic', () => {
  assert.equal(checkPushUrl('https://ntfy.sh/dev-cockpit-x9k2'), 'https://ntfy.sh/dev-cockpit-x9k2');
  assert.throws(() => checkPushUrl('http://ntfy.sh/dev-cockpit-x9k2'), /https/);
  assert.throws(() => checkPushUrl('https://u:p@ntfy.sh/dev-cockpit-x9k2'), /credentials/);
  assert.throws(() => checkPushUrl('https://ntfy.sh/ab'), /topic/);
});

test('Pusher sends nothing until a URL is saved, marks startup state, and sends each key once', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'enkdg-push-'));
  const sent: string[] = [];
  const p = new Pusher(dir, async (_u, title) => { sent.push(title); });
  assert.equal(await p.send('a', 'A'), false);
  savePush(dir, { url: 'https://ntfy.sh/dev-cockpit-x9k2', enabled: true });
  assert.deepEqual(pushView(dir), { enabled: true, host: 'ntfy.sh' });
  p.mark('old');
  assert.equal(await p.send('old', 'Old'), false);
  assert.equal(await p.send('a', 'A'), true);
  assert.equal(await p.send('a', 'A'), false);
  assert.deepEqual(sent, ['A']);
});

test('pushEvents: waiting and permission sessions, stuck ones and red builds; one-shot and relay runs skipped', () => {
  const old = new Date(Date.now() - 40 * 60_000).toISOString(), now = new Date().toISOString();
  const ev = pushEvents([
    { id: '1', title: 'RPI-9', status: 'waiting', live: true, updatedAt: now },
    { id: '2', title: 'RPI-8', status: 'working', live: true, updatedAt: old },
    { id: '3', title: 'review', status: 'waiting', live: true, oneShot: true, updatedAt: now },
    { id: '4', title: 'ci-relay', kind: 'relay', status: 'permission', live: true, updatedAt: now },
  ], [{ ticket: 'RPI-7', status: 'FAILED', package: { number: 3 } }, { ticket: 'RPI-6', status: 'DONE' }]);
  assert.deepEqual(ev.map(e => e[1]), ['RPI-9: waiting for your answer', 'RPI-8: no progress for 30 min', 'RPI-7: build failed']);
});
