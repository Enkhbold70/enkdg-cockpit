// Hosts headless Claude sessions (stream-json). The session's own skill decides what it may do;
// the host only starts, feeds, relays permission prompts to the UI, and stops.
import { spawn, type ChildProcess } from 'node:child_process';
import { EventEmitter } from 'node:events';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export type SessionKind = 'ticket' | 'ticket-dry' | 'ticket-resume' | 'ticket-close' | 'pr-fix' | 'free' | 'review' | 'relay';
export type SessionStatus = 'working' | 'waiting' | 'permission' | 'stopped' | 'failed';

export interface PendingPermission { requestId: string; tool: string; input: unknown; at: string }
export interface Session {
  id: string; claudeSessionId: string; started: boolean;
  kind: SessionKind; title: string; ticket?: string; cwd: string; model: string; effort: string;
  status: SessionStatus; message: string; createdAt: string; updatedAt: string;
  /** What the last reply asks for, so the page offers only answers that fit (askKind). */
  ask?: AskKind;
  /** The options that reply ends with, one button each, and its last lines (the question itself). */
  options?: { key: string; label: string }[]; question?: string;
  /** What it was started with (the first message), so the list can say what the session is for. */
  prompt?: string;
  /** Tickets and PRs the session has named so far (its prompt, replies and tool calls), newest first. */
  refs?: { tickets: string[]; prs: string[] };
  pending: PendingPermission | null; costUsd: number; turns: number; env: Record<string, string>;
  /** End the process after the first finished turn (a one-off job such as one PR review). */
  oneShot?: boolean; subject?: string; permissionMode?: string;
  /** Tool calls so far: the progress a long job can show. */
  steps?: number;
}
export interface LogLine { at: string; kind: 'user' | 'text' | 'tool' | 'result' | 'system' | 'error' | 'permission'; text: string }

export interface HostOptions {
  dataDir: string;
  claudeExe: string;
  baseEnv: () => NodeJS.ProcessEnv;
  maxLive: number;
}

