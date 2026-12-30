// Closes the terminal window of a ticket session that sits idle at its prompt.
import { run } from './core.ts';

export interface Proc { pid: number; parent: number; name: string; cmd: string }

const LIST = "Get-CimInstance Win32_Process | Where-Object { $_.Name -in 'claude.exe','cmd.exe','powershell.exe','pwsh.exe' } | ForEach-Object { [pscustomobject]@{ pid = $_.ProcessId; parent = $_.ParentProcessId; name = $_.Name; cmd = $_.CommandLine } } | ConvertTo-Json -Compress";

export async function processes(): Promise<Proc[]> {
  const r = await run('powershell', ['-NoProfile', '-NonInteractive', '-Command', LIST], { timeoutMs: 30_000 });
  if (r.code) throw new Error(`process list: ${(r.err || r.out).trim().slice(0, 200)}`);
  return r.out.trim() ? [JSON.parse(r.out)].flat() : [];
}

/**
 * What to end for this ticket's window: the claude process named `-n KEY`, and the launcher PowerShell above it
 * (Start-Ticket / Open-ClaudeWindow run `powershell -NoExit -File <KEY>.launch.ps1`), so the tab closes too.
 * Anything else (a terminal you opened yourself) is left; only the claude process is ended then.
 */
export function windowTree(list: Proc[], pid: number, ticket: string): { claude: Proc; root: Proc } {
  const claude = list.find(p => p.pid === pid && p.name === 'claude.exe');
  if (!claude) throw new Error(`PID ${pid} is no longer a Claude process.`);
  const named = new RegExp(`\\s-n\\s+'?"?(close-)?${ticket}\\b`, 'i');
  if (!named.test(claude.cmd ?? '')) throw new Error(`PID ${pid} is not ${ticket}'s session.`);
  let root = claude, cur: Proc | undefined = claude;
  for (let i = 0; i < 3 && cur; i++) {
    cur = list.find(p => p.pid === cur!.parent);
    if (!cur) break;
    if (/powershell|pwsh/i.test(cur.name) && /-NoExit/i.test(cur.cmd ?? '') && /\.launch\.ps1/i.test(cur.cmd ?? '')) { root = cur; break; }
    if (!/cmd\.exe/i.test(cur.name)) break;   // the npm claude.cmd shim sits between them
  }
  return { claude, root };
}

export async function closeWindow(pid: number, ticket: string, list?: Proc[]) {
  const { claude, root } = windowTree(list ?? await processes(), pid, ticket);
  const r = await run('taskkill', ['/PID', String(root.pid), '/T', '/F'], { timeoutMs: 20_000 });
  if (r.code) throw new Error(`taskkill: ${(r.err || r.out).trim().slice(0, 200)}`);
  return { pid: claude.pid, closed: root === claude ? 'claude process' : 'terminal tab' };
}
