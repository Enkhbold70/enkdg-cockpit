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
  refresh: ['M21 12a9 9 0 0 1-15.5 6.2L3 16', 'M3 12a9 9 0 0 1 15.5-6.2L21 8', 'M21 3v5h-5', 'M3 21v-5h5'],
  gear: ['M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z', 'M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z'],
  folder: ['M4 20h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.93a2 2 0 0 1-1.66-.9l-.82-1.2A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13c0 1.1.9 2 2 2z'],
  check: ['M20 6 9 17l-5-5'],
  x: ['M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z', 'M15 9l-6 6', 'M9 9l6 6'],
  chevron: ['M9 18l6-6-6-6'],
  sun: ['M12 17a5 5 0 1 0 0-10 5 5 0 0 0 0 10z', 'M12 1v2', 'M12 21v2', 'M4.22 4.22l1.42 1.42', 'M18.36 18.36l1.42 1.42', 'M1 12h2', 'M21 12h2', 'M4.22 19.78l1.42-1.42', 'M18.36 5.64l1.42-1.42'],
  moon: ['M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z'],
  stop: ['M7.86 2h8.28L22 7.86v8.28L16.14 22H7.86L2 16.14V7.86z', 'M9 9h6v6H9z'],
  pulse: ['M22 12h-4l-3 9L9 3l-3 9H2'],
  copy: ['M9 9h11v11H9z', 'M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1'],
  layers: ['M12 2 2 7l10 5 10-5z', 'M2 17l10 5 10-5', 'M2 12l10 5 10-5'],
  link: ['M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71', 'M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71'],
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
// Like fill, but leaves the DOM alone when the markup is unchanged: every SSE update re-rendered the cards and they blinked.
const lastMarkup = new Map();
function fillStable(id, ...kids) {
  const nodes = kids.flat(Infinity).filter(k => k != null && k !== false);
  const sig = nodes.map(n => n.outerHTML ?? n.textContent).join('\u0000');
  if (lastMarkup.get(id) === sig && $(id).childNodes.length === nodes.length) return;
  lastMarkup.set(id, sig);
  $(id).replaceChildren(...nodes);
}
// A reader that failed: one short line; when it kept its last good data, say how old that data is.
const shortErr = t => String(t || '').split(/\r?\n/).map(l => l.trim()).find(l => l && !/^(At |\+ |CategoryInfo|FullyQualifiedErrorId)/.test(l))?.replace(/\s+At [A-Z]:\\.*$/i, '') || '';
const netErr = t => /error connecting to|could not resolve|ENOTFOUND|timed out|unable to connect|check your internet connection/i.test(t || '');
const errLine = sec => (sec && sec.error ? el('div', { class: sec.dataAt ? 'err stale' : 'err', title: sec.error },
  netErr(sec.error) ? 'Could not reach the server (network).' : shortErr(sec.error),
  sec.dataAt ? ` Showing data from ${fmt(sec.dataAt)} (${ago(sec.dataAt)}).` : '') : null);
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
/** "opened Dec 10, 2:03 PM (19 d)" in the configured time zone; '' when unknown. */
function opened(iso) {
  if (!iso) return '';
  const days = Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000);
  return `opened ${fmt(iso)}${days >= 1 ? ` (${days} d)` : ''}`;
}

// ---------------------------------------------------------------- derived data
// 0 = your move (stopped for a decision, QA failed with nothing to wait for, CI needs a hand, a PR waits on you), 1 = running, 2 = the rest.
function ticketRank(t) {
  const q = (S.queue?.items || []).find(e => e.ticket === t.ticket), j = jiraOf(t.ticket);
  const mine = t.stage?.status === 'BLOCKED' && !agentOf(t.ticket)
    || (j?.status === 'Failed QA' && !waitsOf(t.ticket).some(waitOpen))
    || (q && ['FAILED', 'RELEASED', 'NO_RUN', 'INSTALLER_MISSING'].includes(q.status))
    || (S.prs?.items?.mine || []).some(p => p.Ticket === t.ticket && p.WaitingOn === 'me');
  return mine ? 0 : agentOf(t.ticket) ? 1 : 2;
}
function derive() {
  const tickets = S.tickets?.items || [];
  // A working /ticket-work window (a dry run or --resume on an old ticket file) is active whatever the file says.
  const isIdle = t => !(agentOf(t.ticket) && !agentOf(t.ticket).idle) && (t.status !== 'active' || (t.idleHours ?? 0) >= 24);
  const queue = S.queue?.items || [];
  const prsMine = S.prs?.items?.mine || [];
  const vms = S.vms?.items || [];
  return {
    // Tickets that need you first, then running ones, so with several in flight the next move is at the top.
    active: tickets.filter(t => !isIdle(t)).sort((a, b) => ticketRank(a) - ticketRank(b)),
    idle: tickets.filter(isIdle),
    queueOpen: queue.filter(e => e.status !== 'DONE'),
    queueWaiting: queue.filter(e => e.actionable),
    prsMine, prsMe: prsMine.filter(p => p.WaitingOn === 'me'),
    vms, vmsFree: vms.filter(v => !v.lease && !v.busy && !(v.assigned || []).length),
    needs: S.needs || [],
    reviewWait: (S.reviews?.items?.approvals?.length || 0) + (S.reviews?.items?.held?.length || 0),
    toReview: (S.requests?.items || []).filter(needsMyReview),
    liveSessions: (S.sessions || []).filter(s => s.live),
    // Asking for a permission, or a live session whose turn ended with a question for you.
    sessionsWaiting: (S.sessions || []).filter(s => s.status === 'permission' || (s.status === 'waiting' && !s.oneShot && s.ask !== 'open' && Date.now() - Date.parse(s.updatedAt) < 86400_000)),
    schedBad: (S.schedules?.items || []).filter(t => !t.ok),
    reposDirty: (S.repos?.items || []).filter(r => r.dirty || r.error),
    failedQa: tickets.filter(t => jiraOf(t.ticket)?.status === 'Failed QA'),
  };
}

// ---------------------------------------------------------------- sections
function renderNav(d) {
  const red = d.needs.some(n => n.level === 'red');
  const items = [
    ['overview', 'home', 'Overview', needRows(d).length, red ? 'bad' : d.needs.length ? 'warn' : ''],
    ['tickets', 'ticket', 'Tickets', d.active.length, d.failedQa.length ? 'bad' : ''],
    ['projects', 'layers', 'Projects', (S.projects?.items || []).filter(p => p.status === 'active').length || '', ''],
    ['ci', 'ci', 'CI queue', d.queueOpen.length, d.queueWaiting.length ? 'warn' : ''],
    ['prs', 'pr', 'Pull requests', d.toReview.length || d.prsMine.length, d.prsMe.length || d.reviewWait || d.toReview.length ? 'warn' : ''],
    ['sessions', 'pulse', 'Sessions', d.liveSessions.length || '', d.sessionsWaiting.length ? 'bad' : ''],
    ['schedules', 'clock', 'Schedules', d.schedBad.length || '', d.schedBad.length ? 'warn' : ''],
    ['vms', 'server', 'Lab VMs', `${d.vmsFree.length}/${d.vms.length}`, ''],
    ['repos', 'folder', 'Repositories', d.reposDirty.length || '', d.reposDirty.length ? 'warn' : ''],
    ['settings', 'gear', 'Settings', (S.settings?.paths || []).filter(p => !p.exists && !p.note).length || '', 'warn'],
  ];
  const on = view();
  fill('nav', items.map(([id, ic, label, n, cls]) =>
    el('a', { href: `#${id}`, 'data-id': id, class: id === on ? 'on' : '' }, icon(ic), label, n !== '' && n != null ? el('span', { class: `n ${cls}` }, String(n)) : null)));
}

// ---------------------------------------------------------------- views (one screen per nav entry)
const VIEWS = { overview: '', tickets: 'Tickets', projects: 'Projects', ci: 'CI queue', prs: 'Pull requests', sessions: 'Sessions', schedules: 'Schedules', vms: 'Lab VMs', repos: 'Repositories', settings: 'Settings' };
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
  const relay = S.relayHost?.enabled ? ['green', S.relayHost.session?.live ? 'CI handoff: tick running' : 'CI handoff: hosted here']
    : r.alive ? ['green', `CI handoff: terminal · ${r.ageMinutes} min`] : ['amber', r.never ? 'CI handoff: not running' : 'CI handoff: stale'];
  fill('status',
    el('div', { class: 'row' }, dot(S.stop?.set ? 'red' : 'green'), el('span', {}, S.stop?.set ? 'STOP is set' : 'No STOP')),
    el('div', { class: 'row', title: r.error }, dot(relay[0]), el('span', {}, relay[1])),
    el('div', { class: 'row' }, dot(live ? 'green pulse' : 'amber'), el('span', {}, live ? 'Live' : 'Reconnecting…')));
}

function renderHeader() {
  const h = Number(new Intl.DateTimeFormat('en-US', { timeZone: S.timeZone, hour: 'numeric', hourCycle: 'h23' }).format(new Date()));
  $('greeting').textContent = VIEWS[view()] || (h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening');
  $('updated').textContent = `Updated ${fmt(new Date())}${S.refreshing?.length ? ` · refreshing ${S.refreshing.join(', ')}…` : ''}`;
  $('refresh').classList.toggle('spinning', !!S.refreshing?.length);
  $('refresh').dataset.tip = S.refreshing?.length ? `Refreshing ${S.refreshing.join(', ')}…` : 'Refresh all';
}

// One dot per service the cockpit reads; hover for the detail and the last good check.
function renderHealth() {
  const items = S.health?.items || [];
  fill('health', items.length ? items.map(h => {
    const cls = h.ok ? 'green' : h.ok === false ? 'red' : 'amber';
    const tip = [`${h.name}: ${h.ok ? 'OK' : h.ok === false ? 'DOWN' : 'not set up'}`, h.detail, h.ok === false && h.downSince && `down since ${fmt(h.downSince)}`,
      h.lastOk && !h.ok && `last OK ${fmt(h.lastOk)}`, h.ms != null && `answered in ${h.ms} ms`, `checked ${ago(S.health.at)}`].filter(Boolean).join('\n');
    return el('span', { class: `hdot ${cls}`, title: tip }, dot(cls), h.name);
  }) : el('span', { class: 'muted small' }, 'Checking connections…'));
}
// Jira status per ticket, when the cockpit can read Jira (scripts\Set-JiraToken.ps1).
const jiraOf = key => S?.jira?.items?.[key];
const jiraReady = () => !!S?.jira?.setup;
const JIRA_CLS = { done: 'green', indeterminate: 'blue', new: '' };
const jiraPill = key => {
  const j = jiraOf(key);
  if (!j?.status) return null;
  const cls = j.status === 'Failed QA' ? 'red' : JIRA_CLS[j.category] ?? '';
  return pill(`Jira: ${j.status}`, cls, [j.summary, S.jira?.dataAt ? `Jira could not be read just now; status as of ${fmt(S.jira.dataAt)}` : `read from Jira ${ago(S.jira.at)}`].filter(Boolean).join('\n'));
};
const roundOf = key => (jiraOf(key)?.failedQa || 0) + 1;

// ---------------------------------------------------------------- overview metrics (what no other tab shows)
const DAY = 86_400_000;
const minText = m => (m == null || !isFinite(m) ? '–' : m < 60 ? `${Math.round(m)} min` : m < 2880 ? `${Math.floor(m / 60)} h${Math.round(m % 60) ? ` ${Math.round(m % 60)} min` : ''}` : `${Math.round(m / 1440)} d`);
const median = xs => { const s = xs.filter(x => isFinite(x)).sort((a, b) => a - b), k = s.length >> 1; return !s.length ? NaN : s.length % 2 ? s[k] : (s[k - 1] + s[k]) / 2; };
const within = (iso, days) => iso && Date.now() - Date.parse(iso) < days * DAY;
// A CI entry went red at least once: its status or any relay log line says FAILED or RELEASED.
const wentRed = e => ['FAILED', 'RELEASED'].includes(e.status) || (e.log || []).some(l => /\b(FAILED|RELEASED)\b/.test(l));
function metricCard(label, value, sub, accent, tip) {
  return el('div', { class: 'stat', style: `--accent: var(--${accent})`, title: tip }, el('div', { class: 'k' }, label), el('div', { class: 'v' }, value), el('div', { class: 's' }, sub));
}
const keys = (xs, n = 3) => (xs.length ? `${xs.slice(0, n).join(', ')}${xs.length > n ? ` +${xs.length - n}` : ''}` : 'none');
function renderStats(d) {
  const runs = S.metrics?.items?.runs || [];
  const queue = S.queue?.items || [];
  const sent7 = queue.filter(e => within(e.enqueuedAt || e.pushedAt, 7));
  const qa7 = queue.filter(e => e.times?.done && within(e.times.done, 7));
  const done14 = queue.filter(e => e.times?.done && within(e.times.done, 14));
  const settled14 = queue.filter(e => within(e.enqueuedAt || e.pushedAt, 14) && (e.status === 'DONE' || wentRed(e)));
  const red14 = settled14.filter(wentRed);
  const waitedMe = runs.reduce((s, r) => s + (r.waitMeMin || 0), 0);
  const meTickets = [...new Set(runs.filter(r => r.waitMeMin).map(r => r.ticket))];
  const oldest = d.toReview.reduce((a, r) => (!a || r.createdAt < a.createdAt ? r : a), null);
  fill('stats',
    metricCard('Tickets sent to CI, last 7 days', String(sent7.length), keys(sent7.map(e => e.ticket)), 'brand',
      'Tickets whose PR was opened and whose build was queued (CI queue entries created in the last 7 days).'),
    metricCard('Tickets handed to QA, last 7 days', String(qa7.length), keys(qa7.map(e => e.ticket)), 'green',
      'CI queue entries finished in the last 7 days: build passed, installer posted, ticket moved to Pending QA.'),
    metricCard('Time runs waited for you, last 7 days', minText(waitedMe), meTickets.length ? `stopped for your decision: ${keys(meTickets)}` : 'no run stopped for you', waitedMe ? 'amber' : 'green',
      'Time /ticket-work runs sat stopped until you decided or answered (logged waits plus the gap until the resume).'),
    metricCard('CI queue to Pending QA, typical', minText(median(done14.map(e => e.times.totalMin))), done14.length ? `median of ${done14.length}; the build itself ${minText(median(done14.map(e => e.times.buildMin)))}` : 'no handoff in 14 days', 'brand2',
      'Median time from the CI queue entry to Pending QA over handoffs finished in the last 14 days; the rest is waiting for a builder and the relay.'),
    metricCard('Builds green on the first try', settled14.length ? `${settled14.length - red14.length} of ${settled14.length}` : '–', red14.length ? `red or sent back: ${keys(red14.map(e => e.ticket))}` : 'last 14 days, none red',
      red14.length ? 'red' : 'green', 'CI queue entries of the last 14 days that reached QA without a red build or a release back to the ticket owner.'),
    metricCard('PRs waiting for your review', S.requests ? String(d.toReview.length) : '…', oldest ? `oldest: ${oldest.pr}, opened ${Math.round((Date.now() - Date.parse(oldest.createdAt)) / DAY)} d ago` : S.requests ? 'none' : 'loading',
      d.toReview.length ? 'amber' : 'green', 'Open PRs that request your review and still need it.'));
}

const AREA_ICON = { STOP: 'stop', CI: 'ci', Ticket: 'ticket', PR: 'pr', Schedule: 'clock', Reader: 'alert', Health: 'pulse' };
// The rows "Needs me" shows: idle tickets fold into one line so they do not crowd out the rest.
// The count everywhere is the number of rows, so the badge matches what is on screen.
function needRows(d) {
  const idle = d.needs.filter(n => n.area === 'Ticket' && /idle/.test(n.text));
  const rest = d.needs.filter(n => !idle.includes(n));
  if (idle.length > 1) {
    rest.push({ level: 'amber', area: 'Ticket', count: idle.length, text: `Active tickets idle over 24 h: ${idle.map(n => n.ticket).join(', ')}`, url: '#tickets' });
  } else rest.push(...idle);
  const order = { red: 0, amber: 1 };
  return rest.sort((a, b) => order[a.level] - order[b.level]);
}
function renderNeeds(d) {
  const rows = needRows(d);
  $('needs-count').textContent = String(rows.length);
  $('needs-count').className = `pill ${rows.some(n => n.level === 'red') ? 'red' : rows.length ? 'amber' : 'green'}`;
  if (!rows.length) return fill('needs', el('li', { class: 'ok' }, el('span', { class: 'ic' }, icon('check')), 'Nothing needs you right now.'));
  fill('needs', rows.map(n => el('li', { class: n.level },
    el('span', { class: 'ic' }, icon(AREA_ICON[n.area] || 'alert')),
    el('div', { class: 't' }, n.count ? pill(String(n.count), 'amber', `${n.count} items in this row`) : null, n.ticket ? ticketLink(n.ticket) : null, el('span', {}, n.text)),
    pill(n.area), n.session ? el('button', { type: 'button', class: 'primary sm', 'data-log': n.session, 'data-goto': 'sessions' }, 'Reply')
      : n.url ? el('a', { href: n.url }, n.url.startsWith('#') ? 'View' : 'Open') : null)));
}

// ---------------------------------------------------------------- overview: what is running now
// Only work in progress: anything waiting for me is already a row under "Needs me".
function renderLive(d) {
  const rows = [];
  for (const [key, a] of Object.entries(S.agents?.items || {})) {
    if (!/^RPI-\d+$/.test(key) || a.idle) continue;
    const t = (S.tickets?.items || []).find(x => x.ticket === key);
    rows.push(el('a', { href: '#tickets', class: 'live-row', 'data-open-ticket': key }, dot('green pulse'),
      el('span', { class: 't' }, el('b', {}, key), ` · ${a.kind === 'close' ? 'closing' : a.dry ? 'dry run' : 'ticket run'}${t?.stage ? ` · ${t.stage.name}` : ''}`),
      el('span', { class: 'muted small' }, ago(a.started).replace(' ago', ''))));
  }
  for (const s of d.liveSessions.filter(s => s.status === 'working')) {
    // A ticket's session opens the ticket (its card carries the answer box); any other session opens its log.
    rows.push(el('a', s.ticket ? { href: '#tickets', class: 'live-row', 'data-open-ticket': s.ticket } : { href: '#sessions', class: 'live-row', 'data-log': s.id, 'data-goto': 'sessions' }, dot('green pulse'),
      el('span', { class: 't' }, el('b', {}, s.title || s.kind), ' · working'), el('span', { class: 'muted small' }, ago(s.updatedAt))));
  }
  for (const e of (S.queue?.items || []).filter(e => e.package?.building || e.check?.building)) {
    const b = e.package?.building ? e.package : e.check;
    rows.push(el('a', { href: '#ci', class: 'live-row', 'data-open-ticket': e.ticket }, dot('blue pulse'),
      el('span', { class: 't' }, el('b', {}, e.ticket), ` · Jenkins ${e.package?.building ? 'package' : 'check'} #${b.number ?? '?'} building`),
      el('span', { class: 'muted small' }, b.started ? ago(b.started).replace(' ago', '') : '')));
  }
  for (const r of (S.labRuns || []).filter(r => r.status === 'running')) {
    rows.push(el('a', { href: '#vms', class: 'live-row', 'data-open-vm': r.vm }, dot('blue pulse'),
      el('span', { class: 't' }, el('b', {}, r.vm), ` · ${r.action} for ${r.ticket}`), el('span', { class: 'muted small' }, ago(r.startedAt).replace(' ago', ''))));
  }
  if (S.relayHost?.session?.live) rows.push(el('div', { class: 'live-row' }, dot('green pulse'), el('span', { class: 't' }, el('b', {}, 'CI handoff'), ' · tick running (build note, Pending QA)')));
  $('live-count').textContent = String(rows.length);
  $('live-count').className = `pill ${rows.length ? 'green' : ''}`;
  fill('dash-live', rows.length ? rows : empty('Nothing is running.'));
}

// The ticket's own Claude process (claude -n KEY or close-KEY), if one is running on this machine.
const agentOf = key => S.agents?.items?.[key];
// Windows opened from here in the last 2 minutes that the process scan may not have seen yet.
const openedWindows = new Map();
const justOpened = name => Date.now() - (openedWindows.get(name) || 0) < 120_000;
// A close in progress: hosted here (answered under Sessions) or an older close-KEY terminal window.
const closingOf = key => {
  const s = (S.sessions || []).find(x => x.kind === 'ticket-close' && x.ticket === key && x.live);
  if (s) return { hosted: s, started: s.createdAt };
  return agentOf(key)?.kind === 'close' ? agentOf(key) : null;
};
// The idle terminal tab of a ticket session, closed from here (its prompt is idle, so no step is cut off).
const closeWinBtn = (key, a) => el('button', { type: 'button', class: 'ghost sm', 'data-cmd': 'ticket.closeWindow', 'data-ticket': key,
  'data-confirm': `Close ${key}'s terminal window (PID ${a.pid})?\n\nIts Claude session has sat idle at its prompt since ${fmt(a.idleSince)}; nothing is running. The window closes; the ticket, its worktree, branch, PR, Jira and CI queue entry stay as they are, and Resume opens a new window later.` }, 'Close window');
// A /ticket-work run hosted here (not a close): its questions are answered on the card.
const hostedOf = key => (S.sessions || []).find(s => s.ticket === key && /^ticket(-dry|-resume)?$/.test(s.kind) && s.live);
const relayRunning = () => !!S.relayHost?.enabled || !!S.relay?.alive || !!S.agents?.relay || justOpened('ci-relay');
function runLine(t) {
  const a = agentOf(t.ticket), st = t.stage, closing = closingOf(t.ticket);
  const stage = st ? `${st.name}${st.status === 'OPEN' ? '' : ` · ${st.status}`}${st.start && st.status === 'OPEN' ? ` · ${ago(st.start).replace(' ago', '')} in this stage` : ''}` : null;
  if (closing?.hosted) {
    const ask = ['waiting', 'permission'].includes(closing.hosted.status);
    return el('div', { class: 'run on' }, el('span', { class: `dot amber${ask ? '' : ' pulse'}` }),
      el('span', {}, el('b', {}, ask ? 'Closing · waiting for your answer' : 'Closing'), ` · ${closing.hosted.message || '/tickets finish'} · started ${ago(closing.started)}`));
  }
  if (closing) return el('div', { class: 'run on' }, el('span', { class: 'dot amber pulse' }),
    el('span', {}, el('b', {}, 'Closing'), ` · /tickets finish in its own window · PID ${closing.pid} · opened ${ago(closing.started)}`));
  const h = hostedOf(t.ticket);
  if (h) {
    const ask = ['waiting', 'permission'].includes(h.status);
    return el('div', { class: 'run on' }, el('span', { class: `dot ${ask ? 'amber' : 'green pulse'}` }),
      el('span', {}, el('b', {}, h.status === 'permission' ? 'Running here · needs your permission' : ask ? 'Running here · waiting for your answer' : h.kind === 'ticket-dry' ? 'Dry run here' : 'Running here'),
        ` · ${ask ? '' : `${stage || h.message || 'starting'} · `}${h.steps ? `${h.steps} steps · ` : ''}started ${ago(h.createdAt)}`),
      el('button', { type: 'button', class: 'ghost sm', 'data-log': h.id, 'data-goto': 'sessions' }, 'Session log'));
  }
  if (a?.idle) return el('div', { class: 'run' }, el('span', { class: 'dot' }),
    el('span', {}, el('b', {}, 'Window open · idle'), ` · nothing running since ${ago(a.idleSince)} · PID ${a.pid}`), closeWinBtn(t.ticket, a));
  // A real run typed into a window opened with --dry: the ticket file shows a run newer than the window.
  const dry = a?.dry && !(st?.mode && st.mode !== 'dry' && Date.parse(st.runStarted) > Date.parse(a.started));
  if (a) return el('div', { class: 'run on' }, el('span', { class: 'dot green pulse' }),
    // A dry run never writes the ticket file, so its stage there belongs to an older run.
    el('span', {}, el('b', {}, dry ? 'Dry run' : 'Running'), ` · ${dry ? 'local validation only, the stage below is from an older run' : stage || 'starting'} · PID ${a.pid} · started ${ago(a.started)}`));
  if (S.agents && !S.agents.error) return el('div', { class: 'run' }, el('span', { class: 'dot' }),
    el('span', { class: 'muted' }, ['Not running', stage && `last stage: ${stage}`].filter(Boolean).join(' · ')));
  return null;
}
// Where the ticket is in its whole life, as five steps: code → CI build → PR review → QA → finished.
// ok = done, now = in progress (pulses), me = your move, bad = failed, '' = not yet.
function lifecycle(t, q, running) {
  const j = jiraOf(t.ticket), open = openPrsOf(t.ticket), merged = mergedOf(t.ticket);
  const st = t.stage, closed = t.status !== 'active';
  const qaDone = j?.category === 'done', failedQa = j?.status === 'Failed QA';
  const steps = [
    ['Code', q || closed || open.length || merged.length ? ['ok', q ? 'Handed to CI' : 'Done'] : running ? ['now', st?.name ? `Running ${st.name}` : 'Running']
      : st?.status === 'BLOCKED' ? ['me', `Stopped at ${st.name}${st.wait ? `: ${st.wait}` : ''}`] : st ? ['', `Last stage ${st.name}`] : ['', 'Not started']],
    ['CI build', !q ? (closed ? ['ok', 'Done'] : merged.length ? mergedBuild(merged) : ['', 'Not in the CI queue']) : ['DONE', 'READY'].includes(q.status) ? ['ok', `Build #${q.package?.number ?? '?'} passed`]
      : ['FAILED', 'RELEASED', 'NO_RUN', 'INSTALLER_MISSING'].includes(q.status) ? ['bad', `CI ${q.status}`] : ['now', `CI ${q.status}`]],
    ['Review', merged.length && !open.length ? ['ok', `Merged ${merged.map(m => m.pr).join(', ')}`]
      : open.some(p => p.WaitingOn === 'me') ? ['me', 'A PR waits on you'] : open.length ? ['now', `${open.map(p => p.PR).join(', ')}: ${open[0].Needed || 'waiting for reviewers'}`]
      : closed ? ['ok', 'Done'] : ['', 'No PR yet']],
    ['QA', qaDone ? ['ok', `Jira ${j.status}`] : failedQa ? [waitsOf(t.ticket).some(waitOpen) ? 'now' : 'bad', 'Failed QA']
      : j?.status && /QA/i.test(j.status) ? ['now', `Jira ${j.status}`]
      : !j?.status && !closed && q && ['DONE', 'READY'].includes(q.status) ? ['now', 'QA tests the installer (Jira status not readable here)']
      : ['', j?.status ? `Jira ${j.status}` : 'Not yet']],
    ['Finished', closed ? ['ok', 'Run closed'] : ['', 'Open']],
  ];
  return el('div', { class: 'life' }, steps.map(([name, [cls, tip]]) =>
    el('span', { class: `life-step ${cls}`, title: `${name}: ${tip}` }, el('span', { class: `dot ${{ ok: 'green', now: 'blue pulse', me: 'amber', bad: 'red' }[cls] ?? ''}` }), name)));
}
// The line builds of merged PRs as one step: any failure shows first, then any still open.
function mergedBuild(merged) {
  const states = merged.map(m => (m.builds.find(x => /installers/i.test(x.context)) || m.builds[0])?.state);
  return states.some(s => s && !['SUCCESS', 'PENDING'].includes(s)) ? ['bad', 'A line build failed']
    : states.every(s => s === 'SUCCESS') ? ['ok', 'Line builds passed'] : ['now', 'Waiting for the line builds'];
}
function ticketCard(t, queue) {
  const h = hostedOf(t.ticket), q = queue.get(t.ticket), running = (!!agentOf(t.ticket) && !agentOf(t.ticket).idle) || !!closingOf(t.ticket) || (!!h && h.status !== 'waiting');
  const idle = t.status === 'active' && (t.idleHours ?? 0) >= 24;
  const accent = t.status !== 'active' ? 'brand2' : idle ? 'amber' : 'brand';
  const qcls = q ? (['FAILED', 'RELEASED'].includes(q.status) ? 'red' : q.actionable ? 'amber' : ['READY', 'DONE'].includes(q.status) ? 'green' : 'blue') : '';
  return el('div', { class: 'card clickable ticket-row', style: `--accent: var(--${accent})`, 'data-ticket': t.ticket, title: 'Open progress and activity' },
    el('div', { class: 'head' }, el('span', { class: 'key' }, t.ticket), t.line ? pill(t.line.replace(/^Release\//, 'R/'), 'brand') : null,
      pill(idle ? 'idle' : t.status, t.status === 'active' ? (idle ? 'amber' : 'blue') : ''), jiraPill(t.ticket),
      t.status === 'active' && ticketRank(t) === 0 ? pill('Needs you', 'amber', 'Your move: see Next steps') : null,
      roundOf(t.ticket) > 1 ? pill(`Round ${roundOf(t.ticket)}`, 'amber', `QA failed ${jiraOf(t.ticket).failedQa} time(s); round ${roundOf(t.ticket)} fixes what QA found.`) : null),
    el('div', { class: 'tags' },
      t.repos.map(r => el('span', { class: 'branch', title: r.path }, el('span', { class: 'r' }, r.name), r.branch || '?')),
      t.vm ? pill(`VM ${t.vm}`, 'amber') : null, q ? pill(`CI ${q.status}`, qcls) : null),
    // One ticket per row: where the run is on the left, what happens next on the right.
    (() => {
      const answer = h && ['waiting', 'permission'].includes(h.status) ? hostedAnswer(h) : null;
      const next = answer || nextStep(t, q, running || !!h), waits = t.status === 'active' ? waitBlock(t) : null;
      const rounds = t.status === 'active' ? roundBlock(t, q) : null;
      return el('div', { class: 'tc-body' + (next || waits || rounds ? '' : ' solo') },
        el('div', { class: 'tc-main' },
          t.error ? el('div', { class: 'err' }, t.error) : null,
          t.status === 'active' || running ? runLine(t) : null,
          lifecycle(t, q, running),
          timeline(t),
          t.audit?.last?.length ? el('div', { class: 'last', title: t.audit.last.join('\n') }, t.audit.last.at(-1)) : null,
          t.status === 'active' ? lineBuilds(t.ticket) : null),
        next || waits || rounds ? el('div', { class: 'tc-side' }, rounds, waits, next) : null);
    })(),
    el('div', { class: 'foot' },
      el('span', {}, [`Updated ${ago(t.lastActivity || t.audit?.updated || t.updated)}`, t.idleHours != null && `idle ${t.idleHours} h`].filter(Boolean).join(' · ')),
      el('span', { class: 'actions' }, t.status === 'active' ? el('button', { type: 'button', class: 'ghost sm', 'data-wait-for': t.ticket,
        title: 'Link this ticket to another ticket or PR; the cockpit works out which side waits on which' }, icon('link'), 'Link…') : null,
        // The ticket's VM drawer on Prepare & run: deploy the worktree there, then a UI test.
        t.status === 'active' && t.vm ? el('button', { type: 'button', class: 'ghost sm', 'data-deploy-vm': String(t.vm).toLowerCase(),
          title: `Open ${t.vm} on Prepare & run: deploy this ticket's server or client worktree there, then run a UI test`}, 'Deploy to VM') : null,
        running ? null : el('button', { type: 'button', class: 'ghost sm', 'data-run-form': t.ticket,
          title: 'Open the run form filled with this ticket, its line and repos: pick dry or real, VM and --wait-ci there' }, 'Run…'),
        cardActions(t, q, running))));
}
// ---------------------------------------------------------------- waits: what a ticket needs from outside itself
// E.g. RPI-2228 waits on RPI-2089's PR: the card follows that PR to its merge and the line build, then says what to do.
const waitsOf = key => S?.waits?.items?.[key] || [];
function waitState(w) {
  const open = (S.prs?.items?.mine || []).find(p => p.PR === w.pr) || (S.requests?.items || []).find(r => r.pr === w.pr);
  const mergedList = Object.values(S.lines?.items || {}).flat();
  const merged = w.pr ? mergedList.find(m => m.pr === w.pr) : w.on ? (S.lines?.items?.[w.on] || [])[0] : null;
  if (merged) {
    const b = merged.builds.find(x => /installers/i.test(x.context)) || merged.builds[0];
    return { phase: b?.state === 'SUCCESS' ? 'built' : b && b.state !== 'PENDING' ? 'buildfail' : 'building', merged, build: b };
  }
  if (open) return { phase: 'open', open };
  return { phase: prsKnown() ? 'unknown' : 'nodata' };
}
// Open = the thing it waits for has not happened yet (no green line build with it).
const waitOpen = w => waitState(w).phase !== 'built';
// Which side of a link waits on which, from PR and build state (the user only says the two are linked):
// landed = the other side's fix is on a passed line build; together = both still have open PRs;
// waits = the other side has not landed while this ticket's own PRs are done (merged, handed to CI or in QA).
function linkDir(key, w) {
  const st = waitState(w);
  if (st.phase === 'built') return 'landed';
  if (st.phase === 'nodata') return 'unknown';
  return openPrsOf(key).length ? 'together' : 'waits';
}
// Links other tickets made to this one (by its key or one of its PRs), seen from this side.
function linksTo(key) {
  const mine = new Set([...openPrsOf(key).map(p => p.PR), ...mergedOf(key).map(m => m.pr)]);
  return Object.entries(S?.waits?.items || {}).flatMap(([from, list]) => from === key ? []
    : list.filter(w => w.on === key || (w.pr && mine.has(w.pr))).map(w => ({ ...w, from })));
}
const DIR_PILL = { waits: ['waits on it', 'amber'], together: ['both open', 'blue'], landed: ['landed', 'green'], unknown: ['checking…', ''] };
function waitBlock(t) {
  const list = waitsOf(t.ticket).map(w => ({ ...w, from: t.ticket })), back = linksTo(t.ticket);
  if (!list.length && !back.length) return null;
  const step = (state, ...kids) => el('li', { class: state }, ...kids);
  // The other side's view: someone links to this ticket.
  const backRows = back.map(w => {
    const dir = linkDir(w.from, w), [word, cls] = DIR_PILL[dir];
    const text = dir === 'waits' ? `${w.from} waits on this ticket: once its PR merges and the line build passes, QA retests ${w.from}.`
      : dir === 'together' ? `${w.from} is linked to this ticket and both have open PRs; merge them in step.`
      : dir === 'landed' ? `${w.from} needed this fix; it is on a passed line build now.` : `Linked from ${w.from}.`;
    return el('ul', {}, step(dir === 'waits' ? 'me' : dir === 'landed' ? 'ok' : 'wait', el('div', {}, el('b', {}, w.from), ' ', pill(word === 'waits on it' ? 'waits on this' : word, cls), ` ${text}`),
      w.why ? el('div', { class: 'muted small' }, w.why) : null));
  });
  return el('div', { class: 'next steps waits' }, el('b', {}, 'Links'), backRows, list.map((w, i) => {
    const st = waitState(w), j = w.on ? jiraOf(w.on) : null, dir = linkDir(t.ticket, w), [word, cls] = DIR_PILL[dir];
    const prLinkEl = w.pr ? (st.open?.Url || st.open?.url || st.merged?.url ? el('a', { href: st.open?.Url || st.open?.url || st.merged.url }, w.pr) : w.pr) : null;
    const rows = [];
    const head = dir === 'waits' ? `${t.ticket} waits on ${w.on || w.pr}` : dir === 'together' ? `${t.ticket} and ${w.on || w.pr} both have open PRs` : dir === 'landed' ? `${w.on || w.pr} has landed` : `Linked to ${w.on || w.pr}`;
    rows.push(step(dir === 'landed' ? 'ok' : dir === 'waits' ? 'me' : 'wait', el('div', {}, pill(dir === 'waits' ? 'waiting' : word, cls), ' ', el('b', {}, head), w.on && j?.status ? ` (Jira: ${j.status})` : '',
        w.why ? el('div', { class: 'muted small' }, w.why) : null),
      el('button', { type: 'button', class: 'ghost sm', 'data-cmd': 'ticket.wait.remove', 'data-ticket': t.ticket, 'data-index': String(i),
        'data-confirm': `Remove the link from ${t.ticket} to ${w.on || w.pr}?${w.why ? `\n\n${w.why}` : ''}` }, 'Remove')));
    if (dir === 'together') rows.push(step('todo', `Neither has landed yet. Once ${w.on || w.pr} merges and its line build passes, ${t.ticket} counts as waiting on it if its own PRs are done by then.`));
    else if (st.phase === 'open') {
      const p = st.open, mine = p.WaitingOn === 'me';
      rows.push(step(mine ? 'me' : 'wait', prLinkEl, ` is open: ${p.Needed || p.Next || (p.approvedBy ? `${p.devApprovals ?? p.approvedBy.length} approval(s)` : 'waiting')}`,
        mine ? '' : '. Not your move: it merges once a second reviewer approves.'));
      rows.push(step('todo', `After it merges: the ${p.Base || p.base || 'line'} build has to pass, then QA retests ${t.ticket} on that build.`));
    } else if (st.phase === 'building' || st.phase === 'buildfail' || st.phase === 'built') {
      const b = st.build, m = st.merged;
      rows.push(step('ok', prLinkEl || w.on, ` merged into ${m.base} ${fmt(m.mergedAt)}.`));
      rows.push(step(st.phase === 'built' ? 'ok' : st.phase === 'buildfail' ? 'me' : 'wait',
        b?.url ? el('a', { href: b.url }, `${m.base} build #${b.number ?? '?'}`) : `${m.base} build`,
        st.phase === 'built' ? ' passed: it carries the fix.' : st.phase === 'buildfail' ? ` ${b.state.toLowerCase()}: check the build.` : b ? ' is running.' : ' has not started yet.'));
      if (st.phase === 'built') rows.push(step('me', el('b', {}, `Ask QA to retest ${t.ticket}`), ` on the ${m.base} build #${b?.number ?? '?'} (or later), then remove this link.`));
    } else rows.push(step('wait', st.phase === 'nodata' ? (!S.prs ? 'Reading PR status from GitHub…' : 'PR status unknown: GitHub could not be read.')
      : `${w.pr || w.on} is not among my open or recently merged PRs; check it on GitHub.`));
    return el('ul', {}, rows);
  }));
}
// Stages plus the gaps between them. A gap after a BLOCKED stage is time the run waited for you; any other gap
// is time no stage was clocked (work between stages, or the session sat idle). Overlapping stages make no gap.
function stageSpans(rows) {
  const out = []; let edge = null, edgeRow = null;
  for (const r of rows) {
    const s = Date.parse(r.start), e = Date.parse(r.end || r.start);
    if (edge != null && s - edge >= 60_000) {
      const you = edgeRow.status === 'BLOCKED', resumed = /resume/i.test(r.name);
      out.push({ gap: true, you, ms: s - edge, start: new Date(edge).toISOString(), end: r.start,
        why: you ? `Waiting for you: ${edgeRow.name} stopped${edgeRow.wait ? ` for a ${edgeRow.wait}` : ''}${resumed ? '; it ends when you resumed the run' : ''}.`
          : `Not clocked: between ${edgeRow.name} and ${r.name}. The session worked outside a timed stage (notes, audit, waiting on an agent) or sat idle.` });
    }
    out.push({ ...r, ms: isNaN(e) || r.status === 'OPEN' ? Date.now() - s : e - s });
    if (!isNaN(e) && (edge == null || e >= edge)) { edge = e; edgeRow = r; }
  }
  return out;
}
const spanDur = ms => { const sec = Math.round(ms / 1000); if (sec < 60) return `${sec} s`; const m = Math.round(sec / 60); return m >= 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m} min`; };
// Elapsed time of a run split into stage time, waiting for you and time no stage clocked.
function spanTotals(spans) {
  const first = spans.find(x => !x.gap), lastEnd = Math.max(...spans.filter(x => !x.gap).map(x => Date.parse(x.start) + x.ms));
  const elapsed = first ? lastEnd - Date.parse(first.start) : 0;
  const you = spans.filter(x => x.gap && x.you).reduce((a, x) => a + x.ms, 0), idle = spans.filter(x => x.gap && !x.you).reduce((a, x) => a + x.ms, 0);
  return { elapsed, you, idle, work: Math.max(0, elapsed - you - idle) };
}
// The latest run as one bar: stages coloured by result, gaps hatched. The full list with times is in the card's drawer.
const STAGE_CLS = { PASS: 'green', DONE: 'green', OK: 'green', OPEN: 'blue', BLOCKED: 'amber', FAIL: 'red', FAILED: 'red', SKIP: '', SKIPPED: '' };
function timeline(t) {
  const rows = t.stage?.timeline || [];
  if (!rows.length) return null;
  const spans = stageSpans(rows), tot = spanTotals(spans);
  // Say how the run ended and where it stopped, so a colour is never the only signal.
  const last = rows.at(-1);
  const mode = t.stage.mode === 'dry' ? 'Dry run (local check only, not the delivery)' : t.stage.mode === 'resume' ? 'Resumed run' : 'Last /ticket-work run';
  const end = last.status === 'BLOCKED' ? `stopped at ${last.name}${last.wait ? ` (${last.wait})` : ''}`
    : ['FAIL', 'FAILED'].includes(last.status) ? `failed at ${last.name}` : last.status === 'OPEN' ? `now in ${last.name}` : `ended with ${last.name} ${last.status}`;
  // The split and the gap reasons live in the drawer's Progress tab; the card keeps one line.
  const label = `${mode} · ${end} · ${spanDur(tot.elapsed)}${t.stage.runs > 1 ? ` · run ${t.stage.runs} of ${t.stage.runs}` : ''}`;
  const tip = x => x.gap ? `${spanDur(x.ms)} · ${clock(x.start)}–${clock(x.end)} · ${x.why}` : [x.name, x.status, spanDur(x.ms), x.wait && `waited: ${x.wait}`, x.start && `${clock(x.start)}–${clock(x.end)}`].filter(Boolean).join(' · ');
  const weight = Math.max(tot.elapsed, 1) / 80;
  return el('div', { class: 'timeline', title: 'Click the card for every stage and gap with its times and reason.' },
    el('span', { class: 'tl-bar' }, spans.map(x => el('span', { class: x.gap ? `tl-seg gap${x.you ? ' you' : ''}` : `tl-seg ${STAGE_CLS[x.status] ?? ''}`, style: `flex-grow: ${Math.max(x.ms, weight)}`, title: tip(x) }))),
    el('span', { class: 'muted small' }, label));
}
// Package builds on the lines the ticket's PRs merged into (Jenkins statuses on the merge commits).
const LB_STATE = { SUCCESS: ['green', 'passed'], FAILURE: ['red', 'failed'], ERROR: ['red', 'error'], PENDING: ['blue', 'running'] };
function lineBuilds(key, full) {
  const prs = mergedOf(key).filter(p => /^Release\//.test(p.base) || full);
  if (!prs.length) return null;
  return el('div', { class: 'lines' }, full ? null : el('span', { class: 'muted small' }, 'Line builds'),
    prs.map(p => {
      const b = p.builds.find(x => /installers/i.test(x.context)) || p.builds[0];
      const [cls, word] = b ? LB_STATE[b.state] || ['', b.state.toLowerCase()] : ['', 'no build yet'];
      return el('span', { class: 'lb', title: [p.pr, `merged ${fmt(p.mergedAt)}`, b?.description, b && `reported ${fmt(b.at)}`].filter(Boolean).join('\n') },
        el('span', { class: 'branch' }, p.base.replace(/^Release\//, 'R/')),
        b?.url ? el('a', { href: b.url }, pill(`#${b.number ?? '?'} ${word}`, cls)) : pill(word, cls),
        full ? el('span', { class: 'muted small' }, ` ${p.pr} · merged ${fmt(p.mergedAt)}${b?.description ? ` · ${b.description}` : ''}`) : null);
    }));
}
// What the ticket waits for, in words, for the CI states the queue reports.
function nextStep(t, q, running) {
  const closing = closingOf(t.ticket);
  if (closing) return el('div', { class: 'next' }, closing.hosted
    ? 'Closing: press Answer, read its question and reply in the box. The session ends by itself once Stop-Ticket marks the ticket done.'
    : 'Closing: answer the takeover question in its terminal window. The card leaves this list once Stop-Ticket marks it done.');
  if (running || t.status !== 'active') return null;
  if (!q) return t.session ? null : handSteps(t);
  const relayLive = relayRunning();
  const mine = prsWaitingOnMe(t.ticket);
  if (mine.length) return el('div', { class: 'next bad' }, `PR waits on you: ${mine.map(p => `${p.PR} (${p.Needed || p.Next})`).join('; ')}. Resume the ticket to answer.`);
  if (q.status === 'DONE') return doneSteps(t, q);
  const text = q.status === 'READY' ? (relayLive ? 'Package ready: the live /ci-relay will finish the handoff (build note, Pending QA).'
      : 'Package ready, but no /ci-relay is live: start it to finish the handoff (build note, Pending QA).')
    : q.status === 'FAILED' ? 'CI failed: resume the ticket to fix it.'
    : q.status === 'RELEASED' ? `CI handed back to the ticket${q.reason ? ` (${q.reason.split(':')[0]})` : ''}: resume it.`
    : null;
  return text ? el('div', { class: `next ${q.status === 'DONE' ? 'done' : ['FAILED', 'RELEASED'].includes(q.status) ? 'bad' : ''}` }, text) : null;
}
// After the CI handoff: each step with its state, so "Finish run" is never read as "the ticket is finished".
// ok = done, wait = someone else's move, me = your move, todo = later. Jira comes from the read-only Jira view.
// A ticket opened after its work keeps the branches of the older key; PRs are found under both.
const prKeys = key => [...new Set([key, ...((S.tickets?.items || []).find(t => t.ticket === key)?.repos || [])
  .map(r => /^RPI-\d+/i.exec(r.branch || '')?.[0]?.toUpperCase()).filter(Boolean)])];
