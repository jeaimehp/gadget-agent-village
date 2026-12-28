# Pick up and go

Start here to continue the project, whether you're me or Claude.

## Where it stands
**Working, December 23, 2026.** Since December 27 the phone's server runs on my home Kubernetes cluster, and the Mac reports to it. The village runs on the Palm Pre Plus over Wi-Fi with live Claude Code status, house interiors, project signs and permission buttons.

## Check on it
```bash
tools/service.sh status              # phoneSeenSecondsAgo should be 0 to 2
node --test test/state.test.js       # 21 tests
node --test test/village.test.js     # 7 tests, the server-elsewhere setup
node test/tap.e2e.js                # taps the permission buttons in Chrome
node --test test/web.test.js         # 6 tests, the browser page's key and data
node test/web.e2e.js [FOLDER]        # the browser village at many sizes, with screenshots
tools/snap.sh /tmp/pre.png           # exact screenshot from the phone (USB plugged in)
```

## Change something
| To change | Edit | Then run |
|---|---|---|
| Art or characters | `tools/make_art.py` | `python3 tools/make_art.py`, `tools/deploy.sh` |
| How the village behaves | `phone/app.js` | `tools/deploy.sh` |
| What events mean | `server/state.js` | the tests, then `tools/service.sh install` |
| The website demo | nothing, it copies the app | `tools/build-site.sh`, commit, push |

Preview in a browser first: open `phone/index.html?demo`. Add `&at=22` to freeze a moment.

## What lives outside this repo
- `~/.config/claude-palmpre-gadget/config.json`: port and secret keys. Never commit it.
- `~/.config/claude-palmpre-gadget/duet.json`: the Duet project list, once there is one.
- `~/Library/LaunchAgents/com.jeaimehp.claudevillage.plist`: starts the server at login.
- `~/.claude/settings.json`: the hooks. The installer leaves a `.before-village-...` backup beside it.
- The phone backup and the Palm SDK sit in the folder above this one. The backup is personal, so keep it out of here.

## Two ways to run it
- **On the Mac only:** `server/server.js` does everything.
- **With a server elsewhere** (`remote` in the config): the phone talks to `server/village.js`, and `server/server.js` reports to it through `server/uplink.js`. Setup is in the README. My cluster's private repo holds its own copy of `village.js`, so copy it over after changing it here. The approve key never goes there.

## Adding an agent
The `add-village-agent` skill in `.claude/skills/` has the steps and the tools. `check.js` there runs every test and check at once.

## The browser village

`web/` is served by the Mac's server at `http://127.0.0.1:8787/`; `tools/web.sh` opens it with its key. The key is made from `approveKey`, but can't approve anything. Files are read on every request, so after editing `web/` just reload; `server/web.js` needs a server restart. `web/town.png` and `web/town.js` come from `tools/make_art.py`. The agent list (`GUEST`) is in both `phone/app.js` and `web/app.js`; a test checks they match. Muse and others who report to the cluster themselves reach the Mac in the cluster's answer to `/push` (`cloud`), so the cluster needs a `server/village.js` that sends it. **The copy running on the cluster also has code for Hermes that isn't in this repo yet (December 27, 2026), so don't overwrite it with this one.**

The village was called Claude Village until December 27, 2026. The repo and web address changed from `claude-palmpre-gadget` to `gadget-agent-village` the same day. The app id, login service, log, hook files and `~/.config/claude-palmpre-gadget` keep their old names on purpose: renaming them would break what's installed.

`tools/widget.sh install` builds `mac/main.swift` into `~/Applications/Agent Village.app`, a floating window around `/?widget`. It makes the page's key itself, like `webKey()` in `server/web.js`, so change both together. `VILLAGE_SHOT=/tmp/x.png` before the app's binary saves a picture and quits.

`tools/iphone.sh on` opens the same page to Je'aime's own devices through Tailscale Serve. It saves `webHost` and `webDevices` (the Tailscale addresses that need no key) in the config and restarts the server. Forwarded requests arrive from 127.0.0.1, so `server/server.js` spots them by their proxy headers and allows only the browser page.

`docs/guide.html` explains everything for people who don't write software. Its homelab diagrams, also in the README, come from `tools/make_diagrams.py`.

`docs/story.html` is Je'aime's article, "Old Phone, New Intelligence". It's written for non-technical readers at about a 12th-grade level. Its pictures are in `docs/images/story/`, made from the originals in `~/palm/article-assets` (not in this repo).

