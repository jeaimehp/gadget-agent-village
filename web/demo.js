'use strict';
// Made-up agents, for trying the page: ?demo comes and goes, ?demo=40 keeps 40.
const DEMO = (() => {
  const A = ['weather', 'garden', 'robot', 'photo', 'budget', 'song', 'moon', 'recipe', 'puzzle', 'river'], B = ['bot', 'site', 'arm', 'book', 'app', 'game', 'map'], W = [, 'opencode', 'codex', 'qwen', 'agy', , 'cursor', 'muse'], I = ['robot', 'web', 'gear', 'book', 'app', 'game', 'python', 'chart'];
  const S = [['work', 'edit'], ['work', 'read'], ['work', 'run'], ['work', 'think'], ['work', 'web'], ['done', 'rest'], ['idle', 'rest'], ['work', 'team'], ['work', 'tool'], ['idle', 'rest']], q = /[?&]demo(?:=(\d+))?/.exec(location.search), t0 = Date.now();
  function agents() {
    const t = (Date.now() - t0) / 1000, n = q[1] ? Math.min(200, +q[1]) : Math.round(12 - 10 * Math.cos(t / 14)), out = [];
    for (let i = 0; i < n; i++) {
      const [s, a] = i === 2 && t % 50 > 8 && t % 50 < 40 ? ['ask', 'question'] : S[(i * 7 + Math.floor(t / 11 + i * .37)) % S.length];
      out.push({ id: 'd' + i, k: 'code', w: W[i % W.length], i: I[i % I.length], n: A[i % 10] + '-' + B[(i * 3 + Math.floor(i / 10)) % 7], s, a, t: Math.round(t % 11) });
      if (s === 'work' && i % 5 === 0) for (const h of ['Explore', 'Plan']) out.push({ id: 'd' + i + h, p: 'd' + i, k: 'helper', w: W[i % W.length], n: h, s: 'work', a: h === 'Plan' ? 'plan' : 'read', t: 5 });
    }
    return out;
  }
  return q && { state: () => ({ agents: agents() }), house: id => { const l = agents(), a = l.find(x => x.id === id); return a && Object.assign({}, a, { goal: 'Make ' + a.n + ' nicer to use', now: 'Edit main.js', host: 'my-mac', dir: '~/projects/' + a.n, in: l.filter(x => x.p === id).map(h => Object.assign({ job: 'Look around the project', now: '' }, h)) }); } };
})();
