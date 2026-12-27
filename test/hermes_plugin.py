"""Run by village.test.js. Drives the Hermes plugin with the events Hermes Agent 1.1.1 sends."""
import importlib.util, json, os, shutil, sys, tempfile, threading, time
from http.server import BaseHTTPRequestHandler, HTTPServer
SRC = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../hooks/hermes-village/__init__.py')
def load(path):
    spec = importlib.util.spec_from_file_location('v', path); m = importlib.util.module_from_spec(spec); spec.loader.exec_module(m); return m
v = load(SRC); t = [0.0]; out = []; up = [True]
def send(s): out.append(s); return up[0]
r = v.Reporter(send, lambda: t[0]); r.start = lambda: None
def said(): r.flush(); return out[-1]
r.turn_started(turn_id='1', session_id='a', user_message='SECRET'); assert said() == {'state': 'working', 'activity': 'think'}
for tool, what in dict(terminal='run', execute_code='run', ha_get_state='run', read_file='read', write_file='edit', patch='edit', web_search='web', browser_exec='web', memory='think').items():
    r.tool_started(tool_name=tool, args={'x': 'SECRET'}, turn_id='1'); assert said()['activity'] == what, tool
r.tool_ended(tool_name='terminal', result='SECRET', turn_id='1'); assert said()['activity'] == 'think'
r.turn_started(turn_id='2', session_id='b'); r.turn_ended(turn_id='1', session_id='a', completed=True); assert said()['state'] == 'working'
r.asked(request_id='q', session_id='b', prompt='SECRET'); assert said() == {'state': 'question'}
r.answered(request_id='q', outcome='x'); assert said()['state'] == 'working'
r.asked(request_id='q2', session_id='b'); r.turn_ended(turn_id='2', session_id='b', failed=True); assert said() == {'state': 'failed'}, 'an ended turn takes its question along'
r.tool_ended(turn_id='2'); assert said() == {'state': 'failed'}, 'a late event does not bring it back'
r.turn_started(turn_id='3'); r.turn_ended(turn_id='3', interrupted=True); assert said() == {'state': 'resting'}
n = len(out); r.flush(beat=True); assert len(out) == n; t[0] += 61; r.flush(beat=True); assert len(out) == n + 1
up[0] = False; r.turn_started(turn_id='4'); r.flush(); n = len(out); up[0] = True; r.flush(); assert len(out) == n + 1, 'tries again after a failure'
t[0] += v.LOST + 1; assert r.now()['state'] == 'resting', 'a lost turn is forgotten'; assert 'SECRET' not in json.dumps(out)
# The real thing: loaded from a folder with a config, and against a village that answers, hangs or isn't there.
got = []
class H(BaseHTTPRequestHandler):
    def do_POST(self): got.append((self.path, self.headers['Authorization'], json.loads(self.rfile.read(int(self.headers['Content-Length']))))); self.send_response(204); self.end_headers()
    def log_message(self, *a): pass
s = HTTPServer(('127.0.0.1', 0), H); threading.Thread(target=s.serve_forever, daemon=True).start()
d = tempfile.mkdtemp()
class Ctx(dict):
    def register_hook(self, name, f): self[name] = f
try:
    p = shutil.copy(SRC, d); c = Ctx(); load(p).register(c); assert not c, 'does nothing without a config'
    json.dump({'url': 'http://127.0.0.1:%d/hermes' % s.server_port, 'key': 'h1'}, open(d + '/config.json', 'w')); load(p).register(c); assert len(c) == 6
    assert c['pre_llm_call'](turn_id='1', user_message='SECRET') is None
    end = time.time() + 5
    while not got and time.time() < end: time.sleep(.02)
    path, auth, body = got[0]; assert (path, auth, set(body), body['state']) == ('/hermes', 'Bearer h1', {'state', 'activity', 'from'}, 'working')
    json.dump({'url': 'http://127.0.0.1:9/hermes', 'key': 'x'}, open(d + '/config.json', 'w')); c2 = Ctx(); load(p).register(c2); at = time.time(); c2['pre_llm_call'](turn_id='1'); c2['on_session_end'](turn_id='1'); assert time.time() - at < .1, 'never waits for the village'
finally: shutil.rmtree(d)
