// The multiplayer server: links to worlds over HTTP, play over websockets, 20 ticks a second.
import { World } from './world.mjs'
import { LAND } from '../web/wasm.js'
import { tidy } from '../web/commands.js'
import { createVoice } from './voice.mjs'
import { memoryStore, postgresStore } from './store.mjs'

const env = process.env, TICK = 50, SAVE_MS = Number(env.SAVE_MS ?? 10000)
const MAX = { sockets: 40, perIp: 8, open: 6, worlds: 500, newPerHour: 10, burst: 900, rate: 80, buffered: 2 << 20 }
const log = (...a) => console.log(new Date().toISOString(), ...a)
const hash = (s) => new Bun.CryptoHasher('sha256').update(s).digest('hex')
const wasm = await Bun.file(new URL('../web/game.wasm', import.meta.url)).arrayBuffer(), version = hash(wasm).slice(0, 16)
const module = await WebAssembly.compile(wasm), voice = createVoice(env, log)

let store
for (let i = 0; !store; i++) {
  try { store = env.DATABASE_URL ? await postgresStore(env.DATABASE_URL) : env.MEMORY ? memoryStore() : null } catch (err) { if (i === 0) log('waiting for the database:', err.code ?? err.message); await Bun.sleep(2000) }
  if (!store && !env.DATABASE_URL) { log('set DATABASE_URL, or MEMORY=1 to keep nothing'); process.exit(1) }
}

const worlds = new Map(), sockets = new Set(), made = new Map() // id → promise of a World; made: address → times
const started = Date.now()
let stopping = false, late = 0

async function enter(peer, m) {
  if (m?.t !== 'hello' || typeof m.world !== 'string' || typeof m.key !== 'string' || !/^[\w-]{22}$/.test(m.world) || !/^[0-9a-f]{32}$/.test(m.key)) return peer.close(4000, 'This page is out of date. Reload it.')
  if (m.v !== version) return peer.close(4007, 'The game was updated. Reload the page.')
  peer.key = hash(m.key)
  peer.name = String(m.name ?? '').replace(/[\p{C}\p{Z}]+/gu, ' ').trim().slice(0, 16) || 'Player'
  peer.skin = m.skin === 1 ? 1 : 0; peer.canTalk = voice.ready
  const row = await store.find(hash(m.world))
  if (!row) return peer.close(4001, 'There is no world behind this link.')
  if (!worlds.has(row.id)) {
    if (worlds.size >= MAX.open) return peer.close(4002, 'The server is full. Try again later.')
    const w = World.open(module, store, row, log)
    worlds.set(row.id, w); w.catch(() => worlds.delete(row.id))
  }
  const world = await worlds.get(row.id)
  await world.meet(peer.key)
  if (!peer.open || stopping) return
  // closed or stopped while we waited
  if (world.closed || world.failed) return peer.close(4012, 'The world is starting again.')
  for (const p of world.players.values()) if (p.key === peer.key) { world.leave(p); p.close(4003, 'You joined this world in another window.') }
  const i = world.guard(() => world.join(peer))
  if (i === -1) return peer.close(4002, 'This world is full.')
  if (i === -2) return peer.close(4005, 'Your saved player is unreadable. It was left as it is.')
  if (i >= 0) { peer.world = world; peer.link = m.world }
}

const json = (o, status = 200) => Response.json(o, { status, headers: { 'cache-control': 'no-store' } })
const addressOf = (req, server) => req.headers.get('cf-connecting-ip') ?? server.requestIP(req)?.address ?? '?'

