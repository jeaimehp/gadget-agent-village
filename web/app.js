'use strict';
// Agent Village in a browser. Unlike the phone's fixed map, this one lays out its own streets and grows with whoever is here.
const $ = id => document.getElementById(id), pic = src => { const i = new Image(); i.onload = () => { ground = null; }; i.src = src; return i; };
let ground = null;
if (new URLSearchParams(location.search).has('widget')) document.documentElement.classList.add('widget');   // the Mac window, mac/main.swift
const town = pic('town.png'), people = pic('img/sprites.png'), signs = pic('img/signs.png'), roomArt = pic('img/room.png');
const KIND = ['gear', 'web', 'python', 'phone', 'robot', 'book', 'chart', 'term', 'app', 'game', 'note', 'muse'];
const GUEST = { opencode: [9, 'OpenCode'], codex: [20, 'Codex (ChatGPT)', 21], muse: [11, 'Muse Code'], agy: [22, 'Antigravity', 23], museapp: [17, 'Muse, from the cloud', 28], qwen: [18, 'OpenCode with Qwen', 19], cursor: [24, 'Cursor Agent', 25], hermes: [26, 'Hermes Agent', 27] };
const FAR = { museapp: "Meta's cloud", hermes: 'The Kubernetes cluster' };   // agents that report to the cluster themselves
const DOING = { think: 'thinking', read: 'reading', edit: 'editing files', plan: 'planning', run: 'running stuff', web: 'on the web', team: 'leading a team', tool: 'using a tool' };
const RANK = { ask: 5, error: 4, work: 3, done: 2, quiet: 1, idle: 0, listed: -1 }, calm = matchMedia('(prefers-reduced-motion: reduce)');
const hash = s => { let h = 7; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) >>> 0; h = Math.imul(h ^ h >>> 15, 0x2c1b3c6d); h = Math.imul(h ^ h >>> 12, 0x297a2d39); return (h ^ h >>> 15) >>> 0; };
const nth = n => ((/(\d+)$/.exec(n) || [0, 1])[1] - 1) % 12;   // each of Muse's tasks has its own look, by number
const helperRow = (n, w) => w === 'museapp' ? GUEST[w][2] + nth(n) : GUEST[w] ? GUEST[w][2] || GUEST[w][0] + 4 : /explor/i.test(n) ? 4 : /plan/i.test(n) ? 5 : /web|fetch|search|guide|docs/i.test(n) ? 6 : 7;
const rowOf = a => a.k === 'duet' ? 8 : a.k === 'helper' ? helperRow(a.n, a.w) : GUEST[a.w] ? GUEST[a.w][0] : hash(a.id) % 4;
const ago = s => s < 60 ? s + 's' : s < 3600 ? Math.floor(s / 60) + 'm' : Math.floor(s / 3600) + 'h ' + Math.floor(s % 3600 / 60) + 'm';
const does = c => c.s === 'ask' ? (c.a === 'permission' ? 'Needs your OK' : 'Has a question') : { error: 'Hit an error', done: 'All done', quiet: 'Went quiet', idle: 'Resting', listed: 'Not live' }[c.s] || (t => t[0].toUpperCase() + t.slice(1))(DOING[c.a] || 'working');

// ---------- the map ----------
// Sizes are in art pixels. A lot is one building wide; three lots make a block, with a road on each side.
const LOT = 112, ROAD = 24, DEEP = 160, TOP = 150, BLOCK = 3, PLACES = ['library', 'tower', 'forge', 'studio', 'fire'];
const lots = new Map(), born = new Map(), leaving = [];   // lots: agent id -> lot number, counted after the shared buildings
let plan = null, chars = new Map(), state = { agents: [] }, roomyAt = 0, cam = { x: 0, y: 0 }, view = { w: 0, h: 0 }, hover = null;
const shared = () => state.agents.some(a => a.k === 'duet') ? [...PLACES, 'duet'] : PLACES;
const wide = cols => cols * LOT + (Math.ceil(cols / BLOCK) + 1) * ROAD;
const colsIn = w => { let c = 1; while (wide(c + 1) <= w) c++; return c; };

