// One lab VM in depth, for the card drawer: lease, manifests that name it, lab operations from the
// ticket audits, and its Hyper-V checkpoints. Read-only; the checkpoint query never changes the host.
import fs from 'node:fs';
import path from 'node:path';
import { type Config, run } from './core.ts';

const NAME = /^[\w.-]{1,40}$/;
const AUDIT_DAYS = 90;
const AUDIT_BYTES = 512 * 1024;

export interface VmOperation { ticket: string; at?: string; text: string }

/** Lines in the ticket audits (TicketLogs\<KEY>.md) that name the VM, newest first. */
export function vmOperations(cfg: Config, vm: string, limit = 60): VmOperation[] {
  if (!NAME.test(vm)) throw new Error('Bad VM name.');
  const word = new RegExp(`(^|[^\\w-])${vm.replace(/[.-]/g, '\\$&')}([^\\w-]|$)`, 'i');
  const since = Date.now() - AUDIT_DAYS * 86400_000;
  const out: (VmOperation & { order: number })[] = [];
  let files: string[] = [];
  try { files = fs.readdirSync(cfg.ticketLogs).filter(f => /^[A-Z]+-\d+\.md$/.test(f)); } catch { return []; }
  for (const f of files) {
    const file = path.join(cfg.ticketLogs, f);
    const st = fs.statSync(file);
    if (st.mtimeMs < since) continue;
    const text = readTail(file, AUDIT_BYTES);
    const ticket = f.replace(/\.md$/, '');
    // A line without its own time takes the last time written above it (heading or entry).
    let last: string | undefined;
    text.split(/\r?\n/).forEach((line, i) => {
      const h = stamp(line);
      if (h && (!last || h >= last)) last = h;
      if (!word.test(line) || /^#+\s/.test(line)) return;
      out.push({ ticket, at: h ?? last, text: line.replace(/^\s*[-*|]\s*/, '').trim().slice(0, 400), order: st.mtimeMs + i });
    });
  }
  out.sort((a, b) => (Date.parse(b.at ?? '') || 0) - (Date.parse(a.at ?? '') || 0) || b.order - a.order);
  return out.slice(0, limit).map(({ order, ...o }) => o);
}

/** The first date-time on a line: ISO (2026-12-29T23:02Z) or "2026-12-29 14:49:41 -08:00". */
export function stamp(line: string): string | undefined {
  const m = /(\d{4}-\d\d-\d\d)[T ](\d\d:\d\d(?::\d\d)?)(Z| ?[+-]\d\d:\d\d)?/.exec(line);
  if (!m) return undefined;
  const d = new Date(`${m[1]}T${m[2].length === 5 ? `${m[2]}:00` : m[2]}${(m[3] ?? '').trim()}`);
  return isNaN(+d) ? undefined : d.toISOString();
}

function readTail(file: string, bytes: number): string {
  const fd = fs.openSync(file, 'r');
  try {
    const size = fs.fstatSync(fd).size, len = Math.min(size, bytes), buf = Buffer.alloc(len);
    fs.readSync(fd, buf, 0, len, size - len);
    return buf.toString('utf8');
  } finally { fs.closeSync(fd); }
}

export interface Checkpoint { name: string; created?: string; parent?: string }
export interface VmHost { at: string; state?: string; current?: string; checkpoints: Checkpoint[]; error?: string }

const cache = new Map<string, VmHost>();
const CACHE_MS = 5 * 60_000;

/** Checkpoints and power state from the Hyper-V host (config.local.json hyperVHost), cached 5 minutes. */
export async function vmHostInfo(cfg: Config, vm: string, fresh = false): Promise<VmHost> {
  if (!NAME.test(vm)) throw new Error('Bad VM name.');
  const at = new Date().toISOString();
  const host = cfg.hyperVHost;
  if (!host) return { at, checkpoints: [], error: 'Set hyperVHost in config.local.json to list checkpoints.' };
  if (!NAME.test(host)) return { at, checkpoints: [], error: 'hyperVHost is not a plain host name.' };
  const hit = cache.get(vm);
  if (hit && !fresh && Date.now() - Date.parse(hit.at) < CACHE_MS) return hit;
  const script = `& { param($h, $n)
    $ErrorActionPreference = 'Stop'
    $r = Invoke-Command -ComputerName $h -ArgumentList $n -ScriptBlock { param($n)
      $v = Get-VM -Name $n
      [pscustomobject]@{ State = [string]$v.State; Current = $v.ParentSnapshotName
        Checkpoints = @(Get-VMSnapshot -VMName $n | Sort-Object CreationTime -Descending | ForEach-Object {
          [pscustomobject]@{ name = $_.Name; created = $_.CreationTime.ToUniversalTime().ToString('o'); parent = $_.ParentSnapshotName } }) } }
    $r | Select-Object State, Current, Checkpoints | ConvertTo-Json -Depth 4 -Compress } '${host}' '${vm}'`;
  const r = await run('powershell', ['-NoProfile', '-NonInteractive', '-Command', script], { timeoutMs: 60_000 });
  let info: VmHost;
  try {
    if (r.code) throw new Error((r.err || r.out).trim().split('\n')[0] || `exit code ${r.code}`);
    const v = JSON.parse(r.out);
    info = { at, state: v.State, current: v.Current ?? undefined, checkpoints: [v.Checkpoints ?? []].flat() };
  } catch (e: any) {
    info = { at, checkpoints: [], error: `Checkpoints unavailable: ${String(e.message).slice(0, 300)}` };
  }
  cache.set(vm, info);
  return info;
}
