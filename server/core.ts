// Configuration, file and process helpers shared by the readers and the server.
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';

export const ROOT = path.resolve(import.meta.dirname, '..');

export interface Config {
  port: number;
  timeZone: string;
  stateDir: string;
  toolsDir: string;
  ticketLogs: string;
  repos: Record<string, string>;
  scheduledTasks: (string | { task: string; label?: string; view?: string })[];
  refreshSeconds: { files: number; repos: number; schedules: number; prs: number; reviews?: number; health?: number; jira?: number };
  /** Extra reachability checks for the health row (set in config.local.json: internal hosts stay out of git). */
  health?: { name: string; url?: string; path?: string }[];
  /** Jira Cloud site, e.g. https://example.atlassian.net; credentials come from scripts\Set-JiraToken.ps1. */
  jiraSite?: string;
  relayStaleMinutes: number;
  ticketIdleHours: number;
  devRoot: string;
  claudeExe?: string;
  ghExe: string;
  /** effort "" = the CLI default; permissionMode "auto" = no prompts, as the scheduled jobs run. */
  models: Record<string, { model: string; effort: string; permissionMode?: string }>;
  modelChoices: string[];
  maxLive: number;
  /** PRs with this many developer approvals need no more review. */
  reviewApprovalsEnough: number;
  /** "owner/team-slug" whose members count as developers; set in config.local.json. */
  devTeam?: string;
  /** Org whose other open PRs the All open tab lists; defaults to the devTeam org. */
  reviewOrg?: string;
  /** Hyper-V host of the lab VMs, for the read-only checkpoint list; set in config.local.json. */
  hyperVHost?: string;
  /** Claude Code's per-PID session status files; defaults to ~/.claude/sessions. */
  claudeSessionsDir?: string;
}

export const claudeSessionsDir = (cfg: Config) => cfg.claudeSessionsDir ?? path.join(process.env.USERPROFILE ?? process.env.HOME ?? '', '.claude', 'sessions');

/** config.json, then config.local.json (not committed) on top of it for machine-specific values. */
export function loadConfig(file = process.env.ENKDG_CONFIG ?? path.join(ROOT, 'config.json')): Config {
  const base = JSON.parse(stripBom(fs.readFileSync(file, 'utf8')));
  const local = path.join(path.dirname(file), 'config.local.json');
  return fs.existsSync(local) ? { ...base, ...JSON.parse(stripBom(fs.readFileSync(local, 'utf8'))) } : base;
}

export const claudeExe = (cfg: Config) =>
  cfg.claudeExe ?? path.join(process.env.APPDATA ?? '', 'npm', 'node_modules', '@anthropic-ai', 'claude-code', 'bin', 'claude.exe');

export const stripBom = (s: string) => (s.charCodeAt(0) === 0xfeff ? s.slice(1) : s);

/** Missing file reads as `missing`; a file that exists but does not parse is an error, never silently empty. */
export function readJson<T>(file: string): { value?: T; missing?: true; error?: string } {
  if (!fs.existsSync(file)) return { missing: true };
  try {
    return { value: JSON.parse(stripBom(fs.readFileSync(file, 'utf8'))) as T };
  } catch (e: any) {
    return { error: `${path.basename(file)}: ${e.message}` };
  }
}

/** Last non-empty lines of a text file, reading at most `bytes` from its end. */
export function tailLines(file: string, n: number, bytes = 8192): string[] {
  const fd = fs.openSync(file, 'r');
  try {
    const size = fs.fstatSync(fd).size, len = Math.min(size, bytes), buf = Buffer.alloc(len);
    fs.readSync(fd, buf, 0, len, size - len);
    return stripBom(buf.toString('utf8')).split(/\r?\n/).map(l => l.trim()).filter(Boolean).slice(-n);
  } finally {
    fs.closeSync(fd);
  }
}

export interface RunResult { code: number; out: string; err: string }

/** Run without a shell; arguments are passed as a list, never concatenated. */
export function run(exe: string, args: string[], o: { cwd?: string; timeoutMs?: number; env?: NodeJS.ProcessEnv } = {}): Promise<RunResult> {
  return new Promise(resolve => {
    const p = spawn(exe, args, { cwd: o.cwd, env: o.env, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '', err = '', done = false;
    p.stdout.setEncoding('utf8').on('data', d => { out += d; });
    p.stderr.setEncoding('utf8').on('data', d => { err += d; });
    const finish = (code: number) => { if (!done) { done = true; clearTimeout(t); resolve({ code, out, err }); } };
    const t = setTimeout(() => { err += '\n[EnkDG] timed out'; p.kill(); finish(-1); }, o.timeoutMs ?? 60_000);
    p.on('error', e => { err += String(e); finish(-1); });
    p.on('close', c => finish(c ?? -1));
  });
}

/** Minimal RFC 4180 CSV parser (quoted fields, doubled quotes). */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [], field = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') q = false;
      else field += c;
    } else if (c === '"') q = true;
    else if (c === ',') { row.push(field); field = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(field); field = '';
      if (row.some(f => f !== '')) rows.push(row);
      row = [];
    } else field += c;
  }
  row.push(field);
  if (row.some(f => f !== '')) rows.push(row);
  return rows;
}