function settle(now) { // give newcomers a lot, and close the last street once everybody fits without it
  const here = new Set(state.agents.filter(a => a.k === 'code').map(a => a.id)), taken = new Set();
  for (const [id, n] of lots) if (!here.has(id)) { const p = plan && lotAt(n + plan.places.length); if (p) leaving.push({ id, x: p.x, y: p.y, at: now }); lots.delete(id); born.delete(id); } else taken.add(n);
  const free = () => { let n = 0; while (taken.has(n)) n++; taken.add(n); return n; };
  for (const id of here) if (!lots.has(id)) { lots.set(id, free()); born.set(id, now); }
  if (!plan) return; const base = shared().length, rowOfLot = n => Math.floor((n + base) / plan.cols), last = Math.max(-1, ...lots.values());
  const edge = rowOfLot(last) * plan.cols - base; if (edge <= 0) return;
  const movers = [...lots].filter(([, n]) => n >= edge); if (lots.size < edge) for (const [id] of movers) { taken.delete(lots.get(id)); lots.set(id, free()); }
}
function arrange(now) { // the biggest zoom at which the whole village fits; if none does, the smallest, and you scroll
  const places = shared(), n = places.length + Math.max(0, ...[...lots.values()].map(x => x + 1)), fit = z => { const cols = colsIn(view.w / z), rows = Math.ceil(n / cols); return { z, cols, rows, ok: wide(cols) * z <= view.w && (TOP + (rows - 1) * DEEP + 40) * z <= view.h }; };
  const sizes = [3, 2, 1.5, 1].map(fit); let best = sizes.find(f => f.ok) || sizes[3];
  if (plan && plan.vw === view.w && plan.vh === view.h && best.z > plan.z) { if (!roomyAt) roomyAt = now; if (now - roomyAt < 15000) best = fit(plan.z); } else roomyAt = 0;   // don't zoom back and forth
  const key = [best.z, best.cols, best.rows, view.w, view.h, places.length].join(); if (plan && plan.key === key) return;
  const w = Math.max(wide(best.cols), Math.ceil(view.w / best.z)), h = Math.max(TOP + (best.rows - 1) * DEEP + 40, Math.ceil(view.h / best.z)), tall = TOP + (best.rows - 1) * DEEP + 40;
  const moved = !plan || plan.z !== best.z || plan.cols !== best.cols || plan.w !== w || plan.places.length !== places.length;
  plan = Object.assign({ key, places, w, h, vw: view.w, vh: view.h, left: Math.floor((w - wide(best.cols)) / 2), top: TOP + Math.floor(Math.max(0, h - tall) / 3) }, best);
  plan.cross = Array.from({ length: Math.ceil(plan.cols / BLOCK) + 1 }, (_, i) => plan.left + ROAD / 2 + (i === Math.ceil(plan.cols / BLOCK) ? wide(plan.cols) - ROAD : i * (BLOCK * LOT + ROAD)));
  ground = null; if (moved) { for (const c of chars.values()) c.jump = true; leaving.length = 0; } look(cam.x, cam.y);
}
function lotAt(i) { const c = i % plan.cols, r = Math.floor(i / plan.cols); return { x: plan.left + ROAD + c * LOT + Math.floor(c / BLOCK) * ROAD + LOT / 2, y: plan.top + r * DEEP }; }   // middle of the building, and where it meets the ground
const placeAt = name => lotAt(plan.places.indexOf(name)), lane = y => plan.top + Math.max(0, Math.min(plan.rows - 1, Math.round((y - 20 - plan.top) / DEEP))) * DEEP + 20;
const homeOf = c => c.k === 'duet' ? placeAt('duet') : lots.has(c.p || c.id) ? lotAt(lots.get(c.p || c.id) + plan.places.length) : null;
const LOGS = [[-44, -26], [44, -26], [-36, 2], [36, 2], [-12, 8], [14, 8], [-54, -10], [54, -10]], SIDE = [0, 30, -30, 15, -15, 45, -45];
function goal(c, taken) {
  const at = (key, p, i) => ({ x: p.x + SIDE[i % 7], y: p.y + 20 + (i > 2 ? 8 : 0) }), next = k => { const i = taken[k] || 0; taken[k] = i + 1; return i; };
  const home = homeOf(c), work = { read: 'library', web: 'tower', run: 'forge', tool: 'forge', edit: 'studio', plan: 'studio' }[c.a];
  if (c.s === 'work' && work && (taken[work] || 0) < 5) return at(work, placeAt(work), next(work));
  if (c.s !== 'work' && c.s !== 'listed' && ((taken.fire || 0) < 8 || !home)) { const [x, y] = LOGS[next('fire') % 8], f = placeAt('fire'); return { x: f.x + x, y: f.y + y }; }
  return at('h', home || placeAt('fire'), next('h' + (c.k === 'duet' ? 'duet' : c.p || c.id)));
}
function route(c, to) {
  const a = lane(c.y), b = lane(to.y), path = []; if (Math.abs(c.x - to.x) < 14 && a === b) return [to]; path.push({ x: c.x, y: a });
  if (a !== b) { const x = plan.cross.reduce((m, v) => Math.abs(v - c.x) + Math.abs(v - to.x) < Math.abs(m - c.x) + Math.abs(m - to.x) ? v : m); path.push({ x, y: a }, { x, y: b }); }
  path.push({ x: to.x, y: b }, to); return path;
}
function apply(d) {
  const now = Date.now(); state = d; measure(); settle(now); arrange(now); const next = new Map(), taken = {};
  for (const a of d.agents) {
    let c = chars.get(a.id); if (!c) { const h = homeOf(a) || placeAt('fire'), boss = a.p && chars.get(a.p); c = boss ? { x: boss.x, y: lane(boss.y) } : { x: h.x, y: h.y + 20 }; c.path = []; c.dir = 1; }
    if (c.s !== a.s) c.changed = now; Object.assign(c, { p: undefined, w: undefined, cloud: undefined, pic: undefined }, a, { row: rowOf(a) }); next.set(a.id, c); if (a.pic && !c.icon) fetchIcon(c);
  }
  chars = next; for (const c of chars.values()) if (c.y > plan.h - 20) { c.y = lane(plan.h); c.path = []; c.to = null; }   // their street has closed
  for (const c of [...chars.values()].sort((a, b) => (RANK[b.s] || 0) - (RANK[a.s] || 0))) {
    if (c.s === 'ask' && !c.jump && c.to) { c.path = []; c.to = { x: c.x, y: c.y }; continue; }   // stop right there and wave
    const to = goal(c, taken); if (c.jump || calm.matches) { Object.assign(c, to, { path: [], to, jump: false }); continue; }
    if (c.to && c.to.x === to.x && c.to.y === to.y) continue; if (c.path.length && now - c.went < 3000) continue;
    c.path = route(c, to); c.to = to; c.went = now;
  }
  tell(); find();
}

