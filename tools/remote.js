#!/usr/bin/env node
'use strict';
// Points this Mac and the phone at a village server on another machine, or back at this Mac.
//   tools/remote.js secret              prints a Kubernetes Secret with the server's keys, for: | kubectl apply -f -
//   tools/remote.js env                 prints the same keys as an env file, for Docker or systemd
//   tools/remote.js muse                adds a key for the Muse app to those
//   tools/remote.js hermes              adds a key for Hermes Agent to those
//   tools/remote.js on http://IP:8788   uses that server. List several addresses if it has them.
//   tools/remote.js off                 goes back to this Mac
const fs = require('fs'), crypto = require('crypto'), path = require('path'), { config, CONF } = require('../server/server');
const [what, ...urls] = process.argv.slice(2), c = config(), next = '\nNow run:  tools/service.sh install  and then  tools/deploy.sh';
const save = () => { fs.writeFileSync(CONF + '.tmp', JSON.stringify(c, null, 2) + '\n', { mode: 0o600 }); fs.renameSync(CONF + '.tmp', CONF); };
const keys = () => { if (!c.pushKey) { c.pushKey = crypto.randomBytes(32).toString('hex'); save(); } return Object.entries({ VILLAGE_KEY: c.key, VILLAGE_PUSH_KEY: c.pushKey, VILLAGE_MUSE_KEY: c.museKey, VILLAGE_HERMES_KEY: c.hermesKey }).filter(k => k[1]); };
if (what === 'secret') console.log('apiVersion: v1\nkind: Secret\nmetadata:\n  name: village-keys\n  namespace: village\nstringData:\n' + keys().map(([k, v]) => `  ${k}: ${JSON.stringify(v)}`).join('\n'));
else if (what === 'env') console.log(keys().map(k => k.join('=')).join('\n'));
else if (what === 'muse') { if (!c.museKey) { c.museKey = crypto.randomBytes(24).toString('hex'); save(); } console.log('Muse has a key now: "museKey" in ' + CONF + '\nSend the keys to your server again, then restart it.'); }
else if (what === 'hermes') { if (!c.hermesKey) { c.hermesKey = crypto.randomBytes(24).toString('hex'); save(); } console.log('Hermes has a key now: "hermesKey" in ' + CONF + '\nSend the keys to your server again, then restart it.'); }
else if (what === 'on' && urls.length && urls.every(u => /^http:\/\/[\w.-]+(:\d+)?$/.test(u))) { keys(); c.remote = urls; save(); console.log('The village server is now ' + urls.join(', ') + next); }
else if (what === 'off') { delete c.remote; save(); console.log('The village server is this Mac again.' + next); }
else { console.log('Usage: tools/remote.js secret | env | muse | hermes | on http://IP:8788 [more addresses] | off'); process.exit(1); }