const SAFE_NAME = /[^\w .#:-]/g;
const iso = () => new Date().toISOString();

export class SessionHost extends EventEmitter {
  sessions: Session[];
  private live = new Map<string, ChildProcess>();
  private file: string;
  private logDir: string;
  private o: HostOptions;

  constructor(o: HostOptions) {
    super();
    this.o = o;
    this.file = path.join(o.dataDir, 'sessions.json');
    this.logDir = path.join(o.dataDir, 'sessions');
    fs.mkdirSync(this.logDir, { recursive: true });
    this.sessions = fs.existsSync(this.file) ? JSON.parse(fs.readFileSync(this.file, 'utf8')) : [];
    // A restart of the cockpit leaves no live processes: mark them stopped (resumable).
    for (const s of this.sessions) {
      if (s.prompt == null) s.prompt = this.firstPrompt(s.id);
      if (!s.refs) { s.refs = { tickets: [], prs: [] }; for (const l of this.readLog(s.id, 400)) addRefs(s, l.text); addRefs(s, `${s.ticket ?? ''} ${s.subject ?? ''}`); }
      if (s.status === 'working' || s.status === 'permission') {
        s.status = 'stopped'; s.pending = null; s.message = 'Stopped when the cockpit restarted. Send a message to resume.';
      }
      // Re-read what a waiting session asks from its last finished turn, so a rule change applies to it too.
      if (s.status === 'waiting') {
        const last = this.readLog(s.id, 200).filter(l => l.kind === 'result').pop();
        if (last) Object.assign(s, replyAsk(last.text.replace(/^Turn finished: /, '')));
      }
    }
    this.save();
  }

  // ------------------------------------------------------------ public API
  start(x: {
    kind: SessionKind; title: string; ticket?: string; cwd: string; model: string; effort: string; prompt: string;
    env?: Record<string, string>; oneShot?: boolean; subject?: string; permissionMode?: string;
  }): Session {
    if (this.liveCount() >= this.o.maxLive) throw new Error(`At most ${this.o.maxLive} sessions may run at once.`);
    if (x.ticket && this.sessions.some(s => s.ticket === x.ticket && this.isLive(s))) throw new Error(`${x.ticket} already has a running session here.`);
    if (x.subject && this.sessions.some(s => s.subject === x.subject && this.isLive(s))) throw new Error(`${x.subject} is already being worked on here.`);
    const s: Session = {
      id: crypto.randomUUID(), claudeSessionId: crypto.randomUUID(), started: false,
      kind: x.kind, title: x.title.replace(SAFE_NAME, '').slice(0, 80) || 'session', ticket: x.ticket, cwd: x.cwd,
      model: x.model, effort: x.effort, status: 'working', message: 'Starting', createdAt: iso(), updatedAt: iso(),
      pending: null, costUsd: 0, turns: 0, env: x.env ?? {}, oneShot: x.oneShot, subject: x.subject, permissionMode: x.permissionMode,
      prompt: x.prompt.slice(0, 300),
    };
    this.sessions.unshift(s);
    this.send(s.id, x.prompt);
    return s;
  }

  send(id: string, text: string) {
    const s = this.get(id);
    if (s.status === 'permission') throw new Error('Answer the permission request first.');
    const p = this.live.get(id) ?? this.spawn(s);
    this.log(s, 'user', text);
    p.stdin!.write(JSON.stringify({ type: 'user', message: { role: 'user', content: text } }) + '\n');
    this.set(s, { status: 'working', message: 'Working', ask: undefined, options: undefined, question: undefined });
  }

  /** The user's answer to a permission prompt; the host never answers one by itself. */
  answer(id: string, requestId: string, allow: boolean, note = '', answers?: Record<string, string>) {
    const s = this.get(id);
    const p = this.live.get(id);
    if (!s.pending || s.pending.requestId !== requestId || !p) throw new Error('That permission request is no longer open.');
    // A question (AskUserQuestion) is answered by allowing it with the user's choices added to its input.
    const isQuestion = s.pending.tool === 'AskUserQuestion';
    if (isQuestion && allow && !answers) throw new Error('Pick an answer first.');
    const input = isQuestion && answers ? { ...(s.pending.input as object), answers } : s.pending.input;
    const response = allow
      ? { behavior: 'allow', updatedInput: input }
      : { behavior: 'deny', message: note || 'Denied by the user in the cockpit.' };
    p.stdin!.write(JSON.stringify({ type: 'control_response', response: { subtype: 'success', request_id: requestId, response } }) + '\n');
    this.log(s, 'permission', isQuestion && answers
      ? `Answered: ${Object.entries(answers).map(([q, a]) => `${q} → ${a}`).join('; ')}`
      : `${allow ? 'Allowed' : 'Denied'}: ${s.pending.tool}${note ? ` (${note})` : ''}`);
    this.set(s, { pending: null, status: 'working', message: 'Working', ask: undefined });
  }

  stop(id: string, why = 'Stopped by you') {
    const s = this.get(id);
    const p = this.live.get(id);
    this.live.delete(id);
    if (p) killTree(p);
    this.log(s, 'system', why);
    this.set(s, { status: 'stopped', pending: null, message: why });
  }

  remove(id: string) {
    const s = this.get(id);
    if (this.isLive(s)) throw new Error('Stop the session first.');
    this.sessions = this.sessions.filter(x => x.id !== id);
    this.save(); this.emit('change');
  }

  stopAll() { for (const id of [...this.live.keys()]) this.stop(id, 'Cockpit shut down'); }

  /** The first message in a session's log (older sessions did not store their prompt). */
  private firstPrompt(id: string): string {
    try {
      const f = path.join(this.logDir, `${id}.jsonl`);
      const fd = fs.openSync(f, 'r'), buf = Buffer.alloc(4096), n = fs.readSync(fd, buf, 0, 4096, 0); fs.closeSync(fd);
      const first = buf.toString('utf8', 0, n).split('\n').map(l => { try { return JSON.parse(l); } catch { return null; } }).find(l => l?.kind === 'user');
      return String(first?.text ?? '').slice(0, 300);
    } catch { return ''; }
  }
  readLog(id: string, max = 500): LogLine[] {
    const f = path.join(this.logDir, `${this.get(id).id}.jsonl`);
    if (!fs.existsSync(f)) return [];
    return fs.readFileSync(f, 'utf8').trimEnd().split('\n').filter(Boolean).slice(-max).map(l => JSON.parse(l));
  }

  get(id: string): Session {
    const s = this.sessions.find(x => x.id === id);
    if (!s) throw new Error('Unknown session.');
    return s;
  }
  isLive = (s: Session) => this.live.has(s.id);
  liveCount = () => this.live.size;

  // ------------------------------------------------------------ process
  private spawn(s: Session): ChildProcess {
    const args = ['-p', '--input-format', 'stream-json', '--output-format', 'stream-json', '--verbose', '--model', s.model,
      ...(s.effort ? ['--effort', s.effort] : []),
      ...(s.permissionMode ? ['--permission-mode', s.permissionMode] : ['--permission-prompts', 'host']), '--name', s.title,
      ...(s.started ? ['--resume', s.claudeSessionId] : ['--session-id', s.claudeSessionId])];
    const env = { ...this.o.baseEnv(), ...s.env };
    const p = spawn(this.o.claudeExe, args, { cwd: s.cwd, env, windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] });
    this.live.set(s.id, p);
    s.started = true;
    let buf = '', err = '';
    p.stdout!.setEncoding('utf8').on('data', (d: string) => {
      const lines = (buf + d).split('\n'); buf = lines.pop()!;
      for (const l of lines) {
        if (!l.trim()) continue;
        let e: any;
        try { e = JSON.parse(l); } catch { this.log(s, 'system', l.slice(0, 500)); continue; }
        try { this.onEvent(s, e); } catch (x: any) { this.log(s, 'error', `event handling: ${x.message}`); }
      }
    });
    p.stderr!.setEncoding('utf8').on('data', (d: string) => { err = (err + d).slice(-4000); });
    p.stdin!.on('error', () => { /* the close handler reports a dead process */ });
    const gone = (why: string) => {
      if (this.live.get(s.id) !== p) return; // stopped on purpose or replaced
      this.live.delete(s.id);
      this.emit('ended', s);
      const tail = err.split('\n').filter(x => x.trim() && !/MCP servers blocked/.test(x)).slice(-3).join(' ');
      if (s.status === 'waiting') {
        this.set(s, s.oneShot ? { status: 'stopped' } : { status: 'stopped', message: 'Session ended. Send a message to resume.' });
        return;
      }
      this.log(s, 'error', `Session process ended (${why}). ${tail}`);
      this.set(s, { status: 'failed', pending: null, message: `Ended unexpectedly (${why})` });
    };
    p.on('error', e => gone(String(e)));
    p.on('close', c => gone(`exit code ${c}`));
    return p;
  }

  private onEvent(s: Session, e: any) {
    switch (e.type) {
      case 'assistant':
        for (const c of e.message?.content ?? []) {
          if (c.type === 'text' && c.text?.trim()) { this.log(s, 'text', c.text); this.set(s, { message: firstLine(c.text) }); }
          if (c.type === 'tool_use') { const t = toolBrief(c.name, c.input); this.log(s, 'tool', t); this.set(s, { message: t, steps: (s.steps ?? 0) + 1 }); }
        }
        break;
      case 'control_request':
        if (e.request?.subtype === 'can_use_tool') {
          const pending = { requestId: e.request_id, tool: e.request.tool_name ?? 'tool', input: e.request.input, at: iso() };
          this.log(s, 'permission', `Asks to use ${toolBrief(pending.tool, pending.input)}`);
          this.set(s, { status: 'permission', pending, message: `Needs your permission: ${pending.tool}` });
          this.emit('attention', s, 'permission');
        } else {
          this.log(s, 'system', `Unhandled control request: ${e.request?.subtype}`);
        }
        break;
      case 'result': {
        s.costUsd += Number(e.total_cost_usd ?? 0); s.turns += Number(e.num_turns ?? 0);
        const text = typeof e.result === 'string' ? e.result : '';
        this.log(s, 'result', `${e.is_error ? 'Turn ended with an error' : 'Turn finished'}${text ? `: ${text.slice(0, 4000)}` : ''}`);
        this.set(s, { status: 'waiting', message: text ? firstLine(text) : (e.is_error ? 'Ended with an error' : 'Waiting for you'), ...replyAsk(text) });
        this.emit('attention', s, 'waiting');
        if (s.oneShot) this.live.get(s.id)?.stdin?.end(); // the process exits; the close handler marks it done
        break;
      }
      case 'system':
        if (e.subtype === 'init') this.log(s, 'system', `Session ${e.session_id} · ${e.model} · ${e.permissionMode}`);
        break;
    }
  }

  // ------------------------------------------------------------ persistence
  private set(s: Session, patch: Partial<Session>) {
    Object.assign(s, patch, { updatedAt: iso() });
    this.save();
    this.emit('change');
  }
  private save() {
    fs.writeFileSync(this.file + '.tmp', JSON.stringify(this.sessions, null, 1));
    fs.renameSync(this.file + '.tmp', this.file);
  }
  private log(s: Session, kind: LogLine['kind'], text: string) {
    const line: LogLine = { at: iso(), kind, text: text.slice(0, 8000) };
    if (kind !== 'system' && kind !== 'error') addRefs(s, line.text);
    fs.appendFileSync(path.join(this.logDir, `${s.id}.jsonl`), JSON.stringify(line) + '\n');
    this.emit('log', s.id, line);
  }
}

