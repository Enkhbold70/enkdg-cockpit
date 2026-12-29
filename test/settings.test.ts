import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { frontMatter, readSettings, synopsis } from '../server/settings.ts';
import type { Config } from '../server/core.ts';

test('front matter and synopsis', () => {
  assert.deepEqual(frontMatter('---\nname: x\ndescription: "Does y"\nmodel: haiku\nother: z\n---\nbody'), { name: 'x', description: 'Does y', model: 'haiku' });
  assert.deepEqual(frontMatter('no front matter'), {});
  assert.equal(synopsis('<#\n.SYNOPSIS\n  Sets up one ticket.\n#>'), 'Sets up one ticket.');
  assert.equal(synopsis('# Records stage timing for runs\n$x = 1'), 'Records stage timing for runs');
});

test('inventory lists skills, agents and tools; config is names only', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'enkdg-set-')), claude = path.join(root, '.claude');
  const w = (rel: string, text: string) => { const f = path.join(claude, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, text); };
  w('skills/a/SKILL.md', '---\nname: a\ndescription: Skill A\n---\n');
  w('agents/b.md', '---\nname: b\ndescription: Agent B\nmodel: sonnet\n---\n');
  w('tools/Run.ps1', '<#\n.SYNOPSIS\n  Runs it.\n#>');
  w('config/config.ps1', '$secret = "do-not-read"');
  fs.mkdirSync(path.join(claude, 'state'), { recursive: true });
  const cfg = { stateDir: path.join(claude, 'state'), toolsDir: path.join(claude, 'tools'), devRoot: root, ticketLogs: root, ghExe: 'gh.exe',
    repos: {}, scheduledTasks: [], models: {}, modelChoices: [], refreshSeconds: { files: 1, repos: 1, schedules: 1, prs: 1 } } as unknown as Config;
  const s = readSettings(cfg), g = (id: string) => s.groups.find(x => x.id === id)!;
  assert.equal(g('skills').items[0].description, 'Skill A');
  assert.equal(g('agents').items[0].model, 'sonnet');
  assert.equal(g('tools').items[0].description, 'Runs it.');
  assert.equal(g('config').items[0].name, 'config.ps1');
  assert.ok(!JSON.stringify(s).includes('do-not-read'));
});
