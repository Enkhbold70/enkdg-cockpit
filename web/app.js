// Dev Cockpit (read-only). All data is rendered with textContent, never as HTML.
'use strict';

let S = null, token = '', live = false;
const $ = id => document.getElementById(id);

// ---------------------------------------------------------------- helpers
const ICONS = {
  home: ['M3 10.5 12 3l9 7.5V21H3z', 'M9 21v-6h6v6'],
  alert: ['M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z', 'M12 9v4', 'M12 17h.01'],
  ticket: ['M3 7a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v3a2 2 0 0 0 0 4v3a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-3a2 2 0 0 0 0-4z', 'M13 5v2', 'M13 11v2', 'M13 17v2'],
  ci: ['M6 3v12', 'M18 9a3 3 0 1 0 0-6 3 3 0 0 0 0 6z', 'M6 21a3 3 0 1 0 0-6 3 3 0 0 0 0 6z', 'M18 9a9 9 0 0 1-9 9'],
  pr: ['M18 21a3 3 0 1 0 0-6 3 3 0 0 0 0 6z', 'M6 9a3 3 0 1 0 0-6 3 3 0 0 0 0 6z', 'M6 9v12', 'M13 6h3a2 2 0 0 1 2 2v7'],
  server: ['M4 3h16v8H4z', 'M4 13h16v8H4z', 'M8 7h.01', 'M8 17h.01'],
  clock: ['M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z', 'M12 6v6l4 2'],
  folder: ['M4 20h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.93a2 2 0 0 1-1.66-.9l-.82-1.2A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13c0 1.1.9 2 2 2z'],
  check: ['M20 6 9 17l-5-5'],
  x: ['M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z', 'M15 9l-6 6', 'M9 9l6 6'],
  chevron: ['M9 18l6-6-6-6'],
  sun: ['M12 17a5 5 0 1 0 0-10 5 5 0 0 0 0 10z', 'M12 1v2', 'M12 21v2', 'M4.22 4.22l1.42 1.42', 'M18.36 18.36l1.42 1.42', 'M1 12h2', 'M21 12h2', 'M4.22 19.78l1.42-1.42', 'M18.36 5.64l1.42-1.42'],
  moon: ['M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z'],
  stop: ['M7.86 2h8.28L22 7.86v8.28L16.14 22H7.86L2 16.14V7.86z', 'M9 9h6v6H9z'],
  pulse: ['M22 12h-4l-3 9L9 3l-3 9H2'],
};
function icon(name) {
  const NS = 'http://www.w3.org/2000/svg', s = document.createElementNS(NS, 'svg');
  s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('class', 'i'); s.setAttribute('aria-hidden', 'true');
  for (const d of ICONS[name] || []) { const p = document.createElementNS(NS, 'path'); p.setAttribute('d', d); s.append(p); }
  return s;
}
function el(tag, attrs, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') n.className = v;
    else if (k === 'style') n.style.cssText = v;
    else if (k === 'href') {
      if (/^https?:\/\//i.test(v)) { n.href = v; n.target = '_blank'; n.rel = 'noopener'; }
      else if (/^#[\w-]+$/.test(v)) n.href = v;
    } else n.setAttribute(k, v);
  }
  for (const c of kids.flat()) if (c != null && c !== false) n.append(c instanceof Node ? c : String(c));
  return n;
}
const pill = (text, cls = '', title) => el('span', { class: `pill ${cls}`, title }, text);
const dot = (cls = '') => el('span', { class: `dot ${cls}` });
const fill = (id, ...kids) => $(id).replaceChildren(...kids.flat(Infinity).filter(k => k != null && k !== false));
const errLine = sec => (sec && sec.error ? el('div', { class: 'err' }, sec.error) : null);
const skeleton = n => Array.from({ length: n }, () => el('div', { class: 'skel' }));
const empty = text => el('div', { class: 'empty' }, text);

function fmt(v) {
  if (!v) return '';
  const d = new Date(v);
  if (isNaN(d)) return String(v);
  return new Intl.DateTimeFormat('en-US', { timeZone: S?.timeZone || undefined, month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }).format(d);
}
function ago(v) {
  const m = (Date.now() - new Date(v).getTime()) / 60000;
  if (!isFinite(m)) return '';
  if (m < 0) return `in ${Math.round(-m)} min`;
  if (m < 1) return 'just now';
  if (m < 60) return `${Math.round(m)} min ago`;
  if (m < 48 * 60) return `${Math.round(m / 60)} h ago`;
  return `${Math.round(m / 1440)} d ago`;
}
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

// ---------------------------------------------------------------- derived data
function derive() {
  const tickets = S.tickets?.items || [];
  const isIdle = t => t.status !== 'active' || (t.idleHours ?? 0) >= 24;
  const queue = S.queue?.items || [];
  const prsMine = S.prs?.items?.mine || [];
  const vms = S.vms?.items || [];
  return {
    active: tickets.filter(t => !isIdle(t)),
    idle: tickets.filter(isIdle),
    queueOpen: queue.filter(e => !['DONE', 'RELEASED'].includes(e.status)),
    queueWaiting: queue.filter(e => e.actionable),
    prsMine, prsMe: prsMine.filter(p => p.WaitingOn === 'me'),
    vms, vmsFree: vms.filter(v => !v.lease && !v.busy && !(v.assigned || []).length),
    needs: S.needs || [],
    reviewWait: (S.reviews?.items?.approvals?.length || 0) + (S.reviews?.items?.held?.length || 0),
    schedBad: (S.schedules?.items || []).filter(t => !t.ok),
    reposDirty: (S.repos?.items || []).filter(r => r.dirty || r.error),
  };
}

// ---------------------------------------------------------------- sections
function renderNav(d) {
  const red = d.needs.some(n => n.level === 'red');
  const items = [
    ['overview', 'home', 'Overview', d.needs.length, red ? 'bad' : d.needs.length ? 'warn' : ''],
    ['tickets', 'ticket', 'Tickets', d.active.length, ''],
    ['ci', 'ci', 'CI queue', d.queueOpen.length, d.queueWaiting.length ? 'warn' : ''],
    ['prs', 'pr', 'Pull requests', d.prsMine.length, d.prsMe.length ? 'warn' : ''],
    ['reviews', 'check', 'Code review', d.reviewWait || '', d.reviewWait ? 'warn' : ''],
    ['schedules', 'clock', 'Schedules', d.schedBad.length || '', d.schedBad.length ? 'warn' : ''],
    ['vms', 'server', 'Lab VMs', `${d.vmsFree.length}/${d.vms.length}`, ''],
    ['repos', 'folder', 'Repositories', d.reposDirty.length || '', d.reposDirty.length ? 'warn' : ''],
  ];
  const on = view();
  fill('nav', items.map(([id, ic, label, n, cls]) =>
    el('a', { href: `#${id}`, 'data-id': id, class: id === on ? 'on' : '' }, icon(ic), label, n !== '' && n != null ? el('span', { class: `n ${cls}` }, String(n)) : null)));
}

// ---------------------------------------------------------------- views (one screen per nav entry)
const VIEWS = { overview: '', tickets: 'Tickets', ci: 'CI queue', prs: 'Pull requests', reviews: 'Code review', schedules: 'Schedules', vms: 'Lab VMs', repos: 'Repositories' };
const view = () => { const v = location.hash.slice(1); return v in VIEWS ? v : 'overview'; };
function showView() {
  const v = view();
  document.querySelectorAll('section.block').forEach(s => { s.hidden = s.id !== v; });
  $('nav').querySelectorAll('a').forEach(a => a.classList.toggle('on', a.dataset.id === v));
  window.scrollTo(0, 0);
  if (S) renderHeader();
}
window.addEventListener('hashchange', showView);

function renderStatus() {
  const r = S.relay || {};
  const relay = r.alive ? ['green', `Relay alive · ${r.ageMinutes} min`] : ['amber', r.never ? 'Relay not running' : 'Relay stale'];
  fill('status',
    el('div', { class: 'row' }, dot(S.stop?.set ? 'red' : 'green'), el('span', {}, S.stop?.set ? 'STOP is set' : 'No STOP')),
    el('div', { class: 'row', title: r.error }, dot(relay[0]), el('span', {}, relay[1])),
    el('div', { class: 'row' }, dot(live ? 'green pulse' : 'amber'), el('span', {}, live ? 'Live' : 'Reconnecting…')));
}

function renderHeader() {
  const h = Number(new Intl.DateTimeFormat('en-US', { timeZone: S.timeZone, hour: 'numeric', hourCycle: 'h23' }).format(new Date()));
  $('greeting').textContent = VIEWS[view()] || (h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening');
  $('updated').textContent = `Updated ${fmt(new Date())}${S.refreshing?.length ? ` · refreshing ${S.refreshing.join(', ')}…` : ''}`;
}

function stat(ic, label, value, sub, accent, target) {
  return el('a', { class: 'stat', href: `#${target}`, style: `--accent: var(--${accent})` },
    el('div', { class: 'k' }, icon(ic), label), el('div', { class: 'v' }, String(value)), el('div', { class: 's' }, sub));
}
function renderStats(d) {
  const red = d.needs.some(n => n.level === 'red');
  fill('stats',
    stat('ticket', 'Active tickets', d.active.length, `${d.idle.length} idle or closed`, 'brand', 'tickets'),
    stat('ci', 'CI open', d.queueOpen.length, d.queueWaiting.length ? `${d.queueWaiting.length} waiting for relay` : 'nothing waiting', d.queueWaiting.length ? 'amber' : 'blue', 'ci'),
    stat('pr', 'PRs on me', S.prs ? d.prsMe.length : '…', S.prs ? `${plural(d.prsMine.length, 'open PR')}` : 'loading', d.prsMe.length ? 'amber' : 'green', 'prs'),
    stat('server', 'VMs free', `${d.vmsFree.length}/${d.vms.length}`, 'not leased or busy', 'brand2', 'vms'),
    stat('folder', 'Repos changed', S.repos ? d.reposDirty.length : '…', S.repos ? `of ${(S.repos.items || []).length} repositories` : 'loading', d.reposDirty.length ? 'amber' : 'green', 'repos'));
}

const AREA_ICON = { STOP: 'stop', CI: 'ci', Ticket: 'ticket', PR: 'pr', Schedule: 'clock', Reader: 'alert' };
function renderNeeds(d) {
  $('needs-count').textContent = String(d.needs.length);
  $('needs-count').className = `pill ${d.needs.some(n => n.level === 'red') ? 'red' : d.needs.length ? 'amber' : 'green'}`;
  if (!d.needs.length) return fill('needs', el('li', { class: 'ok' }, el('span', { class: 'ic' }, icon('check')), 'Nothing needs you right now.'));
  // Idle tickets fold into one line so they do not crowd out the rest.
  const idle = d.needs.filter(n => n.area === 'Ticket' && /idle/.test(n.text));
  const rest = d.needs.filter(n => !idle.includes(n));
  if (idle.length > 1) {
    rest.push({ level: 'amber', area: 'Ticket', text: `${idle.length} active tickets idle over 24 h: ${idle.map(n => n.ticket).join(', ')}`, url: '#tickets' });
  } else rest.push(...idle);
  const order = { red: 0, amber: 1 };
  fill('needs', rest.sort((a, b) => order[a.level] - order[b.level]).map(n => el('li', { class: n.level },
    el('span', { class: 'ic' }, icon(AREA_ICON[n.area] || 'alert')),
    el('div', { class: 't' }, n.ticket ? el('b', {}, n.ticket) : null, el('span', {}, n.text)),
    pill(n.area), n.url ? el('a', { href: n.url }, n.url.startsWith('#') ? 'View' : 'Open') : null)));
}

function ticketCard(t, queue) {
  const q = queue.get(t.ticket);
  const idle = t.status === 'active' && (t.idleHours ?? 0) >= 24;
  const accent = t.status !== 'active' ? 'brand2' : idle ? 'amber' : 'brand';
  const qcls = q ? (q.status === 'FAILED' ? 'red' : q.actionable ? 'amber' : ['READY', 'DONE'].includes(q.status) ? 'green' : 'blue') : '';
  return el('div', { class: 'card', style: `--accent: var(--${accent})` },
    el('div', { class: 'head' }, el('span', { class: 'key' }, t.ticket), t.line ? pill(t.line.replace(/^Release\//, 'R/'), 'brand') : null,
      pill(idle ? 'idle' : t.status, t.status === 'active' ? (idle ? 'amber' : 'blue') : '')),
    el('div', { class: 'tags' },
      t.repos.map(r => el('span', { class: 'branch', title: r.path }, el('span', { class: 'r' }, r.name), r.branch || '?')),
      t.vm ? pill(`VM ${t.vm}`, 'amber') : null, q ? pill(`CI ${q.status}`, qcls) : null),
    t.error ? el('div', { class: 'err' }, t.error) : null,
    t.audit?.last?.length ? el('div', { class: 'last', title: t.audit.last.join('\n') }, t.audit.last.at(-1)) : null,
    el('div', { class: 'foot' }, el('span', {}, `Updated ${ago(t.audit?.updated || t.updated)}`), t.idleHours != null ? el('span', {}, `idle ${t.idleHours} h`) : null));
}
function renderTickets(d) {
  const sec = S.tickets || { items: [] };
  const queue = new Map((S.queue?.items || []).map(e => [e.ticket, e]));
  $('tickets-count').textContent = `${d.active.length} active · ${sec.items.length} total`;
  fill('tickets-active', errLine(sec), d.active.length ? d.active.map(t => ticketCard(t, queue)) : empty('No ticket has moved in the last 24 hours.'));
  $('tickets-idle-wrap').hidden = !d.idle.length;
  fill('tickets-idle-sum', icon('chevron'), `${plural(d.idle.length, 'idle or closed ticket')}`);
  fill('tickets-idle', d.idle.map(t => ticketCard(t, queue)));
}

function buildState(b) { return !b ? '' : b.building ? 'run' : b.result === 'SUCCESS' ? 'done' : b.result ? 'fail' : 'run'; }
function renderCi(d) {
  const sec = S.queue || { items: [] };
  $('ci-count').textContent = `${d.queueOpen.length} open`;
  if (!sec.items.length) return fill('ci-list', errLine(sec), empty('The CI queue is empty.'));
  fill('ci-list', errLine(sec), sec.items.map(e => {
    const check = e.check ? buildState(e.check) : e.package ? 'done' : e.status === 'CHECK_RUNNING' ? 'run' : '';
    let pkg = e.package ? buildState(e.package) : e.status === 'PACKAGE_RUNNING' ? 'run' : '';
    if (e.status === 'FAILED' && check !== 'fail' && pkg !== 'fail') pkg = 'fail';
    const inst = e.installer?.path ? 'done' : e.status === 'INSTALLER_MISSING' ? 'fail' : '';
    const hand = ['DONE', 'RELEASED'].includes(e.status) ? 'done' : e.actionable ? 'wait' : '';
    const steps = [['Pushed', e.pushedAt ? 'done' : ''], ['Check', check], ['Package', pkg], ['Installer', inst], ['Handed off', hand]];
    const b = e.package || e.check;
    const cls = e.status === 'FAILED' ? 'red' : e.actionable ? 'amber' : e.status === 'DONE' ? 'green' : 'blue';
    return el('div', { class: 'ci' },
      el('div', { class: 'top' }, el('b', {}, e.ticket), (e.prs || []).map(p => pill(p)),
        b?.url ? el('a', { href: b.url }, `Build #${b.number ?? '?'}`) : null,
        e.installer?.version ? el('span', { class: 'muted small' }, e.installer.version.trim()) : null,
        pill(e.actionable ? `${e.status} · waiting` : e.status, cls)),
      el('div', { class: 'steps' }, steps.map(([label, st]) => el('div', { class: `step ${st}` }, el('span', { class: 'track' }), label))),
      el('div', { class: 'muted small' }, [e.pushedAt && `Pushed ${ago(e.pushedAt)}`, e.lastChecked && `checked ${ago(e.lastChecked)}`, e.lastError].filter(Boolean).join(' · ')));
  }));
}

function renderPrs(d) {
  const sec = S.prs;
  if (!sec) return fill('prs-list', skeleton(2));
  const lists = Object.entries(sec.items || {}).filter(([k, v]) => Array.isArray(v) && v.length && k !== 'recentlyClosed');
  const kids = [errLine(sec)];
  if (!lists.length) kids.push(empty('No open pull requests.'));
  const LABEL = { mine: 'Mine', reviewQueue: 'Review requests' };
  const row = p => {
    const ci = p.CI ? pill(p.CI, p.CI === 'green' ? 'green' : p.CI === 'red' ? 'red' : '') : null;
    return el('div', { class: 'item' }, dot(p.WaitingOn === 'me' ? 'amber' : 'green'),
      el('div', { class: 'main-col' },
        el('div', { class: 'title', title: p.Title || '' }, p.Url ? el('a', { href: p.Url }, p.PR) : p.PR, ' ', p.Title ? p.Title.replace(/^RPI-\d+:\s*/, '') : ''),
        el('div', { class: 'sub' }, [p.Next || p.Action, p.IdleDays != null && `idle ${p.IdleDays} d`].filter(Boolean).join(' · '))),
      el('div', { class: 'side-col' }, ci));
  };
  for (const [name, list] of lists) {
    kids.push(el('div', { class: 'sub-head' }, LABEL[name] || name.replace(/([A-Z])/g, ' $1').replace(/^./, c => c.toUpperCase()), pill(String(list.length))));
    kids.push(list.slice(0, 5).map(row));
    if (list.length > 5) {
      kids.push(el('details', { class: 'fold' }, el('summary', {}, icon('chevron'), `${list.length - 5} more`), el('div', { class: 'stack' }, list.slice(5).map(row))));
    }
  }
  kids.push(el('div', { class: 'muted small' }, `As of ${ago(sec.at)}`));
  fill('prs-list', kids);
}

const VERDICT = { REQUEST_CHANGES: ['Request changes', 'red'], COMMENT: ['Comment', 'blue'], APPROVE: ['Approved', 'green'] };
// PR links come from the PR data or the review URL; the org name is never written into the cockpit.
function prUrl(pr) {
  for (const list of Object.values(S.prs?.items || {})) if (Array.isArray(list)) { const p = list.find(x => x.PR === pr); if (p?.Url) return p.Url; }
  const r = (S.reviews?.items?.reviewed || []).find(x => x.pr === pr && x.url);
  return r ? r.url.replace(/#.*$/, '') : null;
}
const prLink = (pr, url) => { const u = url || prUrl(pr); return u ? el('a', { href: u }, pr) : el('span', {}, pr); };

function renderReviews(d) {
  const sec = S.reviews;
  if (!sec) return fill('reviews-list', skeleton(3));
  const r = sec.items, kids = [errLine(sec)];
  const task = (S.schedules?.items || []).find(t => /Review Queue$/i.test(t.name));
  kids.push(el('div', { class: 'muted small' }, [
    r.lastRun && `Last scheduled run ${ago(r.lastRun.at)}${r.lastRun.bytes ? '' : ' (nothing to review)'}`,
    task && `task ${task.status || 'unknown'}, result ${task.lastResult || 'n/a'}`,
    task?.nextRun && task.nextRun !== 'N/A' && `next ${fmt(task.nextRun)}`].filter(Boolean).join(' · ')));

  kids.push(el('div', { class: 'sub-head' }, 'Waiting for your OK', pill(String(r.approvals.length), r.approvals.length ? 'amber' : '')));
  kids.push(r.approvals.length
    ? [r.approvals.map(a => el('div', { class: 'item' }, dot('amber'),
        el('div', { class: 'main-col' }, el('div', { class: 'title' }, prLink(a.pr)), el('div', { class: 'sub' }, a.detail || 'approval queued'))
      )), el('div', { class: 'muted small' }, 'Post them with /review-queue approve.')]
    : empty('No approvals queued.'));

  if (r.held.length) {
    kids.push(el('div', { class: 'sub-head' }, 'Held', pill(String(r.held.length), 'amber')));
    kids.push(r.held.map(h => el('div', { class: 'item' }, dot('amber'),
      el('div', { class: 'main-col' }, el('div', { class: 'title' }, prLink(h.pr)), el('div', { class: 'sub' }, h.reason)))));
  }

  const seen = new Set(r.reviewed.map(x => x.pr));
  const pending = (S.prs?.items?.reviewQueue || []).filter(p => !seen.has(p.PR));
  if (S.prs) {
    kids.push(el('div', { class: 'sub-head' }, 'Requested, no review yet', pill(String(pending.length))));
    kids.push(pending.length ? pending.map(p => el('div', { class: 'item' }, dot(p.Stale ? 'amber' : ''),
      el('div', { class: 'main-col' }, el('div', { class: 'title', title: p.Title || '' }, prLink(p.PR, p.Url), ' ', p.Title || ''),
        el('div', { class: 'sub' }, [p.Author, p.AgeDays != null && `${p.AgeDays} d old`, p.Stale && 'stale'].filter(Boolean).join(' · '))))) : empty('Every request has a review.'));
  }

  const reviewed = [...r.reviewed].reverse();
  const rrow = x => {
    const [label, cls] = VERDICT[x.verdict] || [x.verdict, ''];
    return el('div', { class: 'item' }, dot(cls === 'red' ? 'red' : cls === 'green' ? 'green' : ''),
      el('div', { class: 'main-col' }, el('div', { class: 'title' }, prLink(x.pr)),
        el('div', { class: 'sub' }, [x.sha && `head ${x.sha.slice(0, 8)}`, x.note].filter(Boolean).join(' · '))),
      el('div', { class: 'side-col' }, x.url ? el('a', { href: x.url, class: 'small' }, 'review') : null, pill(label, cls)));
  };
  kids.push(el('div', { class: 'sub-head' }, 'Reviewed', pill(String(reviewed.length))));
  kids.push(reviewed.slice(0, 8).map(rrow));
  if (reviewed.length > 8) kids.push(el('details', { class: 'fold' }, el('summary', {}, icon('chevron'), `${reviewed.length - 8} more`), el('div', { class: 'stack' }, reviewed.slice(8).map(rrow))));

  if (r.runs.length) {
    kids.push(el('div', { class: 'sub-head' }, 'Recent runs'));
    kids.push(r.runs.map(run => el('details', { class: 'fold' },
      el('summary', {}, icon('chevron'), run.title, run.rows.length ? ` · ${plural(run.rows.length, 'PR')}` : ''),
      el('div', { class: 'stack' },
        run.rows.map(row => el('div', { class: 'small' }, row.PR || '', ' — ', row.Verdict || '', row.Link && /^https:/.test(row.Link) ? [' ', el('a', { href: row.Link }, 'link')] : null)),
        run.notes.map(n => el('div', { class: 'muted small' }, n))))));
  }
  fill('reviews-list', kids);
}

function renderSchedules() {
  const sec = S.schedules;
  if (!sec) return fill('schedules-list', skeleton(3));
  fill('schedules-list', errLine(sec), sec.items.map(t => el('div', { class: 'item', title: t.error },
    dot(t.ok ? 'green' : 'amber'),
    el('div', { class: 'main-col' }, el('div', { class: 'title' }, t.name.split('\\').pop()),
      el('div', { class: 'sub' }, `Last ${t.lastRun ? ago(t.lastRun) : 'never'} · result ${t.lastResult || 'n/a'}${t.nextRun && t.nextRun !== 'N/A' ? ` · next ${fmt(t.nextRun)}` : ''}`)),
    el('div', { class: 'side-col' }, pill(t.status || 'unknown', t.ok ? 'green' : 'amber')))));
}

function renderVms(d) {
  const sec = S.vms || { items: [] };
  $('vms-count').textContent = `${d.vmsFree.length} of ${d.vms.length} free`;
  fill('vms-list', errLine(sec), sec.items.map(v => {
    const i = v.inventory || {};
    const owner = v.lease ? (v.lease.ticket || 'unknown ticket') : '';
    const used = i.DiskGB ? Math.round(100 * (1 - (i.FreeGB || 0) / i.DiskGB)) : null;
    const others = (v.assigned || []).filter(t => t !== owner);
    return el('div', { class: 'vm' },
      el('div', { class: 'head' }, el('b', {}, v.name),
        v.busy ? pill('operation running', 'red') : owner ? pill('leased', 'amber') : others.length ? pill('reserved', 'blue') : pill('free', 'green')),
      owner ? el('div', { class: 'small' }, 'Leased to ', el('a', { href: '#tickets', class: 'key' }, owner),
        v.lease.since ? el('span', { class: 'muted' }, ` · since ${fmt(v.lease.since)}`) : null) : null,
      v.busy ? el('div', { class: 'small' }, `Lab operation in progress since ${fmt(v.busySince)}`) : null,
      others.length ? el('div', { class: 'muted small' }, `Named in manifest: ${others.join(', ')}`) : null,
      el('div', { class: 'tags' },
        i.OracleDb ? el('span', { class: 'db ora' }, `Oracle ${i.OracleDb}`) : null,
        i.MySql ? el('span', { class: 'db my' }, `MySQL ${i.MySql}`) : null),
      el('div', { class: 'small' }, i.Prism ? `Prism ${i.Prism}` : el('span', { class: 'muted' }, 'Prism not installed')),
      used != null ? el('div', { class: `meter ${used > 85 ? 'low' : ''}`, title: `${i.FreeGB} GB free of ${i.DiskGB} GB` }, el('span', { style: `width:${used}%` })) : null,
      el('div', { class: 'muted small' }, [i.MemGB && `${i.MemGB} GB RAM`, i.FreeGB != null && `${i.FreeGB} GB free`, i.Probed && `probed ${ago(i.Probed)}`].filter(Boolean).join(' · ')));
  }));
}

function renderRepos() {
  const sec = S.repos;
  if (!sec) return fill('repos-list', skeleton(4));
  fill('repos-list', errLine(sec), sec.items.map(r => el('div', { class: 'item', title: r.path },
    dot(r.error ? 'red' : r.dirty ? 'amber' : 'green'),
    el('div', { class: 'main-col' }, el('div', { class: 'title' }, r.name),
      r.error ? el('div', { class: 'err' }, r.error) : el('div', { class: 'sub' }, el('span', { class: 'branch' }, r.branch))),
    el('div', { class: 'side-col' },
      r.dirty ? pill(`${r.dirty} changed`, 'amber') : pill('clean', 'green'),
      r.ahead == null ? pill('no upstream') : pill(`↑${r.ahead} ↓${r.behind}`, r.behind ? 'blue' : '')))));
}

function render() {
  if (!S) return;
  const d = derive();
  for (const f of [renderNav, renderStatus, renderHeader, renderStats, renderNeeds, renderTickets, renderCi, renderPrs, renderReviews, renderSchedules, renderVms, renderRepos]) {
    try { f(d); } catch (e) { console.error(f.name, e); }
  }
  document.title = d.needs.length ? `(${d.needs.length}) Dev Cockpit` : 'Dev Cockpit';
}

// ---------------------------------------------------------------- theme
function storage(get, value) {
  try { return get ? localStorage.getItem('theme') : localStorage.setItem('theme', value); } catch { return null; }
}
function currentTheme() {
  return document.documentElement.dataset.theme || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
}
function applyTheme(t) {
  if (t) document.documentElement.dataset.theme = t;
  const next = currentTheme() === 'dark' ? 'light' : 'dark';
  fill('theme', icon(next === 'dark' ? 'moon' : 'sun'), next === 'dark' ? 'Dark mode' : 'Light mode');
}
applyTheme(storage(true));
$('theme').addEventListener('click', () => { const t = currentTheme() === 'dark' ? 'light' : 'dark'; storage(false, t); applyTheme(t); });

// ---------------------------------------------------------------- wiring
async function refresh(what) {
  await fetch(`/api/refresh${what ? `?what=${what}` : ''}`, { method: 'POST', headers: { 'x-enkdg-token': token } });
}
$('refresh').addEventListener('click', async e => {
  e.currentTarget.disabled = true;
  await Promise.all(['prs', 'schedules', 'repos'].map(refresh));
  setTimeout(() => { $('refresh').disabled = false; }, 3000);
});
document.querySelectorAll('[data-refresh]').forEach(b => b.addEventListener('click', () => refresh(b.dataset.refresh)));

showView();

fetch('/api/state').then(r => r.json()).then(s => { token = s.token; S = s; render(); });
const es = new EventSource('/api/events');
es.onopen = () => { live = true; if (S) renderStatus(); };
es.onerror = () => { live = false; if (S) renderStatus(); };
es.addEventListener('state', ev => { S = JSON.parse(ev.data); live = true; render(); });
setInterval(render, 60_000); // keeps relative times current
