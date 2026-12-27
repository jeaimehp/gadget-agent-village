#!/usr/bin/env node
'use strict';
// Prints who is in the real village, and whether a permission request is waiting on the phone. Changes nothing.
//   watch.js            once
//   watch.js 40         every 2 seconds for 40 seconds, when something changes
const fs = require('fs'), os = require('os'), path = require('path'), { execFileSync } = require('child_process');
const c = JSON.parse(fs.readFileSync(path.join(process.env.GADGET_HOME || path.join(os.homedir(), '.config/claude-palmpre-gadget'), 'config.json'), 'utf8')), urls = c.remote && c.remote.length ? c.remote : ['http://127.0.0.1:' + (c.port || 8787)];
function look() { for (const u of urls) try { const r = JSON.parse(execFileSync('/usr/bin/curl', ['-sf', '-m', '4', '-K', '-'], { input: `url = "${u}/state?k=${c.key}"\n` })); return r.agents.map(a => `${a.k === 'helper' ? '  helper ' : ''}${a.w || 'claude'} ${a.n}: ${a.s}${a.s === 'work' || a.s === 'ask' ? ' (' + a.a + ')' : ''}`).join('\n') + '\nrequest waiting on the phone: ' + (r.ask ? 'YES, so do not restart anything yet' : 'no'); } catch (e) { /* try the next address */ } return 'The village server did not answer.'; }
const end = Date.now() + (+process.argv[2] || 0) * 1000; let last; (function go() { const t = look(); if (t !== last) console.log((last ? '\n' : '') + new Date().toTimeString().slice(0, 8) + '\n' + t); last = t; if (Date.now() < end) setTimeout(go, 2000); })();