const mergedOf = key => prKeys(key).flatMap(k => S.lines?.items?.[k] || []);
const openPrsOf = key => { const keys = prKeys(key); return (S.prs?.items?.mine || []).filter(p => keys.includes(p.Ticket)); };
const prsKnown = () => !!S.prs && (!S.prs.error || !!S.prs.dataAt);
// Open PRs with who moves next, and merged ones with the build of their line.
function prSteps(t, step) {
  const open = openPrsOf(t.ticket), merged = mergedOf(t.ticket), steps = [];
  if (!prsKnown()) steps.push(step('wait', !S.prs ? 'Reading PR status from GitHub…' : 'PR status unknown: GitHub could not be read. It shows again once GitHub answers.'));
  else {
    const asOf = S.prs.dataAt ? ` (as of ${fmt(S.prs.dataAt)}; GitHub could not be read since)` : '';
    for (const p of open) steps.push(step(p.WaitingOn === 'me' ? 'me' : 'wait', p.Url ? el('a', { href: p.Url }, p.PR) : p.PR,
      ` is open: ${p.Needed || p.Next || 'waiting'}${p.WaitingOn === 'me' ? '' : '. Nothing for you to do; it merges by itself once approved.'}${asOf}`));
    for (const m of merged) {
      const b = m.builds.find(x => /installers/i.test(x.context)) || m.builds[0];
      const word = !b ? 'its line build has not started' : b.state === 'SUCCESS' ? `line build #${b.number ?? '?'} passed` : b.state === 'PENDING' ? `line build #${b.number ?? '?'} is running` : `line build #${b.number ?? '?'} ${b.state.toLowerCase()}`;
      steps.push(step(b?.state === 'SUCCESS' ? 'ok' : b && b.state !== 'PENDING' ? 'me' : 'wait', el('a', { href: m.url }, m.pr), ` merged into ${m.base} ${fmt(m.mergedAt)}; ${word}.`));
    }
    if (!open.length && !merged.length) steps.push(step('ok', `No open PR for ${t.ticket}${asOf}.`));
  }
  return steps;
}
// A ticket registered by hand never enters the CI queue: show its PRs, line builds and Jira, and let you complete it.
function handSteps(t) {
  const step = (state, ...kids) => el('li', { class: state }, ...kids);
  const j = jiraOf(t.ticket), open = openPrsOf(t.ticket), merged = mergedOf(t.ticket), steps = prSteps(t, step);
  const builds = merged.length ? mergedBuild(merged)[0] : 'ok', qaDone = j?.category === 'done';
  if (jiraReady()) steps.push(step(qaDone ? 'ok' : 'wait', j?.status ? `Jira is ${j.status}.` : j?.error ? `Jira: ${j.error}.` : S.jira?.error ? 'Jira status is not readable; see the Jira dot in the header.' : 'Reading Jira…'));
  const left = [!prsKnown() ? 'the PR status is unknown' : open.length ? 'a PR is still open' : '',
    builds === 'bad' ? 'a line build failed' : builds === 'now' ? 'a line build has not passed yet' : '',
    !qaDone ? `Jira is ${j?.status || 'not readable here'}` : ''].filter(Boolean);
  steps.push(step(left.length ? 'todo' : 'me', el('div', {}, el('b', {}, 'Mark completed'), left.length ? ` when you are done with it (now: ${left.join('; ')}).` : ' now: nothing is left open.',
    el('span', { class: 'muted small' }, ' It only closes the ticket here; Jira, PRs, branches and worktrees are not touched.')),
    el('button', { type: 'button', class: `${left.length ? 'ghost' : 'primary'} sm`, 'data-cmd': 'ticket.complete', 'data-ticket': t.ticket,
      'data-confirm': `Mark ${t.ticket} completed in the cockpit?${left.length ? `\n\nNot finished yet: ${left.join('; ')}.` : ''}\n\nRuns Stop-Ticket: the card moves to the closed tickets and any VM lease it holds is released. Jira, PRs, branches and worktrees are not touched.` }, 'Mark completed')));
  return el('div', { class: 'next steps' }, el('b', {}, 'Next steps'), el('ul', {}, steps));
}
function doneSteps(t, q) {
  const j = jiraOf(t.ticket), open = openPrsOf(t.ticket);
  const step = (state, ...kids) => el('li', { class: state }, ...kids);
  const ver = q.installer?.version ? String(q.installer.version).trim() : '';
  const inst = ver ? `installer ${ver}` : 'the installer';
  const steps = [];
  steps.push(step('ok', el('div', {}, `Build #${q.package?.number ?? '?'} passed: ${inst}, built from branch ${q.buildBranch || t.ticket} (the PR head). `,
      el('b', {}, 'This is the build QA installs'), '; Release gets its own build only after the merge.'),
    q.installer?.path ? el('div', { class: 'path' }, el('code', { title: q.installer.path }, q.installer.path),
      el('button', { type: 'button', class: 'ghost sm', 'data-copy': q.installer.path, title: 'Copy the installer path' }, icon('copy'), 'Copy')) : null));
  steps.push(...prSteps(t, step));
  const round = roundOf(t.ticket);
  if (!jiraReady()) steps.push(step('wait', `QA tests ${inst}. The cockpit cannot read Jira yet: run scripts\\Set-JiraToken.ps1 once, then the QA result shows here.`));
  else if (!j?.status) steps.push(step('wait', j?.error ? `Jira: ${j.error}.` : 'Reading Jira…'));
  else if (j.status === 'Failed QA' && waitsOf(t.ticket).some(waitOpen)) steps.push(step('wait', el('div', {}, el('b', {}, 'QA failed, as expected for now: '),
      `the fix it needs is not on this build yet (see Waits on). No new round: QA retests once that build exists.`),
    j.comment ? el('div', { class: 'muted small' }, `${j.comment.author}, ${fmt(j.comment.at)}: “${j.comment.text}”`) : null));
  else if (j.status === 'Failed QA') steps.push(step('me', el('div', {}, el('b', {}, `QA failed${round > 2 ? ` again (${j.failedQa} times)` : ''}. `),
      j.comment ? `${j.comment.author}, ${fmt(j.comment.at)}: “${j.comment.text}”` : 'Read the QA comment in Jira.'),
    el('div', { class: 'muted small' }, `Round ${round} reads that comment, takes Repair (Failed QA → In Development) and fixes it on the same branch and PR, then CI and QA run again.`),
    el('button', { type: 'button', class: 'primary sm', 'data-cmd': 'ticket.launch', 'data-ticket': t.ticket, 'data-resume': '1', 'data-hosted': '1',
      'data-confirm': `Start round ${round} of ${t.ticket}?\n\nRuns here, under Sessions (questions come to this card):\n\n/ticket-work ${t.ticket} --resume\n\nWith Jira in Failed QA it reads the latest QA comment, moves the ticket to In Development by Repair, fixes the defect on the same branch and PR, re-runs every check and hands CI back to the queue.` }, `Start round ${round}`)));
  else if (j.category === 'done') steps.push(step('ok', `QA passed: Jira is ${j.status}.`));
  else steps.push(step('wait', `Jira: ${j.status}. QA tests ${inst}; nothing for you to do until it passes or fails.`));
  // Finish run only marks the cockpit run done (Stop-Ticket); it is the last step, after merge and QA.
  // Never "QA passed" without reading Jira: unknown QA keeps the button plain and the reason in its confirmation.
  const qaDone = j?.category === 'done', blocked = !prsKnown() || open.length > 0 || !qaDone;
  const why = !prsKnown() ? (!S.prs ? 'PR status still loading' : 'PR status unknown') : open.length ? 'a PR is still open' : !jiraReady() ? 'the QA result is not visible here; check Jira first' : !qaDone ? 'QA has not passed yet' : '';
  steps.push(step(blocked ? 'todo' : 'me', el('div', {}, el('b', {}, 'Finish the run'), blocked ? ` after the merge and QA pass (${why}).` : ' now: PRs merged and QA passed.',
    el('span', { class: 'muted small' }, ' It marks the run done and frees its VM lease; the branch, PR and Jira are not touched.')),
    el('button', { type: 'button', class: `${blocked ? 'ghost' : 'primary'} sm`, 'data-cmd': 'ticket.close', 'data-ticket': t.ticket,
      disabled: blocked && (jiraReady() || !prsKnown() || open.length > 0) ? '' : null, title: why ? `Not yet: ${why}` : null,
      'data-confirm': `Finish ${t.ticket}?${why ? `\n\nNote: ${why}.` : ''}\n\nRuns /tickets finish ${t.ticket} here, under Sessions (no terminal window). Its finished session still owns the ticket, so it asks for your yes to take it over; you answer in its reply box. Then it runs Stop-Ticket: the ticket is marked done and its VM lease released. Worktrees, branches, the PR and Jira are not touched.` }, 'Finish run')));
  return el('div', { class: 'next steps' }, el('b', {}, 'Next steps'), el('ul', {}, steps));
}
// A ticket QA failed before and that is being fixed: the round as a chain, so "failed" and "fixed" never look alike.
// Shown once the ticket has left Failed QA (while it sits in Failed QA, Next steps offers Start round).
function roundBlock(t, q) {
  const j = jiraOf(t.ticket);
  if (!j?.failedQa || j.status === 'Failed QA' || j.category === 'done') return null;
  const failed = Date.parse(j.lastFailedQa || '') || 0, after = iso => (Date.parse(iso || '') || 0) > failed;
  const step = (state, ...kids) => el('li', { class: state }, ...kids);
  const run = t.stage?.runStarted, pushed = q?.pushedAt, pkg = q?.package;
  const rows = [
    step('ok', el('b', {}, `Round ${j.failedQa}: QA failed`), j.lastFailedQa ? ` ${fmt(j.lastFailedQa)}` : ''),
    after(run) ? step('ok', `Fix run ${fmt(run)}${t.stage?.name ? ` (last stage ${t.stage.name})` : ''}`) : step('me', 'No fix run since the failure: press Resume.'),
    after(pushed) ? step('ok', `Fix pushed ${fmt(pushed)}${q.prs?.length ? ` to ${q.prs.join(', ')}` : ''}`) : step(after(run) ? 'wait' : 'todo', 'Fix not pushed yet'),
    after(pushed) && pkg ? step(pkg.result === 'SUCCESS' ? 'ok' : pkg.result && pkg.result !== 'SUCCESS' ? 'me' : 'wait',
      pkg.url ? el('a', { href: pkg.url }, `Build #${pkg.number ?? '?'}`) : `Build #${pkg.number ?? '?'}`, pkg.result ? ` ${pkg.result.toLowerCase()}` : ' running')
      : step('todo', 'New build with the fix'),
    step(/QA/i.test(j.status || '') ? 'wait' : 'todo', /QA/i.test(j.status || '') ? `QA retests the fix (Jira ${j.status})` : `QA retest after the build (Jira now ${j.status || '?'})`),
  ];
  return el('div', { class: 'next steps round' }, el('b', {}, `Round ${j.failedQa + 1}: fixing what QA found`), el('ul', {}, rows));
}
// The question of a hosted run, answered on the card: permission buttons, a question's options, or its reply box.
function hostedAnswer(h) {
  const p = h.pending;
  const body = p?.tool === 'AskUserQuestion' ? questionBox(h, p)
    : p ? el('div', { class: 'perm' }, el('div', {}, 'Asks to use ', el('b', {}, p.tool)),
      el('pre', {}, JSON.stringify(p.input, null, 2).slice(0, 1500)),
      el('div', { class: 'actions' },
        el('button', { type: 'button', class: 'primary sm', 'data-cmd': 'session.permission', 'data-id': h.id, 'data-req': p.requestId, 'data-allow': '1' }, 'Allow'),
        el('button', { type: 'button', class: 'ghost sm', 'data-cmd': 'session.permission', 'data-id': h.id, 'data-req': p.requestId, 'data-allow': '0' }, 'Deny')))
    : [replyBox(h) || el('div', { class: 'small' }, h.message), composer(h)];
  return el('div', { class: 'next steps answer' }, el('b', {}, p ? 'Needs your permission' : 'Waiting for your answer'), body);
}
// My open PRs for the ticket whose next move is mine (pr-status: WaitingOn "me").
const prsWaitingOnMe = key => (S.prs?.items?.mine || []).filter(p => p.Ticket === key && p.WaitingOn === 'me');
function cardActions(t, q, running) {
  const closing = closingOf(t.ticket);
  const log = (label, cls) => el('button', { type: 'button', class: `${cls} sm`, 'data-log': closing.hosted.id, 'data-goto': 'sessions' }, label);
  // The close session waits for a reply (usually the yes to adopt): answer from the card; the dialog shows its request.
  if (closing?.hosted?.status === 'waiting') {
    const ask = (closing.hosted.message || '').slice(0, 400);
    const reply = (label, cls) => el('button', { type: 'button', class: `${cls} sm`, 'data-cmd': 'session.send', 'data-id': closing.hosted.id, 'data-text': label,
      'data-confirm': `Send "${label}" to close ${t.ticket}?\n\nIt asked:\n${ask}\n\nSee the full request under Sessions (Log).` }, label);
    return [reply('Yes', 'primary'), reply('No', 'ghost'), log('Log', 'ghost')];
  }
  if (closing?.hosted) return log('Answer', 'primary');
  if (closing) return pill('closing', 'amber', 'A /tickets finish window is open for this ticket.');
  const btn = (cls, attrs, label) => el('button', { type: 'button', class: `${cls} sm`, ...attrs }, label);
  // Hosted here: stop it from the card (it keeps its notes and audit; Resume carries on later).
  const h = hostedOf(t.ticket);
  if (h) return [t.paused ? pill('pausing', 'amber') : null, h.status === 'working' && !t.paused ? btn('ghost', { 'data-cmd': 'ticket.pause', 'data-ticket': t.ticket,
      'data-confirm': `Pause ${t.ticket}? It finishes the step in hand, records PAUSED and stops.` }, 'Pause') : null,
    btn('ghost danger', { 'data-cmd': 'session.stop', 'data-id': h.id,
      'data-confirm': `Stop ${t.ticket}'s session now?\n\nThe process ends at once, even mid-step. Its notes, audit, worktree and leases stay; Resume carries on. Prefer Pause while it is working.` }, 'Stop')];
  const unpause = btn(running ? 'ghost' : 'primary', { 'data-cmd': 'ticket.unpause', 'data-ticket': t.ticket,
    title: 'Remove the pause file' + (running ? ': the run carries on at its next stage' : '; then press Resume') }, 'Unpause');
  if (running && t.paused) return [pill('pausing', 'amber', `Paused ${ago(t.paused)}: it stops after the step in hand.`), unpause];
  if (running) return [pill('running', 'green', 'Its own session is working; Resume would start a second owner.'),
    btn('ghost', { 'data-cmd': 'ticket.pause', 'data-ticket': t.ticket,
      'data-confirm': `Pause ${t.ticket}?\n\nWrites state\\tickets\\${t.ticket}.pause. /ticket-work checks it before each stage: it finishes the step in hand, records PAUSED in the audit and stops. Leases and the worktree stay. Unpause, then Resume to carry on.` }, 'Pause')];
  if (t.status !== 'active') return null;
  if (t.paused) return [pill('paused', 'amber', `Paused ${ago(t.paused)}. Resume would stop again at once.`), unpause];
  const resume = btn('ghost', { 'data-cmd': 'ticket.launch', 'data-ticket': t.ticket, 'data-resume': '1', 'data-hosted': '1', title: 'Continue /ticket-work here, under Sessions; its questions come to this card',
    'data-confirm': `Resume ${t.ticket} here, under Sessions:\n\n/ticket-work ${t.ticket} --resume\n\nIt loads the ticket's notes and audit and continues from the first stage not yet proven. Its questions and permission prompts come to this card as buttons. (For a terminal window use Run… and pick Terminal.)` }, 'Resume');
  // A reviewer waits on an answer: closing now would drop the session that should reply.
  if (prsWaitingOnMe(t.ticket).length) { resume.className = 'primary sm'; return [resume]; }
  // The DONE card carries its own buttons in Next steps (Start round, Finish run).
  if (q?.status === 'DONE') return null;
  // Registered by hand and merged: there is no run to resume; Mark completed is in Next steps.
  if (!q && !t.session && mergedOf(t.ticket).length && !openPrsOf(t.ticket).length) return null;
  // Never reached CI and idle a day: an abandoned run you may close (the server checks the same).
  if (!q && t.session && (t.idleHours ?? 0) >= 24) return [btn('ghost', { 'data-cmd': 'ticket.close', 'data-ticket': t.ticket,
    'data-confirm': `Finish ${t.ticket}? It never reached CI and has been idle ${t.idleHours} h.\n\nRuns /tickets finish ${t.ticket} here, under Sessions. It asks for your yes to take over the old session, then runs Stop-Ticket: the ticket is marked done and any VM it names is freed. Unfinished work stays in its worktree and branch; nothing is pushed, and Jira is not touched.\n\nIf the work should go on, press Resume instead.` }, 'Finish run'), resume];
  if (q && !['DONE', 'FAILED', 'RELEASED'].includes(q.status) && !relayRunning()) return [btn('primary', { 'data-cmd': 'relay.launch',
    'data-confirm': 'Open a new terminal window running /ci-relay?\n\nIt finishes every ticket handed to the CI queue (build note, development result, Pending QA). Only one relay may be live; the cockpit refuses if one is.' }, 'Run /ci-relay'), resume];
  return [resume];
}
// What each recent launch did: terminal window, then the ticket's own manifest and audit as it starts working.
// A log, so it sits folded under the tickets; a fresh launch opens it once so the click gets feedback.
let launchSeen = '';
function renderLaunches() {
  const list = (S.launches || []).filter(l => Date.now() - new Date(l.at).getTime() < 24 * 3_600_000);
  const wrap = $('launches-wrap');
  wrap.hidden = !list.length;
  if (!list.length) return fill('launches');
  // A guard that refused a second launch (already running, just opened) is not a failure: the first one owns the ticket.
  const refused = l => !l.ok && /already running|was opened \d+ s ago|second owner/i.test(String(l.error || ''));
  const newest = list[0].at, failed = list.filter(l => !l.ok && !refused(l)).length, nRefused = list.filter(refused).length;
  if (newest !== launchSeen) {
    if (launchSeen && Date.now() - new Date(newest).getTime() < 120_000) wrap.open = true;
    launchSeen = newest;
  }
  fill('launches-sum', icon('chevron'), `Launch history (24 h)`, pill(String(list.length)), failed ? pill(`${failed} failed`, 'red') : null,
    nRefused ? pill(`${nRefused} refused`, '', 'A second launch was refused because the ticket was already running; nothing broke') : null);
  const tickets = new Map((S.tickets?.items || []).map(t => [t.ticket, t]));
  fill('launches', list.map(l => {
    const t = tickets.get(l.ticket);
    const moved = t && new Date(t.audit?.updated || t.updated || 0) > new Date(l.at);
    const a = agentOf(l.ticket), mine = l.ok && a && new Date(a.started) >= new Date(new Date(l.at).getTime() - 60_000);
    const [cls, label] = refused(l) ? ['', 'Refused: already running'] : !l.ok ? ['red', 'Failed'] : mine ? ['green pulse', t?.stage ? `Running · ${t.stage.name}` : 'Running']
      : S.agents && !S.agents.error && Date.now() - new Date(l.at).getTime() > 90_000 ? ['', 'Ended']
      : moved ? ['green', 'Working in its window'] : ['blue pulse', 'Window opened, waiting for the agent'];
    return el('div', { class: 'item' }, el('span', { class: `dot ${cls}` }),
      el('div', { class: 'main-col' },
        el('div', { class: 'title' }, el('b', {}, l.ticket || '?'), ' ', el('code', {}, l.prompt || (l.resume ? '--resume' : ''))),
        el('div', { class: 'sub' }, [fmt(l.at), l.error || (moved ? `last audit: ${t.audit?.last?.at(-1) || 'manifest updated'}` : 'Look for the new terminal window titled with the ticket key.'), mine && `PID ${a.pid}`].filter(Boolean).join(' · '))),
      el('div', { class: 'side-col' }, pill(label, cls.split(' ')[0])));
  }));
}

