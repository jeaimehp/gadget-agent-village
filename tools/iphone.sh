#!/bin/bash
# The village on your iPhone, over your own Tailscale network. Usage: tools/iphone.sh on | link | off
D="$(cd "$(dirname "$0")/.." && pwd)"; cd "$D" || exit 1
command -v tailscale >/dev/null || { echo "Install Tailscale first: https://tailscale.com"; exit 1; }
save() { node -e 'const {config,CONF}=require("./server/server"),fs=require("fs"),c=config(),[h,d]=process.argv.slice(1);if(h){c.webHost=h;c.webDevices=JSON.parse(d)}else{delete c.webHost;delete c.webDevices}fs.writeFileSync(CONF+".new",JSON.stringify(c,null,2)+"\n",{mode:0o600});fs.renameSync(CONF+".new",CONF)' "$@"; }
port() { node -p 'require("./server/server").config().port||8787'; }
link() { node -e 'const c=require("./server/server").config();if(!c.webHost){console.error("Not turned on yet: bash tools/iphone.sh on");process.exit(1)}process.stdout.write("https://"+c.webHost+"/#"+require("./server/web").webKey(c))'; }
copy() { local l; l=$(link) || exit 1; printf %s "$l" | pbcopy; echo "Copied the private link for ${l%%#*} - paste it into Safari on your iPhone, then Share > Add to Home Screen."; }
case "$1" in
on) P=$(port) || exit 1
  H=$(tailscale status --json | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{const d=JSON.parse(s);console.log((d.CertDomains||[])[0]||"")})')
  # Your own phones, tablets and computers get in without the key. Servers and cloud agents on the same account don't.
  MINE=$(tailscale status --json | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{const d=JSON.parse(s),me=d.Self.UserID;console.log(JSON.stringify([d.Self,...Object.values(d.Peer||{})].filter(p=>p.UserID===me&&!(p.Tags||[]).length&&/^(iOS|macOS|android|windows)$/i.test(p.OS)).flatMap(p=>p.TailscaleIPs||[])))})')
  [ -n "$H" ] || { echo "Connect Tailscale, and turn on MagicDNS and HTTPS certificates in its DNS settings."; exit 1; }
  NOW=$(tailscale serve status 2>&1); case "$NOW" in *"No serve config"*|*"127.0.0.1:$P"*) ;; *) echo "Tailscale Serve is already used for something else, so nothing was changed:"; echo "$NOW"; exit 1;; esac
  # The server learns to tell forwarded requests apart before the address opens.
  save "$H" "$MINE" && bash tools/service.sh install && curl -sf -m 3 -o /dev/null "http://127.0.0.1:$P/health" || { echo "The village server didn't start, so the address stays closed."; exit 1; }
  [ "$(curl -s -m 3 -o /dev/null -w '%{http_code}' -H 'X-Forwarded-For: test' "http://127.0.0.1:$P/health")" = 404 ] || { echo "The running server is an old one, so the address stays closed."; exit 1; }
  tailscale serve --bg --https=443 "http://127.0.0.1:$P" && copy;;
link) copy;;
off) tailscale serve --https=443 off; save "" && bash tools/service.sh install && echo "Closed.";;
*) echo "Usage: $0 on | link | off"; exit 1;; esac
