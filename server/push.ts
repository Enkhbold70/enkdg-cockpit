// Phone push (SPEC §13): a question waiting, a red build, a stuck session. Off until a push URL is saved.
// The URL lives in data\push.json (not in git). Messages carry only a ticket key or session title, never ticket text.
import fs from 'node:fs';
import path from 'node:path';

export interface PushConfig { url?: string; enabled?: boolean }
const file = (dataDir: string) => path.join(dataDir, 'push.json');

export function readPush(dataDir: string): PushConfig {
  try { return JSON.parse(fs.readFileSync(file(dataDir), 'utf8')); } catch { return {}; }
}
/** An ntfy-style topic URL: https only, a host and a path; no credentials in it. */
export function checkPushUrl(url: string): string {
  let u: URL;
  try { u = new URL(url); } catch { throw new Error('Not a URL.'); }
  if (u.protocol !== 'https:') throw new Error('Use an https URL.');
  if (u.username || u.password) throw new Error('Keep credentials out of the URL.');
  if (u.pathname.length < 8) throw new Error('Use a long, hard-to-guess topic path (at least 7 characters).');
  return u.toString();
}
export function savePush(dataDir: string, c: PushConfig) {
  fs.writeFileSync(file(dataDir), JSON.stringify(c, null, 1));
}
/** Shown in the page: on/off and the host only, never the topic. */
export function pushView(dataDir: string) {
  const c = readPush(dataDir);
  return { enabled: !!c.url && c.enabled !== false, host: c.url ? new URL(c.url).host : null };
}

export class Pusher {
  private sent = new Map<string, number>();
  private dataDir: string;
  private post: (url: string, title: string, body: string) => Promise<void>;
  constructor(dataDir: string, post = httpPost) { this.dataDir = dataDir; this.post = post; }
  /** Records a key as already sent: what is true when the cockpit starts is not news. */
  mark(key: string) { if (!this.sent.has(key)) this.sent.set(key, Date.now()); }
  /** Sends once per key (a repeat within 6 hours is dropped). Returns whether it went out. */
  async send(key: string, title: string, body = ''): Promise<boolean> {
    const c = readPush(this.dataDir);
    if (!c.url || c.enabled === false) return false;
    const last = this.sent.get(key);
    if (last && Date.now() - last < 6 * 3600_000) return false;
    this.sent.set(key, Date.now());
    await this.post(c.url, title.slice(0, 80), body.slice(0, 160));
    return true;
  }
}
async function httpPost(url: string, title: string, body: string) {
  const r = await fetch(url, { method: 'POST', headers: { Title: title, Tags: 'computer' }, body: body || title, signal: AbortSignal.timeout(10_000) });
  if (!r.ok) throw new Error(`Push failed: HTTP ${r.status}`);
}

/** What deserves a phone push now, as [key, title, body]: sessions waiting on me, red builds, sessions stuck 30 min. */
export function pushEvents(sessions: any[], queue: any[]): [string, string, string][] {
  const out: [string, string, string][] = [];
  for (const s of sessions) {
    if (s.oneShot || s.kind === 'relay') continue;
    if (s.status === 'permission') out.push([`perm:${s.id}:${s.pending?.requestId}`, `${s.title}: needs permission`, 'Answer it in Dev Cockpit.']);
    else if (s.status === 'waiting' && s.live) out.push([`wait:${s.id}:${s.updatedAt}`, `${s.title}: waiting for your answer`, 'Answer it in Dev Cockpit.']);
    else if (s.status === 'working' && s.live && Date.now() - Date.parse(s.updatedAt) > 30 * 60_000)
      out.push([`stuck:${s.id}:${s.updatedAt}`, `${s.title}: no progress for 30 min`, 'Check it in Dev Cockpit.']);
  }
  for (const e of queue) if (['FAILED', 'NO_RUN', 'INSTALLER_MISSING'].includes(e.status))
    out.push([`ci:${e.ticket}:${e.status}:${e.package?.number ?? ''}`, `${e.ticket}: ${e.status === 'FAILED' ? 'build failed' : e.status.toLowerCase().replace('_', ' ')}`, '']);
  return out;
}