// A /ticket-work window with no ticket file: a dry run (it registers nothing) or one still setting up.
const looseAgents = () => Object.entries(S.agents?.items || {})
  .filter(([k, a]) => a.kind === 'work' && !(S.tickets?.items || []).some(t => t.ticket === k)).map(([k, a]) => ({ key: k, ...a }));
function looseCard(a) {
  const what = a.dry ? 'Dry run: local validation only, no manifest, lease, commit or Jira write.' : 'No ticket file yet: the run may still be setting up.';
  return el('div', { class: 'card', style: '--accent: var(--brand2)' },
    el('div', { class: 'head' }, el('span', { class: 'key' }, a.key), pill(a.dry ? 'dry run' : 'no ticket file', a.dry ? 'blue' : 'amber')),
    el('div', { class: 'run on' }, el('span', { class: `dot ${a.idle ? '' : 'green pulse'}` }),
      el('span', {}, el('b', {}, a.idle ? 'Window open · idle' : 'Running'),
        a.idle ? ` · nothing running since ${ago(a.idleSince)} · PID ${a.pid}` : ` · PID ${a.pid} · started ${ago(a.started)}`), a.idle ? closeWinBtn(a.key, a) : null),
    el('div', { class: 'next' }, what),
    el('div', { class: 'foot' }, el('span', {}, `Findings: TicketLogs\\scratchpad\\${a.key}`)));
}
// My unfinished Jira issues that have no ticket file here yet; "Run…" opens the run form with the key filled in.
function renderAssigned() {
  const sec = S.assigned, wrap = $('assigned-wrap');
  wrap.hidden = !sec || sec.setup === false;
  if (wrap.hidden) return fill('assigned');
  const here = new Set((S.tickets?.items || []).map(t => t.ticket)), list = (sec.items || []).filter(i => !here.has(i.key));
  fill('assigned-sum', icon('chevron'), 'Assigned to me in Jira, not started here', pill(sec.error && !sec.dataAt ? '?' : String(list.length)));
  fill('assigned', errLine(sec), list.length ? list.map(i => el('div', { class: 'item' },
    el('span', { class: `dot ${i.status === 'Failed QA' ? 'red' : JIRA_CLS[i.category] ?? ''}` }),
    el('div', { class: 'main-col' },
      el('div', { class: 'title' }, S.jiraSite ? el('a', { href: `${S.jiraSite}/browse/${i.key}`, class: 'key' }, i.key) : el('b', {}, i.key), ' ', i.summary),
      el('div', { class: 'sub' }, [i.type, i.fixVersions?.length && `Fix ${i.fixVersions.join(', ')}`, `updated ${ago(i.updated)}`].filter(Boolean).join(' · '))),
    el('div', { class: 'side-col' }, pill(i.status, i.status === 'Failed QA' ? 'red' : JIRA_CLS[i.category] ?? ''),
      el('button', { type: 'button', class: 'ghost sm', 'data-run-form': i.key, title: 'Open the run form with this ticket filled in; choose the line and repos there' }, 'Run…'))))
    : sec.error ? null : empty('Every unfinished ticket assigned to you is already here.'));
}
function renderTickets(d) {
  renderLaunches(); renderAssigned();
  const sec = S.tickets || { items: [] };
  const queue = new Map((S.queue?.items || []).map(e => [e.ticket, e]));
  $('tickets-count').textContent = `${d.active.length} active · ${sec.items.length} total`;
  const loose = looseAgents();
  // Typing an answer on a card: hold the redraw so the caret and text stay (the update lands on blur).
  const a = document.activeElement;
  if (!(a && /^(TEXTAREA|INPUT)$/.test(a.tagName) && a.closest('#tickets-active'))) {
    fillStable('tickets-active', errLine(sec), d.active.length || loose.length
      ? [loose.map(looseCard), d.active.map(t => ticketCard(t, queue))] : empty('No ticket has moved in the last 24 hours.'));
    for (const x of document.querySelectorAll('#tickets-active textarea[data-draft]')) x.value = drafts.get(x.dataset.draft) || '';
  }
  $('tickets-idle-wrap').hidden = !d.idle.length;
  fill('tickets-idle-sum', icon('chevron'), `${plural(d.idle.length, 'idle or closed ticket')}`);
  fillStable('tickets-idle', d.idle.map(t => ticketCard(t, queue)));
}

// "45 min", "2 h 05 min", "3 d 4 h".
function dur(m) {
  if (m == null) return '';
  if (m < 60) return `${m} min`;
  if (m < 48 * 60) return `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')} min`;
  return `${Math.floor(m / 1440)} d ${Math.round((m % 1440) / 60)} h`;
}
// Queued → build started → installer written → handed off, each with its time and the time spent in between.
function ciTimes(e) {
  const t = e.times || {}, closed = e.status === 'DONE';
  const cell = (label, at, note) => el('div', { class: 'tc' }, el('span', { class: 'muted small' }, label),
    el('b', {}, at ? fmt(at) : '—'), note ? el('span', { class: 'muted small' }, note) : null);
  return el('div', { class: 'ci-times' },
    cell('Queued', t.queued),
    cell('Build started', t.started, t.waitMin != null ? `${t.started ? 'waited' : 'waiting'} ${dur(t.waitMin)}` : ''),
    cell('Installer', t.built, t.buildMin != null ? `${t.built ? 'built in' : 'building'} ${dur(t.buildMin)}` : ''),
    cell(closed ? 'Finished' : 'Handoff', t.done, t.handoffMin != null ? `${t.done ? 'handoff took' : 'waiting'} ${dur(t.handoffMin)}` : ''),
    cell('Total', null, t.totalMin != null ? `${closed ? '' : 'so far '}${dur(t.totalMin)}` : ''));
}
// Your one-word OK for a queued approval, as a button.
// An approve run for the PR that is live, or ended under a minute ago (before the queue file refreshes).
// The approve run of a PR, while it runs and for 30 minutes after, so its result stays on the row until GitHub data catches up.
const approving = pr => (S.sessions || []).find(s => s.subject === `approve:${pr}` && (s.live || Date.now() - Date.parse(s.updatedAt) < 30 * 60_000));
// The skill ends with "I posted your approval on <pr>" once GitHub accepted it.
const approvedPosted = s => !s.live && s.status !== 'failed' && /\bposted\b.*\bapprov/i.test(s.message || '');
const approveBtn = pr => {
  const s = approving(pr);
  if (!s) return approveButton(pr);
  const log = (text, cls, title) => el('a', { href: '#sessions', 'data-log': s.id, 'data-goto': 'sessions', title }, pill(text, cls));
  if (s.live) return log(`Posting approval · ${ago(s.createdAt).replace(' ago', '')}`, 'blue', s.message || '');
  if (approvedPosted(s)) return log(`Approved on GitHub · ${clock(s.updatedAt).slice(0, 5)}`, 'green', s.message);
  return log(s.status === 'failed' ? 'Approve failed · see log' : 'Not approved · see log', s.status === 'failed' ? 'red' : 'amber', s.message || '');
};
const approveButton = pr => el('button', { type: 'button', class: 'primary sm', 'data-cmd': 'review.approve', 'data-pr': pr,
  'data-confirm': `Approve ${pr} on GitHub under your account?\n\nRuns /review-queue approve ${pr}: it posts the approval it drafted, pinned to the commit it reviewed. If new commits arrived since, the skill does not approve.` }, 'Approve');
function buildState(b) { return !b ? '' : b.building ? 'run' : b.result === 'SUCCESS' ? 'done' : b.result ? 'fail' : 'run'; }
function renderCi(d) {
  const sec = S.queue || { items: [] };
  $('ci-count').textContent = `${d.queueOpen.length} open`;
  if (!sec.items.length) return fill('ci-list', errLine(sec), empty('The CI queue is empty.'));
  const firstClosed = sec.items.find(e => e.status === 'DONE');
  fill('ci-list', errLine(sec), relayPanel(d), sec.items.flatMap(e => [e === firstClosed ? el('div', { class: 'divider muted small' }, 'Finished') : null, ciEntry(e)]));
}
// Who runs the relay: hosted here (a "/ci-relay tick" session every 10 minutes while the queue has work),
// a terminal window, or nobody.
function relayPanel(d) {
  const h = S.relayHost || {}, s = h.session;
  const hostBtn = on => el('button', { type: 'button', class: `${on ? 'primary' : 'ghost'} sm`, 'data-cmd': 'relay.host', 'data-on': on ? '1' : '',
    'data-confirm': on
      ? 'Host the CI handoff (/ci-relay) in the cockpit?\n\nEvery 10 minutes, while the CI queue has an entry to handle, the cockpit runs "/ci-relay tick" as a session under Sessions (same skill, auto permission mode as the terminal relay). It never runs while STOP is set, while a terminal relay is open, or while another relay\'s heartbeat is fresh.'
      : 'Stop hosting the CI handoff here? A tick that is running finishes; no new ticks start.' }, on ? 'Host it here' : 'Turn off');
  if (h.error) return el('div', { class: 'toolbar' }, pill('CI handoff host unreadable', 'red'), el('span', { class: 'muted small' }, h.error));
  if (h.enabled) return el('div', { class: 'toolbar relay' },
    el('span', { class: `dot ${s?.live ? 'blue pulse' : 'green'}` }),
    el('span', {}, el('b', {}, s?.live ? 'CI handoff tick running here' : 'CI handoff hosted here'),
      el('span', { class: 'muted small' }, ` · ${[h.lastTick && `last tick ${ago(h.lastTick)}`, !s?.live && h.lastSkip && h.lastSkip !== 'off' && `idle: ${h.lastSkip}`].filter(Boolean).join(' · ') || 'no tick yet'}`)),
    s ? el('button', { type: 'button', class: 'ghost sm', 'data-log': s.id, 'data-goto': 'sessions' }, 'Log') : null,
    s?.live ? null : el('button', { type: 'button', class: 'ghost sm', 'data-cmd': 'relay.tick',
      'data-confirm': 'Run "/ci-relay tick" now instead of waiting for the next 10-minute tick?' }, 'Tick now'),
    hostBtn(false));
  if (S.relay?.alive || S.agents?.relay) return el('div', { class: 'toolbar relay' }, el('span', { class: 'dot green' }),
    el('span', {}, el('b', {}, 'CI handoff runs in a terminal window'), el('span', { class: 'muted small' }, S.relay?.ageMinutes != null ? ` · heartbeat ${S.relay.ageMinutes} min ago` : '')));
  if (!d.queueOpen.length) return el('div', { class: 'toolbar relay' }, el('span', { class: 'dot' }),
    el('span', { class: 'muted small' }, 'CI handoff not running; nothing in the queue needs it.'), hostBtn(true));
  return el('div', { class: 'toolbar relay warn' }, pill(S.relay?.never ? 'CI handoff not running' : 'CI handoff stale', 'amber'),
    el('span', { class: 'muted small' }, `${d.queueOpen.length} open ${d.queueOpen.length === 1 ? 'entry needs' : 'entries need'} /ci-relay to finish`),
    hostBtn(true),
    el('button', { type: 'button', class: 'ghost sm', 'data-cmd': 'relay.launch',
      'data-confirm': 'Open a new terminal window running /ci-relay?\n\nIt finishes every ticket handed to the CI queue (build note, development result, Pending QA). Only one relay may be live; the cockpit refuses if one is.' }, 'Terminal window'));
}
function ciEntry(e) {
  {
    const check = e.check ? buildState(e.check) : e.package ? 'done' : e.status === 'CHECK_RUNNING' ? 'run' : '';
    let pkg = e.package ? buildState(e.package) : e.status === 'PACKAGE_RUNNING' ? 'run' : '';
    if (e.status === 'FAILED' && check !== 'fail' && pkg !== 'fail') pkg = 'fail';
    const inst = e.installer?.path ? 'done' : e.status === 'INSTALLER_MISSING' ? 'fail' : '';
    const hand = e.status === 'DONE' ? 'done' : e.status === 'RELEASED' ? 'fail' : e.actionable ? 'wait' : '';
    const released = e.status === 'RELEASED';
    const steps = [['Pushed', e.pushedAt ? 'done' : ''], ['Check', check], ['Package', pkg], ['Installer', inst], [released ? 'Released back' : 'Handed off', hand]];
    const b = e.package || e.check;
    const cls = e.status === 'FAILED' || released ? 'red' : e.actionable ? 'amber' : e.status === 'DONE' ? 'green' : 'blue';
    return el('div', { class: 'ci' },
      el('div', { class: 'top' }, ticketLink(e.ticket), (e.prs || []).map(p => prLink(p)),
        b?.url ? el('a', { href: b.url }, `Build #${b.number ?? '?'}`) : null,
        e.installer?.version ? el('span', { class: 'muted small' }, e.installer.version.trim()) : null,
        pill(released ? 'RELEASED · resume the ticket' : e.actionable ? `${e.status} · waiting` : e.status, cls,
          released ? 'The CI handoff handed this entry back to the ticket; its own session must resume it.' : '')),
      el('div', { class: 'steps' }, steps.map(([label, st]) => el('div', { class: `step ${st}` }, el('span', { class: 'track' }), label))),
      released && e.reason ? el('div', { class: 'next bad' }, `Why: ${e.reason}`) : null,
      ciTimes(e),
      el('div', { class: 'muted small' }, [e.pushedAt && `Pushed ${fmt(e.pushedAt)}`, e.lastChecked && `checked ${ago(e.lastChecked)}`, e.lastError].filter(Boolean).join(' · ')));
  }
}

// ---------------------------------------------------------------- pull requests: tabs
let prTab = 'review';
// My review of a requested PR: GitHub's latest review first (manual ones too), then the auto-review state.
const GH_VERDICT = { APPROVED: 'APPROVE', CHANGES_REQUESTED: 'REQUEST_CHANGES', COMMENTED: 'COMMENT' };
function myReview(pr) {
  const auto = (S.reviews?.items?.reviewed || []).find(x => x.pr === pr);
  const r = (S.requests?.items || []).find(x => x.pr === pr), gh = r?.myLast;
  if (gh && GH_VERDICT[gh.state] && (!auto || gh.commit === r.head || auto.sha !== r.head)) {
    return { pr, verdict: GH_VERDICT[gh.state], sha: gh.commit, at: gh.at, url: auto?.sha === gh.commit ? auto.url : r.url };
  }
  return auto;
}
const reviewedAtHead = r => { const m = myReview(r.pr); return !!m && !!r.head && m.sha === r.head; };
const dismissed = r => r.myLast?.state === 'DISMISSED' && !reviewedAtHead(r);
// The author answered (comment or thread reply) after my latest review, even without a new commit.
// My own later comment counts as answering, so the reply no longer waits on me.
const replied = r => {
  const rev = myReview(r.pr)?.at || r.myLast?.at;
  if (!rev || !r.authorAt) return false;
  const at = r.myCommentAt && r.myCommentAt > rev ? r.myCommentAt : rev;
  return r.authorAt > at;
};
const involved = r => r.involved !== false;
// An approval queued at this head waits for my OK, so the PR still waits on me (To review, not Reviewed by me).
const awaitingOk = r => !r.enough && (S.reviews?.items?.approvals || []).some(x => x.pr === r.pr);
// The author asked me again after my review (GitHub lists me as requested once more), even on the same commit.
const rereq = r => !!r.rerequested && !r.enough;
const needsMyReview = r => involved(r) && !r.enough && (awaitingOk(r) || !reviewedAtHead(r) || replied(r) || rereq(r));
const reviewing = pr => (S.sessions || []).find(s => s.live && s.subject === `review:${pr}`);