// ---------- drawing ----------
const map = $('map'), g = map.getContext('2d'); let frame = 0;
const put = (c, name, x, y) => { const [a, b, w, h] = TOWN[name]; c.drawImage(town, a, b, w, h, Math.round(x), Math.round(y), w * 2, h * 2); };
const stand = (c, name, x, y) => put(c, name, x - TOWN[name][2], y - TOWN[name][3] * 2 + 6);
function paint() { // everything that doesn't move, drawn once per layout
  const o = document.createElement('canvas'), c = o.getContext('2d'), P = plan; o.width = P.w; o.height = P.h; c.imageSmoothingEnabled = false; const box = (col, x, y, w, h) => { c.fillStyle = col; c.fillRect(x, y, w, h); };
  box('#80d078', 0, 0, P.w, P.h);
  for (let y = 0; y < P.h; y += 16) for (let x = 0; x < P.w; x += 16) if ((x + y) / 16 % 2) { box('#70c068', x + 4, y + 4, 2, 2); box('#70c068', x + 2, y + 6, 2, 2); box('#70c068', x + 6, y + 6, 4, 2); } else { box('#98e088', x + 4, y + 8, 2, 2); box('#98e088', x + 8, y + 8, 2, 2); box('#98e088', x + 6, y + 10, 2, 2); }
  const last = P.top + (P.rows - 1) * DEEP, roads = [...Array(P.rows).keys()].map(r => [0, P.top + r * DEEP + 4, P.w, 28]); if (P.rows > 1) for (const x of P.cross) roads.push([x - 9, P.top + 4, 18, last - P.top + 28]);
  for (const [x, y, w, h] of roads) box('#b09860', x - 2, y - 2, w + 4, h + 4); for (const [x, y, w, h] of roads) box('#f0e0a8', x, y, w, h);
  for (const [x, y, w, h] of roads) for (let i = 0; i < w * h / 500; i++) { const r = hash(x + ',' + y + ',' + i); box('#e0c888', x + 2 + r % Math.max(1, w - 6), y + 4 + (r >>> 9) % Math.max(1, h - 8), 4, 2); }
  const wild = (x, y, n) => { const r = hash('w' + n); [() => { stand(c, 'tree', x - 26, y - 8); stand(c, 'tree', x + 24, y - 30); put(c, 'flowers', x - 4, y - 28); }, () => { stand(c, 'pond', x, y - 34); put(c, 'gold', x - 20, y - 24); }, () => { put(c, 'grass', x - 44, y - 70); put(c, 'grass', x - 20, y - 38); stand(c, 'tree', x + 32, y - 50); }, () => { put(c, 'fence', x - 34, y - 72); put(c, 'flowers', x - 28, y - 46); put(c, 'gold', x + 4, y - 24); }, () => { stand(c, 'tree', x, y - 24); put(c, 'grass', x - 40, y - 24); }][r % 5](); };
  const used = P.places.length + Math.max(0, ...[...lots.values()].map(v => v + 1)); for (let i = used; i < P.rows * P.cols; i++) { const p = lotAt(i); wild(p.x, p.y, i); }   // room to grow
  const all = Math.floor(P.left / LOT); for (let y = P.top - DEEP * Math.ceil(P.top / DEEP); y < P.h + DEEP; y += DEEP) {
    const inside = y >= P.top && y <= last; if (inside) for (let i = 0; i < all; i++) { wild(P.left - LOT * (i + .5), y, 'l' + i + y); wild(P.w - P.left + LOT * (i + .5), y, 'r' + i + y); }
    else for (let i = 0, x = P.w % LOT / 2 + LOT / 2; x < P.w; x += LOT, i++) if (y < P.top ? y > 90 : true) wild(x, y, 'm' + i + y);
  }
  for (const n of P.places) { const p = placeAt(n); if (n === 'fire') { stand(c, n, p.x, p.y - 8); put(c, 'fence', p.x - 34, p.y - 100); put(c, 'flowers', p.x - 27, p.y - 80); } else stand(c, n, p.x, p.y); }
  return { o, used };
}
const cut = (t, n) => t.length > n ? t.slice(0, n - 1) + '…' : t;
function word(t, x, y, col, size) { g.fillStyle = col; g.font = (size || 10) + 'px Pixel,monospace'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, x, y); }
function plate(id, x, y, name, a, icon) { // the name and project sign on a roof
  g.fillStyle = '#2b1f26'; g.fillRect(x - 52, y - 104, 104, 20); g.fillStyle = '#f8f8f8'; g.fillRect(x - 50, y - 102, 100, 16); word(cut(name, 12), x, y - 93, '#2b1f26', 8);
  g.fillStyle = '#2b1f26'; g.fillRect(x - 15, y - 86, 30, 28); g.fillStyle = '#f8f8f8'; g.fillRect(x - 13, y - 84, 26, 24); if (icon) g.drawImage(icon, x - 11, y - 83, 22, 22); else g.drawImage(signs, Math.max(0, KIND.indexOf(a)) * 24, 0, 24, 24, x - 12, y - 84, 24, 24);
}
function bubble(c, x, y) {
  const t = c.s === 'error' ? 'x' : c.a === 'permission' ? '!' : '?', col = c.s === 'error' ? '#f0a59c' : c.a === 'permission' ? '#ffd65c' : '#fff'; y -= calm.matches ? 0 : ((frame >> 1) & 1) * 4;
  g.fillStyle = '#2b1f26'; g.fillRect(x - 15, y - 34, 30, 32); g.fillRect(x - 4, y - 3, 8, 7); g.fillStyle = col; g.fillRect(x - 13, y - 32, 26, 28); g.fillRect(x - 2, y - 5, 4, 6); word(t, x + 1, y - 17, '#2b1f26', 16);
}
function pose(c, now) {
  if (c.path && c.path.length) {
    let far = 5.5 * (1 + Math.min(1.5, c.path.length / 6)); while (far > 0 && c.path.length) { const d = c.path[0], dx = d.x - c.x, dy = d.y - c.y, l = Math.hypot(dx, dy); if (l <= far) { c.x = d.x; c.y = d.y; c.path.shift(); far -= l; } else { c.x += dx / l * far; c.y += dy / l * far; far = 0; } }
    return 1 + ((frame >> 1) & 1);
  }
  return still(c, now);
}
function still(c, now) {
  const f = calm.matches ? 0 : (frame >> 2) & 1; if (c.s === 'ask') return 5 + f; if (c.s === 'error') return 9; if (c.s === 'done') return f && now - (c.changed || 0) < 8000 ? 10 : 0;
  if (c.s !== 'work') return 7 + (calm.matches ? 0 : (frame >> 3) & 1); return c.a === 'think' ? 0 : 3 + f;
}
function draw() {
  const now = Date.now(); frame++; if (plan && town.width && people.width && !document.hidden) {
    const used = plan.places.length + Math.max(0, ...[...lots.values()].map(v => v + 1)); if (!ground || ground.used !== used) ground = paint();
    const k = plan.z * view.dpr; g.setTransform(1, 0, 0, 1, 0, 0); g.imageSmoothingEnabled = false; g.setTransform(k, 0, 0, k, -Math.round(cam.x * k), -Math.round(cam.y * k)); g.drawImage(ground.o, 0, 0);
    const things = [];
    for (let i = leaving.length; i--;) { const l = leaving[i], t = (now - l.at) / 700; if (t >= 1 || calm.matches) leaving.splice(i, 1); else things.push({ y: l.y, f: () => rise(l.id, l.x, l.y, 1 - t) }); }
    for (const [id, n] of lots) { const p = lotAt(n + plan.places.length), c = chars.get(id), t = calm.matches ? 1 : Math.min(1, (now - born.get(id)) / 700); things.push({ y: p.y, f: () => { rise(id, p.x, p.y, t); if (t === 1 && c) plate(id, p.x, p.y, c.n, c.i, c.icon); } }); }
    const f = placeAt('fire'), h = [22, 28, 24, 30][calm.matches ? 0 : (frame >> 1) % 4]; things.push({ y: f.y - 24, f: () => { const y = f.y - 26; g.fillStyle = '#e8662c'; g.fillRect(f.x - 10, y - h + 8, 20, h - 8); g.fillRect(f.x - 5, y - h, 10, 10); g.fillStyle = '#ffd65c'; g.fillRect(f.x - 5, y - (h >> 1), 10, h >> 1); } });
    for (const c of chars.values()) { const s = pose(c, now); things.push({ y: c.y, f: () => person(c, s, now) }); }
    things.sort((a, b) => a.y - b.y); for (const t of things) t.f();
    for (const c of chars.values()) if (c.s === 'ask' || c.s === 'error') bubble(c, Math.round(c.x), Math.round(c.y) - 36);
  }
  if (inside) drawRoom(now); setTimeout(() => requestAnimationFrame(draw), calm.matches ? 400 : 70);   // about 12 pictures a second suits pixel art
}
function rise(id, x, y, t) { const [a, b, w, h] = TOWN['house' + hash(id) % 6], up = Math.round(h * t); if (up > 0) g.drawImage(town, a, b, w, up, x - w, y + 6 - up * 2, w * 2, up * 2); }
function person(c, s, now) {
  const x = Math.round(c.x), y = Math.round(c.y); g.drawImage(people, s * 40, c.row * 40, 40, 40, x - 20, y - 36, 40, 40); if (c.path.length) return;
  if (c.s === 'done' && now - c.changed < 8000 && !calm.matches) for (let i = 0; i < 10; i++) { g.fillStyle = ['#f86058', '#58a8f0', '#f8d058', '#60b860', '#b070d8'][i % 5]; g.fillRect(x - 28 + (i * 23) % 56, y - 62 + (i * 17 + frame * 4) % 56, 4, 4); }
  else if (c.s === 'idle' || c.s === 'quiet' || c.s === 'listed') word('z', x + 18, y - 34 - ((frame >> 3) & 1) * 4, '#fff', 8);
  else if (c.s === 'work' && (c.a === 'think' || c.a === 'team')) { g.fillStyle = '#fff'; for (let i = 0; i <= (frame >> 2) % 3; i++) g.fillRect(x - 9 + i * 8, y - 48, 5, 5); }
}

