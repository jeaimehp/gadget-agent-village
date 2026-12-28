#!/usr/bin/env node
'use strict';
// Status server. Hooks post to it from this Mac only; the phone reads /state with a secret key.
// With "remote" set in config.json, the phone talks to server/village.js somewhere else and this one only reports to it.
const http = require('http'), fs = require('fs'), os = require('os'), path = require('path'), crypto = require('crypto');
const { World } = require('./state'), { Desk, seal } = require('./approve'), duet = require('./duet'), { Signs } = require('./icons'), { translate, isCursor } = require('./others');
const DIR = process.env.GADGET_HOME || path.join(os.homedir(), '.config', 'claude-palmpre-gadget');
const CONF = path.join(DIR, 'config.json');

function config() {
  let c = { port: 8787, key: crypto.randomBytes(18).toString('hex'), hideNames: false };
  try { c = JSON.parse(fs.readFileSync(CONF, 'utf8')); if (c.approveKey) return c; } catch (e) { if (e.code !== 'ENOENT') throw e; }
  c.approveKey = crypto.randomBytes(32).toString('hex');
  fs.mkdirSync(DIR, { recursive: true, mode: 0o700 });
  fs.writeFileSync(CONF, JSON.stringify(c, null, 2) + '\n', { mode: 0o600 });
  return c;
}
const bare = a => String(a || '').replace(/^::ffff:/, '');
const isLocal = a => a === '127.0.0.1' || a === '::1';
const isHome = a => isLocal(a) || /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.)/.test(a);
const same = (a, b) => { const h = x => crypto.createHash('sha256').update(String(x)).digest(); return crypto.timingSafeEqual(h(a), h(b)); };

