#!/usr/bin/env node
'use strict';
// The village server for an always-on machine, such as a Kubernetes cluster. Needs nothing but Node.
// Each Mac pushes signed snapshots here and the phone reads them. House details and permission requests arrive already
// sealed with a key this server never gets, so it can pass them on but can't read them or approve anything.
const http = require('http'), crypto = require('crypto');
const LATE = 45e3, GONE = 3 * 3600e3, ASK = 8e3, MAX = 2e6;
// Muse lives in Meta's cloud and reports for herself: a fixed state and nothing else, with a key that only does this.
const SAYS = { working: 'work', question: 'ask', done: 'done', resting: 'idle' }, DOES = ['think', 'read', 'edit', 'run', 'web'], STALE = 20 * 60e3, DOZE = 5 * 60e3, LOST = 60 * 60e3, TASKS = 12;
// Hermes Agent runs on a server and reports for himself the same way, through hooks/hermes-village. Several of his processes can be busy at
// once, so each says who it is and repeats itself every minute. One that goes silent for three minutes doesn't count anymore.
const HIS = Object.assign({ failed: 'error' }, SAYS), SILENT = 3 * 60e3;
const sha = x => crypto.createHash('sha256').update(String(x)).digest(), same = (a, b) => crypto.timingSafeEqual(sha(a), sha(b));
const sign = (k, body) => crypto.createHmac('sha256', k).update(body).digest('hex');