// ---------- looking around ----------
function measure() {
  const m = document.querySelector('main'), w = m.clientWidth - (!$('list').hidden && m.clientWidth > 800 ? 340 : 0), h = m.clientHeight, dpr = window.devicePixelRatio || 1; if (view.w === w && view.h === h && view.dpr === dpr) return;
  view = { w, h, dpr }; map.width = Math.round(w * dpr); map.height = Math.round(h * dpr); map.style.width = w + 'px'; map.style.height = h + 'px';
}
const covered = () => $('ask').hidden ? 0 : $('ask').offsetHeight + 32;   // you can scroll past the request box
function look(x, y) { cam.x = Math.max(0, Math.min(plan.w - view.w / plan.z, x)); cam.y = Math.max(0, Math.min(plan.h - (view.h - covered()) / plan.z, y)); }
let found = null; function find() { // when someone starts waiting for you, bring them into view once
  const c = [...chars.values()].find(a => a.s === 'ask'), id = c ? c.id + !$('ask').hidden : null; if (id === found) { look(cam.x, cam.y); return; } found = id; look(cam.x, cam.y); if (!c || drag) return;
  const w = view.w / plan.z, h = (view.h - covered()) / plan.z; if (c.x < cam.x + 30 || c.x > cam.x + w - 30 || c.y < cam.y + 90 || c.y > cam.y + h - 20) look(c.x - w / 2, c.y - Math.max(90, h * .7));
}
function resized() { measure(); if (plan) apply(state); }
new ResizeObserver(resized).observe(document.querySelector('main'));
const spot = e => { const r = map.getBoundingClientRect(); return { x: (e.clientX - r.left) / plan.z + cam.x, y: (e.clientY - r.top) / plan.z + cam.y }; };
function hit(p) { // whose character or house is here
  for (const c of [...chars.values()].sort((a, b) => b.y - a.y)) if (Math.abs(p.x - c.x) < 18 && p.y > c.y - 36 && p.y < c.y + 5) return c.k === 'duet' ? c.id : c.p || c.id;
  for (const [id, n] of lots) { const l = lotAt(n + plan.places.length); if (Math.abs(p.x - l.x) < 50 && p.y > l.y - 104 && p.y < l.y + 4) return id; }
  if (plan.places.includes('duet')) { const l = placeAt('duet'); if (Math.abs(p.x - l.x) < 48 && p.y > l.y - 104 && p.y < l.y + 4) return 'duet'; } return null;
}
let drag = null;
map.addEventListener('pointerdown', e => { if (!plan || e.button) return; drag = { x: e.clientX, y: e.clientY, cx: cam.x, cy: cam.y, far: false }; map.setPointerCapture(e.pointerId); });
map.addEventListener('pointermove', e => {
  if (!plan) return; if (drag) { const dx = e.clientX - drag.x, dy = e.clientY - drag.y; if (Math.hypot(dx, dy) > 6) drag.far = true; if (drag.far) { map.classList.add('drag'); look(drag.cx - dx / plan.z, drag.cy - dy / plan.z); } return; }
  const id = hit(spot(e)), c = chars.get(id); map.classList.toggle('hot', !!id); map.title = c ? c.n + ': ' + does(c) : id ? 'Claude Duet' : '';
});
map.addEventListener('pointerup', e => { const d = drag; drag = null; map.classList.remove('drag'); if (d && !d.far) { const id = hit(spot(e)); if (id) enter(id); } });
map.addEventListener('pointercancel', () => { drag = null; map.classList.remove('drag'); });
map.addEventListener('wheel', e => { if (!plan || e.ctrlKey) return; e.preventDefault(); const u = e.deltaMode ? 30 : 1; look(cam.x + e.deltaX * u / plan.z, cam.y + e.deltaY * u / plan.z); }, { passive: false });