function create(conf, world) {
  if (conf.name) world.host = conf.name; let lastPhone = 0, changed = () => {}; const awake = conf.remote ? 25000 : 8000, signs = conf.signs || new Signs(); const desk = conf.approveKey ? new Desk(conf.approveKey) : null;
  let cloud = { at: 0, list: [] }; const web = require('./web').routes({ conf, world, desk, signs, cloud: () => cloud });
  const server = http.createServer((req, res) => {
    const from = bare(req.socket.remoteAddress), url = new URL(req.url, 'http://x');
    const send = (code, body) => { res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end(body === undefined ? '' : JSON.stringify(body)); };
    if (!isHome(from)) return req.socket.destroy();
    // Tailscale's proxy connects from this Mac, so a forwarded request looks local but isn't. It gets the browser page and nothing else.
    const proxied = ['x-forwarded-for', 'x-forwarded-host', 'forwarded', 'tailscale-user-login'].some(h => h in req.headers);
    if (web(req, res, url, isLocal(from), proxied)) return;
    if (proxied) return send(404);
    if (req.method === 'POST' && url.pathname === '/event') {
      // The custom header can't be sent by a web page without a CORS check, which this server never approves.
      if (!isLocal(from) || req.headers['x-gadget'] !== '1' || req.headers.origin) return send(403);
      let size = 0; const parts = [];
      req.on('data', d => { size += d.length; if (size <= 8e6) parts.push(d); });
      req.on('end', () => { if (size > 8e6) return send(413); let ok = false; try { const e = JSON.parse(Buffer.concat(parts)), who = url.searchParams.get('who') || (isCursor(e) ? 'cursor' : null); ok = world.event(who ? translate(who, e, url.searchParams.get('ev')) : e); changed(); } catch (e) { /* bad JSON */ } send(ok ? 204 : 400); });
      return;
    }
    if (req.method === 'POST' && url.pathname === '/ask') {
      if (!isLocal(from) || req.headers['x-gadget'] !== '1' || req.headers.origin) return send(403);
      let raw = ''; req.setEncoding('utf8'); req.on('data', d => { if (raw.length < 8e6) raw += d; });
      req.on('end', () => {
        let e; try { e = JSON.parse(raw); } catch (x) { return send(400); }
        // Questions and plans need real answers, and a phone that isn't there can't give any.
        if (!desk || !e || e.hook_event_name !== 'PermissionRequest' || /^(AskUserQuestion|ExitPlanMode)$/.test(e.tool_name) || Date.now() - lastPhone > awake) return send(204);
        const gone = desk.ask(e, world.nameOf(e.session_id), d => { world.answered(e); changed(); send(200, { hookSpecificOutput: { hookEventName: 'PermissionRequest', decision: d === 'allow' ? { behavior: 'allow' } : { behavior: 'deny', message: 'The user said no from their phone.' } } }); });
        changed(); res.on('close', () => { gone(); changed(); });
      });
      return;
    }
    if (req.method === 'POST' && url.pathname === '/answer') {
      const q = url.searchParams; if (!same(q.get('k') || '', conf.key) || !desk) return send(403);
      return send(desk.answer(q.get('id'), q.get('d'), q.get('sig')) ? 200 : 409, {});
    }
    if (req.method === 'GET' && url.pathname === '/icon') {
      if (!same(url.searchParams.get('k') || '', conf.key)) return send(403);
      const s = world.sessions.get(url.searchParams.get('id') || ''), png = s && signs.of(s.dir).png; if (!png) return send(404);
      res.writeHead(200, { 'Content-Type': 'image/png', 'Cache-Control': 'max-age=3600' }); return res.end(png);
    }
    if (req.method === 'GET' && url.pathname === '/house') {
      if (!same(url.searchParams.get('k') || '', conf.key) || !conf.approveKey || conf.details === false) return send(403);
      const id = url.searchParams.get('id') || '', h = id.startsWith('duet') ? duet.house(conf.duetList || duet.load(), id, Date.now()) : world.house(id);
      return h ? send(200, seal(conf.approveKey, 'house' + crypto.randomBytes(12).toString('hex'), h)) : send(404);
    }
    if (req.method === 'GET' && url.pathname === '/state') {
      if (!same(url.searchParams.get('k') || '', conf.key)) return send(403);
      if (!isLocal(from)) lastPhone = Date.now();
      const v = world.view({ hideNames: conf.hideNames, signs }); v.agents = v.agents.concat(duet.agents(conf.duetList || duet.load(), Date.now(), conf.hideNames));
      return send(200, Object.assign(v, { ask: desk ? desk.next() : undefined }));
    }
    if (req.method === 'GET' && url.pathname === '/health' && isLocal(from))
      return send(200, { ok: true, sessions: world.sessions.size, phoneSeenSecondsAgo: lastPhone ? Math.round((Date.now() - lastPhone) / 1000) : null });
    send(404);
  });
  server.requestTimeout = 10000; server.touchPhone = ago => { lastPhone = Math.max(lastPhone, Date.now() - (ago || 0)); };
  server.onChange = f => { changed = f; };
  // Everything the phone may ask for, with the private parts sealed before they leave this Mac.
  server.source = {
    phoneSeen: server.touchPhone, cloud: l => { cloud = { at: Date.now(), list: Array.isArray(l) ? l.slice(0, 20) : [] }; }, answer: (id, d, sig) => !!desk && desk.answer(id, d, sig),
    snapshot: withIcons => {
      const list = conf.duetList || duet.load(), now = Date.now(), v = world.view({ hideNames: conf.hideNames, signs }), agents = v.agents.concat(duet.agents(list, now, conf.hideNames)), houses = {}, icons = {};
      const put = (id, h) => { if (h) houses[id] = seal(conf.approveKey, 'house' + crypto.randomBytes(12).toString('hex'), h); };
      if (conf.approveKey && conf.details !== false) { for (const a of agents) if (a.k === 'code') put(a.id, world.house(a.id)); else if (a.k === 'duet') put(a.id, duet.house(list, a.id, now)); put('duet', duet.house(list, 'duet', now)); }
      if (withIcons) for (const a of agents) if (a.pic) { const s = world.sessions.get(a.id), png = s && signs.of(s.dir).png; if (png) icons[a.id] = png.toString('base64'); }
      return { agents, houses, icons: withIcons ? icons : undefined, ask: desk ? desk.next() : undefined };
    }
  };
  return server;
}
module.exports = { create, config, CONF };
if (require.main === module) {
  const c = config(), s = create(c, new World());
  s.on('error', e => { console.error(e.message); process.exit(1); });
  const away = Array.isArray(c.remote) && c.remote.length && c.pushKey;
  s.listen(c.port, away ? '127.0.0.1' : '0.0.0.0', () => console.log('Village server on port ' + c.port));
  if (away) { console.log('Reporting to ' + c.remote.join(', ')); s.onChange(require('./uplink').start(c, s.source).nudge); }
}