function create(conf, clock) {
  const now = clock || Date.now, macs = new Map(), answers = new Map(); let lastPhone = 0;
  const live = () => { for (const [n, m] of macs) if (now() - m.at > GONE) macs.delete(n); return [...macs.values()]; };
  const ask = () => { for (const m of live()) if (m.ask && now() - m.at < ASK && !answers.has(m.ask.id)) return m; };
  const muse = { s: 'idle', a: 'rest', since: now(), at: now() };
  function says(b) {
    if (!b || typeof b !== 'object' || !Object.hasOwn(SAYS, b.state)) return false; if (b.task !== undefined) return taskSays(b); const s = SAYS[b.state];
    if (s !== muse.s) muse.since = now(); muse.s = s; muse.at = now(); muse.a = s === 'work' ? (DOES.includes(b.activity) ? b.activity : 'think') : s === 'ask' ? 'question' : 'rest'; return true;
  }
  function museNow() {
    if (muse.s === 'done' && now() - muse.since > DOZE) { muse.s = 'idle'; muse.since += DOZE; }
    const s = muse.s === 'work' && now() - muse.at > STALE ? 'quiet' : muse.s === 'ask' && now() - muse.at > GONE ? 'idle' : muse.s;
    return { id: 'museapp', k: 'code', w: 'museapp', i: 'muse', n: conf.museName || 'Muse', s, a: muse.a, t: Math.round((now() - muse.since) / 1000) };
  }
  const his = { from: new Map(), end: 'idle', ended: 0, s: '', since: now() };
  // Her background tasks. Each has an id she makes up, which is hashed, and shows up as one of her helpers with only a number for a name.
  const tasks = new Map();
  function taskSays(b) {
    if (typeof b.task !== 'string' || !/^[\w.:-]{1,64}$/.test(b.task) || !Object.hasOwn(SAYS, b.state)) return false; tidyTasks(); const s = SAYS[b.state], id = 'mt' + sha(b.task).toString('hex').slice(0, 10); let k = tasks.get(id);
    if (s === 'idle') { tasks.delete(id); return true; }
    if (!k) {
      if (s === 'done') return true;   // already gone, or never seen: nothing to show
      if (tasks.size >= TASKS) { const old = [...tasks].find(([, x]) => x.s === 'done'); if (!old) return false; tasks.delete(old[0]); }
      let n = 1; while ([...tasks.values()].some(x => x.n === n)) n++; tasks.set(id, k = { n, s: '', since: now() });
    }
    if (s !== k.s) k.since = now(); k.s = s; k.at = now(); k.a = s === 'work' ? (DOES.includes(b.activity) ? b.activity : 'think') : s === 'ask' ? 'question' : 'rest'; return true;
  }
  function tidyTasks() { for (const [id, k] of tasks) if (now() - k.at > (k.s === 'done' ? DOZE : k.s === 'ask' ? GONE : LOST)) tasks.delete(id); }
  function museAll() {
    tidyTasks(); const me = museNow(), kids = [...tasks].map(([id, k]) => ({ id, p: me.id, k: 'helper', w: me.w, n: me.n + ' ' + k.n, s: k.s === 'work' && now() - k.at > STALE ? 'quiet' : k.s, a: k.a, t: Math.round((now() - k.since) / 1000) }));
    if (me.s === 'quiet' && kids.some(k => k.s === 'work' || k.s === 'ask')) me.s = 'work'; return [me, ...kids];   // she's waiting for them, not lost
  }
  function hermesSays(b) {
    if (!b || typeof b !== 'object' || !Object.hasOwn(HIS, b.state) || typeof b.from !== 'string' || !/^[a-z0-9]{1,32}$/.test(b.from)) return false; const s = HIS[b.state], old = his.from.get(b.from);
    if (!old && his.from.size >= 50) { hermesNow(); if (his.from.size >= 50) return false; }
    if (/^(done|error|idle)$/.test(s) && old && s !== old.s) { his.end = s; his.ended = now(); }
    his.from.set(b.from, { s, at: now(), a: s === 'work' ? (DOES.includes(b.activity) ? b.activity : 'think') : s === 'ask' ? 'question' : 'rest' }); hermesNow(); return true;
  }
  function hermesNow() {
    for (const [k, p] of his.from) if (now() - p.at > SILENT) his.from.delete(k);
    const all = [...his.from.values()].sort((x, y) => y.at - x.at), top = all.find(p => p.s === 'ask') || all.find(p => p.s === 'work');
    const s = top ? top.s : !all.length ? 'quiet' : his.end === 'done' && now() - his.ended > DOZE || his.end === 'error' && now() - his.ended > GONE ? 'idle' : his.end;
    if (s !== his.s) { his.s = s; his.since = now(); }
    return { id: 'hermes', k: 'code', w: 'hermes', i: 'robot', n: conf.hermesName || 'Hermes', s, a: top ? top.a : 'rest', t: Math.round((now() - his.since) / 1000) };
  }
  const own = () => [...(conf.museKey ? museAll() : []), ...(conf.hermesKey ? [hermesNow()] : [])];   // those who report here themselves; Macs get them back for the browser page
  function push(b) {
    if (!b || typeof b.src !== 'string' || !b.src || b.src.length > 60 || !Array.isArray(b.agents) || typeof b.t !== 'number') return null;
    const old = macs.get(b.src); if (Math.abs(b.t - now()) > 120e3 || (old && b.t <= old.t)) return null; // an old copy sent again
    if (!old && macs.size >= 20) return null;
    const m = { t: b.t, at: now(), agents: b.agents.slice(0, 200), houses: new Map(Object.entries(b.houses || {})), ask: b.ask || null, icons: b.icons ? new Map(Object.entries(b.icons)) : old ? old.icons : new Map() };
    macs.set(b.src, m);
    for (const [id, ok] of Object.entries(b.results || {})) { const a = answers.get(id); if (a) { answers.delete(id); a.done(ok === true); } }
    return { cloud: own(), phone: lastPhone ? now() - lastPhone : null, icons: m.agents.some(a => a.pic && !m.icons.has(a.id)), answers: [...answers].filter(([, a]) => a.src === b.src).map(([id, a]) => ({ id, d: a.d, sig: a.sig })) };
  }
  function state() {
    const out = [];
    for (const m of live()) { const gap = now() - m.at, late = gap > LATE; for (const a of m.agents) { if (late && a.k === 'helper') continue; const c = Object.assign({}, a, { t: (a.t || 0) + Math.round(gap / 1000) }); if (late && a.k === 'code' && /^(work|ask)$/.test(a.s)) c.s = 'quiet'; out.push(c); } }
    out.push(...own());
    const w = ask(); return { v: 1, agents: out, duet: 'unavailable', ask: w ? w.ask : undefined };
  }
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://x'), q = url.searchParams, route = req.method + ' ' + url.pathname;
    const send = (code, body) => { res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end(body === undefined ? '' : JSON.stringify(body)); };
    if (route === 'GET /health') return send(200, { ok: true, macs: live().length });
    if (route === 'POST /push') {
      let n = 0; const parts = []; req.on('data', d => { n += d.length; if (n <= MAX) parts.push(d); });
      req.on('end', () => { if (n > MAX) return send(413); const b = Buffer.concat(parts); if (!same(req.headers['x-sign'] || '', sign(conf.pushKey, b))) return send(403); let r = null; try { r = push(JSON.parse(b)); } catch (e) { /* bad JSON */ } r ? send(200, r) : send(400); });
      return;
    }
    const self = { 'POST /muse': [conf.museKey, says], 'POST /hermes': [conf.hermesKey, hermesSays] }[route];
    if (self && self[0]) {
      if (!same(req.headers.authorization || '', 'Bearer ' + self[0])) return send(403);
      let raw = ''; req.on('data', d => { if (raw.length < 2000) raw += d; }); req.on('end', () => { let ok = false; try { ok = self[1](JSON.parse(raw)); } catch (e) { /* bad JSON */ } ok ? (res.writeHead(204), res.end()) : send(400); }); return;
    }
    if (!same(q.get('k') || '', conf.key)) return send(403);
    const id = q.get('id') || '';
    if (route === 'GET /state') { lastPhone = now(); return send(200, state()); }
    if (route === 'GET /house') { for (const m of live()) if (m.houses.has(id)) return send(200, m.houses.get(id)); return send(404); }
    if (route === 'GET /icon') { for (const m of live()) if (m.icons.has(id)) { res.writeHead(200, { 'Content-Type': 'image/png', 'Cache-Control': 'max-age=3600' }); return res.end(Buffer.from(m.icons.get(id), 'base64')); } return send(404); }
    if (route === 'POST /answer') { // only the Mac can check the phone's signature, so wait for its word
      const w = ask(), d = q.get('d'), sig = q.get('sig') || ''; if (!w || w.ask.id !== id || !/^(allow|deny)$/.test(d) || !/^[0-9a-f]{64}$/.test(sig)) return send(409, {});
      const src = [...macs].find(x => x[1] === w)[0], timer = setTimeout(() => { answers.delete(id); send(409, {}); }, conf.wait || 4000);
      return void answers.set(id, { src, d, sig, done: ok => { clearTimeout(timer); send(ok ? 200 : 409, {}); } });
    }
    send(404);
  });
  server.requestTimeout = 10000; return server;
}
module.exports = { create, sign };
if (require.main === module) {
  const conf = { key: process.env.VILLAGE_KEY, pushKey: process.env.VILLAGE_PUSH_KEY, museKey: process.env.VILLAGE_MUSE_KEY, museName: process.env.VILLAGE_MUSE_NAME, hermesKey: process.env.VILLAGE_HERMES_KEY, hermesName: process.env.VILLAGE_HERMES_NAME }, port = +process.env.PORT || 8788;
  if (!conf.key || !conf.pushKey) { console.error('Set VILLAGE_KEY and VILLAGE_PUSH_KEY.'); process.exit(1); }
  const s = create(conf); s.listen(port, () => console.log('Village on port ' + port)); for (const x of ['SIGTERM', 'SIGINT']) process.on(x, () => process.exit(0));
}