export function killTree(p: ChildProcess) {
  if (p.pid && p.exitCode === null) {
    if (process.platform === 'win32') spawn('taskkill', ['/PID', String(p.pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore' });
    else p.kill();
  }
}
/** Remembers the RPI keys and repo#n PRs a text names, newest first, at most 8 of each. */
export function addRefs(s: { refs?: { tickets: string[]; prs: string[] } }, text: string) {
  const r = s.refs ??= { tickets: [], prs: [] };
  const push = (list: string[], v: string) => { const i = list.indexOf(v); if (i >= 0) list.splice(i, 1); list.unshift(v); list.length = Math.min(list.length, 8); };
  for (const m of String(text).matchAll(/\bRPI-\d{1,5}\b/gi)) push(r.tickets, m[0].toUpperCase());
  for (const m of String(text).matchAll(/\b(rp-[\w-]+)(?:#|\/pull\/)(\d{1,5})\b/g)) push(r.prs, `${m[1]}#${m[2]}`);
}
export type AskKind = 'yesno' | 'yesall' | 'choice' | 'open';
/** Reads the end of a reply: a plain yes/no question, a list answered by "yes to all" or numbers, a choice between
 *  options (where Yes would be ambiguous), or nothing asked. */
export function askKind(text: string): AskKind {
  const tail = text.trim().slice(-700);
  if (/\byes to all\b/i.test(tail)) return 'yesall';
  if (/\b(either|which (one|of)|or (start|draft|do|run|post|leave|skip|keep)\b)|give the numbers|pick (one|a)\b/i.test(tail)) return 'choice';
  // A question in the last lines, or an explicit "reply yes"; a word like "confirm" in a to-do list is not a question.
  const lastLines = tail.split('\n').filter(l => l.trim()).slice(-3).join('\n');
  if (/\?[*_`)\s]*$/m.test(lastLines) || /\b(reply|answer|say) ["'*]?yes\b/i.test(tail)) return 'yesno';
  return 'open';
}
/** What a finished reply asks: its kind, the options it ends with and its last lines. */
export function replyAsk(text: string) {
  const ask = askKind(text), options = askOptions(text, ask);
  const question = ask === 'open' ? undefined : text.trim().split(/\n\s*\n/).slice(-2).join('\n\n').slice(-900);
  return { ask, options: options.length ? options : undefined, question };
}
/** The numbered or lettered options a reply ends with ("1. Draft it", "B) Skip"), so each gets its own button.
 *  Only the last list counts, only when the reply asks something, and only 2-6 items. */
export function askOptions(text: string, kind: AskKind = askKind(text)): { key: string; label: string }[] {
  if (kind === 'open') return [];
  const lines = text.trim().slice(-2500).split('\n');
  let block: { key: string; label: string }[] = [], cur: { key: string; label: string }[] = [];
  for (const l of lines) {
    const m = /^\s*(?:[-*]\s*)?\**\(?(\d{1,2}|[A-F])[.)]\**\s+(.{2,})$/.exec(l);
    if (m) cur.push({ key: m[1], label: m[2].replace(/\*\*/g, '').replace(/\s+/g, ' ').trim().slice(0, 160) });
    else if (l.trim() && cur.length) { block = cur; cur = []; }
  }
  if (cur.length) block = cur;
  const seq = block.every((o, i) => i === 0 || o.key !== block[i - 1].key);
  return block.length >= 2 && block.length <= 6 && seq ? block : [];
}
const firstLine = (t: string) => t.trim().split('\n')[0].slice(0, 200);
function toolBrief(name: string, i: any): string {
  const n = String(name).replace(/^mcp__(\w+?)__/, '$1: ');
  const detail = i?.description ?? i?.command ?? i?.file_path ?? i?.pattern ?? i?.skill ?? i?.url ?? '';
  return `${n}${detail ? ` · ${String(detail).replace(/\s+/g, ' ').slice(0, 180)}` : ''}`;
}
