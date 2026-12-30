// Hosts the CI relay inside the cockpit: "/ci-relay tick" as a headless session when the queue has an
// actionable entry, instead of a terminal window with a /loop. The skill itself still decides every step.
import fs from 'node:fs';
import path from 'node:path';
import { readJson, type Config } from './core.ts';
import { readQueue, readRelay, readStop } from './readers.ts';
import type { SessionHost } from './sessions.ts';

export interface RelayHostState { enabled: boolean; sessionId?: string; lastTick?: string; lastSkip?: string; lastSkipAt?: string }
export interface RelayCtx {
  cfg: Config; host: SessionHost; dataDir: string;
  /** A terminal /ci-relay window, if one is open. */
  terminal?: () => { pid: number } | undefined;
}

export const TICK_MINUTES = 10;
const file = (dataDir: string) => path.join(dataDir, 'relay-host.json');

export function readRelayHost(dataDir: string): RelayHostState {
  const r = readJson<RelayHostState>(file(dataDir));
  if (r.error) throw new Error(r.error);
  return { enabled: false, ...(r.value ?? {}) };
}
export function writeRelayHost(dataDir: string, s: RelayHostState) {
  const f = file(dataDir), tmp = `${f}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(s, null, 2));
  fs.renameSync(tmp, f);
}

/** The hosted relay session this cockpit owns, if it still exists. */
export function hostedRelay(ctx: RelayCtx, st = readRelayHost(ctx.dataDir)) {
  return st.sessionId ? ctx.host.sessions.find(s => s.id === st.sessionId) : undefined;
}

/**
 * One scheduler step. Starts or resumes the hosted relay session with "/ci-relay tick" when every guard holds;
 * otherwise returns why it waited. `force` skips only the interval (the "Run a tick now" button), never a guard.
 */
export function relayStep(ctx: RelayCtx, force = false, now = Date.now()): { ticked?: string; skip?: string } {
  const st = readRelayHost(ctx.dataDir);
  const skip = (why: string) => {
    if (st.lastSkip !== why) writeRelayHost(ctx.dataDir, { ...st, lastSkip: why, lastSkipAt: new Date(now).toISOString() });
    return { skip: why };
  };
  if (!st.enabled && !force) return { skip: 'off' };
  if (readStop(ctx.cfg).set) return skip('bugfix-agent.STOP is set');
  const term = ctx.terminal?.();
  if (term) return skip(`a terminal /ci-relay window is open (PID ${term.pid})`);
  const mine = hostedRelay(ctx, st);
  if (mine && ctx.host.isLive(mine)) return skip('a tick is running');
  const q = readQueue(ctx.cfg);
  if (q.error) return skip(`CI queue unreadable: ${q.error}`);
  const work = q.items.filter(e => e.actionable);
  if (!work.length) return skip('nothing actionable');
  if (!force && st.lastTick && now - Date.parse(st.lastTick) < TICK_MINUTES * 60_000) return skip('waiting for the next 10-minute tick');
  const hb: any = readRelay(ctx.cfg);
  if (hb.error) return skip(`relay heartbeat unreadable: ${hb.error}`);
  // Only one relay: a fresh heartbeat from another session means someone else holds the role.
  const ours = !!mine && hb.alive && hb.session === mine.claudeSessionId;
  if (hb.alive && !ours) return skip(`another relay is alive (heartbeat ${hb.ageMinutes} min ago)`);
  if (ctx.host.liveCount() >= ctx.cfg.maxLive) return skip('no free session slot');
  const tickedAt = new Date(now).toISOString();
  // Same session while its heartbeat is fresh (the skill refuses a second session within 15 min); else a fresh one.
  if (mine && ours) {
    ctx.host.send(mine.id, '/ci-relay tick');
    writeRelayHost(ctx.dataDir, { ...st, lastTick: tickedAt, lastSkip: undefined });
    return { ticked: mine.id };
  }
  const m = ctx.cfg.models.relay ?? ctx.cfg.models.default;
  const s = ctx.host.start({ kind: 'relay', title: 'ci-relay', subject: 'relay', cwd: ctx.cfg.devRoot, model: m.model, effort: m.effort,
    prompt: '/ci-relay tick', oneShot: true, permissionMode: m.permissionMode });
  writeRelayHost(ctx.dataDir, { ...st, sessionId: s.id, lastTick: tickedAt, lastSkip: undefined });
  return { ticked: s.id };
}
