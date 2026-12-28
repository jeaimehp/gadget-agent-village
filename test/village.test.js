'use strict';
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const village = require('../server/village'), uplink = require('../server/uplink'), { create } = require('../server/server'), { World } = require('../server/state');
const ctx = {}; vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../phone/sign.js'), 'utf8'), ctx); const phone = ctx.VILLAGE_SIGN;
const open = s => new Promise(r => s.listen(0, '127.0.0.1', () => r('http://127.0.0.1:' + s.address().port))), nap = ms => new Promise(r => setTimeout(r, ms));
const until = async f => { for (let i = 0; i < 200; i++) { const v = await f(); if (v) return v; await nap(25); } throw new Error('never happened'); };
const PUSH = 'p'.repeat(40), png = fs.readFileSync(path.join(__dirname, '../phone/icon.png'));

test('Mac, cluster and phone work together, and the cluster cannot read or approve', async () => {
  const far = village.create({ key: 'k1', pushKey: PUSH }), url = await open(far), conf = { key: 'mac', approveKey: 'ab'.repeat(32), pushKey: PUSH, remote: [url], duetList: [{ name: 'Trip', state: 'listed', goal: 'See the coast' }], signs: { of: () => ({ kind: 'web', png }) } };
  const mac = create(conf, new World()), base = await open(mac), seen = [];
  const link = uplink.start(conf, mac.source, async (u, body, sig) => { seen.push(body); const r = await fetch(u + '/push', { method: 'POST', headers: { 'X-Sign': sig }, body }); if (!r.ok) throw new Error(r.status); return r.json(); }); mac.onChange(link.nudge);
  const h = { 'X-Gadget': '1' }, state = async () => (await fetch(url + '/state?k=k1')).json(), ev = e => fetch(base + '/event', { method: 'POST', headers: h, body: JSON.stringify(Object.assign({ session_id: 's', cwd: '/x/garden' }, e)) });
  await ev({ hook_event_name: 'UserPromptSubmit', prompt: 'Paint the fence a nice bright blue' });
  const a = await until(async () => (await state()).agents.find(x => x.n === 'garden')); assert.deepEqual([a.s, a.i, a.pic], ['work', 'web', 1]);
  const box = await (await fetch(`${url}/house?k=k1&id=${a.id}`)).json(); assert.equal(phone.open(conf.approveKey, box).goal, 'Paint the fence a nice bright blue');
  assert.equal(phone.open(conf.approveKey, await (await fetch(url + '/house?k=k1&id=duet')).json()).in[0].job, 'See the coast');
  await until(async () => (await fetch(`${url}/icon?k=k1&id=${a.id}`)).status === 200);
  await until(async () => { link.nudge(); const r = await (await fetch(base + '/health')).json(); return r.phoneSeenSecondsAgo !== null; });
  for (const d of ['deny', 'allow']) {
    const p = fetch(base + '/ask', { method: 'POST', headers: h, body: JSON.stringify({ session_id: 's', hook_event_name: 'PermissionRequest', tool_name: 'Bash', tool_input: { command: 'rm fence.txt' } }) }), q = await until(async () => (await state()).ask);
    const say = sig => fetch(`${url}/answer?k=k1&id=${q.id}&d=${d}&sig=${sig}`, { method: 'POST' });
    assert.equal(phone.open(conf.approveKey, q).text, 'command: rm fence.txt'); assert.equal((await say('0'.repeat(64))).status, 409, 'a made-up answer is refused by the Mac');
    await until(async () => (await state()).ask); assert.equal((await say(phone.answer(conf.approveKey, q.id, d))).status, 200);
    assert.equal((await (await p).json()).hookSpecificOutput.decision.behavior, d); await until(async () => !(await state()).ask);
  }
  assert.ok(!/fence|coast/.test(seen.join(''))); assert.ok(!seen.join('').includes(conf.approveKey));
  link.stop(); for (const s of [far, mac]) { s.closeAllConnections(); s.close(); }
});
test('the cluster refuses forged, repeated and oversized reports', async () => {
  let t = 1e12; const far = village.create({ key: 'k1', pushKey: PUSH }, () => t), url = await open(far), mk = x => JSON.stringify(Object.assign({ src: 'mac', t, agents: [{ id: 'a', k: 'code', n: 'x', s: 'work', a: 'run', t: 5 }, { id: 'b', p: 'a', k: 'helper', n: 'Plan', s: 'work', a: 'edit', t: 1 }], ask: { id: 'q' } }, x));
  const put = async (b, k) => (await fetch(url + '/push', { method: 'POST', headers: { 'X-Sign': village.sign(k || PUSH, b) }, body: b })).status, state = async () => (await fetch(url + '/state?k=k1')).json();
  const b = mk(); assert.equal(await put(b, 'wrong'), 403); assert.equal(await put(b), 200); assert.equal(await put(b), 400); assert.equal(await put(mk({ t: t - 200e3, src: 'other' })), 400); assert.equal(await put('junk'), 400); assert.equal(await put('x'.repeat(2e6 + 1)), 413);
  for (const p of ['/state', '/state?k=bad', '/house?id=a', '/icon?id=a']) assert.equal((await fetch(url + p)).status, 403); assert.equal((await fetch(url + '/health')).status, 200);
  assert.ok((await state()).ask); t += 60e3; const s = await state(); assert.deepEqual([s.agents.length, s.agents[0].s, s.agents[0].t, s.ask], [1, 'quiet', 65, undefined]); // the Mac went to sleep
  t += 4 * 3600e3; assert.equal((await state()).agents.length, 0); far.closeAllConnections(); far.close();
});
test('the reporter keeps trying other addresses', async () => {
  const tried = []; const l = uplink.start({ remote: ['http://a', 'http://b'], pushKey: PUSH }, { snapshot: () => ({ agents: [] }), phoneSeen: () => {}, answer: () => false }, async u => { tried.push(u); throw new Error('down'); });
  l.nudge(); await until(() => tried.length > 1); l.stop(); assert.deepEqual(tried.slice(0, 2), ['http://a', 'http://b']);
});
test('Muse can only say what she is doing', async () => {
  let t = 1e12; const far = village.create({ key: 'k1', pushKey: PUSH, museKey: 'm1' }, () => t), url = await open(far), say = async (b, k) => (await fetch(url + '/muse', { method: 'POST', headers: { Authorization: 'Bearer ' + (k || 'm1') }, body: typeof b === 'string' ? b : JSON.stringify(b) })).status, her = async () => (await (await fetch(url + '/state?k=k1')).json()).agents.find(a => a.n === 'Muse');
  assert.equal((await her()).s, 'idle'); assert.equal(await say({ state: 'working' }, 'bad'), 403); assert.equal(await say('junk'), 400); for (const s of ['constructor', 'hacked', null]) assert.equal(await say({ state: s }), 400);
  assert.equal(await say({ state: 'working', activity: 'web', secret: 'fence' }), 204); let h = await her(); assert.deepEqual([h.s, h.a], ['work', 'web']); assert.ok(!JSON.stringify(h).includes('fence'));
  t += 21 * 60e3; assert.equal((await her()).s, 'quiet'); await say({ state: 'question' }); assert.equal((await her()).a, 'question'); await say({ state: 'done' }); assert.equal((await her()).s, 'done'); t += 6 * 60e3; assert.equal((await her()).s, 'idle');
  assert.equal((await fetch(url + '/state?k=m1')).status, 403, 'her key opens nothing else'); far.closeAllConnections(); far.close();
  const none = village.create({ key: 'k1', pushKey: PUSH }), u2 = await open(none); assert.equal((await fetch(u2 + '/muse', { method: 'POST' })).status, 403); assert.equal((await (await fetch(u2 + '/state?k=k1')).json()).agents.length, 0); none.closeAllConnections(); none.close();
});
test('OpenCode looks like Qwen only while it uses Qwen', () => {
  const w = new World(), go = (m, x) => w.event(Object.assign({ who: 'opencode', session_id: 'o', cwd: '/a/app', hook_event_name: 'Thinking' }, m && { model: m }, x)), a = () => w.view().agents;
  go(); assert.equal(a()[0].w, 'opencode'); go('qwen4-35b-a3b'); go(null, { agent_id: 'h', agent_type: 'explore' }); assert.deepEqual(a().map(x => x.w), ['qwen', 'qwen']); go('gemma-4'); assert.equal(a()[0].w, 'opencode');
  w.event({ session_id: 'c', cwd: '/a/b', hook_event_name: 'SessionStart' }); assert.equal(a().slice(-1)[0].w, undefined);
});
test('Hermes can only say what he is doing, from several places at once', async () => {
  let t = 1e12; const far = village.create({ key: 'k1', pushKey: PUSH, museKey: 'm1', hermesKey: 'h1', hermesName: 'Herman' }, () => t), url = await open(far), him = async () => { const a = (await (await fetch(url + '/state?k=k1')).json()).agents.find(x => x.id === 'hermes'); return [a.s, a.a]; };
  const say = async (b, k, p) => (await fetch(url + (p || '/hermes'), { method: 'POST', headers: { Authorization: 'Bearer ' + (k || 'h1') }, body: typeof b === 'string' ? b : JSON.stringify(b) })).status;
  assert.deepEqual(await him(), ['quiet', 'rest'], 'silent until he reports'); assert.equal(await say({ from: 'a', state: 'working' }, 'm1'), 403); assert.equal(await say({ state: 'working' }, 'h1', '/muse'), 403); assert.equal((await fetch(url + '/state?k=h1')).status, 403);
  for (const b of ['junk', 'null', { state: 'working' }, { from: 'a b', state: 'working' }, { from: 'a', state: 'constructor' }]) assert.equal(await say(b), 400);
  await say({ from: 'a', state: 'resting' }); assert.deepEqual(await him(), ['idle', 'rest']);
  assert.equal(await say({ from: 'a', state: 'working', activity: 'web', prompt: 'fence' }), 204); assert.deepEqual(await him(), ['work', 'web']); assert.ok(!(await (await fetch(url + '/state?k=k1')).text()).includes('fence'));
  await say({ from: 'b', state: 'working', activity: 'edit' }); await say({ from: 'b', state: 'done' }); assert.deepEqual(await him(), ['work', 'web'], 'one chat finishing is not all of them');
  await say({ from: 'b', state: 'question' }); assert.deepEqual(await him(), ['ask', 'question']); await say({ from: 'b', state: 'done' }); await say({ from: 'a', state: 'done' }); assert.deepEqual(await him(), ['done', 'rest']);
  for (let i = 0; i < 6; i++) { t += 60e3; await say({ from: 'a', state: 'done' }); } assert.deepEqual(await him(), ['idle', 'rest'], 'repeating done does not keep him celebrating');
  await say({ from: 'a', state: 'working' }); await say({ from: 'a', state: 'failed' }); assert.equal((await him())[0], 'error'); await say({ from: 'a', state: 'working' }); assert.equal((await him())[0], 'work');
  t += 4 * 60e3; assert.deepEqual(await him(), ['quiet', 'rest'], 'a process that died is not working'); far.closeAllConnections(); far.close();
});
test('the Hermes plugin sends states and nothing else', () => {
  const out = require('child_process').spawnSync('python3', [path.join(__dirname, 'hermes_plugin.py')], { encoding: 'utf8', timeout: 20000 }); assert.equal(out.status, 0, out.stdout + out.stderr);
});
test('Muse can do several things at once, and each task is a helper', async () => {
  let t = 1e12; const far = village.create({ key: 'k1', pushKey: PUSH, museKey: 'm1', museName: 'Anna' }, () => t), url = await open(far), say = async b => (await fetch(url + '/muse', { method: 'POST', headers: { Authorization: 'Bearer m1' }, body: JSON.stringify(b) })).status, all = async () => (await (await fetch(url + '/state?k=k1')).json()).agents, brief = async () => (await all()).map(a => [a.n, a.s, a.a].join(' '));
  assert.equal(await say({ state: 'working', activity: 'web', task: 'fence-secret' }), 204); await say({ state: 'working', activity: 'read', task: 'b' }); await say({ state: 'done' });
  assert.deepEqual(await brief(), ['Anna done rest', 'Anna 1 work web', 'Anna 2 work read'], 'finishing her reply leaves her tasks working'); const l = await all(); assert.deepEqual([l[1].k, l[1].p, l[1].w], ['helper', 'museapp', 'museapp']); assert.ok(!JSON.stringify(l).includes('fence'));
  for (const task of ['', 'a b', 5, null, {}, 'x'.repeat(65)]) assert.equal(await say({ state: 'working', task }), 400); assert.equal(await say({ state: 'junk', task: 'a' }), 400);
  await say({ state: 'done', task: 'fence-secret' }); assert.equal((await all())[1].s, 'done'); t += 6 * 60e3; assert.deepEqual(await brief(), ['Anna idle rest', 'Anna 2 work read']); await say({ state: 'question', task: 'c' }); assert.equal((await brief())[2], 'Anna 1 ask question'); await say({ state: 'resting', task: 'c' }); assert.equal((await all()).length, 2);
  await say({ state: 'working' }); t += 15 * 60e3; assert.equal((await all())[1].s, 'quiet'); t += 6 * 60e3; assert.equal((await all())[0].s, 'quiet'); await say({ state: 'working', task: 'b' }); assert.deepEqual((await all()).map(a => a.s), ['work', 'work']); t += 61 * 60e3; assert.equal((await all()).length, 1);
  await say({ state: 'done', task: 'never-seen' }); assert.equal((await all()).length, 1); for (let i = 0; i < 12; i++) assert.equal(await say({ state: 'working', task: 't' + i }), 204); assert.equal(await say({ state: 'working', task: 'more' }), 400); await say({ state: 'done', task: 't3' }); assert.equal(await say({ state: 'working', task: 'more' }), 204); assert.equal((await all()).length, 13);
  far.closeAllConnections(); far.close();
});
