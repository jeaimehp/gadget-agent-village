# Agent Village: a Palm Pre that shows what Claude is up to

I had an old Palm Pre Plus and a question: could it sit on my desk and show me what Claude Code is doing? Now it does. The phone runs a tiny pixel village, and every Claude agent on my Mac is a little character living in it. They walk to the library to read, the workshop to edit, and the forge to run commands. When one of them needs me, it stops, waves, and puts a big **?** over its head. If it only needs permission, I can tap OK right on the phone.

**Website and playable demo:** [jeaimehpc.com/gadget-agent-village](http://jeaimehpc.com/gadget-agent-village/)

**New to software?** [The plain-words guide](http://jeaimehpc.com/gadget-agent-village/guide.html) explains how it all works from the beginning.

<p align="center">
  <img src="docs/images/village.gif" alt="Animated: agents walking around the village, helpers heading out to work, and one asking a question" width="320">
  &nbsp;
  <img src="docs/images/photo-village.jpg" alt="Photo of the Palm Pre Plus running the village" width="300">
</p>

<sub>Left: the demo, with made-up project names. Right: the same demo on the real phone, photographed with a webcam. Two exposures are combined, one for the screen and one for the phone.</sub>

## Who lives here

![The cast: four sessions in different scarves, an explorer, a planner, a web researcher, a general helper, and Claude Duet](docs/images/cast.png)

| Character | Who it is |
|---|---|
| Orange, with a colored scarf | A Claude Code session. Each one gets a house with its project name on it |
| Small, brown hat | An Explore helper |
| Small, blue beret | A Plan helper |
| Small, purple headset | A web research helper |
| Small, yellow hard hat | Any other helper |
| Purple and teal | Claude Duet. It has a house, but no live status yet ([why](#what-about-claude-duet)) |

## What they're doing

| You see | It means |
|---|---|
| Library | Reading or searching files |
| Teal workshop with the pencil | Editing files, or planning |
| Forge | Running commands or using other tools |
| Tower | On the web |
| Out front of its own house with dots | Thinking, or leading a team of helpers |
| Waving with **?** and an orange frame | It has a question for you |
| Waving with **!** | It needs your permission |
| Confetti | Done |
| Napping by the campfire | Resting. It dozes off 5 minutes after finishing |
| Dizzy with an **x** | It hit an error |
| Dark screen, "Lost your Mac" | The phone can't reach the Mac, so it won't show you old news |

Swipe to see the other side of the village. Tap a character for its details, or tap a house to go inside.

| The village | Inside a house | Asking permission | Mac offline |
|---|---|---|---|
| ![The village with a sign on each house](docs/images/phone-village.png) | ![A room with the project's goal, status and four helpers](docs/images/phone-house.png) | ![A permission request with No and OK buttons](docs/images/phone-approve.png) | ![The village gone dark](docs/images/phone-offline.png) |

<sub>All four are exact screenshots saved by the Pre itself. The first three show the demo.</sub>

## Go inside

Tap a house and you're in the room. The board on the wall has the project's **goal** (your last real request) and its **status**, with the computer it's running on. Its helpers are all there, even the ones out working in the village. Tap one to find out what it was sent to do. Tap the doormat to leave.

## The neighbors

Claude isn't the only one who works here. These can move in too, each with its own character and helpers:

| Agent | Character | What to know |
|---|---|---|
| **OpenCode** | A little terminal with an antenna | Shows which model it's using. Mine runs Qwen4 on a computer at home, so its house says "at home." |
| **OpenCode with Qwen** | Three blue bars with a face, after the Qwen logo | Shows up by itself when OpenCode is using a Qwen model. |
| **Codex** (from ChatGPT) | A puffy lavender and blue cloud with `>_` for a face | Codex skips new hooks until you OK them. Open `codex` and type `/hooks`. Regular ChatGPT chats don't show up. |
| **Antigravity** | A rainbow arch, after its logo, that never touches the ground | It can't tell the village when it's waiting for permission. |
| **Cursor's agent** | A dark cube with the logo's white arrow for a face | The older version can't say when it's waiting for permission. The new one, Grok Build, should, but I haven't seen it ask yet. |
| **Muse Code** | A singer with a gold laurel wreath | This is Meta's coding tool, not the Muse app. Built from its docs. I haven't tried it with the real thing yet. |
| **Hermes Agent** | Curly dark hair, big headphones, a goatee and a white jacket | Runs on a server, not on the Mac, and reports for himself. He has [his own setup](#hermes-agent). |

```bash
node hooks/install-others.js opencode codex agy cursor muse     # only the ones you use
node hooks/install-others.js --remove codex
```

Restart the agent after adding it. The OK button on the phone is only for Claude Code. For the others, the phone shows you're needed and you answer on the Mac.

### Muse, the app

Muse, Meta's assistant app, lives in the cloud, so nothing on the Mac can see what she's doing. She has to say so herself. This needs Setup B, and a private HTTPS address she can reach, because she only sends saved keys over HTTPS. I use Tailscale for that.

1. Run `tools/remote.js muse`, then send the Secret and restart the deployment as in Setup B.
2. Give her an address. With the Tailscale operator on your cluster: `kubectl apply -f k8s/muse-tailscale.yaml`
3. Ask her to make a skill that sends this whenever she starts, changes, finishes, or needs you. Give her the key (`museKey` in your config) through her secure prompt, not the chat.

```
POST https://village.YOUR-TAILNET.ts.net/muse
Authorization: Bearer <her key>

{"state": "working", "activity": "web"}
```

`state` is `working`, `question`, `done` or `resting`. `activity` is `think`, `read`, `edit`, `run` or `web`. That's all she can send, and her key can't do anything else.

She can do several things at once. For each background task, she adds a `task`: any id she likes, up to 64 letters, numbers, dots, dashes, colons or underscores, the same one every time for that task.

```
{"state": "working", "activity": "web", "task": "a1"}
```

Each task gets its own character, "Muse 1," "Muse 2" and so on (or whatever `VILLAGE_MUSE_NAME` says), up to 12. Each number has its own color, scarf and hat, so you can tell them apart (`tools/muse_kids.py` makes them from her drawing). The id is never shown. `done` keeps it around for five minutes, and `resting` removes it right away. A task that hasn't reported for 20 minutes "went quiet," and after an hour it leaves. Without a `task`, she's talking about herself.

My Muse drew her own character. To use yours, replace `tools/art/muse-sprite.png` (11 frames of 20 x 20) and `muse-sign.png` (12 x 12), and run `python3 tools/make_art.py`.

### Hermes Agent

[Hermes Agent](https://github.com/NousResearch/hermes-agent) usually runs on a server, so he reports for himself too. This needs Setup B. No HTTPS address is needed if he runs in the same cluster.

1. Run `tools/remote.js hermes`, then send the Secret and restart the deployment as in Setup B. To call him something else, set `VILLAGE_HERMES_NAME`.
2. Copy `hooks/hermes-village` to `plugins/claude-village` in his Hermes home. Put this in a `config.json` beside it, readable only by him:
   `{"url": "http://village.village:8788/hermes", "key": "<hermesKey from your config>"}`
3. Add `claude-village` to `plugins.enabled` in his `config.yaml` and restart him.

He shows when he's thinking, reading, editing, on the web, running something, waiting for you, done, or stuck on an error. If he stops reporting for three minutes, he "went quiet." The plugin sends a state and an activity, never what it's about, and his key can't do anything else. His helpers don't show up yet, and you answer his questions where he asked them, not on the phone.

![The neighbors: a terminal, a blue cloud, a blue singer, a rainbow arch, Qwen in blue, a dark cube, and Hermes with curly hair and headphones](docs/images/neighbors.png)

<sub>I drew these characters for this project. They aren't official mascots.</sub>

## The signs on the houses

If the project has its own icon or a website, the house gets that favicon. The Mac looks for an icon file first, then a website in `package.json`, a `CNAME` file, or the GitHub repo's homepage. No icon? It gets a drawing of what kind of project it is: a globe for websites, a robot for hardware, a snake for Python, a book for documents, and so on.

## Open it in a browser

```bash
bash tools/web.sh
```

That opens the live village in this Mac's browser. After the first time, `http://127.0.0.1:8787/` works as a bookmark.

- The village grows as agents arrive: each session gets a house, and new streets appear when the lots run out. It shrinks again when they leave, and adjusts to the size of the window. If it's bigger than the window, drag or scroll.
- Click a house or a character to go inside, where you'll also see which computer and folder it's running in. **Who's here** lists everyone, with whoever needs you first. The tab's title tells you when someone is waiting.
- You can read a waiting permission request here, but you answer it on the Mac or the Pre.
- It only opens on the Mac that runs the agents, unless you [add your iPhone](#open-it-on-your-iphone). It has its own key, which can't approve anything.
- To see it with made-up agents, add `?demo` to the address, or `?demo=40` for a crowd.

## Keep it on your Mac's screen

```bash
bash tools/widget.sh install
```

That builds a small window with the live village in it, and puts it in `~/Applications`. You need Xcode or its command line tools (`xcode-select --install`).

- Drag it by its title. Resize it from an edge. It remembers where you left it.
- The house in the menu bar hides it, keeps it on top or down on the desktop, and opens it at login.
- It shows what the browser page shows, so it can't approve anything either.
- `bash tools/widget.sh remove` takes it away.

## Open it on your iPhone

You need [Tailscale](https://tailscale.com) on the Mac and the iPhone, signed in to the same account, with MagicDNS and HTTPS certificates turned on.

```bash
bash tools/iphone.sh on
```

That makes a private address only your Tailscale network can reach, and copies the link. Paste it into Safari on the iPhone, then use Share, **Add to Home Screen**.

- Your own iPhones, iPads, Macs and PCs on Tailscale also get in at the plain address, with no key, so you can link to it from a dashboard. Got a new device? Run `on` again. Servers and cloud agents on your account aren't let in this way.
- The copied link holds the village's viewing key, so don't share it. It can't approve anything.
- The Mac has to be awake, and Tailscale has to be connected on the iPhone.
- `bash tools/iphone.sh link` copies the link again. `bash tools/iphone.sh off` closes it.

## Say OK from the phone

When Claude Code needs permission, the phone shows the request with **No** and **OK** buttons. It's off unless you ask for it:

```bash
node hooks/install.js --approve
```

A tap on that phone lets Claude do something on your Mac, so I was picky:

- You see the whole request, word for word. A long one comes in pages, and OK only shows up on the last page. Past 12 pages there's no OK, and you answer on the Mac.
- OK takes two taps. No takes one. Neither works for the first second, so you can't hit it by accident.
- It only ever says yes to that one request. There's no "always allow."
- Requests are encrypted and answers are signed, with a key that goes to the phone over the USB cable.
- The usual question is meant to stay on the Mac too, so you can answer in either place.
- Keep the phone where you trust people. Anyone who can touch it can tap OK.
- The key also sits in a file on your Mac that programs running as you can read, so this is a convenience, not a security wall.

## How it works

```
Claude Code hooks  ->  village server on the Mac  ->  Wi-Fi  ->  app on the Pre
   (background)          (Node, no packages)       (or USB)    (JavaScript, 2010 style)
```

1. **Hooks.** Claude Code can run a command when something happens: a prompt, a tool, a question, a helper starting. Mine hand each event to the server and get out of the way.
2. **Server.** It keeps a short list of who is doing what. It can also run on a [homelab server](#setup-b-the-server-on-a-kubernetes-homelab).
3. **Phone.** The app asks for that list once a second and moves everybody around.

## What you need

- A Palm Pre Plus. Mine is the Verizon one on webOS 1.4.5.1. Other webOS phones might work, but I haven't tried any.
- A Mac with [Claude Code](https://claude.com/claude-code) and Node 18 or newer. I built it on Apple silicon.
- [webOS SDK Redux](https://github.com/webOSArchive/webOS-SDK-Redux). These folks got Palm's tools running on modern computers, and this project doesn't happen without them.
- Java, for Palm's packaging tools: `brew install openjdk`
- 2.4 GHz Wi-Fi with WPA2, or a USB cable you don't mind leaving plugged in

## Set it up

1. **Back up the phone.** Tap **USB Drive** and copy everything off first.
2. **Turn on Developer Mode.** On the home screen, type `webos20090606`. Search pops up on the first letter. That's normal, keep typing. Tap the **Developer Mode Enabler** icon, turn it on, and let the phone restart.
3. **Install the driver.** Get `novacom-installer-arm64.pkg` (or `x86_64` for Intel) from the [SDK's releases](https://github.com/webOSArchive/webOS-SDK-Redux/releases), plug in the phone, and check that `novacom -l` lists it.
4. **Point to the SDK.** Unpack the SDK source and set `PALM_SDK` to its `0.6` folder: `export PALM_SDK=~/webos-sdk/0.6`
5. **Join Wi-Fi.** If your phone's keyboard is as flaky as mine, do it from the Mac: `tools/connect-wifi.py "Your Network"`. It asks for the password in a Mac window and never prints or saves it on the Mac.
6. **Get the code:**

```bash
git clone https://github.com/jeaimehp/gadget-agent-village.git
cd gadget-agent-village
```

Now pick where the village server runs:

| | A. On your Mac | B. On a homelab server |
|---|---|---|
| **Good for** | Trying it out, or having just one computer | A Kubernetes cluster or any machine that's always on |
| **When the Mac sleeps** | The phone goes dark | The village stays up and everyone goes quiet |
| **Setup** | Three commands | A few more |

Start with A. You can switch to B later, and back, without losing anything.

### Setup A: everything on your Mac

```bash
tools/service.sh install     # the server, now and at every login
node hooks/install.js        # adds the hooks, after backing up your Claude settings
tools/deploy.sh              # builds the app, installs it on the Pre and opens it
```

Check it with `tools/service.sh status`. `phoneSeenSecondsAgo` should be a small number.

If your Mac's address changes, run `tools/deploy.sh` again. If Wi-Fi won't cooperate, run `tools/usb-live.js` and it all goes over the cable.

### Setup B: the server on a Kubernetes homelab

![How the homelab version fits together: the Mac sends signed updates to an always-on server, and the phone reads from there](docs/images/homelab-overview.svg)

<details><summary>What happens to a permission request</summary>

![A permission request goes from the Mac through the homelab to the phone and back, locked the whole way](docs/images/homelab-permission.svg)

</details>

This is how mine runs. The phone talks to the cluster, and a small reporter stays on your Mac, because that's where Claude is.

```
Claude Code hooks  ->  reporter on the Mac  ->  village server on the cluster  <-  app on the Pre
```

You need `kubectl` working, and a cluster the phone can reach on your home network. The Service is a `LoadBalancer`, which k3s handles by itself. Other clusters need something like MetalLB, or change it to `NodePort`.

**1. Put the server on the cluster.** It's one file on a stock Node image, so there's nothing to build:

```bash
kubectl create namespace village
kubectl -n village create configmap village-app --from-file=server/village.js
tools/remote.js secret | kubectl apply -f -      # makes the keys and sends them straight to the cluster
kubectl apply -f k8s/village.yaml
kubectl -n village get service village           # note the address
```

If you keep your cluster in Git, encrypt that Secret first, with SOPS for example. Never commit it as is.

**2. Check that it answers.** Use your own address here and below:

```bash
curl http://192.168.1.50:8788/health             # {"ok":true,"macs":0}
```

**3. Switch the Mac and the phone over**, with the phone plugged in:

```bash
tools/remote.js on http://192.168.1.50:8788      # list more addresses if your cluster has them
tools/service.sh install                         # restarts it as a reporter
node hooks/install.js                            # only if you skipped Setup A
tools/deploy.sh                                  # tells the phone the new address
```

Run the `curl` again. `"macs":1` means your Mac is reporting.

**To update the server** after a `git pull`:

```bash
kubectl -n village create configmap village-app --from-file=server/village.js --dry-run=client -o yaml | kubectl apply -f -
kubectl -n village rollout restart deployment village
```

**To go back to the Mac:** run `tools/remote.js off`, `tools/service.sh install` and `tools/deploy.sh`. Then `kubectl delete namespace village` if you're done with it.

**No Kubernetes?** Any always-on machine with Docker works too. Copy `server/village.js` there, save the output of `tools/remote.js env` beside it as `village.env`, and run:

```bash
docker run -d --name village --restart unless-stopped -p 8788:8788 --env-file village.env \
  -v "$PWD/village.js:/app/village.js:ro" node:24-alpine node /app/village.js
```

**What the server can see:** project folder names, states and icons, the same things that already cross your Wi-Fi. Goals and permission requests are sealed before they leave the Mac with a key the server never gets, so it can't read them or approve anything.

**If something's stuck:**
- `tail ~/Library/Logs/claude-village.log` says whether the Mac can reach the server.
- `kubectl` says "no route to host" but the machine is up? macOS may be blocking your terminal. Look in System Settings, Privacy & Security, Local Network.
- Requests are refused with a 403? The keys don't match. Send the Secret again and restart the deployment.

### Remove it

**To remove it all:** `tools/uninstall.sh --phone`

## Privacy

**The village view** gets the project folder's name, the kind of agent, its state, the kind of work, and the house's icon. That's it, and there's a test that checks.

**Inside a house**, and when asking permission, the phone needs more: your last request, the computer's name and the project's folder, a short description of the current step, helper jobs, and the exact thing you're approving. That part is encrypted on its way to the phone, and the server only keeps it in memory. Anything that looks like a password or key is hidden from the goal and status, but that's a best guess. Permission requests are shown exactly as they are. Set `"details": false` in the config to turn the inside view off.

- On the Mac, the server only talks to your home network, and only to an app that has your secret key. Only your own Mac can send it events.
- On a homelab server, every report from your Mac is signed. Keep its port on your home network, and never open it to the internet.
- It's plain HTTP, because a phone this old can't do modern encryption. Someone already on your Wi-Fi could read the village view and the key for it, but not the insides of houses or permission requests. Don't run this on a network you don't trust.
- Set `"hideNames": true` in `~/.config/claude-palmpre-gadget/config.json` and restart the server to show "Session 1" instead of project names.

And please don't browse the web on a phone that stopped getting updates in 2011.

## What about Claude Duet?

Duet runs in Anthropic's cloud, so my Mac's hooks never see it, and I couldn't find an official way to ask what it's doing. I'd rather say "no status" than make something up.

You can still give your Duet projects houses. You keep the list, and the phone says it isn't live:

```bash
tools/duet.js "Trip plan" --goal "Plan the June road trip"
tools/duet.js "Trip plan" working      # or question, done, listed
tools/duet.js "Trip plan" remove
```

## Good to know

- Claude Code sessions in the cloud don't show up. Only the ones on this Mac do.
- A session that was already open when you add the hooks shows up the next time it does something.
- If a session goes 20 minutes without a peep it "went quiet", and after 3 hours it leaves the village.
- "Has a question" also covers replies that end in a question mark. It's a guess, but a handy one. Polite sign-offs like "What would you like to do?" don't count.
- The Pre draws about 10 pictures a second. Fine for pixel art.
- An always-on phone is an always-charging phone. If that old battery starts to swell, stop using it.

## What's in here

| Folder | What it is |
|---|---|
| `server/` | The village server. `village.js` is the one for a homelab |
| `k8s/` | Files for running it on Kubernetes |
| `hooks/` | The hook script and its installer |
| `phone/` | The app that runs on the Pre |
| `tools/` | Art generator, installer, screenshots, Wi-Fi, USB backup |
| `test/` | `node --test test/*.test.js` and `node test/tap.e2e.js` (taps the real buttons in Chrome) and `node test/web.e2e.js` (the browser village) |
| `web/` | The browser village. `server/web.js` serves it |
| `mac/` | The Mac window. `tools/widget.sh` builds it |
| `docs/` | The website |
| `.claude/skills/` | A skill that lets Claude Code add new agents. Open it here and ask |
| `PICKUPANDGO.md` | Where things stand, so I (or Claude) can pick it back up |

All the art is drawn by `tools/make_art.py`. No image editor and no borrowed sprites. The one exception is Muse, who drew herself.

## How it got made

I plugged in the phone, told Claude Code what I wanted, and pointed a webcam at the screen so it could see its own work. It did the coding, the drawing and the writing here. I handled Developer Mode, passwords, taste, and "no wizard caps." The whole story is on [the website](http://jeaimehpc.com/gadget-agent-village/story.html).

## Credit

- [webOS Archive](https://www.webosarchive.org) for keeping webOS alive.
- [Press Start 2P](https://fonts.google.com/specimen/Press+Start+2P) by CodeMan38, under the SIL Open Font License (`tools/font/OFL.txt`).
- The characters are my fan-art take on Anthropic's Claude Code mascot, and the village is a nod to handheld monster games. This is an unofficial hobby project. It isn't made or endorsed by Anthropic, Palm, HP, Nintendo or anyone else.

Code is under the [MIT license](LICENSE).

<a href="https://buymeacoffee.com/jeaimehp"><img src="https://cdn.buymeacoffee.com/buttons/v2/default-yellow.png" alt="Buy me a coffee" width="217" height="60"></a>
