// One PR in depth for the review screen: what it changes (files and diff), its reviews and comments.
// Read-only: gh pr view and gh pr diff. Only PRs the cockpit already lists (mine or requested of me) are read.
import { type Config, run } from './core.ts';

export interface DiffFile { file: string; lines: string[]; truncated: boolean }

/** https://github.com/<owner>/<repo>/pull/<n>, nothing else. */
export function parsePrUrl(url: string) {
  const m = /^https:\/\/github\.com\/([\w.-]{1,60})\/([\w.-]{1,80})\/pull\/(\d{1,6})$/.exec(url);
  if (!m) throw new Error('Not a GitHub pull request URL.');
  return { owner: m[1], repo: m[2], number: Number(m[3]), pr: `${m[2]}#${m[3]}` };
}

/** A unified diff split per file, at most maxLines lines each. */
export function splitDiff(text: string, maxLines = 800): DiffFile[] {
  const out: DiffFile[] = [];
  let cur: DiffFile | null = null;
  for (const l of text.split(/\r?\n/)) {
    const m = /^diff --git a\/(.+?) b\/(.+)$/.exec(l);
    if (m) { cur = { file: m[2], lines: [], truncated: false }; out.push(cur); continue; }
    if (!cur || /^(index |--- |\+\+\+ |new file mode|deleted file mode|similarity index|rename (from|to) )/.test(l)) continue;
    if (cur.lines.length >= maxLines) { cur.truncated = true; continue; }
    cur.lines.push(l);
  }
  return out;
}

export async function prDetail(cfg: Config, url: string, known: (pr: string) => boolean) {
  const p = parsePrUrl(url);
  if (!known(p.pr)) throw new Error(`${p.pr} is not among my PRs or my review requests.`);
  const fields = 'title,author,state,isDraft,baseRefName,headRefName,headRefOid,additions,deletions,changedFiles,body,reviewDecision,files,reviews,comments,url,mergeable';
  const [view, diff] = await Promise.all([
    run(cfg.ghExe, ['pr', 'view', url, '--json', fields], { timeoutMs: 60_000 }),
    run(cfg.ghExe, ['pr', 'diff', url], { timeoutMs: 60_000 }),
  ]);
  if (view.code) throw new Error(`gh pr view: ${(view.err || view.out).trim().slice(0, 300)}`);
  const v = JSON.parse(view.out);
  const text = diff.code ? '' : diff.out.slice(0, 1_500_000);
  return {
    pr: p.pr, url: v.url, title: v.title, author: v.author?.login, state: v.state, draft: v.isDraft, base: v.baseRefName, branch: v.headRefName,
    head: v.headRefOid, additions: v.additions, deletions: v.deletions, changedFiles: v.changedFiles, decision: v.reviewDecision, mergeable: v.mergeable,
    body: String(v.body ?? '').slice(0, 20_000),
    files: (v.files ?? []).map((f: any) => ({ path: f.path, additions: f.additions, deletions: f.deletions })),
    reviews: (v.reviews ?? []).map((r: any) => ({ author: r.author?.login, state: r.state, at: r.submittedAt, body: String(r.body ?? '').slice(0, 4000), commit: r.commit?.oid })),
    comments: (v.comments ?? []).map((c: any) => ({ author: c.author?.login, at: c.createdAt, body: String(c.body ?? '').slice(0, 4000) })),
    diff: splitDiff(text), diffError: diff.code ? (diff.err || diff.out).trim().slice(0, 300) : undefined, diffCut: diff.out.length > text.length,
  };
}
