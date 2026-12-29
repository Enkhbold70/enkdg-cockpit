// EnkDG dashboard (read-only). All data is rendered with textContent, never as HTML.
'use strict';

let S = null, token = '';
const $ = id => document.getElementById(id);

function el(tag, attrs, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') n.className = v;
    else if (k === 'href') { if (/^https?:\/\//i.test(v)) { n.href = v; n.target = '_blank'; n.rel = 'noopener'; } }
    else n.setAttribute(k, v);
  }
  for (const c of kids.flat()) if (c != null && c !== false) n.append(c instanceof Node ? c : String(c));
  return n;
}
const chip = (text, cls = '', title) => el('span', { class: `chip ${cls}`, title }, text);
const fill = (id, ...kids) => $(id).replaceChildren(...kids.flat());
const errLine = sec => (sec && sec.error ? el('div', { class: 'err' }, sec.error) : null);

function fmt(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d)) return String(iso);
  return new Intl.DateTimeFormat('en-US', { timeZone: S?.timeZone || undefined, month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }).format(d);
}
function ago(iso) {
  const m = (Date.now() - Date.parse(iso)) / 60000;
  if (!isFinite(m)) return '';
  if (m < 1) return 'just now';
  if (m < 60) return `${Math.round(m)} min ago`;
  if (m < 48 * 60) return `${Math.round(m / 60)} h ago`;
  return `${Math.round(m / 1440)} d ago`;
}

// ---------------------------------------------------------------- sections
function renderChips() {
  const kids = [];
  kids.push(S.stop?.set ? chip('STOP set', 'red', S.stop.file) : chip('No STOP', 'green'));
  const r = S.relay || {};
  if (r.alive) kids.push(chip(`Relay alive · ${r.ageMinutes} min`, 'green'));
  else kids.push(chip(r.never ? 'Relay not running' : `Relay stale${r.ageMinutes != null ? ` · ${r.ageMinutes} min` : ''}`, 'amber', r.error));
  const active = (S.tickets?.items || []).filter(t => t.status === 'active').length;
  kids.push(chip(`${active} active ticket${active === 1 ? '' : 's'}`, 'blue'));
  if (S.refreshing?.length) kids.push(chip(`Refreshing ${S.refreshing.join(', ')}…`));
  fill('chips', kids);
  $('updated').textContent = `Updated ${fmt(new Date().toISOString())}`;
}

function renderNeeds() {
  const items = S.needs || [];
  if (!items.length) return fill('needs-list', el('li', { class: 'none' }, 'Nothing needs you right now.'));
  fill('needs-list', items.map(n => el('li', { class: n.level },
    chip(n.area, n.level), n.ticket ? el('b', {}, n.ticket) : null, el('span', {}, n.text),
    n.url ? el('a', { href: n.url }, 'open') : null)));
}

function renderTickets() {
  const sec = S.tickets || { items: [] };
  const queue = new Map((S.queue?.items || []).map(e => [e.ticket, e]));
  $('tickets-count').textContent = `${sec.items.length}`;
  fill('tickets', errLine(sec), sec.items.map(t => {
    const q = queue.get(t.ticket);
    const idle = t.status === 'active' && (t.idleHours ?? 0) >= 24;
    return el('div', { class: `card ${t.status !== 'active' ? 'done' : ''} ${idle ? 'idle' : ''}` },
      el('div', { class: 'head' }, el('span', { class: 'key' }, t.ticket), chip(t.status, t.status === 'active' ? 'blue' : '')),
      el('div', { class: 'row' },
        t.line ? chip(t.line) : null,
        t.vm ? chip(`VM ${t.vm}`, 'amber') : null,
        q ? chip(`CI ${q.status}`, q.status === 'FAILED' ? 'red' : q.status === 'READY' || q.status === 'DONE' ? 'green' : 'blue') : null),
      el('div', { class: 'row' }, t.repos.map(r => chip(`${r.name} · ${r.branch || '?'}`, '', r.path))),
      el('div', { class: 'muted' }, `Updated ${fmt(t.audit?.updated || t.updated)}${t.idleHours != null ? ` · idle ${t.idleHours} h` : ''}`),
      t.error ? el('div', { class: 'err' }, t.error) : null,
      t.audit?.last?.length ? el('div', { class: 'audit' }, t.audit.last.at(-1)) : null);
  }));
}

function table(head, rows) {
  return el('div', { class: 'scroll' }, el('table', { class: 'tbl' },
    el('thead', {}, el('tr', {}, head.map(h => el('th', {}, h)))),
    el('tbody', {}, rows.map(r => el('tr', {}, r.map(c => el('td', {}, c)))))));
}

