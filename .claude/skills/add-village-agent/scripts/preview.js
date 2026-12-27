#!/usr/bin/env node
'use strict';
// Shows one village agent in every pose, in the village and in its house, as a single PNG. Uses the real app with a made-up project on a throwaway server.
//   node preview.js NAME /absolute/path/preview.png
const { spawn } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path'), http = require('http');
const ROOT = path.resolve(fs.realpathSync(__dirname), '../../../..'), [who, out] = process.argv.slice(2), wait = ms => new Promise(r => setTimeout(r, ms));
if (!/^[a-z]+$/.test(who || '') || !out) { console.error('Usage: preview.js NAME /absolute/path/preview.png'); process.exit(1); }
const { create } = require(ROOT + '/server/server'), { World } = require(ROOT + '/server/state'), { WHO } = require(ROOT + '/server/others');
const app = fs.readFileSync(ROOT + '/phone/app.js', 'utf8'), guest = new Function('return ' + /var GUEST = (\{.*?\});/.exec(app)[1])()[who], sheet = fs.readFileSync(ROOT + '/phone/img/sprites.png'), rows = sheet.readUInt32BE(20) / 40;
const bad = []; if (!guest) bad.push('not in GUEST in phone/app.js'); else for (const r of [guest[0], guest[2] || guest[0] + 4]) if (who !== 'museapp' && r >= rows) bad.push(`row ${r} is past the end of sprites.png (${rows} rows). Run tools/make_art.py`);
if (bad.length) { console.error(who + ': ' + bad.join('; ')); process.exit(1); }
if (!Object.hasOwn(WHO, who)) console.log('Note: ' + who + ' is not in WHO in server/others.js. Fine for a look or a cloud app, wrong for a tool with hooks.');
(async () => {
  const conf = { key: 'k', approveKey: 'ab'.repeat(32), duetList: [] }, w = new World(), s = create(conf, w), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'preview-')); let final = '';
  const go = (name, more) => w.event(Object.assign({ who, session_id: 'p', cwd: '/made-up/demo-project', hook_event_name: name }, more));
  go('UserPromptSubmit', { prompt: 'Build a tiny weather page for the garden' }); go('PreToolUse', { tool_name: 'Edit', tool_input: { file_path: 'index.html' } }); go('SubagentStart', { agent_id: 'h', agent_type: 'helper' });
  await new Promise(r => s.listen(0, '127.0.0.1', r));
  const web = http.createServer((q, r) => {
    const p = q.url.split('?')[0]; if (p === '/final') { r.setHeader('Content-Type', 'text/html'); return r.end(final); } if (p === '/config.js') return r.end(`var VILLAGE_CONFIG={urls:[''],key:'k',approveKey:'${conf.approveKey}'}`);
    if (/^\/(state|house|icon)$/.test(p)) { const x = http.request({ port: s.address().port, host: '127.0.0.1', path: q.url }, y => { r.writeHead(y.statusCode, y.headers); y.pipe(r); }); return q.pipe(x); }
    fs.readFile(path.join(ROOT, 'phone', p === '/' ? 'index.html' : path.normalize(p)), (e, d) => { if (e) r.statusCode = 404; r.end(d); });
  }); await new Promise(r => web.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${web.address().port}`, c = spawn(process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', ['--headless=new', '--remote-debugging-port=0', '--user-data-dir=' + dir, 'about:blank'], { stdio: 'ignore' });
  c.on('error', e => { console.error('Chrome did not start: ' + e.message); process.exit(1); }); const limit = setTimeout(() => { c.kill(); console.error('Timed out'); process.exit(1); }, 45000);
  try {
    const pf = path.join(dir, 'DevToolsActivePort'); for (let i = 0; i < 100 && !fs.existsSync(pf); i++) await wait(100); await wait(300);
    const tab = (await (await fetch(`http://127.0.0.1:${fs.readFileSync(pf, 'utf8').split('\n')[0]}/json`)).json()).find(t => t.type === 'page'), ws = new WebSocket(tab.webSocketDebuggerUrl), need = new Map(); let id = 0; await new Promise(r => { ws.onopen = r; });
    ws.onmessage = m => { const d = JSON.parse(m.data); if (need.has(d.id)) { need.get(d.id)(d.result); need.delete(d.id); } }; const cmd = (method, params) => new Promise(r => { need.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
    const size = (width, height) => cmd('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false }), shot = async () => (await cmd('Page.captureScreenshot', { format: 'png' })).data;
    await size(320, 480); await cmd('Page.navigate', { url: base + '/' }); await wait(6000); const work = await shot(); go('PermissionRequest', { tool_name: 'Bash' }); await wait(5000); const asks = await shot();
    for (const type of ['mousePressed', 'mouseReleased']) await cmd('Input.dispatchMouseEvent', { type, x: 50, y: 325, button: 'left', clickCount: 1 }); await wait(2500); const inside = await shot();
    const strip = r => `<div style="width:1320px;height:120px;background:url(/img/sprites.png) 0 -${r * 120}px/1320px auto;image-rendering:pixelated"></div>`, pic = d => `<img src="data:image/png;base64,${d}" style="margin-right:20px">`;
    final = `<body style="margin:20px;background:#80d078;width:1320px">${strip(guest[0])}${who === 'museapp' ? '' : strip(guest[2] || guest[0] + 4)}<div style="margin-top:20px">${pic(work)}${pic(asks)}${pic(inside)}</div>`;
    await size(1360, 800); await cmd('Page.navigate', { url: base + '/final' }); await wait(800); fs.writeFileSync(out, Buffer.from(await shot(), 'base64')); console.log('Saved ' + out);
  } finally { clearTimeout(limit); c.kill(); web.close(); web.closeAllConnections(); s.close(); s.closeAllConnections(); await wait(400); fs.rmSync(dir, { recursive: true, force: true }); }
})().catch(e => { console.error('Preview failed: ' + e.message); process.exit(1); });
