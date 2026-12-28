'use strict';
// The village in a browser, for this Mac, and for your own devices if tools/iphone.sh turned on a private Tailscale address (webHost). It has its own key, made from the approve key, so the page never holds one that can approve anything.
const fs = require('fs'), path = require('path'), crypto = require('crypto'), duet = require('./duet'), ROOT = path.join(__dirname, '..');
const FILES = { '/': ['web/index.html', 'text/html; charset=utf-8'], '/app.js': ['web/app.js', 'text/javascript; charset=utf-8'], '/town.js': ['web/town.js', 'text/javascript; charset=utf-8'], '/demo.js': ['web/demo.js', 'text/javascript; charset=utf-8'], '/style.css': ['web/style.css', 'text/css; charset=utf-8'], '/town.png': ['web/town.png', 'image/png'], '/icon.png': ['phone/icon.png', 'image/png'], '/font.ttf': ['tools/font/PressStart2P.ttf', 'font/ttf'] };
for (const n of ['sprites', 'signs', 'letters', 'room']) FILES['/img/' + n + '.png'] = ['phone/img/' + n + '.png', 'image/png'];
const SAFE = { 'Content-Security-Policy': "default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; connect-src 'self'; img-src 'self' blob:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'", 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer' };
const webKey = conf => crypto.createHmac('sha256', conf.approveKey).update('web').digest('hex').slice(0, 40);
const same = (a, b) => { const h = x => crypto.createHash('sha256').update(String(x)).digest(); return crypto.timingSafeEqual(h(a), h(b)); };

function routes({ conf, world, desk, signs, cloud }) {
  return (req, res, url, local, proxied) => {
    const p = url.pathname, data = p.startsWith('/web/'); if (req.method !== 'GET' || !(data || Object.hasOwn(FILES, p))) return false;
    const send = (code, body, type) => { res.writeHead(code, Object.assign({ 'Content-Type': type || 'application/json', 'Cache-Control': 'no-store' }, SAFE)); res.end(type ? body : body === undefined ? '' : JSON.stringify(body)); return true; };
    // The Host check stops another website from pointing its own name at this Mac and reading the page.
    const host = req.headers.host || '', known = proxied ? !!conf.webHost && host === conf.webHost : /^(127\.0\.0\.1|localhost)(:\d+)?$/.test(host);
    if (!local || !conf.approveKey || !known) return send(404);
    if (!data) { try { return send(200, fs.readFileSync(path.join(ROOT, FILES[p][0])), FILES[p][1]); } catch (e) { return send(404); } }
    // Your own devices (webDevices, by Tailscale address) don't need the key. Tailscale's proxy sets x-forwarded-for itself, so a visitor can't fake it.
    // They still have to send the header, even empty: another website open on the same device can't do that.
    const mine = proxied && 'x-village' in req.headers && Array.isArray(conf.webDevices) && conf.webDevices.includes(req.headers['x-forwarded-for']);
    if (!mine && !same(req.headers['x-village'] || '', webKey(conf))) return send(403);
    const id = url.searchParams.get('id') || '', now = Date.now(), list = () => conf.duetList || duet.load();
    if (p === '/web/state') { // asking here doesn't count as the phone being nearby
      const v = world.view({ hideNames: conf.hideNames, signs }), far = cloud(), str = (x, n) => String(x || '').slice(0, n); v.agents = v.agents.concat(duet.agents(list(), now, conf.hideNames));
      // Muse and others who report to the cluster themselves. Forgotten if the cluster can't be reached for ten minutes.
      if (now - far.at < 600e3) for (const m of far.list) if (m && m.id) v.agents.push({ id: str(m.id, 40), p: m.p ? str(m.p, 40) : undefined, k: m.k === 'helper' ? 'helper' : 'code', cloud: 1, w: str(m.w, 20), i: str(m.i, 20), n: str(m.n, 24), s: str(m.s, 10), a: str(m.a, 12), t: (+m.t || 0) + Math.round((now - far.at) / 1000) });
      return send(200, { agents: v.agents, ask: desk ? desk.peek() : undefined });
    }
    if (p === '/web/house') { if (conf.details === false) return send(403); const h = id.startsWith('duet') ? duet.house(list(), id, now) : world.house(id); return h ? send(200, h) : send(404); }
    if (p === '/web/icon') { const s = world.sessions.get(id), png = s && signs.of(s.dir).png; return png ? send(200, png, 'image/png') : send(404); }
    return send(404);
  };
}
module.exports = { routes, webKey };
