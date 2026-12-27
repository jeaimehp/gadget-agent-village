"""Hermes Agent plugin: tells Claude Village what kind of work Hermes is doing.

It only watches. All it sends is a state, an activity and a random ID for this process. Prompts, commands, replies and
file names never leave Hermes. Sending happens on its own thread, so a village that's down can't slow Hermes or break it.

config.json, beside this file: {"url": "http://village.village:8788/hermes", "key": "the hermesKey"}
"""
import atexit
import json
import os
import sys
import threading
import time
import urllib.request

BEAT = 60           # say it again this often. The village gives up on a process after three minutes of silence.
LOST = 60 * 60      # forget a turn that has shown no life for this long
ACTIVITY = (("edit", ("write_file", "patch", "edit", "skill_manage")),
            ("read", ("read_file", "search_files", "session_search", "skill_view", "skills_list", "vision")),
            ("web", ("web", "browser", "x_search")),
            ("think", ("todo", "memory", "clarify", "tool_search", "tool_describe")))


def activity(tool):
    name = str(tool or "").lower()
    return next((what for what, starts in ACTIVITY if name.startswith(starts)), "run")


class Reporter:
    def __init__(self, send, clock=time.monotonic):
        self.send, self.clock = send, clock
        self.turns, self.asks = {}, {}      # turn -> [activity, last seen], question -> the session it belongs to
        self.end, self.said, self.at = "resting", None, 0.0
        self.lock, self.wake, self.thread = threading.Lock(), threading.Event(), None

    def now(self):
        with self.lock:
            t = self.clock()
            for turn in [k for k, v in self.turns.items() if t - v[1] > LOST]:
                del self.turns[turn]
            if self.asks:
                return {"state": "question"}
            if self.turns:
                return {"state": "working", "activity": max(self.turns.values(), key=lambda v: v[1])[0]}
            return {"state": self.end}

    def flush(self, beat=False):
        state = self.now()
        if state != self.said or (beat and self.clock() - self.at >= BEAT):
            # Remember it only once it arrived, so a village that was down hears it on the next beat.
            self.said = state if self.send(state) else None
            self.at = self.clock()

    def changed(self):
        self.start()
        self.wake.set()

    def start(self):
        if self.thread is None or not self.thread.is_alive():      # also after a fork
            self.thread = threading.Thread(target=self.loop, name="claude-village", daemon=True)
            self.thread.start()

    def loop(self):
        while True:
            self.wake.wait(BEAT)
            self.wake.clear()
            try:
                self.flush(beat=True)
            except Exception:
                pass
            time.sleep(0.3)     # a burst of quick tools becomes one report

    # What Hermes tells its plugins. Each takes only the IDs and the tool's name.
    def turn_started(self, turn_id="", session_id="", **_):
        with self.lock:
            self.turns[turn_id or session_id] = ["think", self.clock()]
        self.changed()

    def tool_started(self, tool_name="", turn_id="", session_id="", **_):
        self.does(turn_id or session_id, activity(tool_name))

    def tool_ended(self, turn_id="", session_id="", **_):
        self.does(turn_id or session_id, "think")

    def does(self, turn, what):
        with self.lock:
            if turn not in self.turns:      # a late event must not bring a finished turn back
                return
            self.turns[turn] = [what, self.clock()]
        self.changed()

    def turn_ended(self, turn_id="", session_id="", failed=False, interrupted=False, **_):
        with self.lock:
            self.turns.pop(turn_id or session_id, None)
            self.asks = {k: s for k, s in self.asks.items() if not s or s != session_id}
            self.end = "resting" if interrupted else "failed" if failed else "done"
        self.changed()

    def asked(self, request_id="", session_id="", **_):
        with self.lock:
            self.asks[request_id] = session_id
        self.changed()

    def answered(self, request_id="", **_):
        with self.lock:
            self.asks.pop(request_id, None)
        self.changed()

    def goodbye(self):
        """A one-shot run ends right after its last turn, before the thread gets to it."""
        if self.thread is not None and self.now() != self.said:
            self.send(self.now())


def sender(url, key, who):
    def send(state):
        body = json.dumps(dict(state, **{"from": who})).encode()
        request = urllib.request.Request(url, body, {"Authorization": "Bearer " + key, "Content-Type": "application/json"})
        try:
            with urllib.request.urlopen(request, timeout=1) as answer:
                return answer.status == 204
        except Exception:
            return False
    return send


def register(ctx):
    try:
        with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "config.json"), encoding="utf-8") as f:
            conf = json.load(f)
        url, key = conf["url"], conf["key"]
    except (OSError, ValueError, KeyError):
        return      # not set up here
    r = Reporter(sender(url, key, os.urandom(6).hex()))
    for hook, does in (("pre_llm_call", r.turn_started), ("on_tool_start", r.tool_started), ("post_tool_call", r.tool_ended),
                       ("on_session_end", r.turn_ended), ("on_human_input_request", r.asked), ("on_human_input_resolved", r.answered)):
        ctx.register_hook(hook, does)
    atexit.register(r.goodbye)
    if "gateway" in sys.argv[1:3] and "run" in sys.argv[1:4]:
        r.changed()     # the one that's always on, so he shows up before his first job
