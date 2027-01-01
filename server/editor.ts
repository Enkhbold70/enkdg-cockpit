// Phase 6: edit skills, agents, rules and docs (Markdown only) with diff -> check -> save.
// Never settings, hooks, config, tools or state: those hold permissions, safety checks or credentials.
// Each save keeps the old file under data\backups and is logged; the file's BOM and line endings are kept.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import type { Config } from './core.ts';

const MAX = 400_000;
/** Editable roots under C:\dev\.claude, plus the workspace CLAUDE.md. */
export function editRoots(cfg: Config) {
  const claude = path.dirname(cfg.stateDir);
  return {
    claude,
    dirs: ['skills', 'agents', 'rules', 'docs', 'commands'].map(d => path.join(claude, d)),
    files: [path.join(cfg.devRoot, 'CLAUDE.md')],
  };
}
/** The absolute path of an editable file, or an error: Markdown under an editable root, no links, no escapes. */
export function editablePath(cfg: Config, file: string): string {
  const abs = path.resolve(file);
  const r = editRoots(cfg);
  const inRoot = r.dirs.some(d => abs.toLowerCase().startsWith(d.toLowerCase() + path.sep)) || r.files.some(f => f.toLowerCase() === abs.toLowerCase());
  if (!inRoot) throw new Error('Only Markdown under .claude\\skills, agents, rules, docs, commands, or C:\\dev\\CLAUDE.md can be edited here.');
  if (!/\.md$/i.test(abs)) throw new Error('Only Markdown files can be edited here.');
  if (!fs.existsSync(abs)) throw new Error('No such file (new files are created in your editor).');
  if (fs.lstatSync(abs).isSymbolicLink()) throw new Error('Links are not edited here.');
  return abs;
}

const hash = (b: Buffer) => crypto.createHash('sha256').update(b).digest('hex').slice(0, 16);
export function readEditable(cfg: Config, file: string) {
  const abs = editablePath(cfg, file), buf = fs.readFileSync(abs);
  if (buf.length > MAX) throw new Error('File too large to edit here.');
  const bom = buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf;
  const raw = buf.toString('utf8', bom ? 3 : 0);
  return { path: abs, text: raw.replace(/\r\n/g, '\n'), hash: hash(buf), bom, eol: raw.includes('\r\n') ? 'CRLF' : 'LF', size: buf.length };
}

/** Line diff: common head and tail trimmed, the middle by LCS when small, else shown as replaced. */
export function lineDiff(a: string, b: string): { op: ' ' | '-' | '+'; text: string }[] {
  const x = a.split('\n'), y = b.split('\n');
  let s = 0; while (s < x.length && s < y.length && x[s] === y[s]) s++;
  let e = 0; while (e < x.length - s && e < y.length - s && x[x.length - 1 - e] === y[y.length - 1 - e]) e++;
  const xm = x.slice(s, x.length - e), ym = y.slice(s, y.length - e);
  const out: { op: ' ' | '-' | '+'; text: string }[] = x.slice(Math.max(0, s - 3), s).map(t => ({ op: ' ', text: t }));
  if (xm.length * ym.length <= 4_000_000) {
    const L = Array.from({ length: xm.length + 1 }, () => new Uint32Array(ym.length + 1));
    for (let i = xm.length - 1; i >= 0; i--) for (let j = ym.length - 1; j >= 0; j--)
      L[i][j] = xm[i] === ym[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
    let i = 0, j = 0;
    while (i < xm.length || j < ym.length) {
      if (i < xm.length && j < ym.length && xm[i] === ym[j]) { out.push({ op: ' ', text: xm[i] }); i++; j++; }
      else if (j < ym.length && (i >= xm.length || L[i][j + 1] > L[i + 1][j])) out.push({ op: '+', text: ym[j++] });
      else out.push({ op: '-', text: xm[i++] });
    }
  } else out.push(...xm.map(t => ({ op: '-' as const, text: t })), ...ym.map(t => ({ op: '+' as const, text: t })));
  out.push(...x.slice(x.length - e, Math.min(x.length, x.length - e + 3)).map(t => ({ op: ' ' as const, text: t })));
  return out;
}

/** The checks a save must pass (problems) and things worth a look (notes). */
export function checkEdit(cfg: Config, file: string, text: string, baseHash: string) {
  const cur = readEditable(cfg, file);
  const problems: string[] = [], notes: string[] = [];
  if (cur.hash !== baseHash) problems.push('The file changed on disk since you opened it: reload it first.');
  if (text.length > MAX) problems.push('Too large.');
  if (text === cur.text) problems.push('No change.');
  const isSkill = /[\\/]skills[\\/][^\\/]+[\\/]SKILL\.md$/i.test(cur.path), isAgent = /[\\/]agents[\\/][^\\/]+\.md$/i.test(cur.path);
  if (isSkill || isAgent) {
    const fm = /^---\n([\s\S]*?)\n---\n/.exec(text);
    if (!fm) problems.push('Front matter (--- name / description ---) is missing at the top.');
    else {
      if (!/^name:\s*\S/m.test(fm[1])) problems.push('Front matter has no name.');
      if (!/^description:\s*\S/m.test(fm[1])) problems.push('Front matter has no description.');
    }
    if (cur.bom) notes.push('The file has a BOM; skills and agents should not (it is kept as is).');
  }
  if (/[\u0400-\u04FF]/.test(text) && !/[\u0400-\u04FF]/.test(cur.text)) problems.push('Cyrillic text added: authored rules and skills are English only.');
  if (/\t/.test(text) && !/\t/.test(cur.text)) notes.push('Tabs added.');
  if (/(api[_-]?key|token|password|secret)\s*[:=]\s*\S{8,}/i.test(text) && !/(api[_-]?key|token|password|secret)\s*[:=]\s*\S{8,}/i.test(cur.text))
    problems.push('Looks like a credential was added; keep secrets out of these files.');
  const diff = lineDiff(cur.text, text);
  return { ok: !problems.length, problems, notes, diff, added: diff.filter(d => d.op === '+').length, removed: diff.filter(d => d.op === '-').length,
    bom: cur.bom, eol: cur.eol };
}

/** Saves after the checks pass: old file to data\backups\<time>\..., same BOM and line endings, one log line. */
export function saveEdit(cfg: Config, dataDir: string, file: string, text: string, baseHash: string) {
  const c = checkEdit(cfg, file, text, baseHash);
  if (!c.ok) throw new Error(c.problems.join(' '));
  const cur = readEditable(cfg, file);
  const rel = path.relative(path.dirname(cfg.devRoot), cur.path).replace(/[:]/g, '');
  const backup = path.join(dataDir, 'backups', new Date().toISOString().replace(/[:.]/g, '-'), rel);
  fs.mkdirSync(path.dirname(backup), { recursive: true });
  fs.copyFileSync(cur.path, backup);
  const body = (cur.eol === 'CRLF' ? text.replace(/\n/g, '\r\n') : text);
  const tmp = cur.path + '.enkdg-tmp';
  fs.writeFileSync(tmp, Buffer.concat([cur.bom ? Buffer.from([0xef, 0xbb, 0xbf]) : Buffer.alloc(0), Buffer.from(body, 'utf8')]));
  fs.renameSync(tmp, cur.path);
  fs.appendFileSync(path.join(dataDir, 'edits.jsonl'), JSON.stringify({ at: new Date().toISOString(), file: cur.path, backup, added: c.added, removed: c.removed }) + '\n');
  return { file: cur.path, backup, added: c.added, removed: c.removed };
}