const server = Bun.serve({
  port: Number(env.PORT ?? 8790), hostname: env.HOST ?? '127.0.0.1', maxRequestBodySize: 1024,
  async fetch(req, server) {
    const { pathname } = new URL(req.url), ip = addressOf(req, server)
    if (pathname === '/api/play') {
      if (env.ORIGIN && req.headers.get('origin') !== env.ORIGIN) return json({ error: 'wrong origin' }, 403)
      if (stopping || sockets.size >= MAX.sockets || [...sockets].filter(p => p.ip === ip).length >= MAX.perIp) return json({ error: 'too many players' }, 503)
      return server.upgrade(req, { data: { ip, open: true, tokens: MAX.burst, since: performance.now() } }) ? undefined : json({ error: 'expected a websocket' }, 426)
    }
    if (pathname === '/api/worlds' && req.method === 'POST') {
      if (env.ORIGIN && req.headers.get('origin') !== env.ORIGIN) return json({ error: 'wrong origin' }, 403)
      const hour = Date.now() - 3600000, times = (made.get(ip) ?? []).filter(t => t > hour)
      if (times.length >= MAX.newPerHour) return json({ error: 'Too many new worlds from your address. Try again in an hour.' }, 429)
      let seed; try { seed = (await req.json()).seed } catch { return json({ error: 'bad request' }, 400) }
      if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff) return json({ error: 'bad seed' }, 400)
      made.set(ip, [...times, Date.now()]); if (made.size > 10000) made.clear()
      try {
        if (await store.count() >= MAX.worlds) return json({ error: 'The server has no room for more worlds.' }, 503)
        const world = Buffer.from(crypto.getRandomValues(new Uint8Array(16))).toString('base64url')
        await store.create(hash(world), seed, LAND)
        return json({ world })
      } catch (err) { log('new world failed:', err.message); return json({ error: 'The server cannot reach its storage. Try again soon.' }, 503) }
    }
    if (pathname === '/api/file' && req.method === 'POST') {
      if (env.ORIGIN && req.headers.get('origin') !== env.ORIGIN) return json({ error: 'wrong origin' }, 403)
      let m; try { m = await req.json() } catch { return json({ error: 'bad request' }, 400) }
      const key = hash(String(m?.key)), peer = [...sockets].find(p => p.world && p.key === key && p.link === String(m.world))
      if (!peer) return json({ error: 'Join the world first.' }, 403)
      if (peer.copying || Date.now() - (peer.copied ?? 0) < 10000) return json({ error: 'Wait a few seconds before saving again.' }, 429)
      peer.copying = true; peer.copied = Date.now()
      const parts = peer.world.copy(peer), over = () => { peer.copying = false }
      return new Response(new ReadableStream({
        async pull(c) { try { const { done, value } = await parts.next(); if (done) { over(); c.close() } else c.enqueue(value) } catch (err) { over(); log('a file was not finished:', err.message); c.error(err) } },
        cancel() { over(); return parts.return() },
      }), { headers: { 'content-type': 'application/octet-stream', 'cache-control': 'no-store' } })
    }
    if (pathname === '/api/status') return json(await status())
    return json({ error: 'not found' }, 404)
  },
  websocket: {
    maxPayloadLength: 16384, idleTimeout: 30, backpressureLimit: MAX.buffered, closeOnBackpressureLimit: true,
    open(ws) {
      const p = ws.data
      p.send = (m) => { if (p.open) ws.send(m) }
      p.close = (code, why) => { if (p.open) { p.open = false; ws.close(code, why) } }
      sockets.add(p); p.timer = setTimeout(() => { if (!p.world) p.close(4000, 'Joining took too long.') }, 15000)
    },
    message(ws, m) {
      const p = ws.data, t = performance.now()
      if (!p.open) return
      p.tokens = Math.min(p.tokens + (t - p.since) * MAX.rate / 1000, MAX.burst); p.since = t
      if (--p.tokens < 0) return p.close(4004, 'Your browser sent too much.')
      if (typeof m === 'string') {
        if (p.world) {
          let text = '', edit = null; try { const o = JSON.parse(m); if (voice.take(p, o)) return; if (o.t === 'skin') return p.world.dress(p, o.skin); if (o.t === 'where') return p.world.guard(() => p.world.positions(p)); if (o.t === 'chat') text = tidy(o.text); else if (o.t === 'place' || o.t === 'forget') edit = o } catch { /* nothing to say */ }
          if (!text && !edit) return
          p.talk = Math.min((p.talk ?? 5) + (t - (p.talked ?? t)) / 500, 5); p.talked = t
          if (p.talk < 1) return p.send(JSON.stringify({ t: 'chat', text: 'Too fast. Wait a moment.' }))
          p.talk--; return p.world.guard(() => !edit ? p.world.chat(p, text) : edit.t === 'place' ? p.world.place(p, edit.name) : p.world.forget(p, edit.id))
        }
        if (p.entering) return p.close(4000, 'This page is out of date. Reload it.')
        p.entering = true
        let hello = null; try { hello = JSON.parse(m) } catch { /* refused in enter */ }
        enter(p, hello).catch((err) => { log('joining failed:', err.message); p.close(4006, 'The server cannot reach its storage. Try again soon.') })
      } else if (!p.world || m.byteLength % 4 || !p.world.take(p, new Uint32Array(m.buffer.slice(m.byteOffset, m.byteOffset + m.byteLength)))) p.close(4000, 'This page is out of date. Reload it.')
    },
    close(ws) { const p = ws.data; p.open = false; clearTimeout(p.timer); sockets.delete(p); if (p.world) { p.world.leave(p); if (!p.world.players.size) settle(p.world) } },
  },
})

