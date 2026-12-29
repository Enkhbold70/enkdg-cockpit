import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseStatus, parseWorktrees } from '../server/repodetail.ts';

test('status: branch, upstream, tracking and files', () => {
  const s = parseStatus('## RPI-517...origin/RPI-517 [ahead 2]\n M Source/a.pas\n?? new.txt\nR  old -> new\n');
  assert.deepEqual([s.branch, s.upstream, s.track], ['RPI-517', 'origin/RPI-517', 'ahead 2']);
  assert.deepEqual(s.files.map(f => [f.code, f.path]), [[' M', 'Source/a.pas'], ['??', 'new.txt'], ['R ', 'old -> new']]);
  assert.equal(parseStatus('## main\n').upstream, undefined);
});

test('worktrees: main checkout first, branches without refs/heads', () => {
  const w = parseWorktrees('worktree C:/dev/rp-dev-server\nHEAD 0123456789abcdef\nbranch refs/heads/RPI-517\n\nworktree C:/dev/.worktrees/RPI-999\nHEAD fedcba9876543210\nbranch refs/heads/RPI-999\nprunable gitdir file points to non-existent location\n');
  assert.deepEqual(w.map(x => [x.main, x.branch, x.head, !!x.prunable]), [[true, 'RPI-517', '01234567', false], [false, 'RPI-999', 'fedcba98', true]]);
});
