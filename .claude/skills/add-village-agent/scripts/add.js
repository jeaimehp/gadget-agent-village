#!/usr/bin/env node
'use strict';
// Wires a new character into the art, the phone app and, for a tool with hooks, the server. Its hooks still need writing.
//   add.js NAME "Label"           a new agent
//   add.js NAME "Label" --look    only a new look for one that's already here, such as another model
//   add.js NAME "Label" --redraw  a new character for a neighbor that has one
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process'), ROOT = path.resolve(fs.realpathSync(__dirname), '../../../..');
const redraw = process.argv.includes('--redraw'), look = redraw || process.argv.includes('--look'), [name, label] = process.argv.slice(2).filter(a => a !== '--look' && a !== '--redraw'), die = m => { console.error('add.js: ' + m); process.exit(1); };
if (!/^[a-z]{2,16}$/.test(name || '') || !/^[\w .,+&()-]{1,22}$/.test(label || '')) die('usage: add.js NAME "Label" [--look | --redraw]. NAME is lowercase letters, the label at most 22 plain characters.');
const files = {}, read = f => files[f] = files[f] || fs.readFileSync(path.join(ROOT, f), 'utf8'), swap = (f, re, fn) => { const s = read(f); if (!re.test(s)) die('could not find ' + re + ' in ' + f + '. Edit it by hand.'); files[f] = s.replace(re, fn); };
const art = name + '-sprite.png', png = path.join(ROOT, 'tools/art', art); if (!fs.existsSync(png)) die('draw tools/art/' + art + ' first (sprite.py)'); const h = fs.readFileSync(png); if (h.readUInt32BE(16) !== 220 || h.readUInt32BE(20) !== 40) die(art + ' must be 220x40');
const have = new RegExp('[{,] *' + name + ': \\[').test(/var GUEST = .*/.exec(read('phone/app.js'))[0]); if (redraw && (!have || read('tools/make_art.py').includes("'" + art + "'"))) die(have ? 'its art is already in STRIPS. Run tools/make_art.py' : name + ' has no character yet');
if (!redraw && new RegExp('[{,] *' + name + ':').test(/var GUEST = .*/.exec(read('phone/app.js'))[0]) || !redraw && new RegExp('[{,] *' + name + ':').test(/const WHO = .*/.exec(read('server/others.js'))[0])) die(name + ' is already in the village');
let row; swap('tools/make_art.py', /^STRIPS = \[(.*)\]$/m, (m, l) => { row = 20 + 2 * (l.match(/'[^']+'/g) || []).length; return `STRIPS = [${l ? l + ', ' : ''}'${art}']`; });
if (redraw) for (const f of ['phone/app.js', 'web/app.js']) swap(f, new RegExp(`([{,] *${name}: )\\[[^\\]]*\\]`), (m, a) => `${a}[${row}, '${label}', ${row + 1}]`);
else for (const f of ['phone/app.js', 'web/app.js']) swap(f, /((?:var|const) GUEST = \{.*?)( \};)/, (m, a, b) => `${a}, ${name}: [${row}, '${label}', ${row + 1}]${b}`);
if (!look) swap('server/others.js', /(const WHO = \{.*?)( \};)/, (m, a, b) => `${a}, ${name}: '${label}'${b}`);
for (const f in files) fs.writeFileSync(path.join(ROOT, f), files[f]); execFileSync('python3', [path.join(ROOT, 'tools/make_art.py')], { stdio: 'inherit' });
console.log(`${label} has rows ${row} and ${row + 1}. Still to do by hand: ` + (redraw ? 'check older mentions of it' : look ? 'look() in server/state.js' : 'its hooks in hooks/install-others.js, any translation in server/others.js') + ', tests and docs.');