// Compact row parts: short login, ticket key, repo, age, and small chips instead of long " · " lines.
const who = login => { const s = String(login || '').replace(/_[a-z0-9-]+$/i, ''); return /^[0-9a-f]{16,}$/i.test(s) ? `${s.slice(0, 7)}…` : s; };
const ticketIn = t => (/\bRPI-\d+\b/i.exec(t || '') || [])[0]?.toUpperCase();
const repoOf = pr => String(pr).split('#')[0].replace(/^rp-(dev-)?/, '');
const days = iso => (iso ? Math.max(0, Math.floor((Date.now() - Date.parse(iso)) / 86_400_000)) : null);
const chip = (text, cls = '', title) => el('span', { class: `chip ${cls}`, title }, text);
const meta = (...k) => el('div', { class: 'meta' }, k.flat().filter(x => x != null && x !== false && x !== ''));
const prTitle = (pr, url, title, branch) => {
  const t = ticketIn(title) || ticketIn(branch), text = String(title || '').replace(/^RPI-\d+\s*[-:]?\s*/i, '');
  return el('div', { class: 'title', title: title || '' }, url ? el('a', { href: url }, pr) : pr, ' ',
    t ? ((S.tickets?.items || []).some(x => x.ticket === t) ? el('a', { href: '#tickets', class: 'chip ticket', 'data-open-ticket': t, title: `Open ${t}` }, t) : chip(t, 'ticket')) : null, ' ', text && text !== t ? text : el('span', { class: 'muted' }, branch ? `branch ${branch}` : '(no title)'));
};
// Row chips shared by the review lists: base line, CI, conflict, size, author.
const baseChip = b => b ? chip(b.replace(/^Release\//, 'R/'), 'base', `Base branch ${b}`) : null;
const CI_CHIP = { SUCCESS: ['CI green', 'green'], FAILURE: ['CI red', 'red'], ERROR: ['CI error', 'red'], PENDING: ['CI running', 'blue'], EXPECTED: ['CI waiting', 'blue'] };
const ciChip = s => { const c = CI_CHIP[s]; return c ? chip(c[0], c[1], 'Checks on the head commit') : null; };
function sizeChip(r) {
  if (r.additions == null) return null;
  const n = r.additions + r.deletions, [cls, word] = n >= 400 ? ['red', 'large'] : n >= 100 ? ['amber', 'medium'] : ['', 'small'];
  return chip(`+${r.additions} −${r.deletions} · ${plural(r.files, 'file')}`, cls, `${word} change: ${n} lines in ${plural(r.files, 'file')}`);
}
const authorChip = r => chip(r.authorName || who(r.author), 'who', r.author);
// Open PRs of the same ticket elsewhere (one per repo or line): they usually land together.
function twinsChip(r, all) {
  const k = ticketIn(r.title) || ticketIn(r.branch);
  // Without a ticket key (e.g. RPI-Q3-2.5.6-QA) the same title in another repo is the twin.
  const twins = all.filter(x => x.pr !== r.pr && (k ? (ticketIn(x.title) || ticketIn(x.branch)) === k : x.title === r.title));
  return twins.length ? chip(`+${plural(twins.length, 'twin')}`, 'blue', `Same ticket: ${twins.map(x => `${x.pr}${x.base ? ` → ${x.base}` : ''}`).join(', ')}`) : null;
}
// Repo filter chips above each PR list.
let prRepo = '';
function repoBar(prs) {
  const repos = [...new Set(prs.map(repoOf))].sort();
  if (repos.length < 2) return null;
  const b = (id, label, n) => el('button', { type: 'button', class: `chip filter${prRepo === id ? ' on' : ''}`, 'data-repo-filter': id }, label, n != null ? el('span', { class: 'n' }, String(n)) : null);
  return el('div', { class: 'repo-bar' }, b('', 'All repos'), repos.map(r => b(r, r, prs.filter(p => repoOf(p) === r).length)));
}
document.addEventListener('click', e => { const f = e.target.closest?.('[data-repo-filter]'); if (f) { prRepo = f.dataset.repoFilter; render(); } });

// Free-text filter over the PR tabs; every word must match the number, title or author.
let prQuery = '';
const prMatch = (...fields) => {
  if (prRepo && repoOf(fields[0]) !== prRepo) return false;
  if (!prQuery) return true;
  const hay = fields.filter(Boolean).join(' ').toLowerCase();
  return prQuery.split(/\s+/).every(w => hay.includes(w));
};

// The /pr-status fix session that still matters: running, or waiting for my reply (the same rule as "Needs me",
// so a session whose process ended with a cockpit restart still shows; Reply resumes it).
// The /pr-status fix session worth a line above the tabs: working, or really waiting for an answer from me.
// One whose last reply asks nothing (askKind open) is done and shows nothing here.
const prFixSession = () => (S.sessions || []).find(x => x.kind === 'pr-fix' && (x.live && x.status === 'working' || x.status === 'permission'
  || (x.status === 'waiting' && x.ask !== 'open' && Date.now() - Date.parse(x.updatedAt) < 86400_000)));
function prFixBanner(d) {
  const s = prFixSession();
  if (!s) return fill('prs-banner');
  const working = s.status === 'working';
  const what = s.status === 'permission' ? 'asks to run a tool' : { choice: 'asks you to choose', yesall: 'asks for your OK', yesno: 'asks for your OK' }[s.ask] || 'asks you something';
  fill('prs-banner', el('div', { class: `toolbar fix-banner${working ? '' : ' ask'}` },
    dot(working ? 'blue pulse' : 'amber'),
    el('span', { class: 't' }, el('b', {}, '/pr-status fix'), working ? ` is working · last activity ${ago(s.updatedAt)}` : ` ${what}`),
    el('button', { type: 'button', class: `${working ? 'ghost' : 'primary'} sm`, 'data-log': s.id, 'data-goto': 'sessions' }, working ? 'Watch' : 'Answer'),
    el('button', { type: 'button', class: 'ghost sm danger', 'data-cmd': 'session.stop', 'data-id': s.id, 'data-confirm': 'Stop the pr-status fix session?' }, 'Stop')));
}
function renderPrs(d) {
  prFixBanner(d);
  const reqs = S.requests?.items || [];
  const reviewedN = reqs.filter(r => involved(r) && reviewedAtHead(r) && !replied(r) && !awaitingOk(r) && !rereq(r)).length;
  const tabs = [['review', 'To review', d.toReview.length], ['reviewed', 'Reviewed by me', reviewedN], ['mine', 'Mine', d.prsMine.length],
    ['all', 'All open', reqs.filter(r => !involved(r)).length],
    ['history', 'Auto-review history', (S.reviews?.items?.reviewed || []).length]];
  fill('prs-tabs', tabs.map(([id, label, n]) =>
    el('button', { type: 'button', role: 'tab', class: `tab${prTab === id ? ' on' : ''}`, 'data-tab': id, 'aria-selected': String(prTab === id) },
      label, el('span', { class: 'n' }, String(n)))));
  if (prTab === 'mine') renderMine();
  else if (prTab === 'history') renderReviews(d);
  else renderToReview(prTab);
}

// Live progress of a running session: phase, step count, current action, elapsed time.
function phase(s) {
  const m = s.message || '';
  if (/post\.ps1|pulls\/\d+\/reviews|Posting|posted/i.test(m)) return 'Posting the review';
  if (/body-|Write ·|write the review/i.test(m)) return 'Writing the review';
  if ((s.steps || 0) <= 2) return 'Starting';
  return 'Checking the change';
}
const progress = s => el('div', { class: 'progress' },
  el('div', { class: 'small' }, el('b', {}, phase(s)), ` · step ${s.steps || 0} · ${ago(s.createdAt).replace(' ago', '')} so far · last activity ${ago(s.updatedAt)}`),
  el('div', { class: 'muted small ellipsis', title: s.message }, s.message || ''),
  el('div', { class: 'bar-live' }, el('span', {})));

// One status per requested PR; it drives the dot colour.
const PR_STATE = {
  reviewing: ['blue pulse', 'Reviewing now'], failed: ['red pulse', 'Last review run failed'],
  changes: ['red', 'I requested changes'], comment: ['blue', 'I commented'], approved: ['green', 'Approved'],
  enough: ['green', 'Enough approvals'], stale: ['amber', 'New commits since my review'], todo: ['amber', 'Needs my review'],
  dismissed: ['amber', 'My review was dismissed by new commits'], replied: ['amber', 'The author replied after my review'],
  rerequested: ['amber', 'The author asked me to review again'],
};
function prState(r) {
  if (reviewing(r.pr)) return 'reviewing';
  const last = (S.sessions || []).find(s => s.subject === `review:${r.pr}`);
  if (last?.status === 'failed') return 'failed';
  const mine = myReview(r.pr);
  if (mine && replied(r) && !r.enough) return 'replied';
  if (rereq(r)) return 'rerequested';
  if (mine && reviewedAtHead(r)) return mine.verdict === 'REQUEST_CHANGES' ? 'changes' : mine.verdict === 'APPROVE' ? 'approved' : 'comment';
  if (r.enough) return 'enough';
  if (dismissed(r)) return 'dismissed';
  return mine ? 'stale' : 'todo';
}

// The PR's ticket failed QA before: this PR is a re-fix, so check the QA finding is what it fixes.
function qaRefixChip(title) {
  const key = /\bRPI-\d+\b/i.exec(String(title || ''))?.[0]?.toUpperCase(), j = key && jiraOf(key);
  if (!j?.failedQa) return null;
  return chip(`QA re-fix #${j.failedQa}`, 'red', `${key} failed QA ${j.failedQa} time(s)${j.lastFailedQa ? `, last ${fmt(j.lastFailedQa)}` : ''}. Check that this PR fixes what QA found.${j.comment ? `\n\n${j.comment.author}: ${j.comment.text}` : ''}`);
}
// No push, comment or review for 14 days: folded under the active ones.
const STALE_DAYS = 14;
const stale = r => (Date.now() - Date.parse(r.updatedAt)) / 86_400_000 >= STALE_DAYS;
function renderToReview(tab) {
  const sec = S.requests;
  if (!sec) return fill('prs-list', skeleton(3));
  const need = S.reviewApprovalsEnough || 2;
  const row = r => {
    const mine = myReview(r.pr), atHead = reviewedAtHead(r), busy = reviewing(r.pr);
    const [dotCls, stateLabel] = PR_STATE[prState(r)];
    const [vLabel, vCls] = mine ? (VERDICT[mine.verdict] || [mine.verdict, '']) : [];
    const approvals = r.approvedBy.length ? `approved by ${r.approvedBy.join(', ')}` : 'no approvals yet';
    let side;
    const qpos = (S.reviewPending || []).indexOf(r.pr) + 1;
    const queuedOk = (S.reviews?.items?.approvals || []).find(x => x.pr === r.pr);
    if (r.enough) side = pill(`${r.devApprovals} approvals · enough`, 'green', 'Two developer approvals: no more review needed');
    // Reviewed already: the approval waits for your OK, so another review run would find nothing to do.
    else if (!queuedOk && approving(r.pr) && !approving(r.pr).live && approvedPosted(approving(r.pr)) && !reviewedAtHead(r)) side = approveBtn(r.pr);
    else if (queuedOk && !busy) side = approving(r.pr) ? approveBtn(r.pr) : [pill('Approval queued · your OK', 'amber',
      `Reviewed at ${queuedOk.detail || 'its head'}. Another review run would post nothing.`), approveBtn(r.pr)];
    else if (qpos) side = [pill(`Queued #${qpos}`, 'blue', 'Starts when the running review finishes'),
      el('button', { type: 'button', class: 'ghost sm', 'data-cmd': 'review.unqueue', 'data-pr': r.pr }, 'Remove')];
    else if (busy) side = [el('a', { href: '#sessions' }, pill(`Reviewing · ${ago(busy.createdAt).replace(' ago', '')}`, 'blue', `Last activity ${ago(busy.updatedAt)}`)),
      el('button', { type: 'button', class: 'ghost sm danger', 'data-cmd': 'review.cancel', 'data-id': busy.id,
        'data-confirm': `Cancel the review of ${r.pr}? Nothing is posted if it has not reached the posting step.` }, 'Cancel')];
        // Same commit, only a reply since: a normal run would skip it, so the follow-up mode checks the answers instead.
    // A re-request on the same commit too: a normal run skips a commit I reviewed, follow-up does not (SKILL.md §3a).
    else if (atHead && (replied(r) || rereq(r))) side = [el('a', { href: r.url, class: 'small' }, replied(r) ? 'Read the reply' : 'open'),
      el('button', { type: 'button', class: 'primary sm', 'data-cmd': 'review.followup', 'data-pr': r.pr,
        'data-confirm': `Follow up on ${r.pr} with /review-queue follow-up?\n\n${replied(r) ? `It reads ${who(r.author)}'s reply` : `${who(r.author)} asked you to review again on the commit you already reviewed. It rereads your review and everything after it`}, checks each point against the PR body, CI and code, then either queues an approval for your OK (nothing is approved without it) or posts a short Comment-only reply saying what is still missing.` }, replied(r) ? 'Follow up' : 'Review again')];
    else side = el('button', { type: 'button', class: 'primary sm', 'data-cmd': 'review.run', 'data-pr': r.pr,
      'data-confirm': `Review ${r.pr} now with /review-queue? It posts Request changes or Comment on GitHub by itself; an approval is only queued for your OK.` },
      (mine && !atHead) || dismissed(r) || rereq(r) ? 'Review again' : 'Review now');
    const age = days(r.createdAt);
    return el('div', { class: 'item', title: stateLabel }, el('span', { class: `dot ${dotCls}`, title: stateLabel, 'aria-label': stateLabel }),
      el('div', { class: 'main-col' },
        prTitle(r.pr, r.url, r.title, r.branch),
        meta(baseChip(r.base), authorChip(r), sizeChip(r), ciChip(r.ci), r.conflict ? chip('conflict', 'red', 'Not mergeable: the base moved') : null,
          qaRefixChip(r.title),
          twinsChip(r, sec.items),
          r.viaTeam ? chip(`team: ${r.viaTeam}`, 'blue', `Review requested from your team ${r.viaTeam}; GitHub dropped it from the request list once a member reviewed`) : null,
          chip(`${r.devApprovals}/${need} approvals`, r.enough ? 'green' : r.devApprovals ? 'blue' : '', approvals),
          r.changesBy.length ? chip(`changes: ${r.changesBy.map(who).join(', ')}`, 'red', `Changes requested by ${r.changesBy.join(', ')}`) : null,
          r.commentedBy?.length ? chip(`${plural(r.commentedBy.length, 'comment')}`, '', `Commented by ${r.commentedBy.join(', ')} (not an approval)`) : null,
          rereq(r) ? chip('re-requested', 'amber', ` asked you to review again after your review of ${fmt(r.myLast?.at)}`) : null,
          replied(r) ? chip(`${who(r.author)} replied ${ago(r.authorAt)}`, 'amber', `The author commented after your review of ${fmt(myReview(r.pr)?.at || r.myLast?.at)}`) : null,
          dismissed(r) ? chip('my review dismissed', 'amber', `My review of ${fmt(r.myLast.at)} was dismissed when new commits were pushed`)
            : mine && !atHead ? chip(`my ${vLabel} · older commit`, 'amber') : null,
          el('span', { class: `muted small${age >= 14 ? ' old' : ''}`, title: `${opened(r.createdAt)}\nUpdated ${fmt(r.updatedAt)}` }, `${age} d old · active ${ago(r.updatedAt)}`)),
        busy ? progress(busy) : null),
      el('div', { class: 'side-col' }, mine && atHead ? pill(vLabel, vCls) : null,
        el('button', { type: 'button', class: 'ghost sm', 'data-open-pr': r.url, title: 'Files, diff, reviews and my review runs, here' }, 'Diff'), side));
  };
  const all = sec.items.filter(r => prMatch(r.pr, r.title, r.author, r.authorName, r.base, r.branch));
  const items = all.filter(involved);
  const open = items.filter(needsMyReview);
  const okWait = open.filter(awaitingOk), rest = open.filter(r => !okWait.includes(r));
  const outdated = rest.filter(r => myReview(r.pr) || dismissed(r)), fresh = rest.filter(r => !outdated.includes(r));
  const reviewed = items.filter(r => reviewedAtHead(r) && !replied(r) && !awaitingOk(r) && !rereq(r));
  const done = items.filter(r => r.enough && !reviewedAtHead(r));
  const lastRun = pr => (S.sessions || []).find(s => s.subject === `review:${pr}` && !s.live);
  const finishedRow = r => {
    const m = myReview(r.pr), [label, cls] = VERDICT[m.verdict] || [m.verdict, ''], run = lastRun(r.pr);
    return el('div', { class: 'item' }, el('span', { class: `dot ${PR_STATE[prState(r)][0]}` }),
      el('div', { class: 'main-col' },
        prTitle(r.pr, r.url, r.title, r.branch),
        meta(baseChip(r.base), authorChip(r), sizeChip(r), ciChip(r.ci), chip(`${r.devApprovals}/${need} approvals`, r.enough ? 'green' : r.devApprovals ? 'blue' : ''),
          el('span', { class: 'muted small' }, [`head ${r.head.slice(0, 8)}`, m.at ? `reviewed ${ago(m.at)}` : run && `reviewed ${ago(run.updatedAt)}`,
            run?.costUsd && `$${run.costUsd.toFixed(2)}`].filter(Boolean).join(' · ')))),
      el('div', { class: 'side-col' }, m.url ? el('a', { href: m.url, class: 'small' }, 'open') : null,
        run ? el('button', { type: 'button', class: 'ghost sm', 'data-log': run.id, 'data-goto': 'sessions' }, 'Log') : null, pill(label, cls)));
  };
  if (tab === 'all') {
    const others = all.filter(r => !involved(r));
    return fill('prs-list', errLine(sec), sec.allError ? el('div', { class: 'err' }, `${sec.allError} · retried at the next refresh`) : null,
      repoBar(sec.items.filter(r => !involved(r)).map(r => r.pr)),
      el('div', { class: 'muted small' }, 'Open PRs by others where you are not requested and have not reviewed. Review now still works on any of them.'),
      others.length ? others.map(row) : empty(prQuery || prRepo ? 'No match.' : 'No other open pull requests.'),
      el('div', { class: 'muted small' }, `As of ${ago(sec.at)}`));
  }
  // Chips from the unfiltered list, so picking one repo keeps the others to switch back to.
  const bar = repoBar(sec.items.filter(involved).map(r => r.pr));
  if (tab === 'reviewed') return fill('prs-list', errLine(sec), bar,
    el('div', { class: 'muted small' }, 'PRs I reviewed at their current head commit. A new push moves a PR back to To review.'),
    reviewed.length ? reviewed.map(finishedRow) : empty(prQuery ? 'No match.' : 'No finished reviews on the current heads.'),
    el('div', { class: 'muted small' }, `As of ${ago(sec.at)}`));
  fill('prs-list', errLine(sec), bar,
    el('div', { class: 'muted small legend' }, ['todo', 'reviewing', 'changes', 'comment', 'approved', 'failed'].map(k =>
      el('span', {}, el('span', { class: `dot ${PR_STATE[k][0].replace(' pulse', '')}` }), PR_STATE[k][1]))),
    el('div', { class: 'muted small' }, `Rule: ${need} developer approvals are enough; those PRs need no more review.`,
      S.reviewLock?.held ? ` Running: ${S.reviewLock.count || 1} of 3 (${S.reviewLock.target || 'a scheduled run'}); more requests wait in the queue.` : ' Up to 3 reviews run at once.'),
    okWait.length ? [el('div', { class: 'sub-head', title: 'Reviewed at the current head; the approval is posted only after your OK.' },
      'Waiting for your OK', pill(String(okWait.length), 'amber')), okWait.map(row)] : null,
    // Reviewed before, but the author pushed since (or GitHub dismissed it): your review is on an older commit.
    outdated.length ? [el('div', { class: 'sub-head', title: 'You reviewed these, then the author pushed new commits or replied. Your verdict stays on GitHub.' },
      'Changed since your review', pill(String(outdated.length), 'amber')), outdated.map(row)] : null,
    el('div', { class: 'sub-head' }, 'Not reviewed by you yet', pill(String(fresh.filter(r => !stale(r)).length), fresh.some(r => !stale(r)) ? 'amber' : '')),
    fresh.some(r => !stale(r)) ? fresh.filter(r => !stale(r)).map(row) : empty(prQuery ? 'No match.' : 'Nothing active to review.'),
    fresh.some(stale) ? el('details', { class: 'fold' }, el('summary', {}, icon('chevron'), `${fresh.filter(stale).length} quiet for ${STALE_DAYS}+ days (no push, comment or review)`),
      el('div', { class: 'stack' }, fresh.filter(stale).map(row))) : null,
    reviewed.length ? el('div', { class: 'muted small' }, `${reviewed.length} reviewed by me at the current head: see the Reviewed by me tab.`) : null,
    done.length ? el('details', { class: 'fold' }, el('summary', {}, icon('chevron'), `${done.length} with enough approvals`),
      el('div', { class: 'stack' }, done.map(row))) : null,
    el('div', { class: 'muted small' }, `As of ${ago(sec.at)}`));
}

function renderMine() {
  const sec = S.prs;
  if (!sec) return fill('prs-list', skeleton(2));
  const list = (sec.items?.mine || []).filter(p => prMatch(p.PR, p.Title));
  const kids = [errLine(sec)];
  // /pr-status fix works the PRs whose move is mine, one at a time, asking before anything goes out.
  const onMe = (sec.items?.mine || []).filter(p => p.WaitingOn === 'me');
  const fixing = prFixSession();
  // A running fix session shows in the banner above the tabs (prFixBanner).
  if (onMe.length) kids.push(el('div', { class: 'toolbar' },
    el('span', {}, el('b', {}, plural(onMe.length, 'PR')), onMe.length === 1 ? ' waits on you: ' : ' wait on you: ', onMe.map(p => p.PR).join(', ')),
    fixing ? null
      : el('button', { type: 'button', class: 'primary sm', 'data-cmd': 'pr.fix',
        'data-confirm': 'Run /pr-status fix under Sessions?\n\nIt takes your PRs whose next move is yours, one at a time: reads the reviewer notes, checks each against the code, prepares fixes or reply drafts locally, and asks you before every commit, push, PR comment or ready-for-review. You answer in the cockpit.' }, 'Work them (/pr-status fix)')));
  kids.push(repoBar((sec.items?.mine || []).map(p => p.PR)));
  if (!list.length) kids.push(empty(prQuery || prRepo ? 'No match.' : 'No open pull requests.'));
  // Grouped by whose move it is, mine first; each row says what is needed in one line.
  const GROUP = { YOU: ['Waiting on me', 'amber'], WAITING: ['Waiting on others', 'blue'], BLOCKED: ['Blocked', 'red'], READY: ['Ready to merge', 'green'] };
  const groupOf = p => p.Group || (p.WaitingOn === 'me' ? 'YOU' : 'WAITING');
  const row = p => {
    const [, cls] = GROUP[groupOf(p)] || ['', ''];
    return el('div', { class: 'item' }, dot(cls),
      el('div', { class: 'main-col' },
        prTitle(p.PR, p.Url, p.Title),
        el('div', { class: `need ${groupOf(p) === 'YOU' ? 'me' : ''}`, title: p.Detail || '' }, p.Needed || p.Next || p.Action || ''),
        meta(baseChip(p.Base),
          p.CI ? chip(`CI ${p.CI}`, p.CI === 'green' ? 'green' : p.CI === 'red' ? 'red' : 'blue') : null,
          p.Approvals ? chip(`approved: ${String(p.Approvals).split(/[,;]\s*/).map(who).join(', ')}`, 'green', p.Approvals) : null,
          p.IdleDays != null ? el('span', { class: `muted small${p.IdleDays >= 7 ? ' old' : ''}` }, `idle ${p.IdleDays} d`) : null)),
      p.Url ? el('div', { class: 'side-col' }, el('button', { type: 'button', class: 'ghost sm', 'data-open-pr': p.Url, 'data-pr-tab': groupOf(p) === 'YOU' ? 'talk' : 'files',
        title: 'What reviewers wrote, the files and the diff, here' }, groupOf(p) === 'YOU' ? 'Read reviews' : 'Diff')) : null);
  };
  for (const g of Object.keys(GROUP)) {
    const rows = list.filter(p => groupOf(p) === g);
    if (rows.length) kids.push(el('div', { class: 'sub-head' }, GROUP[g][0], pill(String(rows.length), GROUP[g][1])), rows.map(row));
  }
  kids.push(el('div', { class: 'muted small' }, `As of ${ago(sec.at)}`));
  fill('prs-list', kids);
}

const VERDICT = { REQUEST_CHANGES: ['Request changes', 'red'], COMMENT: ['Comment', 'blue'], APPROVE: ['Approved', 'green'] };
// PR links come from the PR data or the review URL; the org name is never written into the cockpit.
function prUrl(pr) {
  const q = (S.requests?.items || []).find(x => x.pr === pr);
  if (q) return q.url;
  for (const list of Object.values(S.prs?.items || {})) if (Array.isArray(list)) { const p = list.find(x => x.PR === pr); if (p?.Url) return p.Url; }
  const r = (S.reviews?.items?.reviewed || []).find(x => x.pr === pr && x.url);
  return r ? r.url.replace(/#.*$/, '') : null;
}
const prLink = (pr, url) => { const u = url || prUrl(pr); return u ? el('a', { href: u }, pr) : el('span', {}, pr); };

function renderReviews(d) {
  const sec = S.reviews;
  if (!sec) return fill('prs-list', skeleton(3));
  const r = sec.items, kids = [errLine(sec)];
  const task = (S.schedules?.items || []).find(t => t.view === 'reviews');
  kids.push(el('div', { class: 'muted small' }, [
    r.lastRun && `Last scheduled run ${ago(r.lastRun.at)}${r.lastRun.bytes ? '' : ' (nothing to review)'}`,
    task && `task ${task.status || 'unknown'}, result ${task.lastResult || 'n/a'}`,
    task?.nextRun && task.nextRun !== 'N/A' && `next ${fmt(task.nextRun)}`].filter(Boolean).join(' · ')));

  kids.push(el('div', { class: 'sub-head' }, 'Waiting for your OK', pill(String(r.approvals.length), r.approvals.length ? 'amber' : '')));
  kids.push(r.approvals.length
    ? [r.approvals.map(a => el('div', { class: 'item' }, dot('amber'),
        el('div', { class: 'main-col' }, el('div', { class: 'title' }, prLink(a.pr)), el('div', { class: 'sub' }, a.detail || 'approval queued')),
        approveBtn(a.pr)
      )), el('div', { class: 'muted small' }, 'Approve runs /review-queue approve for that PR; it posts the approval at the reviewed commit.')]
    : empty('No approvals queued.'));

  if (r.held.length) {
    kids.push(el('div', { class: 'sub-head' }, 'Held', pill(String(r.held.length), 'amber')));
    kids.push(r.held.map(h => el('div', { class: 'item' }, dot('amber'),
      el('div', { class: 'main-col' }, el('div', { class: 'title' }, prLink(h.pr)), el('div', { class: 'sub' }, h.reason)))));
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
  fill('prs-list', kids);
}

function renderSchedules() {
  const sec = S.schedules;
  if (!sec) return fill('schedules-list', skeleton(3));
  fill('schedules-list', errLine(sec), sec.items.map(t => el('div', { class: 'item', title: t.error || t.name },
    dot(t.ok ? 'green' : 'amber'),
    el('div', { class: 'main-col' }, el('div', { class: 'title' }, t.view ? el('a', { href: `#${t.view}` }, t.label || t.name) : (t.label || t.name)),
      el('div', { class: 'sub' }, `Task ${t.name.split('\\').pop()} · last run ${t.lastRun ? ago(t.lastRun) : 'never'} · result ${t.lastResult || 'n/a'}${t.nextRun && t.nextRun !== 'N/A' ? ` · next ${fmt(t.nextRun)}` : ''}`)),
    el('div', { class: 'side-col' }, pill(t.status === 'Running' ? 'Running now' : t.status || 'unknown', t.ok ? 'green' : 'amber')))));
}

// ---------------------------------------------------------------- sessions
const STATUS = { working: ['Working', 'blue'], waiting: ['Waiting for you', 'amber'], permission: ['Needs permission', 'red'], stopped: ['Done', ''], failed: ['Failed', 'red'] };
const openLogs = new Set();

// Text selected in the session list (to copy a reply) must survive the next state update: hold the redraw until it is cleared.
const selectingIn = id => { const sel = getSelection(); return !!sel && !sel.isCollapsed && !!$(id)?.contains(sel.anchorNode); };
let sessionsHeld = false;
document.addEventListener('selectionchange', () => { if (sessionsHeld && !selectingIn('sessions-list')) { sessionsHeld = false; render(); } });
function renderSessions(d) {
  const list = S.sessions || [];
  $('sessions-count').textContent = `${d.liveSessions.length} running`;
  if (selectingIn('sessions-list')) { sessionsHeld = true; return; }
  if (!list.length) return fill('sessions-list', empty('No sessions yet. Start one here, or with Review now on a PR.'));
  const focused = document.activeElement?.dataset?.draft;
  const caret = focused ? document.activeElement.selectionEnd : 0;
  // A session that asks you something shows its log, so the question is on screen without a click.
  for (const s of list) if (s.status === 'permission' || (s.status === 'waiting' && !s.oneShot && Date.now() - Date.parse(s.updatedAt) < 86400_000)) openLogs.add(s.id);
  // Three groups: what waits for me first, then what runs, then the finished ones folded.
  const needs = list.filter(s => s.status === 'permission' || (s.status === 'waiting' && !s.oneShot));
  const running = list.filter(s => s.status === 'working');
  const done = list.filter(s => !needs.includes(s) && !running.includes(s));
  const stale = needs.filter(staleSession);
  const group = (title, items, extra, foldId) => {
    if (!items.length) return null;
    const head = el('div', { class: 'sgroup-head' }, el('b', {}, title), pill(String(items.length)), extra);
    const rows = items.slice(0, 30).map(sessionRow);
    return foldId ? el('details', { class: 'sgroup', 'data-fold': foldId, open: openFolds.has(foldId) ? '' : null }, el('summary', {}, head), rows)
      : el('div', { class: 'sgroup' }, head, rows);
  };
  fill('sessions-list',
    group('Waiting for you', needs, stale.length ? el('button', { type: 'button', class: 'ghost sm', 'data-cmd': 'session.clear', 'data-stale': '1',
      'data-confirm': `Stop and remove ${stale.length} session(s) that have waited for a reply more than a day?\n\n${stale.map(s => `· ${s.title}`).join('\n')}\n\nAlso removes finished sessions. Their logs stay in data\\sessions.` }, `Clear ${stale.length} stale`) : null),
    group('Running', running),
    group('Finished', done, el('button', { type: 'button', class: 'ghost sm', 'data-cmd': 'session.clear',
      'data-confirm': `Remove ${done.length} finished session(s) from the list? Their logs stay in data\\sessions.` }, 'Clear finished'), 'sessions-done'));
  for (const t of document.querySelectorAll('#sessions-list textarea[data-draft]')) {
    t.value = drafts.get(t.dataset.draft) || '';
    if (t.dataset.draft === focused) { t.focus(); t.setSelectionRange(caret, caret); }
  }
  for (const id of openLogs) loadLog(id);
}
// Waited more than a day for a reply: probably forgotten; the Waiting group offers to clear these.
const staleSession = s => ['waiting', 'permission'].includes(s.status) && Date.now() - Date.parse(s.updatedAt) > 86400_000;
// What a session is for, in words: its kind and what it works on (the title alone, "pr-status fix", says too little).
const SESSION_KIND = { ticket: ['Ticket run', 'brand'], 'ticket-dry': ['Dry run', 'brand'], 'ticket-resume': ['Ticket run', 'brand'], 'ticket-close': ['Closing a ticket', 'amber'],
  'pr-fix': ['Fixing my PRs', 'blue'], review: ['PR review', 'blue'], relay: ['CI handoff', 'green'], free: ['Free session', ''] };
function sessionPurpose(s) {
  const pr = /:([\w.-]+#\d+)$/.exec(s.subject || '')?.[1], p = s.prompt || '';
  switch (s.kind) {
    case 'ticket': return `/ticket-work ${s.ticket}: works the ticket end to end (code, checks, commit, PR, CI handoff); asks you only for decisions.`;
    case 'ticket-resume': return `/ticket-work ${s.ticket} --resume: continues the ticket from the first stage not yet proven.`;
    case 'ticket-dry': return `/ticket-work ${s.ticket} --dry: local check only; nothing is pushed, posted or registered.`;
    case 'ticket-close': return `/tickets finish ${s.ticket}: takes over the finished run and marks the ticket done (Stop-Ticket). Jira, PR and branch stay.`;
    case 'pr-fix': return '/pr-status fix: goes through my PRs whose next move is mine (reviewer notes, red CI), one at a time; asks you before every commit, push or comment.';
    case 'review': return /^approve:/.test(s.subject || '') ? `Posts the queued approval of ${pr} on GitHub (you said OK).`
      : /follow-up/.test(p) ? `/review-queue follow-up ${pr}: rereads my review and what came after it, then queues an approval or posts a short comment.`
      : `/review-queue ${pr}: reviews the PR; posts Request changes or Comment by itself, an approval waits for your OK.`;
    case 'relay': return '/ci-relay tick: finishes the tickets handed to the CI queue (build note, development result, Pending QA).';
    default: return p ? `Started with: ${p.length > 160 ? `${p.slice(0, 160)}…` : p}` : 'A free Claude session.';
  }
}
// The tickets, projects and PRs a session deals with: its own ticket or PR first, then what its log has named.
const projectOf = key => (S.projects?.items || []).find(p => (p.tickets || []).includes(key));
const prTicket = pr => { const r = (S.requests?.items || []).find(x => x.pr === pr), m = (S.prs?.items?.mine || []).find(x => x.PR === pr);
  return (r && ticketIn(r.title)) || m?.Ticket || null; };
function worksOn(s) {
  // A review or ticket session has one subject; a PR-fix or relay session reads many PRs, so only the latest it named.
  const own = /:([\w.-]+#\d+)$/.exec(s.subject || '')?.[1], many = ['pr-fix', 'relay', 'free'].includes(s.kind);
  const refT = s.refs?.tickets || [], refP = s.refs?.prs || [];
  const prs = own ? [own] : s.ticket ? refP.filter(p => prTicket(p) === s.ticket).slice(0, 3) : refP.slice(0, many ? 1 : 3);
  const tickets = [...new Set([s.ticket, ...prs.map(prTicket), ...(own || s.ticket ? [] : refT.slice(0, many ? 1 : 3))].filter(Boolean))].slice(0, 3);
  const projects = [...new Set(tickets.map(projectOf).filter(Boolean))];
  if (!tickets.length && !prs.length) return null;
  const known = k => (S.tickets?.items || []).some(t => t.ticket === k);
  return el('div', { class: 'meta works-on' }, el('span', { class: 'muted small' }, own || s.ticket ? 'Works on:' : s.live ? 'Now on:' : 'Last on:'),
    projects.map(p => chip(`project ${p.name}`, 'brand', p.goal || '')),
    tickets.map(k => {
      const j = jiraOf(k), label = `${k}${j?.status ? ` · ${j.status}` : ''}`, tip = j?.summary || '';
      return known(k) ? el('a', { href: '#tickets', class: 'chip ticket', 'data-open-ticket': k, title: tip }, label) : chip(label, 'ticket', tip);
    }),
    prs.map(pr => { const u = prUrl(pr); return u ? el('button', { type: 'button', class: 'chip', 'data-open-pr': u, title: 'Open the PR review screen' }, pr) : chip(pr); }));
}
function sessionRow(s) {
  {
    const [label, cls] = STATUS[s.status] || [s.status, ''];
    const p = s.pending, [kindLabel, kindCls] = SESSION_KIND[s.kind] || [s.kind, ''];
    return el('div', { class: `session ${s.status}` },
      el('div', { class: 'head' }, pill(kindLabel, kindCls), s.ticket ? null : el('b', {}, /:([\w.-]+#\d+)$/.exec(s.subject || '')?.[1] || s.title), pill(label, cls), staleSession(s) ? pill(`waiting ${ago(s.updatedAt).replace(' ago', '')}`, 'amber', 'No reply for more than a day') : null,
        s.ticket ? el('a', { href: '#tickets', 'data-open-ticket': s.ticket, class: 'key', title: Open  }, s.ticket) : null,
        /:([\w.-]+#\d+)$/.test(s.subject || '') ? el('button', { type: 'button', class: 'ghost sm', 'data-open-pr': prUrl(/:([\w.-]+#\d+)$/.exec(s.subject)[1]) || '', disabled: prUrl(/:([\w.-]+#\d+)$/.exec(s.subject)[1]) ? null : '' }, 'PR review screen') : null,
        el('span', { class: 'muted small' }, [s.model?.replace(/^claude-/, ''), s.effort, s.costUsd ? `$${s.costUsd.toFixed(2)}` : '',
          `started ${ago(s.createdAt)}`, s.live && `last activity ${ago(s.updatedAt)}`].filter(Boolean).join(' · '))),
      el('div', { class: 'purpose muted small' }, sessionPurpose(s)),
      worksOn(s),
      s.live ? progress(s) : el('div', { class: 'small' }, s.message ? `Last: ${s.message.replace(/[*_`#]+/g, '')}` : ''),
      p?.tool === 'AskUserQuestion' ? questionBox(s, p) : p ? el('div', { class: 'perm' },
        el('div', {}, 'Asks to use ', el('b', {}, p.tool)),
        el('pre', {}, JSON.stringify(p.input, null, 2).slice(0, 3000)),
        el('div', { class: 'actions' },
          el('button', { type: 'button', class: 'primary sm', 'data-cmd': 'session.permission', 'data-id': s.id, 'data-req': p.requestId, 'data-allow': '1' }, 'Allow'),
          el('button', { type: 'button', class: 'ghost sm', 'data-cmd': 'session.permission', 'data-id': s.id, 'data-req': p.requestId, 'data-allow': '0' }, 'Deny'))) : null,
      el('div', { class: 'actions' },
        s.live ? el('button', { type: 'button', class: 'ghost sm danger', 'data-cmd': s.kind === 'review' ? 'review.cancel' : 'session.stop', 'data-id': s.id,
          'data-confirm': s.kind === 'review' ? `Cancel ${s.title}?` : `Stop ${s.title}?` }, s.kind === 'review' ? 'Cancel' : 'Stop')
          // A session paused by a cockpit restart still waits for me: Stop closes it out of "Needs me".
          : ['waiting', 'permission'].includes(s.status) ? el('button', { type: 'button', class: 'ghost sm danger', 'data-cmd': 'session.stop', 'data-id': s.id,
            'data-confirm': `Stop ${s.title}? It is paused; a later message would resume it.` }, 'Stop')
          : el('button', { type: 'button', class: 'ghost sm', 'data-cmd': 'session.remove', 'data-id': s.id }, 'Remove'),
        el('button', { type: 'button', class: 'ghost sm', 'data-log': s.id }, openLogs.has(s.id) ? 'Hide log' : 'Show log'),
        openLogs.has(s.id) ? el('button', { type: 'button', class: 'ghost sm', 'data-copy-log': s.id, title: 'Copy the last reply of this session' }, 'Copy last reply') : null),
      openLogs.has(s.id) ? logBox(s.id) : null,
      replyBox(s),
      composer(s));
  }
}
// Ready answers for a session waiting on me: its question, one button per option it offered, and common replies.
// Each button sends at once (plus anything typed in the box); the wording on the button is exactly what is sent.
const QUICK_REPLIES = [
  ['Go ahead', 'Go ahead.'],
  ['Show me first', 'Show me the exact text or diff first; do not post, push or change anything yet.'],
  ['Continue', 'Continue with the next step.'],
  ['Summarize and stop', 'Stop here and summarize what is done, what is left and what you need from me.'],
];
function replyBox(s) {
  if (s.status !== 'waiting' || s.oneShot) return null;
  const send = (label, text, cls, tip) => el('button', { type: 'button', class: `${cls} sm`, 'data-cmd': 'session.send', 'data-id': s.id, 'data-text': text, title: tip || `Sends: ${text}` }, label);
  return el('div', { class: 'reply-box' },
    s.question ? el('div', { class: 'q-text' }, s.question) : null,
    s.options?.length ? el('div', { class: 'opts' }, s.options.map(o =>
      send(`${o.key}. ${o.label}`, `${o.key}. ${o.label}`, 'opt-btn ghost', `Answer with option ${o.key}: ${o.label}`))) : null,
    el('div', { class: 'quick' }, el('span', { class: 'muted small' }, 'Quick reply:'), QUICK_REPLIES.map(([l, t]) => send(l, t, 'ghost'))));
}

// Log lines per session, kept so a redraw shows them at once instead of "Loading…" (that swap made the list blink).
const logCache = new Map();
const logLines = lines => lines.slice(-80).map(l => el('div', { class: `ll ${l.kind}` }, el('span', { class: 'muted' }, fmt(l.at), ' '), l.text));
// Where the reader left each log, recorded as they scroll; a redraw builds a new box, so it is put back from here.
const logScroll = new Map();
document.addEventListener('scroll', e => {
  const b = e.target;
  if (b?.classList?.contains('log') && b.id?.startsWith('log-'))
    logScroll.set(b.id.slice(4), { top: b.scrollTop, atBottom: b.scrollHeight - b.scrollTop - b.clientHeight < 30 });
}, true);
const placeLog = (box, id) => { const p = logScroll.get(id); box.scrollTop = !p || p.atBottom ? box.scrollHeight : p.top; };
function logBox(id) {
  const c = logCache.get(id);
  const box = el('div', { class: 'log', id: `log-${id}` }, c ? logLines(c.lines) : el('div', { class: 'muted small' }, 'Loading…'));
  if (c) requestAnimationFrame(() => placeLog(box, id));
  return box;
}
async function loadLog(id) {
  try {
    const lines = await (await fetch(`/api/sessions/${id}/log`)).json();
    const box = $(`log-${id}`);
    if (!box || !Array.isArray(lines)) return;
    const key = JSON.stringify(lines.slice(-80)), prev = logCache.get(id);
    logCache.set(id, { lines, key });
    if (prev?.key === key && box.querySelector('.ll')) return;
    if (selectingIn(`log-${id}`)) return;
    box.replaceChildren(...logLines(lines));
    // Follow the end only when the reader was already there (or has not scrolled yet).
    placeLog(box, id);
  } catch { /* the next render retries */ }
}
// Copy the newest reply of a session (the last text line), whole, without selecting it by hand.
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-copy-log]');
  if (!b) return;
  const lines = logCache.get(b.dataset.copyLog)?.lines || [];
  const last = [...lines].reverse().find(l => l.kind === 'text') || lines.at(-1);
  if (!last) return toast('Nothing to copy yet.', true);
  try { await navigator.clipboard.writeText(last.text); toast('Last reply copied.'); } catch { toast('Copy failed: the browser blocked the clipboard.', true); }
});

// ---------------------------------------------------------------- commands
function toast(text, bad) {
  const t = $('toast');
  t.replaceChildren(icon(bad ? 'x' : 'check'), el('span', {}, text));
  t.className = `toast show${bad ? ' bad' : ''}`; t.hidden = false;
  clearTimeout(toast.timer); toast.timer = setTimeout(() => { t.classList.remove('show'); setTimeout(() => { t.hidden = true; }, 250); }, bad ? 8000 : 5000);
}

// Clicked command buttons show a spinner until the server answers; the state survives re-renders.
const pending = new Set();
const cmdKey = ds => `${ds.cmd}:${ds.id || ds.pr || ds.ticket || ''}`;
function applyPending() {
  for (const b of document.querySelectorAll('button[data-cmd]')) {
    const on = pending.has(cmdKey(b.dataset));
    if (!on && !b.classList.contains('busy')) continue; // keep a button the render disabled on purpose
    b.disabled = on;
    b.classList.toggle('busy', on);
    if (on && !b.querySelector('.spin')) b.prepend(el('span', { class: 'spin', 'aria-hidden': 'true' }));
  }
}
async function busy(button, fn) {
  const key = button.dataset.cmd ? cmdKey(button.dataset) : null;
  const label = [...button.childNodes];
  if (key) pending.add(key);
  button.disabled = true; button.classList.add('busy'); button.prepend(el('span', { class: 'spin', 'aria-hidden': 'true' }));
  try { return await fn(); }
  finally {
    if (key) pending.delete(key);
    button.disabled = false; button.classList.remove('busy'); button.replaceChildren(...label);
    applyPending();
  }
}
// The token changes when the cockpit restarts; a rejected POST never ran, so fetch the new one and retry once.
async function freshToken() { token = (await (await fetch('/api/state', { cache: 'no-store' })).json()).token; }
async function command(id, params, confirmed) {
  const send = () => fetch('/api/command', {
    method: 'POST', headers: { 'content-type': 'application/json', 'x-enkdg-token': token },
    body: JSON.stringify({ id, params, confirmed }),
  });
  let r = await send();
  if (r.status === 403) { await freshToken(); r = await send(); }
  const body = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(body.error || `HTTP ${r.status}`);
  return body;
}
$('prs-filter').addEventListener('input', e => { prQuery = e.target.value.trim().toLowerCase(); render(); });
// "/" focuses the search field of the open view when no field has focus; Esc clears it.
document.addEventListener('keydown', e => {
  const a = document.activeElement;
  if (e.key === '/' && !/^(INPUT|TEXTAREA|SELECT)$/.test(a?.tagName || '')) {
    const f = [...document.querySelectorAll('.search input')].find(x => x.offsetParent);
    if (f) { e.preventDefault(); f.focus(); }
  } else if (e.key === 'Escape' && a?.closest?.('.search')) {
    a.value = ''; a.dispatchEvent(new Event('input')); a.blur();
  }
});
document.querySelector('#drawer .drawer-head .icon-btn').replaceChildren(icon('x'));
document.addEventListener('click', e => {
  if (e.target.closest('[data-drawer-close]')) return closeDrawer();
  const tab = e.target.closest('[data-drawer-tab]');
  if (tab) { drawer.tab = tab.dataset.drawerTab; drawer.stick = true; $('drawer-body').scrollTop = 0; return renderDrawer(); }
  const card = e.target.closest('.card[data-ticket]');
  if (card && !e.target.closest('button, a, input, select, textarea, summary, .answer')) openTicket(card.dataset.ticket);
  const vmCard = e.target.closest('.card[data-vm]');
  if (vmCard && !e.target.closest('button, a, input, select, summary')) openVm(vmCard.dataset.vm);
  const repoRow = e.target.closest('[data-repo]');
  if (repoRow && !e.target.closest('button, a, input, select, summary')) openRepo(repoRow.dataset.repo);
  const tk = e.target.closest('[data-open-ticket]');
  if (tk) { e.preventDefault(); openTicket(tk.dataset.openTicket); }
  const vmLink = e.target.closest('[data-open-vm]');
  if (vmLink) { e.preventDefault(); openVm(vmLink.dataset.openVm); }
  if (e.target.closest('[data-vm-fresh]')) { drawer.fresh = true; loadDrawer(); }
});
document.addEventListener('keydown', e => { if (e.key === 'Escape' && drawer.key) closeDrawer(); });
$('settings-filter').addEventListener('input', e => { setQuery = e.target.value.trim().toLowerCase(); render(); });
// Remember which folds are open so the 15 s refresh does not close them.
document.addEventListener('toggle', e => {
  const id = e.target.dataset?.fold;
  if (id && !setQuery) e.target.open ? openFolds.add(id) : openFolds.delete(id);
}, true);
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-copy]');
  if (!b) return;
  try { await navigator.clipboard.writeText(b.dataset.copy); toast('Copied.'); } catch { toast('Copy failed: select the text instead.', 'error'); }
});

document.addEventListener('click', async e => {
  const tab = e.target.closest('[data-tab]');
  if (tab) { prTab = tab.dataset.tab; return render(); }
  const log = e.target.closest('[data-log]');
  if (log) {
    const id = log.dataset.log;
    if (log.dataset.goto) { openLogs.add(id); location.hash = log.dataset.goto; return render(); }
    openLogs.has(id) ? openLogs.delete(id) : openLogs.add(id); return render();
  }
  const opt = e.target.closest('[data-choice]');
  if (opt) return pickChoice(opt);
  const b = e.target.closest('[data-cmd]');
  if (!b) return;
  const ds = b.dataset;
  if (ds.confirm && !window.confirm(ds.confirm)) return;
  const params = ['review.run', 'review.followup', 'review.unqueue', 'review.approve'].includes(ds.cmd) ? { pr: ds.pr }
    : ds.cmd === 'session.permission' ? { id: ds.id, requestId: ds.req, allow: ds.allow === '1', answers: ds.answer ? choices.get(ds.req) : undefined }
    : ds.cmd === 'pr.fix' ? {}
    : ds.cmd === 'ticket.launch' ? { ticket: ds.ticket, resume: ds.resume === '1', hosted: ds.hosted === '1' }
    : ['ticket.close', 'ticket.complete', 'ticket.pause', 'ticket.unpause', 'ticket.closeWindow'].includes(ds.cmd) ? { ticket: ds.ticket }
    : ds.cmd === 'ticket.wait.remove' ? { ticket: ds.ticket, index: Number(ds.index) }
    : ds.cmd === 'project.delete' ? { id: ds.id }
    : ds.cmd === 'project.milestone' ? { id: ds.id, index: Number(ds.index) }
    : ds.cmd === 'relay.launch' || ds.cmd === 'relay.tick' ? {}
    : ds.cmd === 'relay.host' ? { on: ds.on === '1' }
    : ds.cmd === 'session.send' ? { id: ds.id, text: [ds.text, drafts.get(ds.id)?.trim()].filter(Boolean).join('. ') }
    : ds.cmd.startsWith('stop.') ? {}
    : ds.cmd === 'session.clear' ? { stale: ds.stale === '1' }
    : ds.cmd === 'push.set' || ds.cmd === 'push.test' ? {}
    : { id: ds.id };
  if (ds.cmd === 'session.send' && !params.text.trim()) return toast('Write a message first.', true);
  if (pending.has(cmdKey(ds))) return;
  try {
    const r = await busy(b, () => command(ds.cmd, params, !!ds.confirm));
    toast(ds.cmd === 'review.run' ? (r.queued ? `Another review is running: ${ds.pr} is queued (#${r.position}).` : `Review of ${ds.pr} started.`)
      : ds.cmd === 'review.approve' ? `Approving ${ds.pr}: follow it under Sessions.`
      : ds.cmd === 'review.followup' ? `Follow-up on ${ds.pr} started.`
      : ds.cmd === 'pr.fix' ? '/pr-status fix started under Sessions; it asks you before anything goes out.'
      : ds.cmd === 'session.permission' && ds.answer ? 'Answer sent.'
      : ds.cmd === 'review.unqueue' ? `${ds.pr} removed from the queue.`
      : ds.cmd === 'review.cancel' ? `Review cancelled. Review lock ${r?.lock || 'none'}.`
      : ds.cmd === 'ticket.launch' ? (r.hosted ? `${ds.ticket} runs here: its questions come to its card.` : `Terminal window opened: ${r.prompt}`)
      : ds.cmd === 'ticket.close' ? `${ds.ticket} is finishing under Sessions: press Answer on its card when it asks.`
      : ds.cmd === 'ticket.complete' ? `${ds.ticket} is marked completed.`
      : ds.cmd === 'ticket.closeWindow' ? `${ds.ticket}: ${r.closed || 'window'} closed.`
      : ds.cmd === 'project.delete' ? 'Project deleted.'
      : ds.cmd === 'ticket.pause' ? `${ds.ticket} pauses after the step in hand.`
      : ds.cmd === 'ticket.unpause' ? `${ds.ticket} unpaused.`
      : ds.cmd === 'relay.launch' ? 'Terminal window opened: /ci-relay'
      : ds.cmd === 'relay.host' ? (r.enabled ? `CI handoff hosted here${r.step?.ticked ? ': first tick started.' : r.step?.skip ? ` (idle: ${r.step.skip}).` : '.'}` : 'CI handoff hosting turned off.')
      : ds.cmd === 'relay.tick' ? 'CI handoff tick started under Sessions.'
      : ds.cmd === 'session.send' ? 'Sent.' : r?.message || 'Done.');
    if (ds.cmd === 'session.send') drafts.delete(ds.id);
    // Bridge the gap until the next process scan (15 s) sees the new window.
    if (ds.cmd === 'relay.launch') { openedWindows.set('ci-relay', Date.now()); render(); }
    if (r?.session) openLogs.add(r.session);
  } catch (err) { toast(err.message, true); }
});

// ---------------------------------------------------------------- forms (static HTML; only option lists are filled)
const KNOWN_LINES = ['Release/2.5.4', 'Release/2.5.5', 'Release/2.5.6', 'Release/2.5.7', 'RPI-43', 'main'];
function setOptions(select, options, keep = true) {
  const cur = select.value;
  select.replaceChildren(...options.map(([v, label]) => el('option', { value: v }, label)));
  if (keep && options.some(([v]) => v === cur)) select.value = cur;
}
function renderForms() {
  const lines = [...new Set([...KNOWN_LINES, ...(S.tickets?.items || []).map(t => t.line).filter(Boolean)])];
  $('lines').replaceChildren(...lines.map(l => el('option', { value: l })));
  setOptions($('ticket-vm'), [['', 'No VM'], ...(S.vms?.items || []).map(v => {
    const who = v.lease?.ticket || (v.assigned || [])[0];
    return [v.name, `${v.name}${v.busy ? ' (operation running)' : who ? ` (${who})` : ' (free)'}`];
  })]);
  setOptions($('session-cwd'), (S.folders || []).map(f => [f, f]));
  if (!$('session-model').options.length || $('session-model').options.length !== (S.modelChoices || []).length) {
    setOptions($('session-model'), (S.modelChoices || []).map(m => [m, m.replace(/^claude-/, '')]), false);
    $('session-model').value = S.defaultModel || '';
  }
  const stop = !!S.stop?.set;
  const b = $('stop-toggle');
  b.replaceChildren(icon('stop'), stop ? 'Clear STOP' : 'Set STOP');
  b.dataset.cmd = stop ? 'stop.clear' : 'stop.set';
  b.dataset.confirm = stop ? 'Clear bugfix-agent.STOP? Agent work and scheduled jobs may start again.'
    : 'Set bugfix-agent.STOP? Every ticket agent, the CI handoff (/ci-relay) and the review queue stop at their next check.';
  b.classList.toggle('danger', !stop);
}

function ticketForm() {
  const f = $('ticket-form'), fd = new FormData(f);
  return {
    ticket: String(fd.get('ticket') || '').trim(), line: String(fd.get('line') || '').trim(), vm: String(fd.get('vm') || ''),
    repos: fd.getAll('repos').map(String), dry: fd.get('dry') === 'on', waitCi: fd.get('waitCi') === 'on',
    hosted: fd.get('where') !== 'terminal',
  };
}
function previewTicket() {
  const p = ticketForm(), key = /^\d+$/.test(p.ticket) ? `RPI-${p.ticket}` : p.ticket.toUpperCase() || 'RPI-…';
  $('ticket-preview').textContent = ['/ticket-work', key, p.line, p.repos.join(','), p.vm, p.dry && '--dry', p.waitCi && '--wait-ci'].filter(Boolean).join(' ');
  $('ticket-where').textContent = p.hosted ? 'Runs here under Sessions; its questions show on the ticket card:' : 'Runs in a new terminal window, as Start-Ticket.ps1 -Launch -NewWindow does:';
  $('ticket-submit').textContent = p.hosted ? 'Start here' : 'Open terminal window';
}
// The header button opens and closes its form, and says which state it is in.
function toggleForm(formId, buttonId, openLabel, focusName) {
  const f = $(formId), b = $(buttonId), open = f.hidden;
  f.hidden = !open;
  b.textContent = open ? 'Close' : openLabel;
  b.classList.toggle('primary', !open); b.classList.toggle('ghost', open);
  b.setAttribute('aria-expanded', String(open));
  if (open) { f.classList.remove('flash'); void f.offsetWidth; f.classList.add('flash'); f.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); f.elements.namedItem(focusName).focus(); }
}
// The run form is a modal dialog (Esc, Cancel or a click on the backdrop closes it).
function openTicketDialog(focusName = 'ticket') {
  $('ticket-dialog').showModal(); previewTicket(); $('ticket-form').elements.namedItem(focusName).focus();
}
$('ticket-new').addEventListener('click', () => { $('ticket-form').reset(); openTicketDialog(); });
$('ticket-cancel').addEventListener('click', () => $('ticket-dialog').close());
$('ticket-dialog').addEventListener('click', e => { if (e.target === e.currentTarget) e.currentTarget.close(); });
$('ticket-form').addEventListener('input', previewTicket);
$('ticket-form').addEventListener('submit', async e => {
  e.preventDefault();
  const f = e.currentTarget, submit = f.querySelector('[type=submit]');
  if (submit.disabled) return;
  previewTicket();
  const form = ticketForm();
  if (!window.confirm(form.hosted ? `Start here, under Sessions:\n\n${$('ticket-preview').textContent}\n\nSame prompt and clean environment as the terminal launcher; its questions and permission prompts come to the ticket card as buttons.`
    : `Open a new terminal window running:\n\n${$('ticket-preview').textContent}\n\nIt runs exactly as Start-Ticket.ps1 -Launch does.`)) return;
  try {
    const r = await busy(submit, () => command('ticket.launch', form, true));
    if (r.session) openLogs.add(r.session);
    toast(r.hosted ? `${r.ticket} started here: follow it on its card.` : `Terminal window opened: ${r.prompt}`);
    f.reset(); $('ticket-dialog').close();
  } catch (err) { toast(err.message, true); }
});

$('session-new').addEventListener('click', () => toggleForm('session-form', 'session-new', 'New session', 'title'));
$('session-cancel').addEventListener('click', () => toggleForm('session-form', 'session-new', 'New session', 'title'));
$('session-form').addEventListener('submit', async e => {
  e.preventDefault();
  const f = e.currentTarget, submit = f.querySelector('[type=submit]');
  if (submit.disabled) return;
  try {
    const r = await busy(submit, () => command('session.free', Object.fromEntries(new FormData(f).entries()), false));
    openLogs.add(r.session);
    f.reset(); toggleForm('session-form', 'session-new', 'New session', 'title');
    toast('Session started. Its progress is below.');
  } catch (err) { toast(err.message, true); }
});

// ---------------------------------------------------------------- Phase 6: skills and rules editor
// Edit → Check (diff and problems) → Save (confirmed; the server backs the old file up and keeps BOM and line endings).
const EDITABLE_GROUPS = ['skills', 'agents', 'rules', 'docs'];
const editor = { file: null, hash: null, checked: null };
function editorDialog() {
  let d = $('edit-dialog');
  if (d) return d;
  d = el('dialog', { id: 'edit-dialog', class: 'modal wide' },
    el('div', { class: 'edit-head' }, el('b', { id: 'edit-title' }), el('span', { id: 'edit-meta', class: 'muted small' })),
    el('textarea', { id: 'edit-text', spellcheck: 'false' }),
    el('div', { id: 'edit-result' }),
    el('div', { class: 'actions' },
      el('button', { type: 'button', class: 'primary', id: 'edit-check' }, 'Check'),
      el('button', { type: 'button', class: 'ghost', id: 'edit-save', disabled: '' }, 'Save'),
      el('button', { type: 'button', class: 'ghost', id: 'edit-reload' }, 'Reload from disk'),
      el('button', { type: 'button', class: 'ghost', id: 'edit-close' }, 'Close')));
  document.body.append(d);
  $('edit-text').addEventListener('input', () => { editor.checked = null; $('edit-save').disabled = true; });
  $('edit-close').addEventListener('click', () => {
    if (editor.checked !== 'saved' && $('edit-text').value !== editor.orig && !window.confirm('Close without saving your changes?')) return;
    d.close();
  });
  $('edit-reload').addEventListener('click', () => loadEditor(editor.file));
  $('edit-check').addEventListener('click', async e => {
    try {
      const r = await busy(e.currentTarget, () => command('edit.check', { file: editor.file, text: $('edit-text').value, hash: editor.hash }, false));
      editor.checked = r.ok ? 'ok' : null; $('edit-save').disabled = !r.ok; $('edit-save').className = r.ok ? 'primary' : 'ghost';
      fill('edit-result',
        r.problems.length ? el('div', { class: 'err' }, r.problems.join(' ')) : el('div', { class: 'ok-line' }, `Checks pass: +${r.added} −${r.removed} lines. Save writes it (${r.eol}${r.bom ? ', BOM' : ''} kept) and backs the old file up.`),
        r.notes.length ? el('div', { class: 'muted small' }, r.notes.join(' ')) : null,
        el('pre', { class: 'diff' }, r.diff.map(x => el('span', { class: `dl ${x.op === '+' ? 'add' : x.op === '-' ? 'del' : ''}` }, `${x.op} ${x.text}`))));
    } catch (err) { toast(err.message, true); }
  });
  $('edit-save').addEventListener('click', async e => {
    if (editor.checked !== 'ok') return;
    if (!window.confirm(`Save ${editor.file}?\n\nThe old version is copied to the cockpit's data\\backups folder first.`)) return;
    try {
      const r = await busy(e.currentTarget, () => command('edit.save', { file: editor.file, text: $('edit-text').value, hash: editor.hash }, true));
      toast(`Saved (+${r.added} −${r.removed}). Backup: ${r.backup}`);
      editor.checked = 'saved';
      await loadEditor(editor.file, true);
    } catch (err) { toast(err.message, true); }
  });
  return d;
}
async function loadEditor(file, keepResult) {
  const r = await fetch(`/api/edit?file=${encodeURIComponent(file)}`, { cache: 'no-store' }), j = await r.json();
  if (!r.ok) return toast(j.error || 'Cannot open the file.', true);
  Object.assign(editor, { file: j.path, hash: j.hash, orig: j.text, checked: keepResult ? editor.checked : null });
  $('edit-title').textContent = j.path;
  $('edit-meta').textContent = ` · ${j.eol}${j.bom ? ' · BOM' : ''} · ${j.size} bytes`;
  $('edit-text').value = j.text; $('edit-save').disabled = true; $('edit-save').className = 'ghost';
  if (!keepResult) fill('edit-result', el('div', { class: 'muted small' }, 'Edit, then Check to see the diff and the checks; Save becomes available when they pass.'));
}
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-edit-file]');
  if (!b) return;
  editorDialog().showModal();
  await loadEditor(b.dataset.editFile);
  $('edit-text').focus();
});
// Phone push URL: asked in a prompt (the settings list redraws too often for a text field).
document.addEventListener('click', async e => {
  if (!e.target.closest('[data-push=set]')) return;
  const url = window.prompt('ntfy topic URL (https://ntfy.sh/<long random topic>). Anyone who knows the topic can read the pushes, so make it hard to guess.');
  if (!url) return;
  try { toast((await command('push.set', { url }, false)).message); } catch (err) { toast(err.message, true); }
});
// "Waits on…" from a card: a modal dialog filled with that ticket (Esc or Cancel closes it).
document.addEventListener('click', e => {
  const b = e.target.closest('[data-wait-for]');
  if (!b) return;
  e.stopPropagation(); // the card behind would open its drawer
  const f = $('wait-form');
  f.reset(); f.elements.namedItem('ticket').value = b.dataset.waitFor; $('wait-error').hidden = true;
  $('wait-dialog').showModal(); f.elements.namedItem('on').focus();
}, true);
// "Run…" from a card: the run form, filled from the ticket file, so a new round needs no typing.
document.addEventListener('click', e => {
  const b = e.target.closest('[data-run-form]');
  if (!b) return;
  e.stopPropagation();
  const t = (S.tickets?.items || []).find(x => x.ticket === b.dataset.runForm), f = $('ticket-form');
  f.reset();
  f.elements.namedItem('ticket').value = b.dataset.runForm;
  f.elements.namedItem('line').value = t?.line || '';
  const names = new Set((t?.repos || []).map(r => r.name));
  for (const c of f.querySelectorAll('input[name=repos]')) c.checked = names.has(c.value);
  openTicketDialog('vm');
}, true);
document.addEventListener('click', e => {
  const b = e.target.closest('[data-deploy-vm]');
  if (!b) return;
  e.stopPropagation();
  openVm(b.dataset.deployVm, 'lab');
}, true);
$('wait-cancel').addEventListener('click', () => $('wait-dialog').close());
$('wait-dialog').addEventListener('click', e => { if (e.target === e.currentTarget) e.currentTarget.close(); }); // click on the backdrop
$('wait-form').addEventListener('submit', async e => {
  e.preventDefault();
  const f = e.currentTarget, submit = f.querySelector('[type=submit]');
  if (submit.disabled) return;
  try {
    await busy(submit, () => command('ticket.wait.add', Object.fromEntries(new FormData(f).entries()), false));
    toast(`Linked ${f.elements.namedItem('ticket').value} to ${f.elements.namedItem('on').value || f.elements.namedItem('pr').value}.`);
    f.reset(); $('wait-dialog').close();
  } catch (err) { $('wait-error').textContent = err.message; $('wait-error').hidden = false; } // a toast would sit under the modal
});

// ---------------------------------------------------------------- projects and ideas
// A project groups tickets, VMs, links (Confluence specs) and milestones until it is over; an idea has no ticket yet.
const splitLines = s => String(s || '').split(/\r?\n/).map(x => x.trim()).filter(Boolean);
const csv = s => String(s || '').split(/[,\s]+/).map(x => x.trim()).filter(Boolean);
function projectForm() {
  const f = $('project-form'), v = n => f.elements.namedItem(n).value;
  return {
    id: v('id') || undefined, name: v('name'), kind: v('kind'), status: v('status'), goal: v('goal'), notes: v('notes'), folder: v('folder'),
    tickets: csv(v('tickets')), vms: csv(v('vms')), questions: splitLines(v('questions')),
    links: splitLines(v('links')).map(l => { const i = l.lastIndexOf('|'); return i < 0 ? { label: '', url: l } : { label: l.slice(0, i).trim(), url: l.slice(i + 1).trim() }; }),
    milestones: splitLines(v('milestones')).map(l => ({ done: /^\[x\]\s*/i.test(l), text: l.replace(/^\[[ x]?\]\s*/i, '') })),
  };
}
function editProject(p) {
  const f = $('project-form'), set = (n, val) => { f.elements.namedItem(n).value = val ?? ''; };
  if (f.hidden) toggleForm('project-form', 'project-new', 'New project or idea', 'name');
  set('id', p?.id); set('name', p?.name); set('kind', p?.kind || 'project'); set('status', p?.status || 'active'); set('goal', p?.goal);
  set('tickets', (p?.tickets || []).join(', ')); set('vms', (p?.vms || []).join(', ')); set('folder', p?.folder); set('notes', p?.notes);
  set('links', (p?.links || []).map(l => `${l.label} | ${l.url}`).join('\n'));
  set('milestones', (p?.milestones || []).map(m => `${m.done ? '[x] ' : ''}${m.text}`).join('\n'));
  set('questions', (p?.questions || []).join('\n'));
}
$('project-new').addEventListener('click', () => { const f = $('project-form'); if (f.hidden) { f.reset(); f.elements.namedItem('id').value = ''; } toggleForm('project-form', 'project-new', 'New project or idea', 'name'); });
$('project-cancel').addEventListener('click', () => toggleForm('project-form', 'project-new', 'New project or idea', 'name'));
$('project-form').addEventListener('submit', async e => {
  e.preventDefault();
  const f = e.currentTarget, submit = f.querySelector('[type=submit]');
  if (submit.disabled) return;
  try {
    await busy(submit, () => command('project.save', projectForm(), false));
    f.reset(); toggleForm('project-form', 'project-new', 'New project or idea', 'name');
    toast('Project saved.');
  } catch (err) { toast(err.message, true); }
});
document.addEventListener('click', e => {
  const ed = e.target.closest('[data-project-edit]');
  if (ed) { const p = (S.projects?.items || []).find(x => x.id === ed.dataset.projectEdit); if (p) { location.hash = 'projects'; editProject(p); } return; }
  // "Work on it": the New session form, filled with the project's folder and context; you edit and start it.
  const go = e.target.closest('[data-project-session]');
  if (go) {
    const p = (S.projects?.items || []).find(x => x.id === go.dataset.projectSession);
    if (!p) return;
    location.hash = 'sessions';
    const f = $('session-form');
    if (f.hidden) toggleForm('session-form', 'session-new', 'New session', 'title');
    if (p.folder) f.elements.namedItem('cwd').value = p.folder;
    f.elements.namedItem('title').value = `project ${p.name}`.replace(/[^\w .#:-]/g, ' ').slice(0, 80);
    f.elements.namedItem('prompt').value = [`Project: ${p.name} (${p.kind}, ${p.status}).`, p.goal && `Goal: ${p.goal}`,
      p.tickets.length && `Tickets: ${p.tickets.join(', ')}.`, p.links.length && `Links: ${p.links.map(l => `${l.label} ${l.url}`).join('; ')}.`,
      p.milestones.length && `Milestones: ${p.milestones.map(m => `${m.done ? '[done] ' : ''}${m.text}`).join('; ')}.`,
      p.questions.length && `Open questions: ${p.questions.join('; ')}.`, p.notes && `Notes: ${p.notes}`,
      p.kind === 'idea' ? 'This is an idea without a ticket: explore and prototype locally only; no commit, push, PR or Jira change.' : '',
      'Task: '].filter(Boolean).join('\n');
    f.elements.namedItem('prompt').focus();
  }
});
const ticketChip = key => {
  const j = jiraOf(key), t = (S.tickets?.items || []).find(x => x.ticket === key), q = (S.queue?.items || []).find(e => e.ticket === key);
  const cls = j?.status === 'Failed QA' ? 'red' : j?.category === 'done' ? 'green' : j?.category === 'indeterminate' ? 'blue' : '';
  return el('a', { href: '#tickets', class: `chip ${cls}`, 'data-open-ticket': t ? key : null, title: [j?.summary, q && `CI ${q.status}`, t && `run ${t.status}`].filter(Boolean).join('\n') || key },
    el('b', {}, key), j?.status ? ` ${j.status}` : '', q && q.status !== 'DONE' ? ` · CI ${q.status}` : '');
};
function projectCard(p, compact) {
  const done = p.milestones.filter(m => m.done).length, total = p.milestones.length;
  const accent = p.status === 'done' ? 'brand2' : p.status === 'paused' ? 'amber' : p.kind === 'idea' ? 'blue' : 'brand';
  const bad = p.tickets.filter(k => jiraOf(k)?.status === 'Failed QA');
  return el('div', { class: `card proj${compact ? ' compact' : ''}`, style: `--accent: var(--${accent})` },
    el('div', { class: 'head' }, el('span', { class: 'key' }, p.name), pill(p.kind, p.kind === 'idea' ? 'blue' : 'brand'),
      p.status !== 'active' ? pill(p.status, p.status === 'done' ? 'green' : 'amber') : null, bad.length ? pill(`${bad.length} Failed QA`, 'red') : null),
    p.goal ? el('div', { class: compact ? 'goal clamp' : 'goal' }, p.goal) : null,
    total ? el('div', { class: 'progress', title: `${done} of ${total} milestones done` }, el('span', { class: 'cbar' }, el('span', { style: `width: ${Math.round(100 * done / total)}%` })),
      el('span', { class: 'muted small' }, `${done}/${total} milestones`)) : null,
    p.tickets.length ? el('div', { class: 'tags' }, p.tickets.map(ticketChip)) : compact ? null : el('div', { class: 'muted small' }, p.kind === 'idea' ? 'No ticket yet: open one in Jira when the idea becomes work, then add it here.' : 'No tickets.'),
    compact ? null : [
      p.vms.length ? el('div', { class: 'tags' }, p.vms.map(v => el('a', { href: '#vms', class: 'chip', 'data-open-vm': v }, `VM ${v}`))) : null,
      p.links.length ? el('div', { class: 'links' }, p.links.map(l => el('a', { href: l.url, class: 'chip' }, icon('link'), l.label))) : null,
      total ? el('ul', { class: 'milestones' }, p.milestones.map((m, i) => el('li', { class: m.done ? 'ok' : '' },
        el('button', { type: 'button', class: 'tick', 'data-cmd': 'project.milestone', 'data-id': p.id, 'data-index': String(i), title: m.done ? 'Mark not done' : 'Mark done', 'aria-pressed': String(m.done) }, m.done ? icon('check') : ''),
        el('span', {}, m.text)))) : null,
      p.questions.length ? el('div', { class: 'questions' }, el('b', {}, 'Open questions'), el('ul', {}, p.questions.map(q => el('li', {}, q)))) : null,
      p.notes ? el('details', { class: 'notes' }, el('summary', {}, 'Notes'), el('div', { class: 'pre' }, p.notes)) : null,
    ],
    el('div', { class: 'foot' }, el('span', {}, `Updated ${ago(p.updated)}`), el('span', { class: 'actions' },
      compact ? el('a', { href: '#projects', class: 'small' }, 'Open') : [
        el('button', { type: 'button', class: 'ghost sm', 'data-project-session': p.id, title: 'Start a Claude session with this project as context' }, 'Work on it'),
        el('button', { type: 'button', class: 'ghost sm', 'data-project-edit': p.id }, 'Edit'),
        el('button', { type: 'button', class: 'ghost sm danger', 'data-cmd': 'project.delete', 'data-id': p.id, 'data-confirm': `Delete the project "${p.name}"? Its tickets, VMs and links are not touched.` }, 'Delete')])));
}
function renderProjects() {
  const sec = S.projects || { items: [] };
  setOptions($('project-folder'), [['', 'None'], ...(S.folders || []).map(f => [f, f])]);
  $('projects-count').textContent = `${sec.items.filter(p => p.status === 'active').length} active`;
  fill('projects-list', errLine(sec), sec.items.length ? sec.items.map(p => projectCard(p)) : empty('No projects yet. Add one for longer work (Shift4, RFID, a demo) or for an idea that has no ticket yet.'));
}

// Message drafts survive re-renders; the focused composer gets its focus back.
const drafts = new Map();
document.addEventListener('input', e => { const id = e.target.dataset?.draft; if (id) drafts.set(id, e.target.value); });
document.addEventListener('keydown', e => {
  const id = e.target.dataset?.draft;
  if (id && e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); e.target.parentElement.querySelector('[data-cmd="session.send"]:not([data-text])')?.click(); }
});
// A session's question (AskUserQuestion): pick an option per question, or write your own, then send.
const choices = new Map(); // requestId -> { question: answer }
function questionBox(s, p) {
  const picked = choices.get(p.requestId) || {};
  const qs = Array.isArray(p.input?.questions) ? p.input.questions : [];
  const ready = qs.length && qs.every(q => (picked[q.question] || '').trim());
  return el('div', { class: 'perm question' },
    qs.map((q, qi) => el('div', { class: 'q' },
      el('div', {}, q.header ? pill(q.header, 'brand') : null, ' ', el('b', {}, q.question)),
      el('div', { class: 'opts' }, (q.options || []).map(o => {
        const on = (picked[q.question] || '').split(', ').includes(o.label);
        return el('button', { type: 'button', class: `opt${on ? ' on' : ''}`, 'data-choice': o.label, 'data-req': p.requestId, 'data-q': String(qi), 'data-multi': q.multiSelect ? '1' : '' },
          el('b', {}, o.label), o.description ? el('span', { class: 'muted small' }, o.description) : null);
      })),
      el('input', { type: 'text', class: 'other', placeholder: 'Or write your own answer', 'data-other': p.requestId, 'data-q': String(qi),
        value: (q.options || []).some(o => (picked[q.question] || '').split(', ').includes(o.label)) ? '' : picked[q.question] || '' }))),
    el('div', { class: 'actions' },
      el('button', { type: 'button', class: 'primary sm', 'data-cmd': 'session.permission', 'data-id': s.id, 'data-req': p.requestId, 'data-allow': '1', 'data-answer': '1', disabled: !ready }, 'Send answer'),
      el('button', { type: 'button', class: 'ghost sm', 'data-cmd': 'session.permission', 'data-id': s.id, 'data-req': p.requestId, 'data-allow': '0' }, 'Decline')));
}
function pickChoice(b) {
  const s = (S.sessions || []).find(x => x.pending?.requestId === b.dataset.req);
  const q = s?.pending?.input?.questions?.[Number(b.dataset.q)];
  if (!q) return;
  const cur = { ...(choices.get(b.dataset.req) || {}) };
  if (b.dataset.multi) {
    const set = new Set((cur[q.question] || '').split(', ').filter(Boolean));
    set.has(b.dataset.choice) ? set.delete(b.dataset.choice) : set.add(b.dataset.choice);
    cur[q.question] = [...set].join(', ');
  } else cur[q.question] = b.dataset.choice;
  choices.set(b.dataset.req, cur);
  render();
}
document.addEventListener('input', e => {
  const t = e.target.closest?.('[data-other]');
  if (!t) return;
  const s = (S.sessions || []).find(x => x.pending?.requestId === t.dataset.other);
  const q = s?.pending?.input?.questions?.[Number(t.dataset.q)];
  if (!q) return;
  const cur = { ...(choices.get(t.dataset.other) || {}) };
  cur[q.question] = t.value;
  choices.set(t.dataset.other, cur);
  const send = t.closest('.question')?.querySelector('[data-answer]');
  const qs = s.pending.input.questions;
  if (send) send.disabled = !qs.every(x => (cur[x.question] || '').trim());
});
function composer(s) {
  if (s.oneShot || s.status === 'permission') return null;
  // One-click answers only where they cannot be misread: Yes/No for a yes/no question, "Yes to all" for a numbered
  // list that offers it; a choice between options gets the text box only.
  const asks = s.status === 'waiting' && s.ask === 'yesno', all = s.status === 'waiting' && s.ask === 'yesall';
  const hint = s.status === 'waiting' && s.ask === 'choice' ? 'It offers a choice: write which one (Ctrl+Enter to send)' : null;
  const quick = (label, cls) => el('button', { type: 'button', class: `${cls} sm`, 'data-cmd': 'session.send', 'data-id': s.id, 'data-text': label,
    title: `Send "${label}" (plus anything typed in the box)` }, label);
  return el('div', { class: 'composer' },
    el('textarea', { rows: '2', 'data-draft': s.id, placeholder: hint || (s.live ? 'Message (Ctrl+Enter to send)' : 'Message to resume the session (Ctrl+Enter)') }),
    asks ? quick('Yes', 'primary') : null, asks ? quick('No', 'ghost') : null, all ? quick('Yes to all', 'primary') : null,
    el('button', { type: 'button', class: `${asks || all ? 'ghost' : 'primary'} sm`, 'data-cmd': 'session.send', 'data-id': s.id }, 'Send'));
}

// Desktop notification when a session needs you (only after the page has been allowed to notify).
const notified = new Set();
let primed = false, primedPrs = false; // states already present when the page loads are not announced
function notifySessions() {
  for (const s of S.sessions || []) {
    const key = `${s.id}:${s.status}:${s.pending?.requestId || ''}`;
    if (!['permission', 'waiting', 'failed'].includes(s.status) || notified.has(key)) continue;
    notified.add(key);
    if (primed && 'Notification' in window && Notification.permission === 'granted') {
      new Notification(`Dev Cockpit · ${s.title}`, { body: s.status === 'permission' ? `Needs permission: ${s.pending?.tool}` : s.message || s.status, tag: s.id });
    }
  }
  // Events outside sessions (SPEC §13): red build, CI work with no relay, a PR turning to me, STOP set.
  const events = [];
  for (const e of S.queue?.items || []) {
    if (['FAILED', 'NO_RUN', 'INSTALLER_MISSING'].includes(e.status)) events.push([`ci:${e.ticket}:${e.status}:${e.package?.number ?? e.check?.number ?? ''}`,
      `${e.ticket}: ${e.status === 'FAILED' ? 'build failed' : e.status === 'NO_RUN' ? 'no CI run found' : 'installer missing'}`, (e.prs || []).join(', ')]);
    else if (e.actionable && !relayRunning()) events.push([`norelay:${e.ticket}:${e.status}`, `${e.ticket}: ${e.status} but no CI handoff runs`, 'Turn on the hosted CI handoff in CI queue.']);
  }
  // PR data arrives after the page loads: what it shows the first time is not news.
  const prsFirst = !!S.prs && !primedPrs; if (S.prs) primedPrs = true;
  for (const p of S.prs?.items?.mine || []) if (p.WaitingOn === 'me') {
    const key = `pr:${p.PR}:${p.Action}`;
    if (prsFirst) notified.add(key); else events.push([key, `${p.PR} waits on you`, p.Needed || p.Next || '']);
  }
  if (S.stop?.set) events.push(['stop', 'bugfix-agent.STOP is set', 'All agent work is halted.']);
  if (S.relayHost?.session?.status === 'failed') events.push([`relayfail:${S.relayHost.session.updatedAt}`, 'CI handoff tick ended unexpectedly', 'See its log under Sessions.']);
  for (const [key, title, body] of events) {
    if (notified.has(key)) continue;
    notified.add(key);
    if (primed && 'Notification' in window && Notification.permission === 'granted') new Notification(`Dev Cockpit · ${title}`, { body, tag: key });
  }
  primed = true;
}
document.addEventListener('click', () => {
  if ('Notification' in window && Notification.permission === 'default') Notification.requestPermission();
}, { once: true });

function renderVms(d) {
  const sec = S.vms || { items: [] };
  $('vms-count').textContent = `${d.vmsFree.length} of ${d.vms.length} free`;
  fill('vms-list', errLine(sec), sec.items.map(v => {
    const i = v.inventory || {};
    const owner = v.lease ? (v.lease.ticket || 'unknown ticket') : '';
    const used = i.DiskGB ? Math.round(100 * (1 - (i.FreeGB || 0) / i.DiskGB)) : null;
    const others = (v.assigned || []).filter(t => t !== owner);
    // Same card as a ticket: accent strip by state, head with name and state, tags, body, foot.
    const [state, color] = v.busy ? ['operation running', 'red'] : owner ? ['leased', 'amber'] : others.length ? ['reserved', 'blue'] : ['free', 'green'];
    return el('div', { class: 'card vm-card clickable', 'data-vm': v.name, title: 'Open lease, lab operations and checkpoints', style: `--accent: var(--${color})` },
      el('div', { class: 'head' }, el('span', { class: 'key' }, v.name), pill(state, color)),
      el('div', { class: 'tags' },
        i.OracleDb ? el('span', { class: 'db ora' }, `Oracle ${i.OracleDb}`) : null,
        i.MySql ? el('span', { class: 'db my' }, `MySQL ${i.MySql}`) : null,
        i.Prism ? pill(`Prism ${i.Prism}`, 'brand') : pill('Prism not installed')),
      owner ? el('div', { class: 'run on' }, el('span', { class: 'dot amber' }),
        el('span', {}, 'Leased to ', el('a', { href: '#tickets', class: 'key' }, owner), v.lease.since ? ` · since ${fmt(v.lease.since)}` : '')) : null,
      v.busy ? el('div', { class: 'run on' }, el('span', { class: 'dot red pulse' }), el('span', {}, `Lab operation in progress since ${fmt(v.busySince)}`)) : null,
      ...labRunsOf(v.name).filter(r => r.status === 'running').map(r => el('div', { class: 'run on' }, el('span', { class: 'dot blue pulse' }),
        el('span', {}, el('b', {}, LAB[r.action]?.[0] || r.action), ` from here for ${r.ticket} · ${mins(r.startedAt)}`))),
      others.length ? el('div', { class: 'last', title: 'The lease file decides who holds the VM; these ticket manifests still name it.' },
        owner ? `Also named in an old manifest (not a lease): ${others.map(k => { const t = (S.tickets?.items || []).find(x => x.ticket === k);
          return t?.lastActivity ? `${k}, idle since ${fmt(t.lastActivity)}` : k; }).join('; ')}` : `Named in manifest: ${others.join(', ')}`) : null,
      used != null ? el('div', { class: `meter ${used > 85 ? 'low' : ''}`, title: `${i.FreeGB} GB free of ${i.DiskGB} GB` }, el('span', { style: `width:${used}%` })) : null,
      el('div', { class: 'foot' },
        el('span', {}, [i.MemGB && `${i.MemGB} GB RAM`, i.FreeGB != null && `${i.FreeGB} GB free`].filter(Boolean).join(' · ')),
        el('span', {}, i.Probed ? `probed ${ago(i.Probed)}` : '')));
  }));
}

function renderRepos() {
  const sec = S.repos;
  if (!sec) return fill('repos-list', skeleton(4));
  fill('repos-list', errLine(sec), sec.items.map(r => el('div', { class: 'item clickable', title: `${r.path}\nOpen changes, commits and worktrees`, 'data-repo': r.name },
    dot(r.error ? 'red' : r.dirty ? 'amber' : 'green'),
    el('div', { class: 'main-col' }, el('div', { class: 'title' }, r.name),
      r.error ? el('div', { class: 'err' }, r.error) : el('div', { class: 'sub' }, el('span', { class: 'branch' }, r.branch))),
    el('div', { class: 'side-col' },
      r.dirty ? pill(`${r.dirty} changed`, 'amber') : pill('clean', 'green'),
      r.ahead == null ? pill('no upstream') : pill(`↑${r.ahead} ↓${r.behind}`, r.behind ? 'blue' : '')))));
}

// ---------------------------------------------------------------- ticket drawer
// Clicking a ticket card opens its stage timing, the session's live activity, the audit and the CI entry.
const drawer = { key: null, kind: 'ticket', tab: 'progress', data: null, error: null, timer: null, stick: true };
const dayOf = iso => iso ? new Date(iso).toLocaleDateString('en-US', { timeZone: S?.timeZone, month: 'short', day: 'numeric' }) : '';
// "Dec 29 21:40:06" on the first row of a day, the bare time after it, so a run across midnight reads right.
const dayClock = () => { let last = ''; return iso => { if (!iso) return ''; const d = dayOf(iso), t = clock(iso); if (d === last) return t; last = d; return `${d} ${t}`; }; };
const clock = iso => iso ? new Date(iso).toLocaleTimeString([], { timeZone: S?.timeZone, hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }) : '';
const mins = (a, b) => { const m = Math.max(0, Math.round((new Date(b || Date.now()) - new Date(a)) / 60000)); return m >= 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m} min`; };

async function loadDrawer() {
  if (!drawer.key) return;
  try {
    const r = await fetch(drawer.kind === 'pr' ? `/api/pr?url=${encodeURIComponent(drawer.key)}`
      : `/api/${{ vm: 'vms', repo: 'repos' }[drawer.kind] || 'tickets'}/${encodeURIComponent(drawer.key)}${drawer.fresh ? '?fresh=1' : ''}`, { cache: 'no-store' });
    drawer.fresh = false;
    const j = await r.json();
    if (!r.ok) throw new Error(j.error || r.statusText);
    drawer.data = j; drawer.error = null;
  } catch (e) { drawer.error = e.message; }
  renderDrawer();
}
function openTicket(key) {
  const body = $('drawer-body');
  Object.assign(drawer, { key, kind: 'ticket', data: null, error: null, stick: true });
  if (!['progress', 'activity', 'audit', 'ci'].includes(drawer.tab)) drawer.tab = 'progress';
  $('drawer').hidden = false; document.body.classList.add('drawer-open');
  body.replaceChildren(...[skeleton(4)].flat());
  clearInterval(drawer.timer);
  drawer.timer = setInterval(loadDrawer, 5000);
  loadDrawer();
}
function closeDrawer() {
  clearInterval(drawer.timer); drawer.key = null;
  $('drawer').hidden = true; document.body.classList.remove('drawer-open');
}

function renderDrawer() {
  if (!drawer.key) return;
  if (drawer.kind === 'vm') return renderVmDrawer();
  if (drawer.kind === 'repo') return renderRepoDrawer();
  if (drawer.kind === 'pr') return renderPrDrawer();
  const d = drawer.data, t = (S.tickets?.items || []).find(x => x.ticket === drawer.key), a = agentOf(drawer.key);
  fill('drawer-title', el('span', { class: 'key' }, drawer.key), t?.line ? pill(t.line.replace(/^Release\//, 'R/'), 'brand') : null,
    a ? pill('running', 'green') : pill(t?.status || '…'));
  fill('drawer-status', t ? runLine(t) : null, ticketLinks(drawer.key), drawer.error ? el('div', { class: 'err' }, drawer.error) : null);
  const run = d?.runs?.[0];
  const tabs = [['progress', 'Progress', run ? `${run.rows.filter(r => r.status !== 'OPEN').length}/${run.rows.length}` : ''],
    ['activity', 'Activity', d?.activity?.items?.length || ''], ['audit', 'Audit', ''], ['ci', 'CI', d?.ci?.status || '']];
  fill('drawer-tabs', tabs.map(([id, label, n]) => el('button', { type: 'button', role: 'tab', class: `tab${drawer.tab === id ? ' on' : ''}`, 'data-drawer-tab': id },
    label, n !== '' ? el('span', { class: 'n' }, String(n)) : null)));
  if (!d) return;
  const body = $('drawer-body');
  const atBottom = body.scrollHeight - body.scrollTop - body.clientHeight < 40;
  if (drawer.tab === 'progress') fill('drawer-body', progressTab(d));
  else if (drawer.tab === 'activity') {
    fill('drawer-body', activityTab(d));
    if (drawer.stick || atBottom) body.scrollTop = body.scrollHeight;
    drawer.stick = false;
  } else if (drawer.tab === 'audit') fill('drawer-body', d.audit
    ? [el('div', { class: 'muted small mono' }, d.audit.file, ` · updated ${ago(d.audit.updated)}`), el('pre', { class: 'log' }, d.audit.lines.join('\n'))]
    : empty('No audit file yet.'));
  else {
    const lb = lineBuilds(drawer.key, true);
    fill('drawer-body', lb ? [el('h4', {}, 'Line builds (merged PRs)'), lb] : null,
      el('h4', {}, 'CI queue entry'), d.ci ? ciTab(d.ci) : empty('Not in the CI queue.'));
  }
}

// The state stream refreshes the header (running, stage); the body follows its own 5 s fetch.
let labSig = '';
function renderDrawerHead() {
  // The lab tab follows its runs live; redraw only when they change so an open select stays open.
  if (drawer.key && drawer.kind === 'vm' && drawer.tab === 'lab') {
    const sig = JSON.stringify(labRunsOf(drawer.key));
    if (sig !== labSig) { labSig = sig; renderDrawer(); }
    return;
  }
  if (!drawer.key || drawer.kind !== 'ticket') return;
  const t = (S.tickets?.items || []).find(x => x.ticket === drawer.key);
  fill('drawer-status', t ? runLine(t) : null, ticketLinks(drawer.key), drawer.error ? el('div', { class: 'err' }, drawer.error) : null);
}
// Everything else the cockpit knows about a ticket, one click away: its PRs (review screen), CI entry, sessions.
function ticketLinks(key) {
  const open = openPrsOf(key), merged = mergedOf(key), q = (S.queue?.items || []).find(e => e.ticket === key);
  const sessions = (S.sessions || []).filter(s => s.ticket === key).slice(0, 3);
  const kids = [
    ...open.map(p => p.Url ? el('button', { type: 'button', class: 'chip', 'data-open-pr': p.Url, title: p.Needed || p.Next || '' }, `${p.PR} · open`) : chip(p.PR)),
    ...merged.map(m => el('a', { href: m.url, class: 'chip green', 'data-external': '1' }, `${m.pr} · merged`)),
    q ? el('a', { href: '#ci', class: 'chip blue' }, `CI ${q.status}${q.package?.number ? ` #${q.package.number}` : ''}`) : null,
    ...sessions.map(s => el('button', { type: 'button', class: 'chip', 'data-log': s.id, 'data-goto': 'sessions' }, `${s.title} · ${(STATUS[s.status] || [s.status])[0]}`)),
  ].filter(Boolean);
  return kids.length ? el('div', { class: 'meta xlinks' }, el('span', { class: 'muted small' }, 'Linked:'), kids) : null;
}

// ---------------------------------------------------------------- PR review screen (read-only; actions are the usual review commands)
function openPr(url) {
  Object.assign(drawer, { key: url, kind: 'pr', data: null, error: null });
  if (!['files', 'talk', 'about', 'mine'].includes(drawer.tab)) drawer.tab = 'files';
  $('drawer').hidden = false; document.body.classList.add('drawer-open');
  fill('drawer-title', el('span', { class: 'key' }, 'Loading PR…')); fill('drawer-status'); fill('drawer-tabs');
  $('drawer-body').replaceChildren(...[skeleton(4)].flat());
  clearInterval(drawer.timer); drawer.timer = null;   // a diff is heavy: reloaded by its Reload button only
  loadDrawer();
}
const REVIEW_CLS = { APPROVED: 'green', CHANGES_REQUESTED: 'red', COMMENTED: '', DISMISSED: '' };
function diffView(f) {
  const cls = l => l.startsWith('@@') ? 'hunk' : l.startsWith('+') ? 'add' : l.startsWith('-') ? 'del' : '';
  return el('pre', { class: 'diff' }, f.lines.map(l => el('span', { class: `dl ${cls(l)}` }, l || ' ')),
    f.truncated ? el('span', { class: 'dl muted' }, '… cut here; open the PR on GitHub for the rest.') : null);
}
function renderPrDrawer() {
  const d = drawer.data, req = (S.requests?.items || []).find(r => r.url === drawer.key), mine = (S.prs?.items?.mine || []).find(p => p.Url === drawer.key);
  const pr = d?.pr || req?.pr || mine?.PR || '';
  fill('drawer-title', el('span', { class: 'key' }, pr || 'PR'), d?.base ? el('span', { class: 'branch' }, d.base) : null,
    d ? pill(d.draft ? 'draft' : d.state.toLowerCase(), d.state === 'OPEN' ? 'blue' : 'green') : null,
    d?.decision ? pill(d.decision.toLowerCase().replace('_', ' '), d.decision === 'APPROVED' ? 'green' : d.decision === 'CHANGES_REQUESTED' ? 'red' : 'amber') : null);
  const btn = (cls, attrs, label) => el('button', { type: 'button', class: `${cls} sm`, ...attrs }, label);
  const busyRun = req && reviewing(req.pr), queued = req && (S.reviews?.items?.approvals || []).find(x => x.pr === req.pr);
  const actions = [
    el('a', { href: drawer.key, class: 'small', 'data-external': '1' }, 'Open on GitHub'),
    btn('ghost', { 'data-pr-reload': '1' }, 'Reload'),
    req && !req.enough && !busyRun ? btn('primary', { 'data-cmd': 'review.run', 'data-pr': req.pr,
      'data-confirm': `Review ${req.pr} now with /review-queue? It posts Request changes or Comment on GitHub by itself; an approval is only queued for your OK.` }, 'Review now') : null,
    req && myReview(req.pr) && !busyRun ? btn('ghost', { 'data-cmd': 'review.followup', 'data-pr': req.pr,
      'data-confirm': `Follow up on ${req.pr}? It rereads your review and everything after it, then queues an approval for your OK or posts a short Comment-only reply.` }, 'Follow up') : null,
    queued ? approveButton(req.pr) : null,
    busyRun ? pill(`Reviewing · ${ago(busyRun.createdAt).replace(' ago', '')}`, 'blue') : null,
  ];
  fill('drawer-status', el('div', { class: 'run' }, el('span', { class: 'muted small' },
      d ? `${d.title} · ${d.author} · ${d.branch} → ${d.base} · +${d.additions} −${d.deletions} in ${d.changedFiles} files · head ${String(d.head).slice(0, 8)}` : req?.title || mine?.Title || '')),
    el('div', { class: 'actions' }, actions), drawer.error ? el('div', { class: 'err' }, drawer.error) : null);
  const runs = (S.sessions || []).filter(s => s.subject && pr && s.subject.endsWith(`:${pr}`));
  const tabs = [['files', 'Files', d ? d.files.length : ''], ['talk', 'Reviews & comments', d ? d.reviews.length + d.comments.length : ''],
    ['about', 'Description', ''], ['mine', 'My review runs', runs.length || '']];
  fill('drawer-tabs', tabs.map(([id, label, n]) => el('button', { type: 'button', role: 'tab', class: `tab${drawer.tab === id ? ' on' : ''}`, 'data-drawer-tab': id },
    label, n !== '' ? el('span', { class: 'n' }, String(n)) : null)));
  if (drawer.tab === 'mine') {
    fill('drawer-body', runs.length ? runs.map(s => el('div', { class: 'session' },
      el('div', { class: 'head' }, el('b', {}, s.title), pill((STATUS[s.status] || [s.status])[0], (STATUS[s.status] || [])[1] || ''), el('span', { class: 'muted small' }, `started ${ago(s.createdAt)}`)),
      el('div', { class: 'small' }, s.message || ''), logBox(s.id))) : empty('No review run for this PR here yet.'));
    for (const s of runs) loadLog(s.id);
    return;
  }
  if (!d) return;
  if (drawer.tab === 'files') fill('drawer-body',
    d.diffError ? el('div', { class: 'err' }, `Diff not readable: ${d.diffError}`) : null,
    d.diffCut ? el('div', { class: 'muted small' }, 'The diff is very large; only its first part is shown.') : null,
    d.files.map(f => {
      const df = d.diff.find(x => x.file === f.path);
      return el('details', { class: 'difffile', open: d.files.length <= 6 ? '' : null },
        el('summary', {}, el('span', { class: 'mono' }, f.path), ' ', el('span', { class: 'add-n' }, `+${f.additions}`), ' ', el('span', { class: 'del-n' }, `−${f.deletions}`)),
        df ? diffView(df) : el('div', { class: 'muted small' }, 'No text diff (binary or too large).'));
    }));
  else if (drawer.tab === 'talk') {
    const items = [...d.reviews.map(r => ({ ...r, review: true })), ...d.comments].sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
    fill('drawer-body', items.length ? items.map(x => el('div', { class: 'talk' },
      el('div', { class: 'head' }, el('b', {}, x.author || '?'), x.review ? pill(x.state.toLowerCase().replace('_', ' '), REVIEW_CLS[x.state] ?? '') : pill('comment'),
        el('span', { class: 'muted small' }, fmt(x.at)), x.commit ? el('span', { class: 'muted small mono' }, `on ${x.commit.slice(0, 8)}${x.commit === d.head ? ' (head)' : ''}`) : null),
      x.body ? el('div', { class: 'talk-body' }, x.body) : null)) : empty('No reviews or comments yet.'));
  } else fill('drawer-body', el('div', { class: 'talk-body' }, d.body || 'No description.'));
}
// Cross-links: a click on any known PR's GitHub link opens its review screen here (Ctrl/Shift-click or "Open on GitHub" still go to GitHub).
const knownPrUrl = href => /^https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/pull\/\d+$/.test(href || '')
  && ((S.requests?.items || []).some(r => r.url === href) || (S.prs?.items?.mine || []).some(p => p.Url === href));
document.addEventListener('click', e => {
  const a = e.target.closest('a[href^="https://github.com/"]');
  if (!a || a.dataset.external || e.ctrlKey || e.metaKey || e.shiftKey || e.button !== 0) return;
  const href = a.getAttribute('href').replace(/[#?].*$/, '');
  if (!knownPrUrl(href)) return;
  e.preventDefault(); e.stopPropagation(); openPr(href);
}, true);
document.addEventListener('click', e => {
  const b = e.target.closest('[data-open-pr]');
  if (b) { e.preventDefault(); e.stopPropagation(); if (b.dataset.prTab) drawer.tab = b.dataset.prTab; return openPr(b.dataset.openPr); }
  if (e.target.closest('[data-pr-reload]')) { drawer.data = null; renderDrawer(); loadDrawer(); }
}, true);
// ---------------------------------------------------------------- repository drawer (read-only)
function openRepo(name) {
  Object.assign(drawer, { key: name, kind: 'repo', data: null, error: null });
  if (!['changes', 'commits', 'worktrees'].includes(drawer.tab)) drawer.tab = 'changes';
  $('drawer').hidden = false; document.body.classList.add('drawer-open');
  $('drawer-body').replaceChildren(...[skeleton(4)].flat());
  clearInterval(drawer.timer);
  drawer.timer = setInterval(loadDrawer, 30_000);
  loadDrawer();
}
// Porcelain status codes in words.
const GIT_CODE = { M: 'modified', A: 'added', D: 'deleted', R: 'renamed', C: 'copied', U: 'conflict', '?': 'untracked', '!': 'ignored' };
const gitWord = c => c === '??' ? 'untracked' : [...new Set([...c].filter(x => x !== ' ').map(x => GIT_CODE[x] || x))].join(', ');
function renderRepoDrawer() {
  const d = drawer.data, r = (S.repos?.items || []).find(x => x.name === drawer.key) || {};
  const behind = d?.behind ?? r.behind, ahead = d?.ahead ?? r.ahead;
  fill('drawer-title', el('span', { class: 'key' }, drawer.key), el('span', { class: 'branch' }, d?.branch || r.branch || '?'),
    (d?.filesTotal ?? r.dirty) ? pill(`${d?.filesTotal ?? r.dirty} changed`, 'amber') : pill('clean', 'green'));
  fill('drawer-status', el('div', { class: 'run' }, el('span', { class: 'dot' }), el('span', { class: 'muted' },
    [d?.path || r.path, d?.upstream ? `tracks ${d.upstream}${d.track === 'gone' ? ' (gone on the remote)' : ''}` : 'no upstream', ahead != null && `${ahead} ahead, ${behind} behind`].filter(Boolean).join(' · '))),
    drawer.error ? el('div', { class: 'err' }, drawer.error) : null);
  const tabs = [['changes', 'Changes', d ? d.filesTotal : ''], ['commits', 'Commits', d ? d.commits.length : ''], ['worktrees', 'Worktrees', d ? d.worktrees.length : '']];
  fill('drawer-tabs', tabs.map(([id, label, n]) => el('button', { type: 'button', role: 'tab', class: `tab${drawer.tab === id ? ' on' : ''}`, 'data-drawer-tab': id },
    label, n !== '' ? el('span', { class: 'n' }, String(n)) : null)));
  if (!d) return;
  if (drawer.tab === 'changes') fill('drawer-body', d.files.length
    ? [el('table', { class: 'stages' }, el('tbody', {}, d.files.map(f => el('tr', {},
        el('td', {}, pill(gitWord(f.code), f.code === '??' ? '' : f.code.includes('D') ? 'red' : f.code.includes('U') ? 'red' : 'amber')),
        el('td', { class: 'mono' }, f.path))))),
      d.filesTotal > d.files.length ? el('div', { class: 'muted small' }, `First ${d.files.length} of ${d.filesTotal}.`) : null]
    : empty('Working tree clean.'));
  else if (drawer.tab === 'commits') fill('drawer-body', el('table', { class: 'stages' }, el('tbody', {}, d.commits.map(c => el('tr', {},
    el('td', { class: 'mono' }, c.sha), el('td', { class: 'mono' }, fmt(c.at)), el('td', {}, c.subject, el('span', { class: 'muted small' }, ` · ${c.author}`)))))));
  else fill('drawer-body', d.worktreeError ? el('div', { class: 'err' }, d.worktreeError) : el('table', { class: 'stages' }, el('tbody', {}, d.worktrees.map(w => {
    const key = /^(RPI-\d+)/i.exec(w.branch || '')?.[1]?.toUpperCase();
    const known = key && (S.tickets?.items || []).some(t => t.ticket === key);
    return el('tr', {},
      el('td', {}, w.main ? pill('main checkout', 'brand') : known ? ticketLink(key) : key || ''),
      el('td', {}, el('span', { class: 'branch' }, w.branch || `detached ${w.head || ''}`)),
      el('td', { class: 'mono small' }, w.path, w.prunable ? pill('prunable', 'amber') : null, w.locked ? pill('locked') : null));
  }))));
}

// ---------------------------------------------------------------- VM drawer (read-only)
function openVm(name, tab) {
  Object.assign(drawer, { key: name, kind: 'vm', data: null, error: null });
  if (tab) drawer.tab = tab;
  else if (!['overview', 'lab', 'operations', 'checkpoints'].includes(drawer.tab)) drawer.tab = 'overview';
  $('drawer').hidden = false; document.body.classList.add('drawer-open');
  $('drawer-body').replaceChildren(...[skeleton(4)].flat());
  clearInterval(drawer.timer);
  drawer.timer = setInterval(loadDrawer, 30_000);
  loadDrawer();
}
const ticketLink = key => el('a', { href: '#tickets', class: 'key', 'data-open-ticket': key }, key);
function renderVmDrawer() {
  const d = drawer.data, v = d?.vm || (S.vms?.items || []).find(x => x.name === drawer.key), h = d?.host;
  const owner = v?.lease?.ticket;
  const others = (v?.assigned || []).filter(k => k !== owner);
  const [state, color] = !v ? ['…', ''] : v.busy ? ['operation running', 'red'] : owner ? ['leased', 'amber'] : others.length ? ['reserved', 'blue'] : ['free', 'green'];
  fill('drawer-title', el('span', { class: 'key' }, drawer.key), pill(state, color), h?.state ? pill(h.state, h.state === 'Running' ? 'green' : '') : null);
  fill('drawer-status', h?.current ? el('div', { class: 'run' }, el('span', { class: 'dot' }), el('span', {}, 'Running from checkpoint ', el('b', {}, h.current))) : null,
    drawer.error ? el('div', { class: 'err' }, drawer.error) : null);
  const live = labRunsOf(drawer.key).filter(r => r.status === 'running').length;
  const tabs = [['overview', 'Overview', ''], ['lab', 'Prepare & run', live ? 'running' : ''], ['operations', 'Lab operations', d?.operations?.length ?? ''], ['checkpoints', 'Checkpoints', h ? h.checkpoints.length : '']];
  fill('drawer-tabs', tabs.map(([id, label, n]) => el('button', { type: 'button', role: 'tab', class: `tab${drawer.tab === id ? ' on' : ''}`, 'data-drawer-tab': id },
    label, n !== '' ? el('span', { class: 'n' }, String(n)) : null)));
  if (!d) return;
  if (drawer.tab === 'overview') fill('drawer-body', vmOverview(d.vm, owner, others));
  else if (drawer.tab === 'lab') fill('drawer-body', vmLab(d.vm, h));
  else if (drawer.tab === 'operations') fill('drawer-body', vmOps(d.operations));
  else fill('drawer-body', vmCheckpoints(h));
}
// ---- Lab runs: the devops scripts, started for the ticket that holds the VM's lease.
const labRunsOf = vm => (S.labRuns || []).filter(r => r.vm === vm);
const LAB = {
  prepare: ['Prepare for test', 'Base (restore or newer install), auto sign-in with the ClientNG debug flag, hosts check, health check'],
  restore: ['Restore only', 'Restore the snapshot and wait for boot; nothing installed'],
  autologin: ['Auto sign-in', 'Deploy-Prism -Target AutoLogin: legacy Client and ClientNG sign in by themselves, debug flag on'],
  deploy: ['Deploy my change', "Deploy-Prism from the ticket's own worktree: a server project (build, or the exe already built) or the legacy Client source"],
  test: ['UI test', 'Test-Prism sanity specs (Full runs the whole suite)'],
  analyze: ['Analyze', 'Read-only database and OS diagnostics'],
};
const SERVER_PROJECTS = ['BackOffice', 'Common', 'POSV1', 'LicenseAgent', 'Replication', 'Scheduling', 'TechToolKit', 'ApacheMod', 'AutoUpdate', 'Shift4EFT'];
const hasRepo = (t, name) => (t?.repos || []).some(r => r.name === name);
const labForm = {};   // per VM: { snapshot, keep, test, full }, kept across the drawer's re-renders
const openLabLogs = new Set();
const labLogs = new Map();
function vmLab(v, h) {
  const owner = v.lease?.ticket, t = owner && (S.tickets?.items || []).find(x => x.ticket === owner);
  const runs = labRunsOf(v.name), live = runs.find(r => r.status === 'running');
  const f = labForm[v.name] ||= { keep: false, test: '', full: false, target: '', project: '', build: true };
  const out = [];
  const usable = owner && t?.status === 'active' && String(t.vm || '').toLowerCase() === v.name;
  if (!owner) out.push(el('div', { class: 'next' }, 'Not leased. Lab actions run only for the ticket that holds the VM: start that ticket with this VM first (Run a ticket, VM field).'));
  else if (!usable) out.push(el('div', { class: 'next bad' }, `${owner} holds the lease, but its ticket file is ${t ? `${t.status}${t.vm ? ` and names ${t.vm}` : ' and names no VM'}` : 'missing'}. Lab actions need both to match.`));
  else if (agentOf(owner) && agentOf(owner).kind !== 'close' && !agentOf(owner).idle) out.push(el('div', { class: 'next' },
    `${owner}'s own session is working (PID ${agentOf(owner).pid}) and drives this VM itself. Lab actions here wait until it stops, so two owners never act on one VM.`));
  else {
    const line = (t.line || '').replace(/\//g, '-');
    const snaps = (h?.checkpoints || []).filter(c => c.name.startsWith(`${line} - `)).map(c => c.name);
    if (!f.snapshot || !snaps.includes(f.snapshot)) f.snapshot = snaps[0] || '';
    const field = (label, ctl, hint) => el('label', { class: 'lab-field' }, el('span', { class: 'muted small' }, label), ctl, hint ? el('span', { class: 'muted small' }, hint) : null);
    const select = (key, opts, attrs = {}) => el('select', { 'data-lab-field': key, ...attrs },
      opts.map(([val, text]) => el('option', { value: val, ...(f[key] === val ? { selected: '' } : {}) }, text)));
    const check = (key, text) => el('label', { class: 'lab-check' }, el('input', { type: 'checkbox', 'data-lab-field': key, ...(f[key] ? { checked: '' } : {}) }), ` ${text}`);
    const btn = (action, cls = 'ghost') => el('button', { type: 'button', class: `${cls} sm`, 'data-lab': action, 'data-vm': v.name, 'data-ticket': owner,
      title: LAB[action][1], ...(live ? { disabled: '' } : {}) }, LAB[action][0]);
    out.push(el('div', { class: 'muted small' }, 'For ', ticketLink(owner), ` · line ${t.line || '?'} · each click shows the exact script line before it runs.`),
      el('div', { class: 'lab-form' },
        field('Base snapshot', snaps.length ? select('snapshot', snaps.map(s => [s, s]), f.keep ? { disabled: '' } : {})
          : el('span', { class: 'muted' }, h?.error ? h.error : h ? `No ${line} checkpoint on this VM.` : 'Reading checkpoints…'),
          'Prepare restores it, or installs the newest NAS build over it when that is newer.'),
        check('keep', 'Keep the current base (no restore, no install)'),
        field('UI test', select('test', [['', 'none'], ['ClientNG', 'ClientNG'], ['Client', 'Client (legacy)']])),
        check('full', 'Full suite (UI test button only)'),
        // Only the repos this ticket has a worktree for; ClientNG has no remote deploy in Deploy-Prism.
        field('Deploy my change', select('target', [['', 'none'], ...(hasRepo(t, 'server') ? [['Server', 'Server (Delphi)']] : []), ...(hasRepo(t, 'client') ? [['Client', 'Client (legacy)']] : [])]),
          hasRepo(t, 'server') || hasRepo(t, 'client') ? 'From the ticket worktree, then press Deploy my change; run UI test after it.' : 'This ticket has no server or client worktree.'),
        f.target === 'Server' ? field('Server project', select('project', [['', 'pick one'], ...SERVER_PROJECTS.map(x => [x, x])])) : null,
        f.target === 'Server' ? check('build', 'Compile first (off: deploy the exe already built)') : null),
      el('div', { class: 'actions lab-actions' }, btn('prepare', 'primary'), btn('restore'), btn('autologin'), btn('deploy'), btn('test'), btn('analyze')),
      live ? el('div', { class: 'muted small' }, `${LAB[live.action][0]} is running; one lab run per VM.`) : null);
  }
  out.push(el('h4', {}, 'Runs from here'), runs.length ? el('div', { class: 'list' }, runs.slice(0, 10).map(labRunRow)) : empty('None yet.'));
  return out;
}
const LAB_STATE = { running: ['blue pulse', 'running'], ok: ['green', 'ok'], failed: ['red', 'failed'], stopped: ['amber', 'stopped'], lost: ['amber', 'lost (cockpit restarted)'] };
function labRunRow(r) {
  const [cls, word] = LAB_STATE[r.status] || ['', r.status];
  const open = openLabLogs.has(r.id);
  return el('div', { class: 'item lab-run' }, el('span', { class: `dot ${cls}` }),
    el('div', { class: 'main-col' },
      el('div', { class: 'title' }, el('b', {}, LAB[r.action]?.[0] || r.action), ' ', ticketLink(r.ticket), ' ', pill(word, cls.split(' ')[0])),
      el('div', { class: 'sub mono' }, `${r.script} ${r.args.join(' ')}`),
      el('div', { class: 'sub' }, [fmt(r.startedAt), r.endedAt ? `took ${mins(r.startedAt, r.endedAt)}` : `running ${mins(r.startedAt)}`, r.exit != null && `exit ${r.exit}`].filter(Boolean).join(' · ')),
      open ? el('pre', { class: 'log' }, labLogs.get(r.id) ?? 'Loading…') : null),
    el('div', { class: 'side-col' },
      el('button', { type: 'button', class: 'ghost sm', 'data-lab-log': r.id }, open ? 'Hide log' : 'Log'),
      r.status === 'running' ? el('button', { type: 'button', class: 'ghost sm', 'data-cmd': 'lab.stop', 'data-id': r.id,
        'data-confirm': `Stop ${LAB[r.action]?.[0] || r.action} on ${r.vm}?\n\nKills the script and its children. A restore or install stopped halfway leaves the VM in between: restore its snapshot again before testing.` }, 'Stop') : null));
}
async function pollLabLogs() {
  for (const id of openLabLogs) {
    try { const r = await fetch(`/api/labruns/${id}/log`, { cache: 'no-store' }); const j = await r.json(); labLogs.set(id, r.ok ? j.text : j.error); }
    catch (e) { labLogs.set(id, e.message); }
  }
  if (openLabLogs.size && drawer.kind === 'vm' && drawer.tab === 'lab') renderDrawer();
}
setInterval(() => { if (openLabLogs.size) pollLabLogs(); }, 3000);
document.addEventListener('change', e => {
  const k = e.target.dataset?.labField;
  if (!k || !drawer.key) return;
  const f = labForm[drawer.key] ||= {};
  f[k] = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
  renderDrawer();
});
document.addEventListener('click', async e => {
  const lg = e.target.closest('[data-lab-log]');
  if (lg) { const id = lg.dataset.labLog; openLabLogs.has(id) ? openLabLogs.delete(id) : (openLabLogs.add(id), pollLabLogs()); return renderDrawer(); }
  const b = e.target.closest('[data-lab]');
  if (!b || b.disabled) return;
  const f = labForm[b.dataset.vm] || {};
  const action = b.dataset.lab;
  const params = { action, vm: b.dataset.vm, ticket: b.dataset.ticket, keep: !!f.keep, test: action === 'analyze' ? undefined : f.test || undefined,
    full: action === 'test' && !!f.full, snapshot: f.snapshot || undefined,
    ...(action === 'deploy' ? { target: f.target || undefined, project: f.project || undefined, build: f.build !== false } : {}) };
  if (action === 'deploy' && !params.target) return toast('Pick Server or Client under Deploy my change first.', true);
  if (action === 'deploy' && params.target === 'Server' && !params.project) return toast('Pick the server project to deploy.', true);
  if (action === 'test' && !params.test) return toast('Pick ClientNG or Client under UI test first.', true);
  try {
    const plan = await busy(b, () => command('lab.plan', params, false));
    const line = `${plan.script} ${plan.args.map(a => /\s/.test(a) ? `"${a}"` : a).join(' ')}`;
    if (!window.confirm(`Run on ${params.vm} for ${params.ticket}?\n\n${line}\n\n${LAB[action][1]}. It runs in the background here; follow it under Runs from here.`)) return;
    const r = await busy(b, () => command('lab.run', params, true));
    openLabLogs.add(r.id); pollLabLogs();
    toast(`${LAB[action][0]} started on ${params.vm}.`);
  } catch (err) { toast(err.message, true); }
});
// Inventory bitness is "x64", "x86" or a number.
const bits = b => !b ? '' : /^\d+$/.test(String(b)) ? `${b}-bit` : String(b);
function vmOverview(v, owner, others) {
  const i = v.inventory || {};
  const row = (k, ...val) => el('tr', {}, el('th', {}, k), el('td', {}, ...val));
  const tk = k => { const t = (S.tickets?.items || []).find(x => x.ticket === k);
    return [ticketLink(k), t ? el('span', { class: 'muted' }, ` · ${t.status}${t.lastActivity ? `, last moved ${fmt(t.lastActivity)}` : ''}`) : null]; };
  return [
    el('h4', {}, 'Lease'),
    el('table', { class: 'stages kvt' }, el('tbody', {},
      row('Held by', owner ? tk(owner) : el('span', { class: 'muted' }, 'nobody (the lease file is the authority)')),
      owner && v.lease.since ? row('Since', fmt(v.lease.since)) : null,
      v.busy ? row('Lab operation', `running since ${fmt(v.busySince)}`) : null,
      others.length ? row(owner ? 'Also named by' : 'Named by', others.flatMap((k, n) => [n ? el('br') : null, ...tk(k)]),
        el('div', { class: 'muted small' }, 'Ticket manifests that still name this VM. Not a lease; closing those tickets clears it.')) : null)),
    el('h4', {}, 'Inventory'),
    el('table', { class: 'stages kvt' }, el('tbody', {},
      row('Prism', i.Prism || 'not installed', i.PrismSvc ? el('span', { class: 'muted' }, ` · ${i.PrismSvc} services`) : null),
      i.TTK ? row('TTK', String(i.TTK)) : null,
      i.OracleDb ? row('Oracle', `${i.OracleDb}${i.OracleDbBits ? ` (${bits(i.OracleDbBits)})` : ''}${i.OracleCli ? ` · client ${i.OracleCli} ${bits(i.OracleCliBits)}` : ''}`) : null,
      i.MySql ? row('MySQL', `${i.MySql}${i.MySqlBits ? ` (${bits(i.MySqlBits)})` : ''}`) : null,
      row('Machine', [i.OS, i.Cpu && `${i.Cpu} CPU`, i.MemGB && `${i.MemGB} GB RAM`].filter(Boolean).join(' · ') || '—'),
      row('Disk', i.DiskGB ? `${i.FreeGB} GB free of ${i.DiskGB} GB` : '—'),
      row('Probed', i.Probed ? `${fmt(i.Probed)} (${ago(i.Probed)})` : 'never'))),
  ];
}
function vmOps(ops) {
  if (!ops?.length) return empty('No ticket audit in the last 90 days names this VM.');
  return [el('div', { class: 'muted small' }, 'Lines in the ticket audits (TicketLogs) that name this VM, newest first.'),
    el('div', { class: 'feed' }, ops.map(o => el('div', { class: 'ev' },
      el('span', { class: 'muted mono' }, o.at ? fmt(o.at) : '—'), ' ', ticketLink(o.ticket), ' ', o.text)))];
}
function vmCheckpoints(h) {
  const head = el('div', { class: 'muted small' }, h ? `From the Hyper-V host, read ${ago(h.at)} · ` : '',
    el('button', { type: 'button', class: 'ghost sm', 'data-vm-fresh': '1' }, 'Read again'));
  if (!h) return head;
  if (h.error) return [head, el('div', { class: 'err' }, h.error)];
  if (!h.checkpoints.length) return [head, empty('No checkpoints.')];
  return [head, el('table', { class: 'stages' },
    el('thead', {}, el('tr', {}, ['Checkpoint', 'Created', 'Parent'].map(x => el('th', {}, x)))),
    el('tbody', {}, h.checkpoints.map(c => el('tr', { class: c.name === h.current ? 'open' : '' },
      el('td', {}, c.name === h.current ? el('span', { class: 'dot green' }) : null, c.name, c.name === h.current ? pill('current', 'green') : null),
      el('td', { class: 'mono' }, fmt(c.created)), el('td', { class: 'muted' }, c.parent || '—')))))];
}

const spansOf = run => stageSpans(run.rows.map(r => ({ ...r, name: String(r.stage ?? '').replace(/Â§/g, '§'), wait: /[a-z]/i.test(String(r.waitReason ?? '')) ? String(r.waitReason).trim() : undefined })));
const STAGE_MEANS = { PASS: 'The stage ran and its checks passed', DONE: 'Finished; the stage has no pass/fail checks', BLOCKED: 'Stopped for your decision',
  'NOT RUN': 'Skipped: nothing to do for this stage in this run', SKIP: 'Skipped', FAIL: 'A check failed', FAILED: 'A check failed', OPEN: 'Running now' };
// A Jira row's Status cell says what happened: the status it moved to, or that a comment was posted or edited.
function jiraResult(r) {
  const to = /→ (.+)$/.exec(r.text)?.[1];
  if (to) return pill(`→ ${to}`, 'blue', `Jira status is now ${to}`);
  if (/posted/i.test(r.text)) return pill('posted', 'green', 'A new Jira comment');
  if (/updated/i.test(r.text)) return pill('updated', '', 'An existing Jira comment was edited');
  return pill('Jira', 'blue');
}
// Stages, gaps and the run's Jira writes in one time order: a Jira row goes before the first span that starts after it.
function withJira(spans, events) {
  const ev = [...events], out = [];
  for (const s of spans) {
    while (ev.length && Date.parse(ev[0].at) < Date.parse(s.start)) out.push({ jira: true, ...ev.shift() });
    out.push(s);
  }
  return [...out, ...ev.map(e => ({ jira: true, ...e }))];
}
function progressTab(d) {
  if (!d.runs.length) return empty('No stage timing recorded yet.');
  // Each run takes the Jira writes from its start until the next (newer) run started; runs are newest first.
  const eventsOf = run => {
    const i = d.runs.indexOf(run), from = Date.parse(run.started), to = i > 0 ? Date.parse(d.runs[i - 1].started) : Infinity;
    return (d.jira || []).filter(e => { const t = Date.parse(e.at); return t >= from && t < to; });
  };
  const table = run => el('table', { class: 'stages' },
    el('thead', {}, el('tr', {}, ['Stage', 'Start', 'End', 'Took', 'Status'].map(h => el('th', {}, h)))),
    el('tbody', {}, (() => { const at = dayClock(), end = (s, e) => !e ? '' : dayOf(e) === dayOf(s) ? clock(e) : `${dayOf(e)} ${clock(e)}`; return withJira(spansOf(run), eventsOf(run)).map(r => {
      if (r.jira) return el('tr', { class: 'jira' },
        el('td', {}, el('span', { class: 'dot blue' }), el('b', {}, 'Jira: '), r.text, el('div', { class: 'muted small' }, `by ${r.by}`)),
        el('td', { class: 'mono', title: r.approx ? 'Approximate: the audit gives only the section start' : null }, `${r.approx ? '~' : ''}${at(r.at)}`),
        el('td', {}, ''), el('td', {}, ''), el('td', {}, jiraResult(r)));
      if (r.gap) return el('tr', { class: `gap${r.you ? ' you' : ''}` },
        el('td', {}, el('span', { class: `dot ${r.you ? 'amber' : ''}` }), r.you ? 'Waiting for you' : 'Not clocked', el('div', { class: 'muted small' }, r.why)),
        el('td', { class: 'mono' }, at(r.start)), el('td', { class: 'mono' }, end(r.start, r.end)), el('td', {}, spanDur(r.ms)), el('td', {}, pill('gap', r.you ? 'amber' : '')));
      const open = r.status === 'OPEN';
      return el('tr', { class: open ? 'open' : r.status === 'FAIL' ? 'fail' : '' },
        el('td', {}, open ? el('span', { class: 'dot green pulse' }) : null, r.stage),
        el('td', { class: 'mono' }, at(r.start)), el('td', { class: 'mono' }, open ? '…' : end(r.start, r.end)),
        el('td', {}, open ? `${mins(r.start)} so far` : `${spanDur(r.ms)}${r.waitMin ? ` (${r.waitMin} min of it waiting${r.wait ? ` on ${r.wait}` : ''})` : ''}`),
        el('td', {}, pill(r.status || '?', open ? 'blue' : STAGE_CLS[r.status] ?? '', STAGE_MEANS[r.status]), r.status === 'BLOCKED' && r.wait ? el('div', { class: 'muted small' }, r.wait) : null));
    }); })()));
  const [cur, ...old] = d.runs;
  const tot = spanTotals(spansOf(cur));
  return [
    el('div', { class: 'muted small' }, `Run ${cur.id || ''} · ${cur.mode || 'start'} · started ${fmt(cur.started)} · times in ${S?.timeZone || 'local time'}`),
    el('div', { class: 'small' }, el('b', {}, `${spanDur(tot.elapsed)} elapsed`), ` = ${spanDur(tot.work)} in stages`,
      tot.you ? ` + ${spanDur(tot.you)} waiting for you` : '', tot.idle ? ` + ${spanDur(tot.idle)} not clocked` : ''),
    table(cur),
    el('div', { class: 'legend small' },
      el('span', {}, pill('PASS', 'green'), ' the stage ran and its checks passed'),
      el('span', {}, pill('DONE', 'green'), ' finished; it has no checks (e.g. the CI handoff)'),
      el('span', {}, pill('BLOCKED', 'amber'), ' stopped for your decision'),
      el('span', {}, pill('NOT RUN', ''), ' skipped: nothing to do in this run'),
      el('span', {}, pill('FAIL', 'red'), ' a check failed'),
      el('span', {}, pill('gap', ''), ' time between two stages: your wait after BLOCKED, otherwise work no stage clocked'),
      el('span', {}, pill('→ Pending QA', 'blue'), ' Jira row: the status the ticket moved to'),
      el('span', {}, pill('posted', 'green'), ' / ', pill('updated', ''), ' Jira row: a comment was added or edited')),
    old.length ? el('details', { class: 'fold' }, el('summary', {}, icon('chevron'), `${old.length} earlier run${old.length > 1 ? 's' : ''}`),
      ...old.flatMap(r => [el('div', { class: 'muted small' }, `Run ${r.id || ''} · ${r.mode || 'start'} · ${fmt(r.started)}`), table(r)])) : null,
  ];
}

const ACT = { text: ['msg', 'Claude'], tool: ['tool', ''], result: ['res', '↳'], error: ['err', '✗'], prompt: ['prompt', 'You'] };
function activityTab(d) {
  const act = d.activity;
  if (act.error && !act.items.length) return empty(act.error);
  return [
    el('div', { class: 'muted small mono' }, act.file || '', act.updated ? ` · written ${ago(act.updated)}` : ''),
    el('div', { class: 'feed' }, act.items.map(x => {
      const [cls, who] = ACT[x.kind] || ['', ''];
      return el('div', { class: `ev ${cls}${x.side ? ' side' : ''}` },
        el('span', { class: 't mono' }, clock(x.at)),
        el('span', { class: 'who' }, x.kind === 'tool' ? x.tool : who, x.side ? el('span', { class: 'sub-tag' }, 'subagent') : null),
        el('span', { class: 'txt' }, x.text));
    })),
    el('div', { class: 'muted small' }, 'Read from the session transcript; refreshes every 5 s. Type replies in the session\'s own terminal window.'),
  ];
}

function ciTab(c) {
  const kv = (k, v) => v == null || v === '' ? null : el('div', { class: 'kv' }, el('span', { class: 'muted' }, k), el('span', {}, v));
  const p = c.package || {};
  return [
    kv('Status', pill(c.status, c.status === 'FAILED' ? 'red' : ['READY', 'DONE'].includes(c.status) ? 'green' : 'blue')),
    kv('Owner', c.owner), kv('Pull requests', (c.prs || []).join(', ')), kv('Line', c.line), kv('Base', c.base),
    kv('Pushed', c.pushedAt && fmt(c.pushedAt)), kv('Queued', c.enqueuedAt && fmt(c.enqueuedAt)),
    kv('Package build', p.number ? `#${p.number} · ${p.building ? 'building' : p.result || ''}` : null),
    kv('Heads', (c.heads || []).join('\n')), kv('Reason', c.reason),
    el('details', { class: 'fold' }, el('summary', {}, icon('chevron'), 'Raw entry'), el('pre', { class: 'log' }, JSON.stringify(c, null, 2))),
  ];
}

// ---------------------------------------------------------------- settings (read-only)
let setQuery = '', setCat = '';
const openFolds = new Set(['paths', 'cockpit']);
function fold(id, title, count, body) {
  const d = el('details', { class: 'fold set-fold', 'data-fold': id }, el('summary', {}, icon('chevron'), el('span', { class: 'fold-title' }, title), count != null ? el('span', { class: 'n' }, String(count)) : null),
    el('div', { class: 'stack' }, ...[body].flat(3)));
  if (openFolds.has(id) || setQuery || setCat) d.open = true;
  return d;
}
// Search hits shown as <mark> runs; built from text nodes only.
function hl(text) {
  const s = String(text ?? '');
  const words = setQuery ? setQuery.split(/\s+/).filter(Boolean) : [];
  if (!words.length) return s;
  const re = new RegExp(`(${words.map(w => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})`, 'ig');
  return s.split(re).map((part, i) => (i % 2 ? el('mark', {}, part) : part));
}
const copyBtn = text => el('button', { type: 'button', class: 'ghost sm icon-only', 'data-copy': text, title: `Copy ${text}`, 'aria-label': 'Copy path' }, icon('copy'));
function renderSettings() {
  const s = S.settings;
  if (!s) return fill('settings-list', skeleton(4));
  const q = setQuery, hit = (...f) => !q || q.split(/\s+/).every(w => f.filter(Boolean).join(' ').toLowerCase().includes(w));
  const kv = (k, v) => el('div', { class: 'kv' }, el('span', { class: 'muted' }, k), el('span', {}, v));
  const c = s.cockpit;
  const paths = s.paths.filter(p => hit(p.label, p.value)).map(p => el('div', { class: 'item set-item' }, dot(p.exists ? 'green' : p.note ? 'amber' : 'red'),
    el('div', { class: 'main-col' }, el('div', { class: 'title' }, hl(p.label)), el('div', { class: 'sub mono' }, hl(p.value)),
      p.note || !p.exists ? el('div', { class: 'muted small' }, [!p.exists && 'missing', p.note].filter(Boolean).join(' · ')) : null),
    el('div', { class: 'side-col' }, copyBtn(p.value))));
  const models = Object.entries(c.models).filter(([k, m]) => hit(k, m.model, m.permissionMode)).map(([k, m]) => el('div', { class: 'item set-item' },
    el('div', { class: 'main-col' }, el('div', { class: 'title' }, hl(k)),
      el('div', { class: 'meta' }, chip(m.model, 'blue'), chip(m.effort ? `effort ${m.effort}` : 'default effort'), m.permissionMode ? chip(`permission ${m.permissionMode}`, 'amber') : null))));
  const cockpitRows = [
    ['Port', String(c.port)], ['Time zone', c.timeZone], ['Live sessions at once', String(c.maxLive)],
    ['Approvals that are enough', String(c.reviewApprovalsEnough)], ['Developer team', c.devTeam || 'not set (config.local.json)'],
    ['CI handoff stale after', `${c.relayStaleMinutes} min`], ['Ticket idle after', `${c.ticketIdleHours} h`],
    ['Refresh (s)', Object.entries(c.refreshSeconds).map(([k, v]) => `${k} ${v}`).join(' · ')],
    ['Scheduled tasks', c.scheduledTasks.map(t => t.label || t.task).join(' · ')],
    ['Repositories', `${c.repos.length} (${c.repos.filter(r => !r.exists).length} missing)`],
  ].filter(([k, v]) => hit(k, v));
  const cockpit = el('div', { class: 'kv-grid' }, cockpitRows.map(([k, v]) => kv(hl(k), hl(v))));
  const groups = s.groups.map(g => {
    const items = g.items.filter(e => hit(e.name, e.description, e.path, e.model));
    return { id: g.id, label: g.label, count: items.length, node: () => fold(g.id, g.label, items.length, [
      el('div', { class: 'root-line' }, el('span', { class: 'muted small mono ellipsis' }, g.root), copyBtn(g.root)),
      g.error ? el('div', { class: 'err' }, g.error) : null,
      items.length ? el('div', { class: 'set-grid' }, items.map(e => el('div', { class: 'item set-item', title: e.path },
        el('div', { class: 'main-col' }, el('div', { class: 'title' }, hl(e.name), e.model ? chip(e.model, 'blue') : null),
          e.description ? el('div', { class: 'sub clamp' }, hl(e.description)) : null,
          el('div', { class: 'muted small mono ellipsis' }, hl(e.path))),
        el('div', { class: 'side-col' }, EDITABLE_GROUPS.includes(g.id) && /\.md$/i.test(e.path)
          ? el('button', { type: 'button', class: 'ghost sm', 'data-edit-file': e.path, title: 'Edit here: diff, check, then save (the old file is backed up)' }, 'Edit') : null,
          copyBtn(e.path))))) : empty(g.items.length ? 'No match.' : 'Nothing here.')]) };
  });
  // Phone push (SPEC §13): the topic URL never comes back to the page, only its host.
  const ps = S.push || {};
  const push = el('div', { class: 'item set-item' }, dot(ps.enabled ? 'green' : ''),
    el('div', { class: 'main-col' }, el('div', { class: 'title' }, 'Phone push'),
      el('div', { class: 'sub' }, ps.enabled ? `On, via ${ps.host}. Sent for: a question or permission waiting, a red build, a session stuck 30 min. Only the ticket key or session title goes out.`
        : 'Off. Install the ntfy app on your phone, subscribe to a long random topic, then paste its URL here (https://ntfy.sh/<topic>).')),
    el('div', { class: 'side-col' },
      el('button', { type: 'button', class: 'ghost sm', 'data-push': 'set' }, ps.enabled ? 'Change URL' : 'Set URL'),
      ps.enabled ? el('button', { type: 'button', class: 'ghost sm', 'data-cmd': 'push.test' }, 'Send test') : null,
      ps.enabled ? el('button', { type: 'button', class: 'ghost sm', 'data-cmd': 'push.set', 'data-confirm': 'Turn phone push off?' }, 'Turn off') : null));
  const sections = [
    { id: 'push', label: 'Notifications', count: hit('phone push notifications ntfy') ? 1 : 0, node: () => fold('push', 'Notifications', null, push) },
    { id: 'paths', label: 'Paths', count: paths.length, node: () => fold('paths', 'Paths', paths.length, paths.length ? el('div', { class: 'set-grid' }, paths) : empty('No match.')) },
    { id: 'cockpit', label: 'Cockpit', count: cockpitRows.length, node: () => fold('cockpit', 'Cockpit', null, cockpitRows.length ? cockpit : empty('No match.')) },
    { id: 'models', label: 'Models', count: models.length, node: () => fold('models', 'Models', models.length, models.length ? models : empty('No match.')) },
    ...groups,
  ];
  const total = sections.reduce((n, x) => n + x.count, 0);
  const shown = sections.filter(x => (!setCat || x.id === setCat) && (!q || x.count));
  const catBtn = (id, label, n) => el('button', { type: 'button', class: `chip filter${setCat === id ? ' on' : ''}`, 'data-set-cat': id }, label, n != null ? el('span', { class: 'n' }, String(n)) : null);
  fill('settings-list', errLine(s),
    el('div', { class: 'repo-bar' }, catBtn('', 'All', q ? total : null), sections.map(x => catBtn(x.id, x.label, x.count))),
    q ? el('div', { class: 'muted small' }, total ? `${plural(total, 'match')} for “${q}”` : `Nothing matches “${q}”.`) : null,
    shown.map(x => x.node()),
    el('div', { class: 'muted small' }, `Read-only: edit these files in your editor. Files under config\\ are listed by name only. As of ${ago(s.at)}.`));
}
document.addEventListener('click', e => { const b = e.target.closest?.('[data-set-cat]'); if (b) { setCat = setCat === b.dataset.setCat ? '' : b.dataset.setCat; render(); } });
function render() {
  if (!S) return;
  const d = derive();
  for (const f of [renderNav, renderStatus, renderHeader, renderHealth, renderStats, renderNeeds, renderLive, renderTickets, renderProjects, renderCi, renderPrs, renderSessions, renderSchedules, renderVms, renderRepos, renderSettings, renderForms, renderDrawerHead]) {
    try { f(d); } catch (e) { console.error(f.name, e); }
  }
  const needN = needRows(d).length;
  document.title = needN ? `(${needN}) Dev Cockpit` : 'Dev Cockpit';
  applyPending();
  notifySessions();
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
  const send = () => fetch(`/api/refresh${what ? `?what=${what}` : ''}`, { method: 'POST', headers: { 'x-enkdg-token': token } });
  if ((await send()).status === 403) { await freshToken(); await send(); }
}
$('refresh').replaceChildren(icon('refresh'));
$('refresh').addEventListener('click', async e => {
  e.currentTarget.disabled = true;
  await Promise.all(['prs', 'requests', 'schedules', 'repos', 'settings', 'agents', 'health', 'jira'].map(refresh));
  setTimeout(() => { $('refresh').disabled = false; }, 3000);
});
$('prs-refresh').addEventListener('click', () => { refresh('prs'); refresh('requests'); });
document.querySelectorAll('[data-refresh]').forEach(b => b.addEventListener('click', () => refresh(b.dataset.refresh)));

showView();

fetch('/api/state').then(r => r.json()).then(s => { token = s.token; S = s; render(); });
const es = new EventSource('/api/events');
es.onopen = () => { live = true; if (S) renderStatus(); };
es.onerror = () => { live = false; if (S) renderStatus(); };
// An approve run that just ended changes GitHub: read the review lists again so the row moves on.
const approveLive = new Set();
es.addEventListener('state', ev => {
  S = JSON.parse(ev.data); live = true;
  const now = new Set((S.sessions || []).filter(s => s.live && s.subject?.startsWith('approve:')).map(s => s.id));
  if ([...approveLive].some(id => !now.has(id))) { refresh('requests'); refresh('reviews'); }
  approveLive.clear(); now.forEach(id => approveLive.add(id));
  render();
});
setInterval(render, 60_000); // keeps relative times current
