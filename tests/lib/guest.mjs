// A player without a screen: the page's module and connection, driven by a test.
import { readFileSync } from 'node:fs'
import { spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { open } from '../../web/wasm.js'
import { createNet } from '../../web/net.js'

const root = new URL('../../', import.meta.url).pathname
const wasm = readFileSync(`${root}web/game.wasm`)
export const module = new WebAssembly.Module(wasm), version = createHash('sha256').update(wasm).digest('hex').slice(0, 16)
export const sleep = (ms) => new Promise(ok => setTimeout(ok, ms))
export async function until(what, f, ms = 8000) { const end = Date.now() + ms; for (;;) { const v = await f(); if (v) return v; if (Date.now() > end) throw Error(`timed out: ${what}`); await sleep(20) } }

export async function startServer(env = {}) {
  const port = 20000 + Math.floor(Math.random() * 20000), out = []
  const bun = process.env.BUN ?? 'bun', p = spawn(bun, ['server/main.mjs'], { cwd: root, env: { ...process.env, PORT: port, SAVE_MS: 500, ...env } })
  p.stdout.on('data', d => out.push(String(d))); p.stderr.on('data', d => out.push(String(d)))
  const exit = new Promise(ok => p.on('exit', ok)); exit.then(() => { p.gone = true })
  const url = `http://127.0.0.1:${port}`
  await until('server start', async () => { if (p.gone) throw Error(`server died: ${out.join('')}`); return fetch(`${url}/api/status`).catch(() => null) }, 20000)
  return { url, out, stop: () => { p.kill('SIGTERM'); return exit }, create: async (seed) => (await (await fetch(`${url}/api/worlds`, { method: 'POST', body: JSON.stringify({ seed }) })).json()).world, status: async () => (await fetch(`${url}/api/status`)).json() }
}

export const newKey = () => Buffer.from(crypto.getRandomValues(new Uint8Array(16))).toString('hex')

export async function join(server, world, { name = 'Tester', key = newKey(), radius = 3, v = version } = {}) {
  const g = { key, name, buttons: 0, pressed: 0, yaw: 0, pitch: 0, selected: 0, seq: 0, names: [], chat: [], voice: [], places: null, at: null, events: [], ended: null, downs: 0, maxOff: 0, off: [] }
  const net = g.net = createNet({ url: server.url.replace('http', 'ws') + '/api/play', hello: { v, world, key, name }, onDown: () => { g.downs++ }, onEnd: (why) => { g.ended = why } })
  const w = g.w = open(module), e = w.e, at = w.alloc(8), cells = w.alloc(32768), enc = w.alloc(34825), st = w.alloc(32768 * 4), view = w.alloc(96), hud = w.alloc(416), boxes = w.alloc(512 * 64), ev = w.alloc(1024), fr = w.alloc(256)
  let first; const ready = new Promise(ok => { first = ok })
  const eye = () => { e.bc_frame(g.h, 1, view, 12, hud, 104, boxes, 512 * 16); return [...w.view('f64', view, 3)] }
  net.start({
    welcome(m) {
      g.you = m.you; g.canTalk = m.voice; g.seed = m.seed; g.land = m.land; g.seq = 0; g.h ??= e.bc_init(m.seed, m.land, radius)
      const p = m.changed.length ? w.alloc(m.changed.length * 4) : at
      w.view('i32', p, m.changed.length).set(m.changed); e.bc_visit(g.h, p, m.changed.length); g.settled = 0; first()
    },
    names(n) { g.names = n },
    chat(text) { g.chat.push(text) },
    voice(m) { g.voice.push(m) },
    places(v) { g.places = v },
    where(v) { g.at = v },
    state(d) {
      const a = eye(); w.view('u32', st, d.length).set(d)
      if (!e.bc_apply(g.h, st, d.length)) throw Error('a state was refused')
      const b = eye(), o = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]); g.off.push(o)
    },
  })
  const put = (cx, cz, b) => {
    if (b) { w.view('u8', enc, b.length).set(b); if (!e.bc_decode(enc, b.length, cells, 32768)) throw Error('bad chunk') } else e.bc_generate(g.seed, g.land, cx, cz, cells, 32768)
    e.bc_put_chunk(g.h, cx, cz, cells, 32768, b ? 1 : 0)
  }
  g.step = () => {
    if (g.h === undefined) return
    for (let i = 0, k; i < 8 && (k = e.bc_next_chunk(g.h, at, 2)); i++) { const [x, z] = w.view('i32', at, 2); if (k === 2) net.want(x, z).then(b => put(x, z, b)); else put(x, z, null) }
    e.bc_next_unload(g.h, at, 2)
    e.bc_tick(g.h, g.buttons, g.pressed, Math.fround(g.yaw), Math.fround(g.pitch), g.selected)
    net.input(++g.seq, g.buttons, g.pressed, g.yaw, g.pitch, g.selected); g.pressed = 0
    g.events.push(...w.view('u32', ev, e.bc_events(g.h, ev, 256)))
  }
  const timer = setInterval(g.step, 50)
  Object.assign(g, {
    eye, hud: () => { eye(); return w.view('u32', hud, 104).slice() }, slot: (i) => { const v = g.hud()[i < 76 ? 16 + i : 24 + i]; return { id: v & 255, n: v >> 8 & 255 } },
    friends: () => { const n = e.bc_friends(g.h, 1, fr, 32); return Array.from({ length: n }, (_, i) => [...w.view('f64', fr + i * 32, 4)]) },
    block(x, y, z) { const n = e.bc_chunk(g.h, x >> 4, z >> 4, cells, 32768, enc, 34825); return n ? w.view('u8', cells, 32768)[(z & 15) << 11 | (x & 15) << 7 | y] : -1 },
    leave: () => { clearInterval(timer); net.close() },
  })
  await Promise.race([ready, until('join', () => g.ended)])
  if (g.ended) { clearInterval(timer); net.close() } else await until('landing', () => { const h = g.hud(); return h[0] > 0 && eye()[1] < 99 && g.block(...eye().map(Math.floor)) >= 0 })
  return g
}
