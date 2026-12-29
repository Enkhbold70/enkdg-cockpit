// EnkDG Cockpit server: read-only dashboard (phase 1), bound to this computer only.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { loadConfig, ROOT } from './core.ts';
import * as R from './readers.ts';

const cfg = loadConfig();
const PORT = Number(process.env.ENKDG_PORT ?? cfg.port);
const HOSTS = [`127.0.0.1:${PORT}`, `localhost:${PORT}`];
const WEB = path.join(ROOT, 'web');
const TOKEN = crypto.randomBytes(16).toString('hex'); // required on every POST
const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png',
};

// ---------------------------------------------------------------- state
const state: Record<string, any> = { startedAt: new Date().toISOString(), timeZone: cfg.timeZone };
const busy = new Set<string>();

function refreshFiles() {
  state.stop = R.readStop(cfg);
  state.queue = R.readQueue(cfg);
  state.relay = R.readRelay(cfg);
  state.tickets = R.readTickets(cfg);
  state.vms = R.readVms(cfg);
  state.reviews = R.readReviewQueue(cfg);
}
async function refreshAsync(key: 'repos' | 'schedules' | 'prs') {
  if (busy.has(key)) return;
  busy.add(key); publish();
  try {
    state[key] = key === 'repos' ? await R.readRepos(cfg) : key === 'schedules' ? await R.readSchedules(cfg) : await R.readPrs(cfg);
  } catch (e: any) {
    state[key] = { at: new Date().toISOString(), items: key === 'prs' ? {} : [], error: e.message };
  } finally {
    busy.delete(key); publish();
  }
}

let lastSent = '';
function snapshot() {
  try { refreshFiles(); } catch (e: any) { state.fileError = e.message; }
  state.needs = R.needsMe({ ...(state as any), cfg });
  state.refreshing = [...busy];
  return state;
}
function publish() {
  const s = JSON.stringify(snapshot());
  if (s === lastSent) return;
  lastSent = s;
  for (const c of clients) c.write(`event: state\ndata: ${s}\n\n`);
}

// ---------------------------------------------------------------- http
const clients = new Set<http.ServerResponse>();
const json = (res: http.ServerResponse, code: number, data: unknown) =>
  res.writeHead(code, { 'content-type': 'application/json', 'cache-control': 'no-store' }).end(JSON.stringify(data));

const server = http.createServer(async (req, res) => {
  try {
    // Only this machine's own page may talk to us: blocks other sites and DNS rebinding.
    if (!HOSTS.includes(req.headers.host ?? '')) return json(res, 403, { error: 'forbidden host' });
    const origin = req.headers.origin;
    if (origin && !HOSTS.some(h => origin === `http://${h}`)) return json(res, 403, { error: 'forbidden origin' });
    const url = new URL(req.url ?? '/', `http://${HOSTS[0]}`);

    if (url.pathname === '/api/health') return json(res, 200, { app: 'enkdg', startedAt: state.startedAt });
    if (url.pathname === '/api/state') return json(res, 200, { ...snapshot(), token: TOKEN });
    if (url.pathname === '/api/events') {
      res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache' });
      res.write(`event: state\ndata: ${JSON.stringify(snapshot())}\n\n`);
      clients.add(res);
      req.on('close', () => clients.delete(res));
      return;
    }
    if (url.pathname === '/api/refresh' && req.method === 'POST') {
      if (req.headers['x-enkdg-token'] !== TOKEN) return json(res, 403, { error: 'bad token' });
      const what = url.searchParams.get('what');
      if (what === 'repos' || what === 'schedules' || what === 'prs') void refreshAsync(what);
      publish();
      return json(res, 200, { ok: true });
    }
    if (url.pathname.startsWith('/api/')) return json(res, 404, { error: 'not found' });

    const file = path.join(WEB, path.normalize(url.pathname === '/' ? 'index.html' : url.pathname));
    if (!file.startsWith(WEB + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) return void res.writeHead(404).end('Not found');
    res.writeHead(200, {
      'content-type': MIME[path.extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-cache',
      'content-security-policy': "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:",
      'x-content-type-options': 'nosniff',
    });
    fs.createReadStream(file).pipe(res);
  } catch (e: any) {
    if (!res.headersSent) json(res, 500, { error: e.message }); else res.end();
  }
});

server.on('error', (e: any) => {
  console.error(e.code === 'EADDRINUSE' ? `Port ${PORT} is already in use (EnkDG Cockpit may already be running).` : e);
  process.exit(1);
});
server.listen(PORT, '127.0.0.1', () => {
  console.log(`EnkDG Cockpit is running at http://localhost:${PORT}`);
  const s = cfg.refreshSeconds;
  setInterval(publish, s.files * 1000);
  void refreshAsync('repos'); setInterval(() => void refreshAsync('repos'), s.repos * 1000);
  void refreshAsync('schedules'); setInterval(() => void refreshAsync('schedules'), s.schedules * 1000);
  void refreshAsync('prs'); setInterval(() => void refreshAsync('prs'), s.prs * 1000);
  setInterval(() => { for (const c of clients) c.write(': ping\n\n'); }, 25_000);
});
