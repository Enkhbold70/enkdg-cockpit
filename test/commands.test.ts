import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { runCommand, type Ctx } from '../server/commands.ts';

function ctx(requests: any[] = []) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'enkdg-cmd-'));
  const stateDir = path.join(root, 'state');
  fs.mkdirSync(stateDir, { recursive: true });
  const started: any[] = [];
  const host = { start: (x: any) => { started.push(x); return { id: 'S1' }; } } as any;
  const cfg = {
    stateDir, devRoot: root, models: { default: { model: 'm', effort: 'medium' }, review: { model: 'r', effort: '', permissionMode: 'auto' } },
    modelChoices: [], repos: {}, reviewApprovalsEnough: 2,
  } as any;
  const c: Ctx = { cfg, host, dataDir: root, requests: () => requests };
  return { c, started, stateDir, root };
}

test('review.run starts one /review-queue session for the named PR and logs the action', () => {
  const { c, started, root } = ctx([{ pr: 'rp-x#5', enough: false, devApprovals: 1 }]);
  assert.deepEqual(runCommand(c, 'review.run', { pr: 'rp-x#5' }, true), { session: 'S1' });
  assert.equal(started[0].prompt, '/review-queue rp-x#5');
  assert.equal(started[0].model, 'r');
  assert.equal(started[0].oneShot, true);
  assert.equal(started[0].permissionMode, 'auto');
  assert.match(fs.readFileSync(path.join(root, 'actions.jsonl'), 'utf8'), /"id":"review.run".*"ok":true/);
});

test('review.run refuses a PR with enough approvals, a bad name, no confirmation, or STOP set', () => {
  const { c, started, stateDir } = ctx([{ pr: 'rp-x#6', enough: true, devApprovals: 2 }]);
  assert.throws(() => runCommand(c, 'review.run', { pr: 'rp-x#6' }, true), /2 developer approvals/);
  assert.throws(() => runCommand(c, 'review.run', { pr: 'rp-x#6; rm' }, true), /not valid/);
  assert.throws(() => runCommand(c, 'review.run', { pr: 'rp-x#7' }, false), /confirmation/);
  fs.writeFileSync(path.join(stateDir, 'bugfix-agent.STOP'), '');
  assert.throws(() => runCommand(c, 'review.run', { pr: 'rp-x#7' }, true), /STOP/);
  assert.equal(started.length, 0);
});

test('unknown commands are rejected', () => {
  const { c } = ctx();
  assert.throws(() => runCommand(c, 'shell.exec', {}, true), /Unknown command/);
});