// ---------- words: the counts, the list, a waiting request ----------
const set = (e, t) => { if (e.textContent !== t) e.textContent = t; }, items = new Map();
function tell() {
  const all = [...chars.values()], n = f => all.filter(f).length, need = n(c => c.s === 'ask'), busy = n(c => c.s === 'work'), rest = all.length - need - busy;
  set($('count'), all.length ? busy + ' busy, ' + need + (need === 1 ? ' needs' : ' need') + ' you, ' + rest + ' resting' : 'All is quiet'); const first = all.find(c => c.s === 'ask');
  const title = need ? '(' + need + ') ' + (need === 1 ? first.n + ' ' + (first.a === 'permission' ? 'needs your OK' : 'has a question') : need + ' need you') : 'Agent Village'; if (document.title !== title) document.title = title;
  const q = state.ask; $('ask').hidden = !q; if (q) { set($('askt'), q.n + ' wants to use ' + q.tool); set($('askx'), q.text + (q.full || q.pages ? '' : '\n\n(Cut short. The whole request is on your Mac.)')); }
  list(all);
}
function list(all) {
  const ul = $('people'); $('nobody').hidden = all.length > 0; if ($('list').hidden) return; const kids = {}; for (const c of all) if (c.p) kids[c.p] = (kids[c.p] || 0) + 1;
  const show = all.filter(c => !c.p).sort((a, b) => (RANK[b.s] || 0) - (RANK[a.s] || 0) || a.n.localeCompare(b.n) || (a.id < b.id ? -1 : 1)), ids = new Set(show.map(c => c.id)), had = document.activeElement;
  for (const [id, li] of items) if (!ids.has(id)) { li.remove(); items.delete(id); }
  show.forEach((c, i) => {
    let li = items.get(c.id); if (!li) { li = document.createElement('li'); const b = document.createElement('button'), v = document.createElement('canvas'); v.width = v.height = 40; v.setAttribute('aria-hidden', 'true'); b.append(v, document.createElement('b'), document.createElement('span')); b.onclick = () => enter(c.id); li.append(b); items.set(c.id, li); }
    const b = li.firstChild, [v, name, what] = b.children, h = kids[c.id]; if (b.className !== c.s) b.className = c.s; set(name, c.n); set(what, does(c) + (c.s === 'listed' ? '' : ', ' + ago(c.t < 60 ? c.t : Math.floor(c.t / 60) * 60)) + (h ? ', ' + h + (h === 1 ? ' helper' : ' helpers') : ''));
    if (people.width && v.dataset.row !== String(c.row)) { v.dataset.row = c.row; const x = v.getContext('2d'); x.clearRect(0, 0, 40, 40); x.drawImage(people, 0, c.row * 40, 40, 40, 0, 0, 40, 40); }
    if (ul.children[i] !== li) ul.insertBefore(li, ul.children[i] || null);
  });
  if (had && had !== document.activeElement && ul.contains(had)) had.focus({ preventScroll: true });
}
$('who').onclick = () => { const l = $('list'); l.hidden = !l.hidden; $('who').setAttribute('aria-expanded', String(!l.hidden)); if (plan) apply(state); };

