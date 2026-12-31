// Lab runs: the devops scripts started from the VM drawer, one process each, output in data\runs\<id>.log.
// The scripts keep their own guards (ticket, lease, STOP, busy lock); the cockpit checks the same first.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { EventEmitter } from 'node:events';
import { spawn, type ChildProcess } from 'node:child_process';

export const LAB_ACTIONS = ['prepare', 'restore', 'autologin', 'deploy', 'test', 'analyze'] as const;
/** Deploy-Prism -Target Server projects; Messaging ships inside Replication. */
export const SERVER_PROJECTS = ['BackOffice', 'Common', 'POSV1', 'LicenseAgent', 'Replication', 'Scheduling', 'TechToolKit', 'ApacheMod', 'AutoUpdate', 'Shift4EFT'];
export type LabAction = typeof LAB_ACTIONS[number];
export interface LabParams { vm: string; ticket: string; line?: string; snapshot?: string; keep?: boolean; test?: string; full?: boolean; target?: string; project?: string; build?: boolean }
export interface LabRun {
  id: string; vm: string; ticket: string; action: LabAction; script: string; args: string[];
  startedAt: string; endedAt?: string; status: 'running' | 'ok' | 'failed' | 'stopped' | 'lost'; exit?: number | null; pid?: number;
}

