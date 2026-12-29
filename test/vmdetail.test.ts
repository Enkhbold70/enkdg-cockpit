import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { stamp, vmHostInfo, vmOperations } from '../server/vmdetail.ts';

test('stamp reads ISO and zoned local times', () => {
  assert.equal(stamp('- 2026-12-29T23:02Z NO_RUN'), '2026-12-29T23:02:00.000Z');
  assert.equal(stamp('## Adoption (2026-12-29 14:49:41 -08:00)'), '2026-12-29T22:49:41.000Z');
  assert.equal(stamp('no time here'), undefined);
});

test('VM operations: lines naming the VM as a word, newest first, with the time above them', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'enkdg-vm-'));
  fs.writeFileSync(path.join(dir, 'RPI-1.md'), [
    '## Run (2026-12-01T10:00Z)', '- Leased enk34ora', '- enk34oraX is another VM', '- 2026-12-02T08:00Z Released enk34ora.'].join('\n'));
  fs.writeFileSync(path.join(dir, 'RPI-2.md'), '- 2026-12-01T12:00Z install on ENK34ORA PASS\n');
  fs.writeFileSync(path.join(dir, 'notes.md'), '- 2026-12-09T00:00Z enk34ora (not an audit file)\n');
  const ops = vmOperations({ ticketLogs: dir } as any, 'enk34ora');
  assert.deepEqual(ops.map(o => [o.ticket, o.at?.slice(0, 13)]), [['RPI-1', '2026-12-02T08'], ['RPI-2', '2026-12-01T12'], ['RPI-1', '2026-12-01T10']]);
  assert.throws(() => vmOperations({ ticketLogs: dir } as any, 'bad name;'), /Bad VM name/);
});

test('checkpoints need hyperVHost and never run with an unsafe host name', async () => {
  assert.match((await vmHostInfo({} as any, 'enk1')).error!, /hyperVHost/);
  assert.match((await vmHostInfo({ hyperVHost: "x'; calc" } as any, 'enk1')).error!, /plain host name/);
});
