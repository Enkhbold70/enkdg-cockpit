// What a ticket waits on outside itself: another ticket's PR to merge, a reply, a build. Kept in data\waits.json.
import fs from 'node:fs';
import path from 'node:path';
import { readJson } from './core.ts';

export interface Wait { on?: string; pr?: string; why: string; added: string }
type Waits = Record<string, Wait[]>;

const file = (dataDir: string) => path.join(dataDir, 'waits.json');

export function readWaits(dataDir: string): { at: string; items: Waits; error?: string } {
  const r = readJson<Waits>(file(dataDir));
  return { at: new Date().toISOString(), items: r.value ?? {}, ...(r.error ? { error: r.error } : {}) };
}

function write(dataDir: string, w: Waits) {
  const f = file(dataDir);
  fs.writeFileSync(`${f}.tmp`, JSON.stringify(w, null, 2));
  fs.renameSync(`${f}.tmp`, f);
}

function load(dataDir: string): Waits {
  const r = readJson<Waits>(file(dataDir));
  if (r.error) throw new Error(r.error);
  return r.value ?? {};
}

const KEY = /^[A-Z]+-\d{1,6}$/;
const norm = (v: unknown) => String(v ?? '').trim().toUpperCase().replace(/^(\d+)$/, 'RPI-$1');

export function addWait(dataDir: string, p: Record<string, unknown>): Wait {
  const ticket = norm(p.ticket);
  if (!KEY.test(ticket)) throw new Error('ticket is not valid.');
  const on = p.on ? norm(p.on) : undefined;
  if (on && !KEY.test(on)) throw new Error('The linked ticket must be a ticket key.');
  if (on === ticket) throw new Error('A ticket cannot link to itself.');
  const pr = String(p.pr ?? '').trim() || undefined;
  if (pr && !/^[\w.-]{1,100}#\d{1,6}$/.test(pr)) throw new Error('PR must look like repo#123.');
  // The note is optional: which side waits on which is worked out from PR and build state in the page.
  const why = String(p.why ?? '').trim();
  if (why.length > 500) throw new Error('Note is too long (max 500).');
  if (!on && !pr) throw new Error('Name the ticket or PR it is linked to.');
  const all = load(dataDir), list = all[ticket] ?? [];
  if (list.length >= 10) throw new Error('Too many waits on one ticket.');
  const w: Wait = { ...(on ? { on } : {}), ...(pr ? { pr } : {}), why, added: new Date().toISOString() };
  all[ticket] = [...list, w];
  write(dataDir, all);
  return w;
}

export function removeWait(dataDir: string, ticket: string, index: number) {
  const all = load(dataDir), key = norm(ticket), list = all[key] ?? [];
  if (!list[index]) throw new Error('No such wait.');
  list.splice(index, 1);
  if (list.length) all[key] = list; else delete all[key];
  write(dataDir, all);
}
