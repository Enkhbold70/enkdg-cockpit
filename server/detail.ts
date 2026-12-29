// One ticket in depth, for the card drawer: stage timing, the session's recent activity, audit and CI entry.
// Read-only. The activity comes from the Claude transcript of the session the manifest names.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { type Config, readJson, stripBom, tailLines } from './core.ts';

const KEY = /^[A-Z]+-\d+$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TAIL_BYTES = 768 * 1024;

export interface Activity { at: string; kind: 'text' | 'tool' | 'result' | 'error' | 'prompt'; text: string; tool?: string; side?: boolean }

const fixSection = (s: unknown) => String(s ?? '').replace(/Â§/g, '§');
const one = (s: unknown, n: number) => {
  const t = String(s ?? '').replace(/\s+/g, ' ').trim();
  return t.length > n ? `${t.slice(0, n - 1)}…` : t;
};

/** What a tool call does, in one line: its description, command, path or pattern. */
export function toolSummary(name: string, input: any): string {
  if (!input || typeof input !== 'object') return '';
  const pick = input.description ?? input.command ?? input.file_path ?? input.path ?? input.pattern ?? input.skill ?? input.prompt ?? input.url;
  return one(pick ?? JSON.stringify(input), 220);
}

function resultText(c: any): string {
  if (typeof c === 'string') return c;
  if (Array.isArray(c)) return c.map(x => (x?.type === 'text' ? x.text : x?.type ? `[${x.type}]` : '')).join(' ');
  return '';
}

/** Turn transcript lines into a short activity feed, oldest first. */
export function parseTranscript(lines: string[], limit = 80): Activity[] {
  const out: Activity[] = [];
  const names = new Map<string, string>();
  for (const line of lines) {
    let o: any;
    try { o = JSON.parse(line); } catch { continue; }
    const at = o.timestamp ?? '', side = o.isSidechain === true;
    const content = o.message?.content;
    if (o.type === 'assistant' && Array.isArray(content)) {
      for (const b of content) {
        if (b.type === 'text' && b.text?.trim()) out.push({ at, kind: 'text', text: one(b.text, 600), side });
        else if (b.type === 'tool_use') {
          names.set(b.id, b.name);
          out.push({ at, kind: 'tool', tool: b.name, text: toolSummary(b.name, b.input), side });
        }
      }
    } else if (o.type === 'user') {
      if (typeof content === 'string') { if (!side && content.trim()) out.push({ at, kind: 'prompt', text: one(content, 300) }); continue; }
      if (!Array.isArray(content)) continue;
      for (const b of content) {
        if (b.type === 'tool_result') {
          out.push({ at, kind: b.is_error ? 'error' : 'result', tool: names.get(b.tool_use_id), text: one(resultText(b.content), 300), side });
        } else if (b.type === 'text' && !side && b.text?.trim() && !b.text.startsWith('<')) {
          out.push({ at, kind: 'prompt', text: one(b.text, 300) });
        }
      }
    }
  }
  return out.slice(-limit);
}

function findTranscript(session: string): string | undefined {
  if (!UUID.test(session)) return undefined;
  const root = path.join(os.homedir(), '.claude', 'projects');
  if (!fs.existsSync(root)) return undefined;
  for (const d of fs.readdirSync(root, { withFileTypes: true })) {
    if (!d.isDirectory()) continue;
    const f = path.join(root, d.name, `${session}.jsonl`);
    if (fs.existsSync(f)) return f;
  }
  return undefined;
}

function tailText(file: string, bytes: number): string[] {
  const fd = fs.openSync(file, 'r');
  try {
    const size = fs.fstatSync(fd).size, len = Math.min(size, bytes), buf = Buffer.alloc(len);
    fs.readSync(fd, buf, 0, len, size - len);
    const lines = stripBom(buf.toString('utf8')).split(/\r?\n/);
    if (len < size) lines.shift();   // the first line is cut mid-way
    return lines.filter(Boolean);
  } finally { fs.closeSync(fd); }
}

export function ticketDetail(cfg: Config, key: string) {
  if (!KEY.test(key)) throw new Error('Bad ticket key.');
  const m = readJson<any>(path.join(cfg.stateDir, 'tickets', `${key}.json`));
  if (m.missing) throw new Error(`No ticket file for ${key}.`);
  if (m.error) throw new Error(m.error);
  const manifest = m.value;

  const t = readJson<any>(path.join(cfg.ticketLogs, 'timing', `${key}.json`));
  const runs = (t.value?.runs ?? []).map((r: any) => ({
    id: r.id, mode: r.mode, started: r.started,
    rows: (r.rows ?? []).map((x: any) => ({ stage: fixSection(x.stage), start: x.start, end: x.end, execMin: x.execMin, waitMin: x.waitMin, waitReason: x.waitReason, status: x.status })),
  })).reverse();

  const auditFile = path.join(cfg.ticketLogs, `${key}.md`);
  const audit = fs.existsSync(auditFile) ? { file: auditFile, updated: fs.statSync(auditFile).mtime.toISOString(), lines: tailLines(auditFile, 80, 64 * 1024).map(fixSection) } : null;

  const q = readJson<any>(path.join(cfg.stateDir, 'ci-queue.json'));
  const ci = [q.value ?? []].flat().find((e: any) => e?.ticket === key) ?? null;

  let activity: { file?: string; updated?: string; items: Activity[]; error?: string } = { items: [] };
  if (manifest.session) {
    const f = findTranscript(manifest.session);
    if (!f) activity.error = `No transcript found for session ${manifest.session}.`;
    else {
      try { activity = { file: f, updated: fs.statSync(f).mtime.toISOString(), items: parseTranscript(tailText(f, TAIL_BYTES)) }; }
      catch (e: any) { activity.error = e.message; }
    }
  } else activity.error = 'The ticket file names no session yet.';

  return {
    at: new Date().toISOString(), ticket: key,
    manifest: { status: manifest.status, line: manifest.line, vm: manifest.vm, session: manifest.session, created: manifest.created, updated: manifest.updated,
      repos: Object.entries(manifest.repos ?? {}).map(([name, x]: [string, any]) => ({ name, branch: x?.branch, base: x?.base, path: x?.path })) },
    runs, audit, ci, activity,
  };
}
