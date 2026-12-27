#!/usr/bin/env node
'use strict';
// Shows the shape of what an agent's hooks really send, without their contents. The real village hears nothing.
//   capture.js [seconds]      then, in another terminal:  GADGET_PORT=8799 AGENT
const http = require('http'), SAFE = /^(hook_?event_?name|tool_?name|name|type|agent_type|model|modelName|source|reason|terminationReason|notification_type|fullyIdle|invocationNum|is_error|local|status|subagent_type|composer_mode|failure_type|is_interrupt)$/i;
const shape = (v, k, d) => v === null ? 'null' : Array.isArray(v) ? '[' + (v.length ? shape(v[0], '', d + 1) : '') + '] x' + v.length : typeof v === 'object' ? (d > 3 ? '{...}' : '{ ' + Object.keys(v).map(x => x + ': ' + shape(v[x], x, d + 1)).join(', ') + ' }') : SAFE.test(k) && d < 3 && String(v).length < 60 ? JSON.stringify(v) : typeof v + (typeof v === 'string' ? '(' + v.length + ')' : '');
let n = 0; const s = http.createServer((q, r) => { let b = ''; q.on('data', d => { if (b.length < 8e6) b += d; }); q.on('end', () => { r.writeHead(204); r.end(); let e; try { e = JSON.parse(b); } catch (x) { return console.log('not JSON, ' + b.length + ' characters'); } console.log(++n + '. ' + q.url + '\n   ' + shape(e, '', 0)); }); });
s.on('error', e => { console.error('capture.js: ' + e.message); process.exit(1); });
s.listen(8799, '127.0.0.1', () => { console.log('Listening on 8799. Start the agent with GADGET_PORT=8799.'); setTimeout(() => { console.log(n + ' events'); process.exit(0); }, (+process.argv[2] || 60) * 1000); });
