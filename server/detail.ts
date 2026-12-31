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

export interface JiraEvent { at: string; approx: boolean; text: string; by: string }

const STATUS = '(?:Open|Ready|Failed QA|In Development|In Code Review|Pending QA|In QA|Resolved|Closed)';
const MOVE = new RegExp(`(${STATUS}) -> (${STATUS})`);
const READ_BACK = new RegExp(`[Tt]ransition \\d+ "[^"]+": read back (${STATUS})`);
// Bullets that name a move without making it (a blocked start, the decision asked of the user).
const NOT_DONE = /^(Not done|No transition|Decision needed|Follow-ups|listJiraIssueTransitions)/i;

/** Jira writes the ticket's audit records (status moves, result and build-note comments), with the time each happened. */
export function parseJiraEvents(text: string): JiraEvent[] {
  const out: JiraEvent[] = [];
  let day = '', base = '', approx = true, by = '/ticket-work';
  const iso = (hm: string) => day && hm ? `${day}T${hm.length === 5 ? `${hm}:00` : hm}Z` : '';
  // Join wrapped bullet lines so a bullet is read as one sentence.
  const bullets: string[] = [];
  for (const raw of stripBom(text).split(/\r?\n/)) {
    if (/^\s{2,}\S/.test(raw) && bullets.length && bullets[bullets.length - 1].startsWith('- ')) bullets[bullets.length - 1] += ` ${raw.trim()}`;
    else bullets.push(raw);
  }
  for (const line of bullets) {
    const run = /^## Run (\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)/.exec(line);
    if (run) { day = `${run[1]}-${run[2]}-${run[3]}`; base = iso(`${run[4]}:${run[5]}`); by = '/ticket-work'; continue; }
    if (/^## CI relay/i.test(line)) { by = 'CI handoff'; continue; }
    if (line.startsWith('#')) { const u = /UTC ~?(\d\d:\d\d)/.exec(line); if (u) base = iso(u[1]); continue; }
    if (!line.startsWith('- ')) continue;
    const body = line.slice(2);
    if (NOT_DONE.test(body)) continue;
    const stamp = /(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d)Z/.exec(body)?.[1], at1 = /\bat (\d\d:\d\d:\d\d)Z/.exec(body)?.[1];
    approx = !stamp && !at1;
    const prev = out.at(-1)?.at ?? '';
    // A section time is only its start; never place an event before the one the audit wrote above it.
    let at = stamp ? `${stamp}Z` : at1 ? iso(at1) : base;
    if (approx && prev > at) at = prev;
    if (!at) continue;
    const who = /user's account|by the user/i.test(body) ? 'you' : by;
    const add = (t: string) => out.push({ at, approx, text: t, by: who });
    const mv = MOVE.exec(body), rb = READ_BACK.exec(body);
    if (mv) add(`Status ${mv[1]} → ${mv[2]}`);
    else if (rb) add(`Status → ${rb[1]}`);
    if (/development-result comment \d+ posted/i.test(body)) add('Development result comment posted');
    if (/build note comment \d+ posted/i.test(body)) add('Build note comment posted');
    if (/build note \d+ edited to (\w+)/i.test(body)) add(`Build note updated: ${/build note \d+ edited to (\w+)/i.exec(body)![1]}`);
    if (/dev(?:elopment)? result \d+ edited with build/i.test(body)) add('Development result updated with the build and installer');
    if (/Fix Version[^.;]*\b(added|set)\b/i.test(body)) add('Fix Version set');
  }
  return out;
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

  let jira: JiraEvent[] = [];
  try { if (audit) jira = parseJiraEvents(fs.readFileSync(auditFile, 'utf8')); } catch { /* the audit tab shows the read error */ }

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
    runs, audit, ci, activity, jira,
  };
}
