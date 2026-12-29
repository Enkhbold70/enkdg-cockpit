import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SessionHost } from '../server/sessions.ts';

test('a restart marks sessions that were working as stopped, and refuses a second session on one subject', () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'enkdg-ses-'));
  fs.writeFileSync(path.join(dataDir, 'sessions.json'), JSON.stringify([
    { id: 'a', status: 'working', pending: null, title: 't' }, { id: 'b', status: 'waiting', pending: null, title: 'u' },
  ]));
  const host = new SessionHost({ dataDir, claudeExe: 'missing.exe', baseEnv: () => ({}), maxLive: 0 });
  assert.deepEqual(host.sessions.map(s => s.status), ['stopped', 'waiting']);
  assert.throws(() => host.start({ kind: 'review', title: 'x', cwd: dataDir, model: 'm', effort: 'low', prompt: 'p' }), /At most 0/);
});
