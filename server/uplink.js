'use strict';
// Reports this Mac's village to a server somewhere else (server/village.js). Used when config.json has "remote" and "pushKey".
// Uses Apple's curl: macOS can block Node from the home network, but not curl.
const { execFile } = require('child_process'), os = require('os'), { sign } = require('./village');
function curl(url, body, sig) {
  return new Promise((ok, no) => { const p = execFile('/usr/bin/curl', ['-sf', '-m', '4', '--connect-timeout', '2', '-X', 'POST', '-H', 'Content-Type: application/json', '-H', 'X-Sign: ' + sig, '--data-binary', '@-', url + '/push'], { maxBuffer: 1e6 }, (e, out) => { if (e) return no(new Error('curl ' + e.code)); try { ok(JSON.parse(out)); } catch (x) { no(x); } }); p.stdin.on('error', () => {}); p.stdin.end(body); });
}
// source: { snapshot(withIcons), answer(id, d, sig), phoneSeen(msAgo) }
function start(conf, source, post) {
  let which = 0, busy = false, again = false, timer = null, last = 0, icons = true, results = {}, down = false, stopped = false; post = post || curl;
  async function go() {
    if (stopped) return; if (busy) { again = true; return; } busy = true; again = false; clearTimeout(timer); const sent = results; results = {}; let soon = false, snap;
    try {
      snap = source.snapshot(icons); last = Math.max(last + 1, Date.now());
      const body = JSON.stringify(Object.assign({ src: conf.name || os.hostname(), t: last, results: sent }, snap)), r = await post(conf.remote[which % conf.remote.length], body, sign(conf.pushKey, body));
      if (down) console.log('Village server is back'); down = false; icons = r.icons === true; soon = icons;
      if (typeof r.phone === 'number') source.phoneSeen(r.phone);
      if (source.cloud) source.cloud(r.cloud);
      for (const a of r.answers || []) { results[a.id] = source.answer(a.id, a.d, a.sig) === true; soon = true; }
    } catch (e) { which++; results = Object.assign(sent, results); if (!down) console.error('Village server not reached: ' + e.message); down = true; }
    busy = false; if (!stopped) timer = setTimeout(go, again || soon ? 50 : snap && snap.ask ? 1000 : down ? 3000 : 10000);
  }
  go(); let wait = null;
  return { nudge: () => { if (!wait) wait = setTimeout(() => { wait = null; go(); }, 250); }, stop: () => { stopped = true; clearTimeout(timer); clearTimeout(wait); } };
}
module.exports = { start };