// ---------- inside a house ----------
let inside = null; const SPOT = [[160, 156], [62, 196], [258, 196], [112, 236], [208, 236], [62, 262], [258, 262]], rg = $('room').getContext('2d'), dlg = $('house');
function enter(id) { inside = { id, d: null, tries: 0 }; for (const e of ['hw', 'hg', 'hs', 'hd', 'hr', 'hf']) set($(e), ''); $('hh').replaceChildren(); set($('hn'), id === 'duet' ? 'Claude Duet' : (chars.get(id) || {}).n || ''); set($('hs'), 'Knocking…'); if (!dlg.open) dlg.showModal(); visit(inside); }
dlg.addEventListener('close', () => { inside = null; }); dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });
async function visit(me) {
  let d = null; const c = chars.get(me.id);
  try { if (c && c.cloud) d = c && Object.assign({}, c, { dir: undefined, goal: 'Only shares what kind of work it is.', now: '', in: state.agents.filter(a => a.p === c.id) }); else if (DEMO) d = DEMO.house(me.id); else { const r = await ask('/web/house?id=' + encodeURIComponent(me.id)); if (r.ok) d = await r.json(); else if (r.status === 403) d = c && Object.assign({}, c, { goal: 'House details are turned off on this Mac.', now: '', in: [] }); } } catch (e) { /* tried again below */ }
  if (inside !== me) return; if (d) { me.d = d; me.tries = 0; notice(me, d); } else if (++me.tries > 2) return dlg.close(); setTimeout(() => { if (inside === me) visit(me); }, 2000);
}
function notice(me, d) {
  const when = x => does(x) + (x.s === 'listed' ? '' : ', ' + ago(x.t < 60 ? x.t : Math.floor(x.t / 60) * 60)); set($('hn'), d.n); set($('hw'), (GUEST[d.w] ? GUEST[d.w][1] : d.cloud ? 'Reports from another computer' : me.id.startsWith('duet') ? 'Claude Duet' : 'Claude Code') + (d.m ? ': ' + d.m : '') + (d.local ? ', running at home' : ''));
  set($('hg'), d.goal || "I'll know at your next message."); set($('hs'), when(d)); set($('hd'), d.now || ''); set($('hr'), d.host ? d.host + (me.id.startsWith('duet') || DEMO ? '' : ' (this Mac)') : FAR[d.w] || (d.cloud ? 'Another computer' : 'This Mac')); set($('hf'), d.dir ? 'Folder: ' + d.dir : ''); const l = d.in || [], ul = $('hh'); set($('hht'), me.id === 'duet' ? 'Projects' : 'Helpers'); const lines = l.length ? l.map(h => h.n + ': ' + when(h) + (h.job || h.now ? '. ' + (h.job || h.now) : '')) : [me.id === 'duet' ? 'No projects listed.' : 'No helpers here right now.'];
  while (ul.children.length > lines.length) ul.lastChild.remove(); lines.forEach((t, i) => { if (!ul.children[i]) ul.append(document.createElement('li')); set(ul.children[i], t); });
}
function drawRoom(now) {
  rg.imageSmoothingEnabled = false; rg.drawImage(roomArt, 0, 0); const d = inside.d, c = chars.get(inside.id); if (!d || !people.width) return; const who = [[c ? c.row : inside.id.startsWith('duet') ? 8 : 0, d], ...(d.in || []).slice(0, 6).map(h => [h.duet ? 8 : helperRow(h.n, d.w), h])];
  who.forEach(([row, a], i) => rg.drawImage(people, still(a, now) * 40, row * 40, 40, 40, SPOT[i][0] - 20, SPOT[i][1] - 36, 40, 40));
}

