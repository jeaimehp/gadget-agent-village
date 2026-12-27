#!/bin/bash
# Opens the village in this Mac's browser. The key travels after the #, which browsers never send anywhere.
D="$(cd "$(dirname "$0")/.." && pwd)"; U=$(cd "$D" && node -e 'const {config}=require("./server/server"),c=config();console.log("http://127.0.0.1:"+(c.port||8787)+"/#"+require("./server/web").webKey(c))') || exit 1
curl -sf -m 3 -o /dev/null "${U%%#*}" || { echo "The village server isn't running, or needs a restart: bash tools/service.sh install"; exit 1; }
open "$U" && echo "Opened. After this first time, you can bookmark ${U%%#*}"
