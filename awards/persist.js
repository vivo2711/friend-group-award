// Keeps data.json and archive.json safe in Upstash Redis, then starts server.js.
// Start command: node persist.js
const fs = require('fs');
const path = require('path');

const URL_ = process.env.UPSTASH_REDIS_REST_URL;
const TOKEN = process.env.UPSTASH_REDIS_REST_TOKEN;
const FILES = ['data.json', 'archive.json'];
const saved = {};

async function redis(...cmd) {
  const res = await fetch(URL_, {
    method: 'POST',
    headers: { Authorization: `Bearer ${TOKEN}` },
    body: JSON.stringify(cmd),
    signal: AbortSignal.timeout(10000),
  });
  const body = await res.json();
  if (!res.ok || body.error) throw new Error(body.error || `HTTP ${res.status}`);
  return body.result;
}

const read = f => {
  try { return fs.readFileSync(path.join(__dirname, f), 'utf8'); }
  catch (e) { if (e.code === 'ENOENT') return null; throw e; }
};

async function restore() {
  for (const f of FILES) {
    const remote = await redis('GET', `awards:${f}`);
    if (remote !== null) {
      fs.writeFileSync(path.join(__dirname, f), remote);
      saved[f] = remote;
      console.log(`[persist] RESTORED ${f}`);
    }
  }
}

let running = null;
function sync() {
  if (running) return running;
  running = (async () => {
    for (const f of FILES) {
      try {
        const now = read(f);
        if (now === (saved[f] ?? null)) continue;
        if (now !== null) JSON.parse(now); // skip half-written files
        // keep the previous 50 versions, so a reset or bug can be undone
        if (saved[f]) {
          await redis('LPUSH', `awards:backup:${f}`, saved[f]);
          await redis('LTRIM', `awards:backup:${f}`, 0, 49);
        }
        if (now === null) await redis('DEL', `awards:${f}`);
        else await redis('SET', `awards:${f}`, now);
        saved[f] = now;
        console.log(`[persist] SAVED ${f}`);
      } catch (e) {
        console.error(`[persist] SAVE FAILED ${f}, retrying: ${e.message}`);
      }
    }
  })().finally(() => { running = null; });
  return running;
}

(async () => {
  if (URL_ && TOKEN) {
    await restore();
    for (const sig of ['SIGTERM', 'SIGINT']) {
      process.on(sig, async () => { await running; await sync(); process.exit(0); });
    }
    require('./server.js');
    setInterval(sync, 1000);
  } else if (process.env.RENDER) {
    throw new Error('Upstash variables missing: refusing to run without saving');
  } else {
    console.log('[persist] no Upstash variables, local files only');
    require('./server.js');
  }
})().catch(e => {
  // never start with empty data if the database cannot be read
  console.error('[persist] STARTUP FAILED:', e.message);
  process.exit(1);
});