// ---------- news from the Mac ----------
// On an iPhone the key stays in the address: a Home Screen icon has its own storage, so it has to carry the key with it.
let key = ''; try { if (/^#[0-9a-f]{40}$/.test(location.hash)) { localStorage.villageKey = location.hash.slice(1); if (/^(127\.0\.0\.1|localhost)$/.test(location.hostname)) history.replaceState(null, '', location.pathname + location.search); } key = localStorage.villageKey || ''; } catch (e) { key = location.hash.slice(1); }
const ask = path => fetch(path, { headers: { 'X-Village': key }, cache: 'no-store', signal: AbortSignal.timeout(4000) });
async function fetchIcon(c) { c.icon = null; if (c.asked) return; c.asked = true; try { const r = await ask('/web/icon?id=' + encodeURIComponent(c.id)); if (!r.ok) return; const i = new Image(), u = URL.createObjectURL(await r.blob()); i.onload = () => { c.icon = i; URL.revokeObjectURL(u); }; i.src = u; } catch (e) { c.asked = false; } }
let lastOk = Date.now();
async function poll() {
  let wrong = ''; try { if (DEMO) apply(DEMO.state()); else { const r = await ask('/web/state'); if (r.status === 403) wrong = /^(127\.0\.0\.1|localhost)$/.test(location.hostname) ? 'This page needs its key. In the project folder, run: bash tools/web.sh' : "This device isn't on the village's list yet. On the Mac, in the project folder, run: bash tools/iphone.sh on"; else if (!r.ok) throw new Error(r.status); else apply(await r.json()); } if (!wrong) lastOk = Date.now(); } catch (e) { if (e instanceof TypeError && !/fetch|network|load/i.test(e.message)) console.error(e); if (Date.now() - lastOk > 5000) wrong = "Can't reach the village server on this Mac. Trying again. If this stays, run: bash tools/service.sh install"; else wrong = null; }
  if (wrong !== null) { $('off').hidden = !wrong; if (wrong) { set($('offt'), wrong); document.title = 'Agent Village (offline)'; } } setTimeout(poll, 1000);
}
document.fonts.load('10px Pixel').catch(() => {}); measure(); draw(); poll();
