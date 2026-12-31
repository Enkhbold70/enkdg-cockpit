import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { EventEmitter } from 'node:events';
import { LabRunner, labCommand, lineFolder } from '../server/labruns.ts';
import { runCommand, type Ctx } from '../server/commands.ts';

function fakeSpawn() {
  const calls: any[] = [], kids: any[] = [];
  const spawnFn = (exe: string, args: string[], o: any) => {
    const k: any = new EventEmitter(); k.pid = 4242 + kids.length; k.kill = () => k.emit('exit', 1);
    calls.push({ exe, args, env: o.env }); kids.push(k); return k;
  };
  return { calls, kids, spawnFn };
}

test('lab commands are built exactly as a terminal types them', () => {
  const p = { vm: 'enk12ora', ticket: 'RPI-7' };
  assert.deepEqual(labCommand('analyze', p), { script: 'Analyze-Prism.ps1', args: ['-VM', 'enk12ora'] });
  assert.deepEqual(labCommand('autologin', p).args, ['-Target', 'AutoLogin', '-VM', 'enk12ora', '-Ticket', 'RPI-7']);
  assert.deepEqual(labCommand('test', { ...p, test: 'ClientNG', full: true }).args, ['-Target', 'ClientNG', '-VM', 'enk12ora', '-Ticket', 'RPI-7', '-Full']);
  assert.deepEqual(labCommand('restore', { ...p, snapshot: 'Release-2.5.6 - b' }).args, ['-RestoreOnly', '-VM', 'enk12ora', '-Snapshot', 'Release-2.5.6 - b', '-Ticket', 'RPI-7']);
  assert.deepEqual(labCommand('prepare', { ...p, keep: true, test: 'Client' }).args, ['-VM', 'enk12ora', '-Ticket', 'RPI-7', '-Keep', '-Test', 'Client']);
  assert.deepEqual(labCommand('prepare', { ...p, line: 'Release-2.5.6', snapshot: 'Release-2.5.6 - b' }).args,
    ['-VM', 'enk12ora', '-Ticket', 'RPI-7', '-Line', 'Release-2.5.6', '-Snapshot', 'Release-2.5.6 - b']);
  assert.deepEqual(labCommand('deploy', { ...p, target: 'Server', project: 'BackOffice', build: true }).args, ['-Target', 'Server', '-Project', 'BackOffice', '-VM', 'enk12ora', '-Ticket', 'RPI-7', '-Build']);
  assert.deepEqual(labCommand('deploy', { ...p, target: 'Server', project: 'POSV1' }).args.at(-1), '-DeployOnly');
  assert.deepEqual(labCommand('deploy', { ...p, target: 'Client' }).args, ['-Target', 'Client', '-Remote', '-VM', 'enk12ora', '-Ticket', 'RPI-7']);
  assert.throws(() => labCommand('deploy', { ...p, target: 'Server', project: 'Bogus' }), /server project/);
  assert.throws(() => labCommand('deploy', p), /Server or Client/);
  assert.throws(() => labCommand('test', p), /ClientNG or Client/);
  assert.throws(() => labCommand('prepare', p), /line and its snapshot/);
  assert.equal(lineFolder('Release/2.5.6'), 'Release-2.5.6');
});

test('a lab run logs to its own file, one per VM, and records its end; a restart marks running ones lost', () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'enkdg-lab-'));
  const { calls, kids, spawnFn } = fakeSpawn();
  const labs = new LabRunner({ dataDir, devopsDir: 'D', cwd: dataDir, baseEnv: () => ({ PATH: 'x' }), spawnFn });
  const r = labs.start('analyze', { vm: 'ENK12ORA', ticket: 'RPI-7' });
  assert.equal(r.vm, 'enk12ora');
  assert.equal(calls[0].env.PRISM_TICKET, 'RPI-7');
  assert.ok(calls[0].args.includes(path.join('D', 'Analyze-Prism.ps1')));
  assert.match(labs.tail(r.id), /^> Analyze-Prism\.ps1 -VM enk12ora/);
  assert.throws(() => labs.start('analyze', { vm: 'enk12ora', ticket: 'RPI-7' }), /already going/);
  kids[0].emit('exit', 0);
  assert.equal(labs.runs[0].status, 'ok');
  const r2 = labs.start('autologin', { vm: 'enk12ora', ticket: 'RPI-7' });
  const again = new LabRunner({ dataDir, devopsDir: 'D', cwd: dataDir, baseEnv: () => ({}), spawnFn });
  assert.equal(again.runs.find(x => x.id === r2.id)?.status, 'lost');
  assert.throws(() => labs.tail('../x'), /bad run id/);
});

