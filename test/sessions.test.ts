import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SessionHost, addRefs, askOptions, replyAsk } from '../server/sessions.ts';

test('addRefs keeps the tickets and PRs a session names, newest first, without repeats', () => {
  const s: any = {};
  addRefs(s, 'Working rp-dev-client#70 for rpi-845');
  addRefs(s, 'Now https://github.com/acme/rp-dev-server/pull/66 (RPI-2089), then RPI-845 again');
  assert.deepEqual(s.refs.tickets, ['RPI-845', 'RPI-2089']);
  assert.deepEqual(s.refs.prs, ['rp-dev-server#66', 'rp-dev-client#70']);
});

test('a reply ending in a numbered choice gets one option per item; a plain report gets none', () => {
  const choice = 'Found two ways.\n\n1. **Draft the reply** to Ian\n2. Skip it for now\n\nWhich one should I do?';
  assert.deepEqual(askOptions(choice).map(o => o.key), ['1', '2']);
  assert.equal(askOptions(choice)[0].label, 'Draft the reply to Ian');
  assert.deepEqual(askOptions('Done.\n\n1. Built\n2. Tested\n3. Pushed'), []);   // nothing asked
  assert.deepEqual(askOptions('Pick one:\nA) Keep\nB) Drop\nWhich one?').map(o => o.key), ['A', 'B']);
  const r = replyAsk('All checks pass.\n\nShall I post the comment?');
  assert.equal(r.ask, 'yesno'); assert.equal(r.options, undefined); assert.match(r.question!, /post the comment/);
});

test('a restart marks sessions that were working as stopped, and refuses a second session on one subject', () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'enkdg-ses-'));
  fs.writeFileSync(path.join(dataDir, 'sessions.json'), JSON.stringify([
    { id: 'a', status: 'working', pending: null, title: 't' }, { id: 'b', status: 'waiting', pending: null, title: 'u' },
  ]));
  const host = new SessionHost({ dataDir, claudeExe: 'missing.exe', baseEnv: () => ({}), maxLive: 0 });
  assert.deepEqual(host.sessions.map(s => s.status), ['stopped', 'waiting']);
  assert.throws(() => host.start({ kind: 'review', title: 'x', cwd: dataDir, model: 'm', effort: 'low', prompt: 'p' }), /At most 0/);
});
