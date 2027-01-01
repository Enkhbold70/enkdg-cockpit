import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { checkEdit, editablePath, lineDiff, readEditable, saveEdit } from '../server/editor.ts';

function setup() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'enkdg-edit-'));
  const claude = path.join(root, '.claude');
  for (const d of ['state', 'skills/demo', 'rules', 'config']) fs.mkdirSync(path.join(claude, d), { recursive: true });
  const skill = path.join(claude, 'skills/demo/SKILL.md');
  fs.writeFileSync(skill, '---\r\nname: demo\r\ndescription: A demo.\r\n---\r\n\r\nLine one.\r\n');
  fs.writeFileSync(path.join(claude, 'config/config.ps1'), '$x = 1');
  fs.writeFileSync(path.join(claude, 'rules/r.md'), '\ufeffRule.\n');
  const cfg = { stateDir: path.join(claude, 'state'), devRoot: root } as any;
  return { root, claude, skill, cfg, data: path.join(root, 'data') };
}

test('only Markdown under the editable roots; config, settings and escapes are refused', () => {
  const { claude, skill, cfg } = setup();
  assert.equal(editablePath(cfg, skill), path.resolve(skill));
  assert.throws(() => editablePath(cfg, path.join(claude, 'config/config.ps1')), /Only Markdown under/);
  assert.throws(() => editablePath(cfg, path.join(claude, 'skills/../config/config.ps1')), /Only Markdown under/);
  assert.throws(() => editablePath(cfg, path.join(claude, 'settings.json')), /Only Markdown under/);
});

test('check finds a dropped front matter field, added Cyrillic and a stale base; save keeps CRLF and backs up', () => {
  const { skill, cfg, data } = setup();
  fs.mkdirSync(data);
  const f = readEditable(cfg, skill);
  assert.equal(f.eol, 'CRLF');
  assert.match(checkEdit(cfg, skill, f.text.replace('name: demo\n', ''), f.hash).problems.join(' '), /no name/);
  assert.match(checkEdit(cfg, skill, f.text + 'Сайн\n', f.hash).problems.join(' '), /Cyrillic/);
  assert.match(checkEdit(cfg, skill, f.text + 'x\n', 'deadbeefdeadbeef').problems.join(' '), /changed on disk/);
  const r = saveEdit(cfg, data, skill, f.text.replace('Line one.', 'Line one, edited.'), f.hash);
  assert.equal(fs.readFileSync(skill, 'utf8'), '---\r\nname: demo\r\ndescription: A demo.\r\n---\r\n\r\nLine one, edited.\r\n');
  assert.match(fs.readFileSync(r.backup, 'utf8'), /Line one\.\r\n/);
  assert.throws(() => saveEdit(cfg, data, skill, f.text, f.hash), /changed on disk/);
});

test('a BOM file keeps its BOM', () => {
  const { claude, cfg, data } = setup();
  fs.mkdirSync(data);
  const file = path.join(claude, 'rules/r.md'), f = readEditable(cfg, file);
  assert.equal(f.bom, true);
  saveEdit(cfg, data, file, 'Rule, changed.\n', f.hash);
  assert.deepEqual([...fs.readFileSync(file).subarray(0, 3)], [0xef, 0xbb, 0xbf]);
});

test('lineDiff marks changed lines with context', () => {
  const d = lineDiff('a\nb\nc\nd', 'a\nB\nc\nd');
  assert.deepEqual(d.map(x => x.op + x.text), [' a', '-b', '+B', ' c', ' d']);
});
