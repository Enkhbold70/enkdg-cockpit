// Settings view: the cockpit's own configuration and an inventory of the Claude tooling it runs on.
// Read-only. Only names, one-line descriptions and paths leave this file; config\ holds secrets and
// is listed by name only, never opened.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { type Config, ROOT, claudeExe, stripBom } from './core.ts';

export interface Entry { name: string; path: string; description?: string; model?: string; kind?: string }
export interface Group { id: string; label: string; root: string; items: Entry[]; error?: string }

const HEAD_BYTES = 4096;

function head(file: string): string {
  const fd = fs.openSync(file, 'r');
  try {
    const buf = Buffer.alloc(HEAD_BYTES);
    return stripBom(buf.toString('utf8', 0, fs.readSync(fd, buf, 0, HEAD_BYTES, 0)));
  } finally { fs.closeSync(fd); }
}

const clip = (s: string | undefined, n = 220) => (s && s.length > n ? `${s.slice(0, n - 1)}…` : s);

/** name, description and model from a Markdown file's front matter. */
export function frontMatter(text: string): Record<string, string> {
  const m = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text);
  if (!m) return {};
  const out: Record<string, string> = {};
  for (const line of m[1].split(/\r?\n/)) {
    const kv = /^(name|description|model):\s*(.*)$/.exec(line);
    if (kv) out[kv[1]] = kv[2].replace(/^["']|["']$/g, '').trim();
  }
  return out;
}

/** First line of a script's .SYNOPSIS block, or its first comment line. */
export function synopsis(text: string): string | undefined {
  const syn = /\.SYNOPSIS\s*\r?\n\s*(.+)/.exec(text);
  if (syn) return syn[1].trim();
  const c = /^\s*(?:#|\/\/|"""|''')\s*([A-Za-z].{8,})$/m.exec(text);
  return c?.[1].trim();
}

function group(id: string, label: string, root: string, list: () => Entry[]): Group {
  if (!fs.existsSync(root)) return { id, label, root, items: [] };
  try {
    return { id, label, root, items: list().sort((a, b) => a.name.localeCompare(b.name)) };
  } catch (e: any) {
    return { id, label, root, items: [], error: e.message };
  }
}

const dirs = (root: string) => fs.readdirSync(root, { withFileTypes: true }).filter(d => d.isDirectory() && !d.name.startsWith('.'));
const files = (root: string, re: RegExp) => fs.readdirSync(root, { withFileTypes: true }).filter(d => d.isFile() && re.test(d.name));

function skills(root: string): Entry[] {
  return dirs(root).flatMap(d => {
    const file = path.join(root, d.name, 'SKILL.md');
    if (!fs.existsSync(file)) return [];
    const fm = frontMatter(head(file));
    return [{ name: fm.name || d.name, path: file, description: clip(fm.description) }];
  });
}

function agents(root: string): Entry[] {
  return files(root, /\.md$/i).map(f => {
    const file = path.join(root, f.name), fm = frontMatter(head(file));
    return { name: fm.name || f.name.replace(/\.md$/i, ''), path: file, description: clip(fm.description), model: fm.model };
  });
}

function tools(root: string): Entry[] {
  const scripts = files(root, /\.(ps1|psm1|py|ts|js|cmd)$/i).map(f => {
    const file = path.join(root, f.name);
    return { name: f.name, path: file, description: clip(synopsis(head(file))), kind: 'script' };
  });
  const folders = dirs(root).map(d => ({ name: `${d.name}\\`, path: path.join(root, d.name),
    description: `${fs.readdirSync(path.join(root, d.name)).length} entries`, kind: 'folder' }));
  return [...scripts, ...folders];
}

function markdown(root: string): Entry[] {
  return files(root, /\.md$/i).map(f => {
    const file = path.join(root, f.name), text = head(file), fm = frontMatter(text);
    const title = fm.description || /^#\s+(.+)$/m.exec(text)?.[1];
    return { name: f.name, path: file, description: clip(title) };
  });
}

/** Names only: these files can hold credentials. */
const namesOnly = (root: string): Entry[] =>
  fs.readdirSync(root, { withFileTypes: true }).filter(d => d.isFile()).map(d => ({ name: d.name, path: path.join(root, d.name) }));

function paths(cfg: Config) {
  const p = (label: string, value: string, note?: string) => ({ label, value, exists: fs.existsSync(value), note });
  return [
    p('Dev root', cfg.devRoot),
    p('State', cfg.stateDir),
    p('Tools', cfg.toolsDir),
    p('Ticket logs', cfg.ticketLogs),
    p('Claude CLI', claudeExe(cfg), cfg.claudeExe ? undefined : 'default npm install path'),
    p('GitHub CLI', cfg.ghExe),
    p('Cockpit config', path.join(ROOT, 'config.json')),
    p('Local config', path.join(ROOT, 'config.local.json'), 'machine-only values, not committed'),
    p('Cockpit data', path.join(ROOT, 'data')),
  ];
}

export function readSettings(cfg: Config) {
  const project = path.dirname(cfg.stateDir);           // C:\dev\.claude
  const user = path.join(os.homedir(), '.claude');
  const groups: Group[] = [
    group('skills', 'Skills (project)', path.join(project, 'skills'), () => skills(path.join(project, 'skills'))),
    group('skills-user', 'Skills (user)', path.join(user, 'skills'), () => skills(path.join(user, 'skills'))),
    group('agents', 'Agents (project)', path.join(project, 'agents'), () => agents(path.join(project, 'agents'))),
    group('agents-user', 'Agents (user)', path.join(user, 'agents'), () => agents(path.join(user, 'agents'))),
    group('tools', 'Tools', cfg.toolsDir, () => tools(cfg.toolsDir)),
    group('rules', 'Rules', path.join(project, 'rules'), () => markdown(path.join(project, 'rules'))),
    group('docs', 'Docs', path.join(project, 'docs'), () => markdown(path.join(project, 'docs'))),
    group('hooks', 'Hooks', path.join(project, 'hooks'), () => namesOnly(path.join(project, 'hooks'))),
    group('config', 'Config (names only)', path.join(project, 'config'), () => namesOnly(path.join(project, 'config'))),
    group('settings', 'Claude settings files', project, () => namesOnly(project).filter(e => /^settings(\.local)?\.json$|\.local\.md$/i.test(e.name))),
  ];
  return {
    at: new Date().toISOString(),
    paths: paths(cfg),
    cockpit: {
      port: cfg.port, timeZone: cfg.timeZone, maxLive: cfg.maxLive, reviewApprovalsEnough: cfg.reviewApprovalsEnough,
      devTeam: cfg.devTeam ?? null, relayStaleMinutes: cfg.relayStaleMinutes, ticketIdleHours: cfg.ticketIdleHours,
      refreshSeconds: cfg.refreshSeconds, models: cfg.models, modelChoices: cfg.modelChoices,
      repos: Object.entries(cfg.repos).map(([name, dir]) => ({ name, path: dir, exists: fs.existsSync(dir) })),
      scheduledTasks: cfg.scheduledTasks.map(t => (typeof t === 'string' ? { task: t } : t)),
    },
    groups,
  };
}
