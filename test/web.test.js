'use strict';
const test = require('node:test'), assert = require('node:assert'), http = require('http'), { create } = require('../server/server'), { World } = require('../server/state'), { webKey } = require('../server/web'), village = require('../server/village'), uplink = require('../server/uplink');
const open = s => new Promise(r => s.listen(0, '127.0.0.1', () => r(s.address().port)));
const get = (port, path, headers, method) => new Promise((ok, no) => { const q = http.request({ port, host: '127.0.0.1', path, method: method || 'GET', headers }, r => { let b = ''; r.on('data', d => { b += d; }); r.on('end', () => ok({ status: r.statusCode, headers: r.headers, body: b })); }); q.on('error', no); q.end(); });
const conf = () => ({ key: 'phonekey', approveKey: 'ab'.repeat(32), duetList: [], signs: { of: () => ({ kind: 'web', png: Buffer.from('png') }) } });

test('the browser page needs its own key, works only by this Mac\'s own name, and can approve nothing', async () => {
  const c = conf(), w = new World(), s = create(c, w), p = await open(s), k = { 'X-Village': webKey(c) }; w.event({ session_id: 's', cwd: '/x/garden', hook_event_name: 'UserPromptSubmit', prompt: 'Paint the fence a nice bright blue' });
  for (const f of ['/', '/app.js', '/town.js', '/demo.js', '/style.css', '/town.png', '/font.ttf', '/img/sprites.png', '/img/room.png']) { const r = await get(p, f); assert.equal(r.status, 200, f); assert.ok(!r.body.includes(c.approveKey) && !r.body.includes(c.key)); assert.match(r.headers['content-security-policy'], /default-src 'none'/); }
  for (const h of [{}, { 'X-Village': c.key }, { 'X-Village': c.approveKey }]) for (const d of ['state', 'house?id=s', 'icon?id=s']) assert.equal((await get(p, '/web/' + d, h)).status, 403);
  assert.equal((await get(p, '/web/state', { ...k, Host: 'evil.example' })).status, 404); assert.equal((await get(p, '/', { Host: 'evil.example' })).status, 404);
  for (const f of ['/web/../server/server.js', '/config.js', '/web/app.js', '/constructor']) assert.equal((await get(p, f, k)).status, 404, f);
  const v = JSON.parse((await get(p, '/web/state', k)).body), a = v.agents[0]; assert.equal(a.n, 'garden'); assert.equal(JSON.parse((await get(p, '/web/house?id=' + a.id, k)).body).goal, 'Paint the fence a nice bright blue'); const h = JSON.parse((await get(p, '/web/house?id=' + a.id, k)).body); assert.equal(h.dir, '/x/garden'); assert.ok(h.host); assert.equal((await get(p, '/web/icon?id=' + a.id, k)).body, 'png');
  assert.equal(JSON.parse((await get(p, '/health')).body).phoneSeenSecondsAgo, null, 'watching from a browser is not the phone'); assert.equal((await get(p, '/answer?k=' + webKey(c) + '&id=x&d=allow&sig=x', k, 'POST')).status, 403);
  s.closeAllConnections(); s.close();
});
test('the page is refused to other computers', () => {
  const { routes } = require('../server/web'), c = conf(), r = routes({ conf: c, world: new World(), desk: null, signs: c.signs, cloud: () => ({ at: 0, list: [] }) }); let code; const res = { writeHead: n => { code = n; }, end() {} };
  for (const f of ['/', '/web/state']) { assert.equal(r({ method: 'GET', headers: { host: '127.0.0.1:8787', 'x-village': webKey(c) } }, res, new URL(f, 'http://x'), false), true); assert.equal(code, 404); }
});
test('a waiting request can be read, and Muse arrives through the cluster', async () => {
  const c = Object.assign(conf(), { pushKey: 'p'.repeat(40) }), w = new World(), s = create(c, w), p = await open(s), far = village.create({ key: 'k', pushKey: c.pushKey, museKey: 'm', museName: 'Anna' }), fp = await open(far), k = { 'X-Village': webKey(c) }; s.touchPhone();
  const link = uplink.start(Object.assign({}, c, { remote: ['http://127.0.0.1:' + fp] }), s.source, async (u, body, sig) => (await fetch(u + '/push', { method: 'POST', headers: { 'X-Sign': sig }, body })).json());
  const held = fetch(`http://127.0.0.1:${p}/ask`, { method: 'POST', headers: { 'X-Gadget': '1' }, body: JSON.stringify({ session_id: 's', hook_event_name: 'PermissionRequest', tool_name: 'Bash', tool_input: { command: 'ls' } }) }).catch(() => {});
  let v; for (let i = 0; i < 100; i++) { v = JSON.parse((await get(p, '/web/state', k)).body); if (v.ask && v.agents.some(a => a.id === 'museapp')) break; await new Promise(r => setTimeout(r, 25)); }
  assert.deepEqual([v.ask.tool, v.ask.text, v.ask.id, v.ask.mac], ['Bash', 'command: ls', undefined, undefined]); assert.equal(v.agents.find(a => a.id === 'museapp').n, 'Anna');
  link.stop(); for (const x of [s, far]) { x.closeAllConnections(); x.close(); } await held;
});
test('the browser page knows the same agents and signs as the phone', () => {
  const fs = require('fs'), path = require('path'), of = (f, n) => new RegExp('(?:var|const|,) ' + n + " = (.*?[}\\]]);").exec(fs.readFileSync(path.join(__dirname, '..', f), 'utf8'))[1];
  assert.equal(of('web/app.js', 'GUEST'), of('phone/app.js', 'GUEST')); assert.equal(of('web/app.js', 'KIND'), of('phone/app.js', 'KIND').split(';')[0]);
});
test('the hook installers know their own hooks under both project names', () => {
  const fs = require('fs'), os = require('os'), path = require('path'), { execFileSync } = require('child_process'), top = fs.mkdtempSync(path.join(os.tmpdir(), 'names-')), file = path.join(top, 'settings.json'), env = Object.assign({}, process.env, { CLAUDE_SETTINGS: file, VILLAGE_HOME: top, CODEX_HOME: path.join(top, '.codex') });
  const run = (name, ...a) => { const d = path.join(top, name, 'hooks'); fs.cpSync(path.join(__dirname, '../hooks'), d, { recursive: true }); execFileSync(process.execPath, [path.join(d, 'install.js'), ...a], { env }); execFileSync(process.execPath, [path.join(d, 'install-others.js'), ...a, 'codex'], { env }); }, read = f => fs.readFileSync(path.join(top, f), 'utf8');
  run('claude-palmpre-gadget'); run('gadget-agent-village'); for (const f of ['settings.json', '.codex/hooks.json']) { assert.equal(JSON.parse(read(f)).hooks.Stop.length, 1, f); assert.ok(!read(f).includes('claude-palmpre-gadget')); }
  run('gadget-agent-village', '--remove'); for (const f of ['settings.json', '.codex/hooks.json']) assert.ok(!read(f).includes('send-event'), f); fs.rmSync(top, { recursive: true, force: true });
});