function labCtx() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'enkdg-labcmd-'));
  const stateDir = path.join(root, 'state');
  fs.mkdirSync(path.join(stateDir, 'tickets'), { recursive: true });
  const { calls, spawnFn } = fakeSpawn();
  const labs = new LabRunner({ dataDir: root, devopsDir: 'D', cwd: root, baseEnv: () => ({}), spawnFn });
  const cfg = { stateDir, toolsDir: path.join(root, 'tools'), ticketLogs: root, devRoot: root, models: { default: { model: 'm' } } } as any;
  const c: Ctx = { cfg, host: {} as any, dataDir: root, labs, checkpoints: async () => ['Release-2.5.6 - Release-2.5.6-2.5.6.2546', 'V9 base'] };
  const manifest = (m: object) => fs.writeFileSync(path.join(stateDir, 'tickets', 'RPI-7.json'), JSON.stringify({ ticket: 'RPI-7', status: 'active', line: 'Release/2.5.6', vm: 'enk12ora', ...m }));
  const lease = (t: string) => fs.writeFileSync(path.join(stateDir, 'vm-leases.json'), JSON.stringify({ enk12ora: { ticket: t, since: 's' } }));
  return { c, calls, stateDir, manifest, lease };
}

test('lab.run needs the ticket active, naming the VM and holding its lease; never forced', async () => {
  const { c, calls, manifest, lease } = labCtx();
  const run = (p: object, ok = true) => runCommand(c, 'lab.run', { vm: 'enk12ora', ticket: 'RPI-7', action: 'analyze', ...p }, ok);
  await assert.rejects(run({}, false), /confirmation/);
  await assert.rejects(run({}), /not an active ticket/);
  manifest({ vm: 'enk34ora' });
  await assert.rejects(run({}), /does not name enk12ora/);
  manifest({});
  lease('RPI-9');
  await assert.rejects(run({}), /leased to RPI-9.*No forced takeover/);
  lease('RPI-7');
  c.agents = () => ({ 'RPI-7': { pid: 55, kind: 'work' } });
  await assert.rejects(run({}), /own session is working \(PID 55\)/);
  c.agents = () => ({ 'RPI-7': { pid: 55, kind: 'work', idle: true } });
  assert.deepEqual(await runCommand(c, 'lab.plan', { vm: 'enk12ora', ticket: 'RPI-7', action: 'analyze' }, false), { script: 'Analyze-Prism.ps1', args: ['-VM', 'enk12ora'] });
  assert.equal(calls.length, 0);
  await run({});
  assert.equal(calls.length, 1);
  await assert.rejects(run({}), /already going/);
});

test('a restore needs the lab guard file and a checkpoint of the ticket line', async () => {
  const { c, calls, stateDir, manifest, lease } = labCtx();
  manifest({}); lease('RPI-7');
  const run = (p: object) => runCommand(c, 'lab.run', { vm: 'enk12ora', ticket: 'RPI-7', action: 'restore', ...p }, true);
  await assert.rejects(run({ snapshot: 'Release-2.5.6 - Release-2.5.6-2.5.6.2546' }), /lab-guard-qualified/);
  fs.writeFileSync(path.join(stateDir, 'lab-guard-qualified.json'), '{}');
  await assert.rejects(run({ snapshot: 'V9 base' }), /Only a Release-2.5.6 snapshot/);
  await assert.rejects(run({ snapshot: 'Release-2.5.6 - other' }), /no checkpoint named/);
  fs.writeFileSync(path.join(stateDir, 'bugfix-agent.STOP'), '');
  await assert.rejects(run({ snapshot: 'Release-2.5.6 - Release-2.5.6-2.5.6.2546' }), /STOP/);
  fs.unlinkSync(path.join(stateDir, 'bugfix-agent.STOP'));
  await run({ snapshot: 'Release-2.5.6 - Release-2.5.6-2.5.6.2546' });
  assert.ok(calls[0].args.includes('-RestoreOnly'));
});
