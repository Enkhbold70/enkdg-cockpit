// One repository in depth, for the drawer: branch and upstream, changed files, recent commits, worktrees.
// Read-only: only git status, log, rev-list and worktree list run here.
import fs from 'node:fs';
import { type Config, run } from './core.ts';

export interface ChangedFile { code: string; path: string }
export interface Commit { sha: string; at: string; author: string; subject: string }
export interface Worktree { path: string; branch?: string; head?: string; locked?: boolean; prunable?: boolean; main?: boolean }

/** `git status --porcelain=v1 -b`: the branch line, then one line per changed file. */
export function parseStatus(out: string) {
  const lines = out.split(/\r?\n/).filter(Boolean);
  const head = lines[0]?.startsWith('## ') ? lines.shift()!.slice(3) : '';
  const m = /^(.+?)(?:\.\.\.(\S+))?(?: \[(.+)\])?$/.exec(head);
  const files: ChangedFile[] = lines.map(l => ({ code: l.slice(0, 2), path: l.slice(3) }));
  return { branch: m?.[1] ?? '', upstream: m?.[2], track: m?.[3], files };
}

/** `git worktree list --porcelain`: blocks separated by blank lines. */
export function parseWorktrees(out: string): Worktree[] {
  return out.split(/\r?\n\r?\n/).map(b => b.trim()).filter(Boolean).map((b, i) => {
    const w: Worktree = { path: '', main: i === 0 };
    for (const l of b.split(/\r?\n/)) {
      if (l.startsWith('worktree ')) w.path = l.slice(9);
      else if (l.startsWith('HEAD ')) w.head = l.slice(5, 13);
      else if (l.startsWith('branch ')) w.branch = l.slice(7).replace(/^refs\/heads\//, '');
      else if (l.startsWith('locked')) w.locked = true;
      else if (l.startsWith('prunable')) w.prunable = true;
    }
    return w;
  });
}

export async function repoDetail(cfg: Config, name: string) {
  const p = cfg.repos[name];
  if (!p) throw new Error(`No repository ${name}.`);
  if (!fs.existsSync(p)) throw new Error(`${name}: folder missing (${p}).`);
  const git = (...a: string[]) => run('git', ['-c', 'core.quotepath=off', '-C', p, ...a], { timeoutMs: 30_000 });
  const [st, log, wt, ab] = await Promise.all([
    git('status', '--porcelain=v1', '-b', '--untracked-files=normal'),
    git('log', '-20', '--format=%h%x1f%cI%x1f%an%x1f%s'),
    git('worktree', 'list', '--porcelain'),
    git('rev-list', '--left-right', '--count', '@{upstream}...HEAD'),
  ]);
  if (st.code) throw new Error(`${name}: ${st.err.trim().slice(0, 300)}`);
  const s = parseStatus(st.out);
  const m = /^(\d+)\s+(\d+)/.exec(ab.out.trim());
  const commits: Commit[] = log.code ? [] : log.out.split(/\r?\n/).filter(Boolean).map(l => {
    const [sha, at, author, subject] = l.split('\x1f');
    return { sha, at, author, subject };
  });
  return {
    name, path: p, branch: s.branch, upstream: s.upstream, track: s.track, behind: m ? +m[1] : undefined, ahead: m ? +m[2] : undefined,
    files: s.files.slice(0, 300), filesTotal: s.files.length, commits,
    worktrees: wt.code ? [] : parseWorktrees(wt.out), worktreeError: wt.code ? wt.err.trim().slice(0, 300) : undefined,
  };
}
