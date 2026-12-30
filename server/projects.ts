// Projects and ideas: longer work (Shift4, RFID, a demo) or work without a ticket yet, kept in data\projects.json.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { readJson } from './core.ts';

export interface Project {
  id: string; name: string; kind: 'project' | 'idea'; status: 'active' | 'paused' | 'done';
  goal?: string; tickets: string[]; vms: string[]; links: { label: string; url: string }[];
  milestones: { text: string; done: boolean }[]; questions: string[]; notes?: string; folder?: string;
  created: string; updated: string;
}

const file = (dataDir: string) => path.join(dataDir, 'projects.json');

export function readProjects(dataDir: string): { at: string; items: Project[]; error?: string } {
  const r = readJson<Project[]>(file(dataDir));
  const at = new Date().toISOString();
  if (r.error) return { at, items: [], error: r.error };
  const items = (r.value ?? []).slice().sort((a, b) => Number(a.status === 'done') - Number(b.status === 'done') || b.updated.localeCompare(a.updated));
  return { at, items };
}

function write(dataDir: string, list: Project[]) {
  const f = file(dataDir), tmp = `${f}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(list, null, 2));
  fs.renameSync(tmp, f);
}

const text = (v: unknown, max: number, name: string, required = false) => {
  const s = typeof v === 'string' ? v.trim() : '';
  if (required && !s) throw new Error(`${name} is required.`);
  if (s.length > max) throw new Error(`${name} is too long (max ${max}).`);
  return s;
};
const list = (v: unknown, max: number, each: number, name: string) => {
  const a = (Array.isArray(v) ? v : []).map(x => text(x, each, name)).filter(Boolean);
  if (a.length > max) throw new Error(`At most ${max} ${name}.`);
  return a;
};

/** Validates a project from the form; links must be http(s), tickets RPI-n. */
export function cleanProject(p: Record<string, unknown>, folders: string[]): Omit<Project, 'id' | 'created' | 'updated'> {
  const kind = p.kind === 'idea' ? 'idea' : 'project';
  const status = ['active', 'paused', 'done'].includes(String(p.status)) ? p.status as Project['status'] : 'active';
  const tickets = list(p.tickets, 40, 12, 'tickets').map(t => t.toUpperCase().replace(/^(\d+)$/, 'RPI-$1'));
  const bad = tickets.find(t => !/^[A-Z]+-\d{1,6}$/.test(t));
  if (bad) throw new Error(`Not a ticket key: ${bad}`);
  const vms = list(p.vms, 20, 32, 'VMs');
  if (vms.some(v => !/^[A-Za-z0-9-]{2,32}$/.test(v))) throw new Error('A VM name is not valid.');
  const links = (Array.isArray(p.links) ? p.links : []).slice(0, 30).map((l: any) => {
    const url = text(l?.url, 500, 'link'), label = text(l?.label, 80, 'link label') || url;
    if (!/^https?:\/\/\S+$/i.test(url)) throw new Error(`Links must start with http:// or https:// (${url.slice(0, 60)}).`);
    return { label, url };
  });
  const milestones = (Array.isArray(p.milestones) ? p.milestones : []).slice(0, 40)
    .map((m: any) => ({ text: text(m?.text, 200, 'milestone'), done: m?.done === true })).filter(m => m.text);
  const folder = text(p.folder, 400, 'folder');
  if (folder && !folders.some(f => path.resolve(f).toLowerCase() === path.resolve(folder).toLowerCase())) throw new Error('Pick a folder from the list.');
  return {
    name: text(p.name, 80, 'Name', true), kind, status, goal: text(p.goal, 1000, 'Goal'), tickets, vms, links, milestones,
    questions: list(p.questions, 30, 300, 'questions'), notes: text(p.notes, 4000, 'Notes'), folder: folder || undefined,
  };
}

export function saveProject(dataDir: string, p: Record<string, unknown>, folders: string[]): Project {
  const r = readJson<Project[]>(file(dataDir));
  if (r.error) throw new Error(r.error);
  const all = r.value ?? [], at = new Date().toISOString(), clean = cleanProject(p, folders);
  const id = typeof p.id === 'string' && p.id ? p.id : '';
  if (id) {
    const i = all.findIndex(x => x.id === id);
    if (i < 0) throw new Error('No such project.');
    all[i] = { ...all[i], ...clean, updated: at };
    write(dataDir, all);
    return all[i];
  }
  if (all.length >= 200) throw new Error('Too many projects.');
  const made: Project = { id: crypto.randomUUID(), ...clean, created: at, updated: at };
  write(dataDir, [...all, made]);
  return made;
}

export function deleteProject(dataDir: string, id: string) {
  const r = readJson<Project[]>(file(dataDir));
  if (r.error) throw new Error(r.error);
  const all = r.value ?? [];
  if (!all.some(x => x.id === id)) throw new Error('No such project.');
  write(dataDir, all.filter(x => x.id !== id));
}

/** One milestone ticked or unticked from the card. */
export function toggleMilestone(dataDir: string, id: string, index: number) {
  const r = readJson<Project[]>(file(dataDir));
  if (r.error) throw new Error(r.error);
  const all = r.value ?? [], p = all.find(x => x.id === id);
  if (!p?.milestones[index]) throw new Error('No such milestone.');
  p.milestones[index].done = !p.milestones[index].done;
  p.updated = new Date().toISOString();
  write(dataDir, all);
}