The website is plain HTML with one stylesheet, `docs/style.css`. Its village pictures and `share.png` come from `tools/make_site_art.py`, which only reads the finished art, so run it after `make_art.py`. Fonts are Hind and Press Start 2P, both under the Open Font License. Don't use the Pre's own Prelude font: its license doesn't allow it on websites. When a page changes, update `lastmod` in `docs/sitemap.xml`. Crawlers only read `robots.txt` from the top of jeaimehpc.com, which is the `jeaimehp.github.io` repo.

## Things that bit us
- **Hermes Agent 1.1 runs command-line chats inside its gateway**, so a throwaway `HERMES_HOME` can't chat. To test the plugin alone, run `AIAgent` from Python with that home.
- **Cursor's `agent` turned into Grok Build**, which runs `~/.claude/settings.json` hooks by default. `isCursor()` in `server/others.js` keeps it from showing up as a Claude. Its `--model` flag saves the model as your default.
- **The project folder must be named `gadget-agent-village` or `claude-palmpre-gadget`** (its name until December 27, 2026, and still the folder on this Mac). The installers recognize their own hooks by it.
- **macOS blocks Node from the home network** ("no route to host"), but not Apple's `curl`. The reporter uses curl for that reason.
- **webOS 1.4.5 ignores web fonts.** The lettering is a picture (`letters.png`).
- **No WebSockets.** The app asks once a second instead.
- **Apps can't read `/tmp`.** Over USB, messages go through an app relaunch, which needs no files.
- **`luna-send` prints nothing when run from a script** unless you add `</dev/null`.
- **Checking a backup too soon only checks the Mac's memory.** Remount the phone first, then compare.
- **The webcam sees a white screen** on auto exposure. For good photos, set the phone's brightness to 10 (normal is 40), set the webcam's exposure and gain by hand, and combine a dark shot of the screen with a brighter one of the phone.

## Not done yet
- [ ] Cursor's agent (Grok Build) shows up and works. Still to see with the real one: a permission prompt, an interrupted turn, and helpers.
- [ ] Muse: her background tasks (`task` in `/muse`) show up as helpers. Tested with made-up reports only. She has to add `task` to her skill.
- [ ] Hermes: his helpers don't show up, and a real approval or question from him hasn't been seen on the phone yet.
- [ ] Homelab server: a node going down, and a server restart.
- [ ] **First real OK with a finger.** "No" was tested with a real Claude session. OK was only tested on made-up requests, on purpose.
- [ ] Confirm the Mac's own permission question stays up while the phone is asking.
- [ ] **Codex:** open `codex`, type `/hooks` and OK the village hooks, then check it moves in. Not tested with a real session.
- [ ] **Muse Code:** the `muse` command wasn't installed here. After installing it, run `node hooks/install-others.js muse`. Not tested with the real tool.
- [ ] Overnight run: does the screen stay on, and how warm does it get?
- [ ] Claude Duet status. There was no official way to read it as of December 2026, so `tools/duet.js` keeps a list by hand.
- [ ] Test with lots of real sessions at once. 20 pretend agents ran fine at about 11 frames a second.
- [ ] Swiping and tapping, tried by an actual finger.
- [ ] Maybe: answer multiple-choice questions from the phone.

## Log
**December 23, 2026**
1. Found the phone on USB: a Palm Pre Plus. Turned on USB Drive and backed up 3,593 files. The first check was reading the Mac's cache, so it was redone against the phone. All matched.
2. Turned on Developer Mode, installed the webOS SDK Redux driver, read the phone: webOS 1.4.5.1.
3. Test app: 8 moving squares at 47 to 50 frames a second. Messages over USB failed at first, then worked two ways.
4. Joined Wi-Fi from the Mac, since the phone's keyboard doesn't work well.
5. Built the server, hooks and tests. First village drawn.
6. Restyled it like a handheld monster game. Put it on the phone. The session building the village walked into it.
7. Redrew the characters after the Claude Code mascot. Wizard cap out, headset in.
8. Pulled the plug on the server: the phone went dark, then recovered by itself.
9. Wrote the docs and the website, and published them.
10. Permission requests on the phone: encrypted, signed, two taps for OK.
11. Duet projects from a hand-kept list.
12. House interiors with goal, status and helpers. A second real session moved in during testing.
13. Favicons and project drawings on the houses.
14. OpenCode, Codex, Antigravity and Muse Code as neighbors. Real OpenCode (local Qwen4) and Antigravity sessions showed up. My first Antigravity hook made it refuse its own tools, so it now only listens after a tool runs. Don't add a `PreToolUse` hook there.