const SCRIPT: Record<LabAction, string> = {
  prepare: 'Prepare-TestVM.ps1', restore: 'Install-Prism.ps1', autologin: 'Deploy-Prism.ps1', deploy: 'Deploy-Prism.ps1', test: 'Test-Prism.ps1', analyze: 'Analyze-Prism.ps1',
};
/** The release-line folder a manifest line maps to on the NAS and in snapshot names: Release/2.5.6 -> Release-2.5.6. */
export const lineFolder = (line?: string) => (line ?? '').trim().replace(/\//g, '-');

/** Script and argument list for one action, exactly as a terminal would type them. Throws on a bad input. */
export function labCommand(action: LabAction, p: LabParams): { script: string; args: string[] } {
  if (!LAB_ACTIONS.includes(action)) throw new Error(`Unknown lab action ${action}.`);
  const base = ['-VM', p.vm];
  const tk = ['-Ticket', p.ticket];
  const test = p.test === 'Client' ? 'Client' : p.test === 'ClientNG' ? 'ClientNG' : '';
  switch (action) {
    case 'analyze': return { script: SCRIPT.analyze, args: base };
    case 'autologin': return { script: SCRIPT.autologin, args: ['-Target', 'AutoLogin', ...base, ...tk] };
    // The ticket's own worktree (Deploy-Prism resolves it from -Ticket); one server project per run, since -File passes no array.
    case 'deploy':
      if (p.target === 'Client') return { script: SCRIPT.deploy, args: ['-Target', 'Client', '-Remote', ...base, ...tk] };
      if (p.target !== 'Server') throw new Error('Pick Server or Client to deploy.');
      if (!p.project || !SERVER_PROJECTS.includes(p.project)) throw new Error('Pick the server project to deploy.');
      return { script: SCRIPT.deploy, args: ['-Target', 'Server', '-Project', p.project, ...base, ...tk, p.build ? '-Build' : '-DeployOnly'] };
    case 'test':
      if (!test) throw new Error('Pick ClientNG or Client to test.');
      return { script: SCRIPT.test, args: ['-Target', test, ...base, ...tk, ...(p.full ? ['-Full'] : [])] };
    case 'restore':
      if (!p.snapshot) throw new Error('Pick the snapshot to restore.');
      return { script: SCRIPT.restore, args: ['-RestoreOnly', ...base, '-Snapshot', p.snapshot, ...tk] };
    case 'prepare': {
      const smoke = test ? ['-Test', test] : [];
      if (p.keep) return { script: SCRIPT.prepare, args: [...base, ...tk, '-Keep', ...smoke] };
      if (!p.line || !p.snapshot) throw new Error('Pick the line and its snapshot, or keep the base as it is.');
      return { script: SCRIPT.prepare, args: [...base, ...tk, '-Line', p.line, '-Snapshot', p.snapshot, ...smoke] };
    }
  }
}

export interface LabRunnerOptions {
  dataDir: string; devopsDir: string; baseEnv: () => NodeJS.ProcessEnv; cwd: string;
  spawnFn?: (exe: string, args: string[], o: any) => ChildProcess;
}

export class LabRunner extends EventEmitter {
  runs: LabRun[] = [];
  private live = new Map<string, ChildProcess>();
  private file: string;
  private dir: string;
  private o: LabRunnerOptions;
  constructor(o: LabRunnerOptions) {
    super();
    this.o = o;
    this.file = path.join(o.dataDir, 'lab-runs.json');
    this.dir = path.join(o.dataDir, 'runs');
    fs.mkdirSync(this.dir, { recursive: true });
    try { this.runs = JSON.parse(fs.readFileSync(this.file, 'utf8')); } catch { this.runs = []; }
    // A restart loses the pipe: the script may still be running, but its end is no longer seen here.
    for (const r of this.runs) if (r.status === 'running') { r.status = 'lost'; r.endedAt = new Date().toISOString(); }
    this.save();
  }
  private save() {
    const tmp = `${this.file}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(this.runs.slice(0, 50), null, 1));
    fs.renameSync(tmp, this.file);
  }
  liveOn(vm: string) { return this.runs.find(r => r.status === 'running' && r.vm === vm.toLowerCase()); }
  logFile(id: string) {
    if (!/^[a-f0-9-]{36}$/.test(id)) throw new Error('bad run id');
    return path.join(this.dir, `${id}.log`);
  }
  start(action: LabAction, p: LabParams): LabRun {
    const vm = p.vm.toLowerCase();
    if (this.liveOn(vm)) throw new Error(`A lab run is already going on ${vm}.`);
    const { script, args } = labCommand(action, { ...p, vm });
    const run: LabRun = { id: crypto.randomUUID(), vm, ticket: p.ticket, action, script, args, startedAt: new Date().toISOString(), status: 'running' };
    const log = fs.openSync(this.logFile(run.id), 'a');
    fs.writeSync(log, `> ${script} ${args.map(a => (/\s/.test(a) ? `"${a}"` : a)).join(' ')}\r\n`);
    const exe = path.join(this.o.devopsDir, script);
    const child = (this.o.spawnFn ?? spawn)('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', exe, ...args],
      { cwd: this.o.cwd, env: { ...this.o.baseEnv(), PRISM_TICKET: p.ticket }, windowsHide: true, stdio: ['ignore', log, log] });
    fs.closeSync(log);
    run.pid = child.pid;
    this.live.set(run.id, child);
    this.runs.unshift(run);
    this.save();
    const end = (code: number | null, err?: Error) => {
      if (run.status !== 'running') return;
      this.live.delete(run.id);
      run.endedAt = new Date().toISOString();
      run.exit = code;
      run.status = run.status === 'running' && (run as any).stopping ? 'stopped' : code === 0 ? 'ok' : 'failed';
      if (err) fs.appendFileSync(this.logFile(run.id), `\r\n[cockpit] ${err.message}\r\n`);
      this.save();
      this.emit('change', run);
    };
    child.on('exit', code => end(code));
    child.on('error', e => end(null, e));
    this.emit('change', run);
    return run;
  }
  stop(id: string) {
    const run = this.runs.find(r => r.id === id), child = this.live.get(id);
    if (!run || run.status !== 'running' || !child) throw new Error('That lab run is not running here.');
    (run as any).stopping = true;
    if (process.platform === 'win32' && child.pid) spawn('taskkill', ['/PID', String(child.pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore' });
    else child.kill();
    return run;
  }
  /** The last part of a run's output, for the drawer. */
  tail(id: string, maxBytes = 65_536) {
    const f = this.logFile(id);
    if (!fs.existsSync(f)) return '';
    const size = fs.statSync(f).size, start = Math.max(0, size - maxBytes);
    const fd = fs.openSync(f, 'r');
    try {
      const buf = Buffer.alloc(size - start);
      fs.readSync(fd, buf, 0, buf.length, start);
      return (start ? '…\n' : '') + buf.toString('utf8');
    } finally { fs.closeSync(fd); }
  }
  view() { return this.runs.map(({ ...r }) => { delete (r as any).stopping; return r; }); }
}
