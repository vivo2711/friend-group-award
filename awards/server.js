// End of Year Awards 2026 - zero-dependency Node server (Node 18+)
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto');
const FILE = process.env.DATA_FILE || path.join(__dirname, 'data.json');
const KEY = process.env.ADMIN_KEY || 'wow';
const PORT = process.env.PORT || 3000;
const rnd = () => crypto.randomBytes(16).toString('hex');
const shuffle = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = crypto.randomInt(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };

let D = fs.existsSync(FILE) ? JSON.parse(fs.readFileSync(FILE)) : {
  people: ['Vivo', 'Aasmaa', 'Aanya', 'Aarav', 'Shaurya', 'Rathi', 'KD'],
  cats: [
    'Most Likely to Slide Into Your DMs at 3 AM', 'Biggest Walk of Shame Energy', 'Most Likely to Text Their Ex "Hey Stranger"',
    'Biggest Simp', 'Best Thirst Trap Poster', 'Most Likely to Get Us Kicked Out of a Club', 'Worst Flirt',
    'Most Likely to Have a Secret Situationship', 'Red Flag Collector of the Year', 'Funniest Drunk', 'Biggest Glow-Up',
    'Friend of the Year (Final Award)'],
  open: false, unlocked: false, self: true, voters: {}, ballots: [], resolved: {}
};
const save = () => fs.writeFileSync(FILE, JSON.stringify(D));
const sync = () => { const v = {}; D.people.forEach(p => v[p] = D.voters[p] || { t: rnd(), voted: false }); D.voters = v; save(); };
D.content = D.content || []; D.archive = D.archive || null;
sync();

// Results are computed only on demand, only server-side, only after unlock.
function results() {
  return D.cats.map((_, i) => {
    const c = {}; D.people.forEach(p => c[p] = 0);
    D.ballots.forEach(b => { if (c[b[i]] !== undefined) c[b[i]]++; });
    const rank = Object.entries(c).sort((a, b) => b[1] - a[1]);
    const top = rank[0][1];
    let winners = rank.filter(r => r[1] === top).map(r => r[0]);
    const tied = winners.length > 1 && D.resolved[i] === undefined;
    if (D.resolved[i] !== undefined) winners = [D.resolved[i]];
    const nominees = [...winners];
    rank.forEach(([n]) => { if (nominees.length < 3 && !nominees.includes(n)) nominees.push(n); });
    return { winners, tied, nominees, rank }; // rank = full 1st/2nd/3rd data, never sent to the browser
  });
}
const TYPES = ['quote', 'allegation', 'lore', 'npc', 'twist', 'shame', 'fame', 'context'];
const ARCH = path.join(__dirname, 'archive.json');
const getArch = () => D.archive || (fs.existsSync(ARCH) ? JSON.parse(fs.readFileSync(ARCH)) : null);
// Stats depend only on vote shapes (margins, spread, totals), never on what a category is about.
function stats(R) {
  const S = [], tot = D.ballots.length, lab = i => D.cats[i];
  const m = R.map((r, i) => ({ i, top: r.rank[0][1], gap: r.rank[0][1] - (r.rank[1] ? r.rank[1][1] : 0), n: r.rank.filter(x => x[1] > 0).length }));
  const pick = (f, better) => m.reduce((a, b) => better(f(b), f(a)) ? b : a);
  let x = pick(r => r.gap, (a, b) => a < b); S.push({ title: 'Closest race', text: `${lab(x.i)}: the winner led by just ${x.gap} vote${x.gap == 1 ? '' : 's'}.` });
  x = pick(r => r.top, (a, b) => a > b); S.push({ title: 'Most unanimous', text: `${lab(x.i)}: ${x.top} of ${tot} votes went to one person.` });
  x = pick(r => r.n, (a, b) => a > b); S.push({ title: 'Most divided', text: `${lab(x.i)}: votes were spread across ${x.n} different people.` });
  const T = {}, W = {}; D.people.forEach(p => { T[p] = 0; W[p] = 0; });
  R.forEach(r => { r.rank.forEach(([n, v]) => T[n] += v); r.winners.forEach(n => W[n]++); });
  const who = (o, v) => Object.keys(o).filter(k => o[k] === v).join(' & ');
  const mt = Math.max(...Object.values(T)), mw = Math.max(...Object.values(W));
  S.push({ title: 'Most loved overall', text: `${who(T, mt)} with ${mt} votes across every award.` });
  if (mw > 0) S.push({ title: 'Most wins', text: `${who(W, mw)} with ${mw} award${mw == 1 ? '' : 's'}.` });
  const nw = D.people.filter(p => !W[p]);
  if (nw.length) { const v = Math.max(...nw.map(p => T[p])); S.push({ title: 'Biggest snub', text: `${nw.filter(p => T[p] === v).join(' & ')} collected ${v} votes and won nothing.` }); }
  return S;
}
const build = () => { const R = results(); return { year: 2026, people: D.people, total: D.ballots.length,
  cats: D.cats.map((c, i) => ({ title: c, winners: R[i].winners, tied: R[i].tied, rank: R[i].rank.slice(0, 3).map(([name, votes]) => ({ name, votes })) })),
  stats: stats(R), content: D.content.filter(c => c.ok).map(({ type, text, who }) => ({ type, text, who })) }; };
