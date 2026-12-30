// Reachability of the services the cockpit reads: one row of dots, so an outage reads as an outage, not as data.
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, run, type Config } from './core.ts';

export interface HealthItem { name: string; ok: boolean | null; detail: string; ms?: number; lastOk?: string; downSince?: string }
const now = () => new Date().toISOString();

/** Network failures from gh, PowerShell or fetch, reduced to what they mean. */
export function isNetworkError(text: string): boolean {
  return /error connecting to|could not resolve|no such host|ENOTFOUND|EAI_AGAIN|ECONNREFUSED|ECONNRESET|ETIMEDOUT|timed out|unable to connect|network is unreachable|remote name could not be resolved|check your internet connection/i.test(text);
}

/** First meaningful line of an error: drops PowerShell's "At C:\...ps1:37 char:30" trailer and the stack. */
export function shortError(text: string, max = 160): string {
  const first = String(text ?? '').split(/\r?\n/).map(l => l.trim()).find(l => l && !/^(At |\+ |CategoryInfo|FullyQualifiedErrorId)/.test(l)) ?? '';
  const cut = first.replace(/\s+At [A-Z]:\\.*$/i, '').trim();
  return cut.length > max ? `${cut.slice(0, max - 1)}…` : cut;
}

async function timed<T>(fn: () => Promise<T>): Promise<{ v?: T; e?: string; ms: number }> {
  const t = Date.now();
  try { return { v: await fn(), ms: Date.now() - t }; } catch (e: any) { return { e: e?.cause?.code ? `${e.message} (${e.cause.code})` : e?.message ?? String(e), ms: Date.now() - t }; }
}

/** Any HTTP answer means the host is up; an untrusted internal certificate also means it answered. */
async function probeUrl(url: string): Promise<{ ok: boolean; detail: string }> {
  try {
    const r = await fetch(url, { method: 'HEAD', signal: AbortSignal.timeout(10_000), redirect: 'manual' });
    return { ok: true, detail: `HTTP ${r.status}` };
  } catch (e: any) {
    const code = e?.cause?.code ?? '';
    if (/CERT|SELF_SIGNED|UNABLE_TO_VERIFY/i.test(code)) return { ok: true, detail: 'answered (internal certificate)' };
    return { ok: false, detail: shortError(code ? `${e.message} (${code})` : e?.message ?? String(e)) };
  }
}

/** A UNC path can hang for a minute when the share is gone; give up after 8 s. */
function probePath(p: string): Promise<{ ok: boolean; detail: string }> {
  return Promise.race([
    fs.promises.access(p).then(() => ({ ok: true, detail: 'reachable' }), (e: any) => ({ ok: false, detail: shortError(e.code ?? e.message) })),
    new Promise<{ ok: boolean; detail: string }>(res => setTimeout(() => res({ ok: false, detail: 'no answer in 8 s' }), 8_000)),
  ]);
}

export const jiraScript = path.join(ROOT, 'scripts', 'Get-Jira.ps1');

export async function readHealth(cfg: Config, prev?: HealthItem[]): Promise<{ at: string; items: HealthItem[] }> {
  const checks: Promise<HealthItem>[] = [];
  checks.push(timed(() => run(cfg.ghExe, ['api', 'rate_limit', '--jq', '.resources.core.remaining'], { timeoutMs: 20_000 })).then(r => {
    const out = r.v ? `${r.v.err}\n${r.v.out}` : r.e ?? '';
    const ok = !!r.v && r.v.code === 0;
    return { name: 'GitHub', ok, ms: r.ms, detail: ok ? `API calls left this hour: ${r.v!.out.trim()}` : isNetworkError(out) ? 'unreachable (network)' : shortError(out) || 'gh failed' };
  }));
  if (cfg.jiraSite) {
    checks.push(timed(() => run('powershell', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', jiraScript, '-Site', cfg.jiraSite!, '-Probe'], { timeoutMs: 30_000 })).then(r => {
      let j: any = null;
      try { j = JSON.parse(r.v?.out.slice(r.v.out.indexOf('{')) ?? ''); } catch { /* reported below */ }
      if (j?.setup === false) return { name: 'Jira', ok: null, ms: r.ms, detail: 'not set up: run scripts\\Set-JiraToken.ps1' };
      const out = r.v ? `${r.v.err}\n${r.v.out}` : r.e ?? '';
      const ok = !!j?.ok;
      return { name: 'Jira', ok, ms: r.ms, detail: ok ? `signed in as ${j.user}` : isNetworkError(out) ? 'unreachable (network)' : shortError(j?.error ?? out) || 'failed' };
    }));
  }
  for (const h of cfg.health ?? []) {
    const probe = h.url ? probeUrl(h.url) : h.path ? probePath(h.path) : Promise.resolve({ ok: false, detail: 'no url or path' });
    checks.push(timed(() => probe).then(r => ({ name: h.name, ok: r.v?.ok ?? false, ms: r.ms, detail: r.v?.detail ?? r.e ?? '' })));
  }
  const items = await Promise.all(checks);
  const at = now();
  for (const i of items) {
    const p = prev?.find(x => x.name === i.name);
    if (i.ok) i.lastOk = at;
    else {
      i.lastOk = p?.lastOk;
      if (i.ok === false) i.downSince = p?.ok === false ? p.downSince ?? p.lastOk ?? at : at;
    }
  }
  return { at, items };
}