// Save an empty world, then forget it. If saving fails the next round tries again.
async function settle(world) {
  if (!world.failed && (!await world.save() || world.players.size || world.unsaved)) return
  forget(world)
}
function forget(world) { world.close(); if (Bun.peek(worlds.get(world.id)) === world) worlds.delete(world.id) }

const opened = async () => (await Promise.allSettled(worlds.values())).flatMap(r => r.status === 'fulfilled' ? [r.value] : [])
async function status() {
  const all = await opened(), q = (l, f) => { const a = l.toSorted((x, y) => x - y); return a.length ? +a[Math.min(a.length - 1, Math.floor(a.length * f))].toFixed(2) : 0 }
  const ticks = all.flatMap(w => w.ticks)
  return {
    ok: !stopping && all.every(w => !w.saveError), up: Math.round((Date.now() - started) / 1000), worlds: all.length, players: all.reduce((n, w) => n + w.players.size, 0),
    tickMs: { p50: q(ticks, 0.5), p99: q(ticks, 0.99), max: q(ticks, 1) }, loadMs: q(all.flatMap(w => w.loads), 1), lateTicks: late,
    version, oldestSave: all.length ? Math.round((Date.now() - Math.min(...all.map(w => w.savedAt))) / 1000) : 0, saving: all.every(w => !w.saveError), memoryMb: Math.round(process.memoryUsage.rss() / 1048576),
  }
}

let due = performance.now() + TICK
async function loop() {
  while (!stopping) {
    for (const w of worlds.values()) { const x = Bun.peek(w); if (x instanceof World) { x.tick(); if (x.failed) forget(x) } }
    due += TICK
    const t = performance.now()
    if (t - due > 500) { late += Math.floor((t - due) / TICK); due = t } // stalled: do not race to catch up
    await Bun.sleep(Math.max(0, due - t))
  }
}
loop()
setInterval(async () => { for (const w of await opened()) w.players.size ? w.save() : settle(w) }, SAVE_MS)

async function stop(why) {
  if (stopping) return
  stopping = true; log('stopping:', why)
  const all = await opened()
  for (const w of all) { await w.saving; if (!await w.save()) log(`world ${w.id}: last save failed`) }
  for (const p of [...sockets]) p.close(4012, 'The server is restarting.')
  await Bun.sleep(100); await store.close(); server.stop(true); process.exit(0)
}
process.on('SIGTERM', () => stop('SIGTERM')); process.on('SIGINT', () => stop('SIGINT'))
log(`listening on ${server.hostname}:${server.port}`)