function renderCi() {
  const sec = S.queue || { items: [] };
  const open = sec.items.filter(e => !['DONE', 'RELEASED'].includes(e.status));
  $('ci-count').textContent = `${open.length} open / ${sec.items.length}`;
  if (!sec.items.length) return fill('ci', errLine(sec), el('div', { class: 'muted' }, 'Queue is empty.'));
  fill('ci', errLine(sec), table(['Ticket', 'Status', 'PRs', 'Build', 'Installer', 'Checked'], sec.items.map(e => {
    const b = e.package || e.check;
    return [
      el('b', {}, e.ticket),
      el('span', {}, chip(e.status, e.status === 'FAILED' ? 'red' : e.actionable ? 'amber' : e.status === 'DONE' ? 'green' : 'blue'),
        e.actionable ? chip('needs relay', 'amber') : null),
      (e.prs || []).join(', '),
      b ? el('a', { href: b.url }, `#${b.number ?? '?'} ${b.building ? 'building' : b.result ?? ''}`) : '',
      e.installer?.version ? e.installer.version.trim() : '',
      e.lastChecked ? ago(e.lastChecked) : '',
    ];
  })));
}

function renderPrs() {
  const sec = S.prs;
  if (!sec) return fill('prs', el('div', { class: 'muted' }, 'Loading (takes about 20 s)…'));
  const data = sec.items || {};
  const lists = Object.entries(data).filter(([k, v]) => Array.isArray(v) && v.length && k !== 'recentlyClosed');
  const kids = [errLine(sec)];
  if (!lists.length) kids.push(el('div', { class: 'muted' }, 'No open pull requests.'));
  for (const [name, list] of lists) {
    kids.push(el('div', { class: 'muted' }, name === 'mine' ? 'Mine' : name));
    kids.push(table(['PR', 'Title', 'Next', 'CI'], list.map(p => [
      p.Url ? el('a', { href: p.Url }, p.PR || p.Url) : (p.PR || ''),
      p.Title || '',
      p.WaitingOn === 'me' ? chip(p.Next || p.Action || 'my move', 'amber') : (p.Next || p.Action || ''),
      p.CI ? chip(p.CI, p.CI === 'green' ? 'green' : p.CI === 'red' ? 'red' : '') : '',
    ])));
  }
  kids.push(el('div', { class: 'muted' }, `As of ${fmt(sec.at)}`));
  fill('prs', kids);
}

function renderVms() {
  const sec = S.vms || { items: [] };
  fill('vms', errLine(sec), sec.items.map(v => {
    const i = v.inventory || {};
    const db = [i.OracleDb && `Oracle ${i.OracleDb}`, i.MySql && `MySQL ${i.MySql}`].filter(Boolean).join(' · ');
    const lease = v.lease ? (v.lease.ticket || JSON.stringify(v.lease)) : '';
    return el('div', { class: `vm ${v.busy || lease ? 'busy' : ''}` },
      el('b', {}, v.name),
      el('span', {}, i.Prism ? `Prism ${i.Prism}` : 'Prism: n/a'),
      db ? el('span', { class: 'muted' }, db) : null,
      el('div', { class: 'row' }, lease ? chip(`lease ${lease}`, 'amber') : chip('free', 'green'), v.busy ? chip('busy', 'amber') : null),
      i.Probed ? el('span', { class: 'muted' }, `probed ${fmt(i.Probed)}`) : null);
  }));
}

function renderSchedules() {
  const sec = S.schedules;
  if (!sec) return fill('schedules', el('div', { class: 'muted' }, 'Loading…'));
  fill('schedules', errLine(sec), table(['Task', 'Status', 'Last run', 'Result', 'Next run'], sec.items.map(t => [
    t.name.replace(/^\\/, ''), chip(t.status, t.ok ? 'green' : 'amber', t.error), t.lastRun, t.lastResult, t.nextRun,
  ])));
}

function renderRepos() {
  const sec = S.repos;
  if (!sec) return fill('repos', el('div', { class: 'muted' }, 'Loading…'));
  fill('repos', errLine(sec), table(['Repository', 'Branch', 'Local changes', 'Ahead / behind'], sec.items.map(r => [
    el('b', { title: r.path }, r.name),
    r.error ? el('span', { class: 'err' }, r.error) : el('code', {}, r.branch),
    r.dirty ? chip(`${r.dirty} changed`, 'amber') : chip('clean', 'green'),
    r.ahead == null ? el('span', { class: 'muted' }, 'no upstream') : `${r.ahead} / ${r.behind}`,
  ])));
}

function render() {
  if (!S) return;
  for (const f of [renderChips, renderNeeds, renderTickets, renderCi, renderPrs, renderVms, renderSchedules, renderRepos]) {
    try { f(); } catch (e) { console.error(f.name, e); }
  }
  document.title = S.needs?.length ? `(${S.needs.length}) EnkDG` : 'EnkDG';
}

// ---------------------------------------------------------------- wiring
async function refresh(what) {
  await fetch(`/api/refresh${what ? `?what=${what}` : ''}`, { method: 'POST', headers: { 'x-enkdg-token': token } });
}
$('refresh').addEventListener('click', () => ['prs', 'schedules', 'repos'].forEach(refresh));
document.querySelectorAll('[data-refresh]').forEach(b => b.addEventListener('click', () => refresh(b.dataset.refresh)));

fetch('/api/state').then(r => r.json()).then(s => { token = s.token; S = s; render(); });
const es = new EventSource('/api/events');
es.addEventListener('state', ev => { S = JSON.parse(ev.data); render(); });
setInterval(render, 60_000); // keeps "min ago" labels current
