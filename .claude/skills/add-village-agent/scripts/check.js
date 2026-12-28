#!/usr/bin/env node
'use strict';
// Everything to check before installing or committing, side by side. Changes nothing.
const fs = require('fs'), os = require('os'), path = require('path'), { execFile, execFileSync } = require('child_process'), ROOT = path.resolve(fs.realpathSync(__dirname), '../../../..');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8'), git = (...a) => execFileSync('git', a, { cwd: ROOT, encoding: 'utf8', maxBuffer: 1e8 }); let failed = false;
const say = (ok, what, more) => { more = ok ? '' : more; return tell(ok, what, more); }, tell = (ok, what, more) => { if (!ok) failed = true; console.log((ok ? 'ok    ' : 'FAIL  ') + what + (more ? ': ' + more : '')); };
const run = (what, cmd, args) => new Promise(r => execFile(cmd, args, { cwd: ROOT, timeout: 58000 }, (e, o, x) => { say(!e, what, e ? (o + x).split('\n').filter(l => /^not ok|Error|FAIL|different/.test(l.trim())).slice(0, 5).join(' | ') || e.message.slice(0, 200) : ''); r(); }));
const ART = `
import io,subprocess
from PIL import Image,ImageChops
for n in ('sprites','signs','world','room','letters'):
    f='phone/img/%s.png'%n; old=Image.open(io.BytesIO(subprocess.run(['git','show','HEAD:'+f],capture_output=True,check=True).stdout)).convert('RGBA'); new=Image.open(f).convert('RGBA')
    if new.width<old.width or new.height<old.height or ImageChops.difference(old,new.crop((0,0)+old.size)).getbbox(alpha_only=False): raise SystemExit('FAIL '+n+' is different')
`;
(async () => {
  const js = read('phone/app.js').replace(/\/\/.*$/gm, '').replace(/'(?:\\.|[^'\\])*'/g, "''"); say(!/=>|`|\b(let|const|class)\s/.test(js), 'the phone app uses only old JavaScript');
  say(['app.js', 'img/sprites.png', 'img/signs.png'].every(f => fs.readFileSync(path.join(ROOT, 'phone', f)).equals(fs.readFileSync(path.join(ROOT, 'docs/demo', f)))), 'the website demo matches the app', 'tools/build-site.sh updates it');
  const untracked = git('ls-files', '--others', '--exclude-standard').split('\n').filter(Boolean), added = git('diff', 'HEAD').split('\n').filter(l => /^\+(?!\+\+)/.test(l)).join('\n') + untracked.filter(f => !/\.(png|ttf|woff2)$|OFL\.txt$/.test(f)).map(f => '\n' + read(f)).join('');
  let keys = []; try { const c = JSON.parse(fs.readFileSync(path.join(os.homedir(), '.config/claude-palmpre-gadget/config.json'))); keys = Object.keys(c).filter(k => /key$/i.test(k)).map(k => c[k]); } catch (e) { /* no config on this machine */ }
  say(!keys.some(k => k && added.includes(k)), 'no village keys in the changes');
  const priv = [...new Set(added.match(/\b(?:192\.168|10\.\d+|172\.(?:1[6-9]|2\d|3[01]))\.\d+\.\d+\b|\/Users\/\w+|\b[\w.+-]+@[\w-]+\.\w+|\b[\w-]+\.ts\.net\b/g) || [])].filter(x => !/^192\.168\.1\.50$|noreply|@example\.com$|^YOUR-TAILNET/.test(x)), host = os.hostname().split('.')[0]; if (host.length > 4 && added.includes(host)) priv.push(host);
  say(!priv.length, 'no private details in the changes', priv.join(', '));
  await Promise.all([run('older art is unchanged', 'python3', ['-c', ART]), run('tests', process.execPath, ['--test', ...fs.readdirSync(path.join(ROOT, 'test')).filter(f => f.endsWith('.test.js')).map(f => 'test/' + f)]), run('buttons in Chrome', process.execPath, ['test/tap.e2e.js']), run('the browser village in Chrome', process.execPath, ['test/web.e2e.js'])]);
  process.exit(failed ? 1 : 0);
})();
