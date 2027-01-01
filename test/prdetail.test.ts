import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parsePrUrl, prDetail, splitDiff } from '../server/prdetail.ts';

test('parsePrUrl takes only a GitHub PR URL', () => {
  assert.deepEqual(parsePrUrl('https://github.com/acme/rp-x/pull/66'), { owner: 'acme', repo: 'rp-x', number: 66, pr: 'rp-x#66' });
  assert.throws(() => parsePrUrl('https://github.com/acme/rp-x/pull/66/files'), /pull request URL/);
  assert.throws(() => parsePrUrl('https://evil.example/acme/rp-x/pull/66'), /pull request URL/);
});

test('splitDiff gives one entry per file without the header lines, capped per file', () => {
  const d = ['diff --git a/a.js b/a.js', 'index 1..2 100644', '--- a/a.js', '+++ b/a.js', '@@ -1,2 +1,2 @@', '-x', '+y',
    'diff --git a/b.pas b/b.pas', 'new file mode 100644', '@@ -0,0 +1,3 @@', '+1', '+2', '+3'].join('\n');
  const f = splitDiff(d, 3);
  assert.deepEqual(f.map(x => x.file), ['a.js', 'b.pas']);
  assert.deepEqual(f[0].lines, ['@@ -1,2 +1,2 @@', '-x', '+y']);
  assert.equal(f[1].truncated, true);
});

test('prDetail refuses a PR the cockpit does not list', async () => {
  await assert.rejects(prDetail({ ghExe: 'gh' } as any, 'https://github.com/acme/rp-x/pull/1', () => false), /not among/);
});
