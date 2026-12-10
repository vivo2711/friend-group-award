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
const ceremonyOK = u => u.searchParams.get('k') === KEY && D.unlocked && !D.open;

const send = (res, code, obj) => { res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(obj)); };
const body = req => new Promise(r => { let s = ''; req.on('data', d => s += d); req.on('end', () => { try { r(JSON.parse(s || '{}')); } catch { r({}); } }); });
const page = (res, f) => { res.writeHead(200, { 'Content-Type': 'text/html' }); res.end(fs.readFileSync(path.join(__dirname, 'public', f))); };

http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x'), p = u.pathname;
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
      D.ballots = []; D.resolved = {}; D.open = false; D.unlocked = false; D.voters = {}; sync(); return send(res, 200, { ok: true }); }
    return send(res, 404, {});
  }

  // ---- ceremony API: one thing at a time, never the full list ----
  if (p === '/api/c/info') return ceremonyOK(u) ? send(res, 200, { n: D.cats.length }) : send(res, 403, { error: 'Locked. Close voting and unlock results in Admin.' });
  if (p === '/api/c/nominees' && ceremonyOK(u)) {
    const i = +u.searchParams.get('i'); if (!(i >= 0 && i < D.cats.length)) return send(res, 404, {});
    return send(res, 200, { cat: D.cats[i], nominees: shuffle(results()[i].nominees) });
  }
  if (p === '/api/c/winner' && ceremonyOK(u)) {
    const i = +u.searchParams.get('i'); if (!(i >= 0 && i < D.cats.length)) return send(res, 404, {});
    const r = results()[i]; return send(res, 200, { winners: r.winners, tie: r.tied });
  }
  send(res, 404, { error: 'Not found' });
}).listen(PORT, () => console.log(`Awards running on http://localhost:${PORT}  (admin: /admin)`));