const ceremonyOK = u => u.searchParams.get('k') === KEY && D.unlocked && !D.open;

const send = (res, code, obj) => { res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(obj)); };
const body = req => new Promise(r => { let s = ''; req.on('data', d => s += d); req.on('end', () => { try { r(JSON.parse(s || '{}')); } catch { r({}); } }); });
const page = (res, f) => { res.writeHead(200, { 'Content-Type': 'text/html' }); res.end(fs.readFileSync(path.join(__dirname, 'public', f))); };

http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x'), p = u.pathname;
  if (p.startsWith('/photos/')) {
    const f = path.basename(p), mt = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp' }[path.extname(f).slice(1).toLowerCase()];
    const fp = path.join(__dirname, 'public', 'photos', f);
    if (!mt || !fs.existsSync(fp)) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'Content-Type': mt, 'Cache-Control': 'public, max-age=3600' }); return res.end(fs.readFileSync(fp));
  }
  if (p === '/vote') return page(res, 'vote.html');
  if (p === '/admin') return page(res, 'admin.html');
  if (p === '/ceremony') return page(res, 'ceremony.html');
  if (p === '/style.css' || p === '/trophy.js') {
    res.writeHead(200, { 'Content-Type': p.endsWith('css') ? 'text/css' : 'text/javascript' });
    return res.end(fs.readFileSync(path.join(__dirname, 'public', p.slice(1))));
  }
  if (p === '/') { res.writeHead(302, { Location: '/vote' }); return res.end(); }

  // ---- voter API: no results anywhere ----
  if (p === '/api/ballot') {
    const name = Object.keys(D.voters).find(n => D.voters[n].t === u.searchParams.get('t'));
    if (!name) return send(res, 403, { error: 'Invalid link' });
    return send(res, 200, { name, voted: D.voters[name].voted, open: D.open, cats: D.cats, people: D.people, self: D.self });
  }
  if (p === '/api/vote' && req.method === 'POST') {
    const b = await body(req);
    const name = Object.keys(D.voters).find(n => D.voters[n].t === b.t);
    if (!name) return send(res, 403, { error: 'Invalid link' });
    if (!D.open) return send(res, 400, { error: 'Voting is closed' });
    if (D.voters[name].voted) return send(res, 400, { error: 'You already voted' });
    const pk = b.picks;
    if (!Array.isArray(pk) || pk.length !== D.cats.length || pk.some(x => !D.people.includes(x) || (!D.self && x === name)))
      return send(res, 400, { error: 'Invalid ballot' });
    D.voters[name].voted = true; // synchronous: no race, no duplicates
    D.ballots.splice(crypto.randomInt(D.ballots.length + 1), 0, pk); // anonymous, random position
    save(); return send(res, 200, { ok: true });
  }

  if (p === '/afterparty') return page(res, 'afterparty.html');
  if (p === '/api/archive') { const a = getArch(); return a ? send(res, 200, a) : send(res, 404, { error: 'sealed' }); }
  if (p === '/api/submit' && req.method === 'POST') {
    const b = await body(req), text = String(b.text || '').trim().slice(0, 280);
    const name = Object.keys(D.voters).find(n => D.voters[n].t === b.t);
    if (!name) return send(res, 403, { error: 'Invalid link' });
    if (D.archive) return send(res, 400, { error: 'The ceremony is over' });
    if (!TYPES.includes(b.type) || text.length < 3) return send(res, 400, { error: 'Write a bit more' });
    const v = D.voters[name]; if ((v.subs || 0) >= 8) return send(res, 400, { error: 'Max 8 submissions each' });
    v.subs = (v.subs || 0) + 1;
    D.content.push({ id: rnd().slice(0, 8), type: b.type, text, who: String(b.who || '').trim().slice(0, 40), ok: false });
    save(); return send(res, 200, { ok: true });
  }

  // ---- admin API ----
  if (p.startsWith('/api/a/')) {
    if (u.searchParams.get('k') !== KEY) return send(res, 403, { error: 'Wrong admin key' });
    const b = req.method === 'POST' ? await body(req) : {};
    if (p === '/api/a/state') return send(res, 200, { people: D.people, cats: D.cats, open: D.open, unlocked: D.unlocked, self: D.self,
      voters: D.people.map(n => ({ name: n, voted: D.voters[n].voted, token: D.voters[n].t })), ballots: D.ballots.length });
    if (p === '/api/a/config') {
      if (D.ballots.length) return send(res, 400, { error: 'Votes exist. Reset first.' });
      if (b.people) D.people = b.people.map(s => String(s).trim()).filter(Boolean);
      if (b.cats) D.cats = b.cats.map(s => String(s).trim()).filter(Boolean);
      if (typeof b.self === 'boolean') D.self = b.self;
      sync(); return send(res, 200, { ok: true });
    }
    if (p === '/api/a/open') { D.open = !!b.open; if (D.open) D.unlocked = false; save(); return send(res, 200, { ok: true }); }
    if (p === '/api/a/unlock') {
      if (D.open) return send(res, 400, { error: 'Close voting first' });
      if (b.phrase !== 'REVEAL THE WINNERS') return send(res, 400, { error: 'Type the exact phrase' });
      D.unlocked = true; save(); return send(res, 200, { ok: true });
    }
    if (p === '/api/a/ties') { // only works after deliberate unlock
      if (!D.unlocked) return send(res, 403, { error: 'Locked' });
      return send(res, 200, results().map((r, i) => r.tied ? { i, cat: D.cats[i], names: r.winners } : null).filter(Boolean));
    }
    if (p === '/api/a/resolve') { if (!D.unlocked) return send(res, 403, {}); D.resolved[b.i] = b.name; save(); return send(res, 200, { ok: true }); }
    if (p === '/api/a/reset') { if (b.phrase !== 'RESET') return send(res, 400, { error: 'Type RESET' });
      D.ballots = []; D.resolved = {}; D.archive = null; D.open = false; D.unlocked = false; D.voters = {}; sync(); return send(res, 200, { ok: true }); }
    if (p === '/api/a/content') {
      if (req.method !== 'POST') return send(res, 200, D.content);
      if (b.op === 'add') D.content.push({ id: rnd().slice(0, 8), type: TYPES.includes(b.type) ? b.type : 'lore', text: String(b.text || '').slice(0, 280), who: String(b.who || '').slice(0, 40), ok: true });
      if (b.op === 'ok') D.content.forEach(c => { if (c.id === b.id) c.ok = !!b.ok; });
      if (b.op === 'del') D.content = D.content.filter(c => c.id !== b.id);
      save(); return send(res, 200, { ok: true });
    }
    if (p === '/api/a/archive') { const a = getArch(); return a ? send(res, 200, a) : send(res, 400, { error: 'Run the ceremony to the end first.' }); }
    return send(res, 404, {});
  }

  // ---- ceremony API: one thing at a time, never the full list ----
  if (p === '/api/c/info') return ceremonyOK(u) ? send(res, 200, { n: D.cats.length, inter: shuffle(D.content.filter(c => c.ok)).slice(0, Math.max(0, D.cats.length - 1)).map(({ type, text, who }) => ({ type, text, who })) }) : send(res, 403, { error: 'Locked. Close voting and unlock results in Admin.' });
  if (p === '/api/c/finish' && ceremonyOK(u)) { if (!D.archive) { D.archive = build(); save(); } return send(res, 200, { ok: true }); }
  if (p === '/api/c/nominees' && ceremonyOK(u)) {
    const i = +u.searchParams.get('i'); if (!(i >= 0 && i < D.cats.length)) return send(res, 404, {});
    return send(res, 200, { cat: D.cats[i], nominees: shuffle(results()[i].nominees) });
  }
  if (p === '/api/c/winner' && ceremonyOK(u)) {
    const i = +u.searchParams.get('i'); if (!(i >= 0 && i < D.cats.length)) return send(res, 404, {});
    const r = results()[i]; return send(res, 200, { winners: r.winners, tie: r.tied, cat: D.cats[i] });
  }
  send(res, 404, { error: 'Not found' });
}).listen(PORT, () => console.log(`Awards running on http://localhost:${PORT}  (admin: /admin)`));
