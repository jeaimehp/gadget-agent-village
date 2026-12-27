---
name: add-village-agent
description: Add a new AI agent to Claude Village, the pixel village on the Palm Pre (claude-palmpre-gadget), with its own character, house label, helpers and live status. Use when the user wants another coding agent, assistant or model to show up in the village or on the Pre, wants one to have its own sprite or icon, or asks why an agent they use isn't in the village.
---

# Add an agent to the village

The repo is the folder three levels above this file (resolve the symlink first). Run everything from there. `PICKUPANDGO.md` has the
project's state and gotchas. The code is the source of truth if this file disagrees with it.

Tools, in `.claude/skills/add-village-agent/scripts/`:

| Tool | What it does |
|---|---|
| `sprite.py` | Turns two small drawings into all 22 poses |
| `add.js` | Wires the character into the art, the phone app and the server |
| `preview.js` | One picture of every pose, the village and the house |
| `capture.js` | Shows what the agent's hooks really send, without the contents |
| `watch.js` | Who is in the real village now, and whether a request is waiting |
| `check.js` | Every test and check, side by side |

## 1. Find out what it is

An agent may also load Claude Code's hooks by itself and show up as a Claude (`isCursor()` in `server/others.js`).
First check whether it's already supported: `WHO` in `server/others.js` and the README's neighbors table. If so,
`node hooks/install-others.js NAME` and a restart of that agent may be all it needs.

| It is | Way in | Copy from |
|---|---|---|
| A tool on the Mac with Claude-style hooks | hook config | `codex` in `hooks/install-others.js` |
| A tool on the Mac with its own hook format | hook config plus a translator | `agy` in both files |
| A tool on the Mac with plugins, no hooks | a plugin | `hooks/opencode-village.js` |
| A supported tool using another model | a new look only | `look()` in `server/state.js` (`qwen`) |
| An app in the cloud | it reports for itself | `/muse` in `server/village.js` |
| An agent on a server, maybe with several processes | a plugin there that reports for it | `/hermes` in `server/village.js` and `hooks/hermes-village` |

Read the agent's current official docs for its hooks or plugins, and check the installed version (`NAME --version`). Don't guess
event names. If it has no way to report, say so. Never invent a status for it.

The cloud way needs the homelab server and a private HTTPS address, and **`village.js` has a route each for Muse and Hermes, nothing general**.
Another one means extending it: a key, id, look and name for each. It also means updating the cluster's own copy and Secret,
which is a deployment, so ask first.

## 2. Draw it

Characters are original fan art *in the spirit of* a logo, not copies of it, and match the others: chunky, dark outline, readable at 40 px.
Pick a short lowercase NAME. It's the same everywhere below.

1. Look at the real logo and the neighbors (`docs/images/neighbors.png`) first. Turn the logo's shape into a body with a face, arms and legs.
   A logo with feet isn't a character yet.
2. `python3 .claude/skills/add-village-agent/scripts/sprite.py --example > tools/art/NAME.json`, edit the two drawings and colors, then `python3 .claude/skills/add-village-agent/scripts/sprite.py NAME`.
   The tool adds the arms, legs, outline and poses.
3. If the user or the agent supplies art, use it as is. `tools/art/NAME-sprite.png` must be 220x40: the agent on top, its smaller helper below, 11 poses of 20x20 each, in the
   order `stand walk1 walk2 work1 work2 wave1 wave2 sleep1 sleep2 dizzy jump`, with no half-transparent pixels.
4. `node .claude/skills/add-village-agent/scripts/add.js NAME "Label"`. Add `--look` if it's only a new look for a supported tool, then make `look()` in `server/state.js` return NAME.
   Use `--redraw` to give a current neighbor a new character.
5. `node .claude/skills/add-village-agent/scripts/preview.js NAME /absolute/path/preview.png`, and **look at the picture**. Nothing cut off? Do walking and waving read clearly? Could it be mistaken for a neighbor?
   Show the user and let them react before going on. To redraw, repeat 2, then `python3 tools/make_art.py`.

If you edit `phone/app.js`, it runs JavaScript from 2010: `var`, no arrow functions, no template strings.

## 3. Connect it

Skip this for a new look.

1. `hooks/install-others.js`: add it to `DO`. Adding twice must not duplicate, `--remove` must undo it, and other people's hooks stay put.
2. **See what it really sends** before writing a translator. Install the hooks, run `node .claude/skills/add-village-agent/scripts/capture.js 60`, and start the agent with `GADGET_PORT=8799 AGENT` from an empty temp
   folder. Give it a harmless prompt that uses a tool.
3. `server/others.js`: add its tool names to `NAMES` if they're new. If its events differ, translate them into the ones `World.event` handles in `server/state.js`: `UserPromptSubmit`,
   `PreToolUse`, `PostToolUse`, `PermissionRequest`, `SubagentStart`, `SubagentStop`, `Stop`, `StopFailure`, `Interrupt`, `SessionEnd`.
4. A plugin also sends `pid: process.pid`, so closing the program clears a question it left behind.

Rules for hooks and plugins:
- **Never slow down or block the agent.** Short timeout, in the background if it can, always exit 0. Before using a before-tool hook, find out
  what the agent does with an empty answer. Antigravity takes it as a no, so it has none.
- Send events only to `127.0.0.1`. Don't add prompts, file contents or commands to what `view()` returns. That part crosses the Wi-Fi unencrypted.
- The OK and No buttons are for Claude Code only. Others show that they need the user.

## 4. Test it

Add to `test/state.test.js`: its real event shapes giving the right states, and its installer adding, repeating and removing cleanly (`VILLAGE_HOME` points it at a temp folder).
Then run `bash tools/build-site.sh` and `node .claude/skills/add-village-agent/scripts/check.js`. Fix every FAIL. The project folder must be named `claude-palmpre-gadget`, because the installers find their own hooks by that name.

## 5. Move it in

Restarting the server drops any permission request waiting on the phone, so run `node .claude/skills/add-village-agent/scripts/watch.js` first. Never answer a real request yourself.

```
bash tools/service.sh install          # the Mac's server
bash tools/deploy.sh                   # the phone, plugged in by USB
node hooks/install-others.js NAME      # backs up the agent's settings first
```

Use `bash`, because these scripts break when sourced from zsh. Tell the user to restart the agent, and about any approval it wants (Codex needs `/hooks`).

Then try the **real agent**: give it a tiny harmless prompt from an empty temp folder, with `node .claude/skills/add-village-agent/scripts/watch.js 60` running beside it, and take a phone screenshot (`bash tools/snap.sh FILE.png`) while it works and after it finishes. Agents save things: `--model` changed Cursor's default, and starting it upgraded it to Grok Build. Copy its settings first and compare after. If you can't run it, say it's
untested, in the README too. Check the ending: a reply that ends in a question mark shows as a question, and `OFFER` in `server/state.js` lists the polite sign-offs that don't count.

## 6. Write it down

- README: the neighbors table, with its limits, and the install command.
- `docs/index.html`: the neighbors paragraph. Add the character to `docs/images/neighbors.png` and update its alt text.
- `bash tools/build-site.sh` copies the app into the website's demo.
- `PICKUPANDGO.md`: anything surprising, and what's still untested.

Commit or push only when the user asks. The repo is public, so run `node .claude/skills/add-village-agent/scripts/check.js` again first and read the diff yourself. End by telling the user what
they'll see, what you tested, what you didn't, and anything they need to do.
