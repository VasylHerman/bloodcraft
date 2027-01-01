// Two players and one world without sockets: chest, sleep, death, coming back, a trap.
import assert from 'node:assert/strict'
import { World } from '../server/world.mjs'
import { open } from '../web/wasm.js'
import { module } from './lib/guest.mjs'

const saved = { state: null, chunks: new Map(), players: new Map() }, row = () => ({ id: 1, seed: 1, state: saved.state })
const store = {
  changed: async () => [...saved.chunks.keys()].map(k => k.split(',').map(Number)), chunk: async (_, x, z) => saved.chunks.get(`${x},${z}`), player: async (_, k) => saved.players.get(k) ?? null,
  places: async () => [], commit: async (_, state, chunks, players) => { saved.state = state; for (const [x, z, b] of chunks) saved.chunks.set(`${x},${z}`, b); for (const p of players) saved.players.set(p.key, p.state) },
}
const logs = [], start = () => World.open(module, store, row(), (m) => logs.push(m))

class Peer {
  constructor(key) { Object.assign(this, { key, name: key, open: true, closed: null, seq: 0, hudWords: new Uint32Array(104), yaw: 0, pitch: 0 }) }
  send(m) {
    if (typeof m === 'string') { const o = JSON.parse(m); if (o.t === 'welcome') { this.w = open(module); this.h = this.w.e.bc_init(o.seed, o.land, 3); this.buf = this.w.alloc(32768 * 4); this.view = this.w.alloc(96); this.hp = this.w.alloc(416); this.bx = this.w.alloc(32768); this.w.e.bc_visit(this.h, this.buf, 0) } return }
    if (m[0] !== 1) return
    this.w.view('u32', this.buf, m.length - 1).set(m.subarray(1)); assert.ok(this.w.e.bc_apply(this.h, this.buf, m.length - 1))
    this.boxes = this.w.e.bc_frame(this.h, 1, this.view, 12, this.hp, 104, this.bx, 8192); this.hudWords = this.w.view('u32', this.hp, 104).slice()
  }
  close(code) { this.closed = code; this.open = false }
  input(buttons, pressed = 0) { const d = new Uint32Array(7), f = new Float32Array(d.buffer); d.set([1, ++this.seq, buttons, pressed]); f[4] = this.yaw; f[5] = this.pitch; d[6] = this.selected ?? 0; world.take(this, d); this.w.e.bc_tick(this.h, buttons, pressed, f[4], f[5], d[6]) }
  act(k, a = 0, b = 0) { world.take(this, new Uint32Array([2, k, a, b])) }
  slot(i) { const v = this.hudWords[i < 76 ? 16 + i : 24 + i]; return [v & 255, v >> 8 & 255] }
  get screen() { return this.hudWords[4] }
  get friends() { const p = this.w.alloc(128); return this.w.e.bc_friends(this.h, 1, p, 16) }
  count(id, from = 0, to = 36) { let n = 0; for (let i = from; i < to; i++) { const [x, c] = this.slot(i); if (x === id) n += c } const h = this.hudWords[6]; return from === 0 && (h & 255) === id ? n + (h >> 8 & 255) : n }
}
const tick = (n = 1, each = () => {}) => { for (let i = 0; i < n; i++) { each(); world.tick(); if (world.failed) throw world.failed } }
const edit = (key, f) => { const b = saved.players.get(key), d = new Uint32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); f(d); saved.players.set(key, new Uint8Array(d.buffer)) }
const f64 = (d, at, v) => new Float64Array(1).fill(v).forEach((x) => { const u = new Uint32Array(new Float64Array([x]).buffer); d[at] = u[0]; d[at + 1] = u[1] })
const enter = async (key) => { const p = new Peer(key); await world.meet(key); assert.ok(world.join(p) >= 0); return p }
const quit = async () => { for (const p of [...world.players.values()]) world.leave(p); assert.ok(await world.save()); world.close() }

// first visit makes the saves, then they are given things
let world = await start(), a = await enter('ann'), b = await enter('bo')
tick(60, () => { a.input(0); b.input(0) }); assert.equal(a.friends, 1); await quit()
const item = (id, n) => id | n << 8
edit('ann', d => { d[19] = item(35, 1); d[20] = item(65, 50); d[21] = item(66, 33) })
edit('bo', d => { d[19] = item(65, 14); d[20] = item(64, 9) })
// 12600: dark enough for bed, too light for zombies
const setTime = (t) => { const b = saved.state, d = new Uint32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); d[2] = t; d[3] = 0; saved.state = new Uint8Array(d.buffer) }
setTime(1000)
world = await start(); a = await enter('ann'); b = await enter('bo'); tick(60, () => { a.input(0); b.input(0) })
const both = (n = 1) => tick(n, () => { a.input(0); b.input(0) })
// stored chunks arrive between ticks
const warm = async () => { for (let i = 0; i < 60; i++) { both(); await null; await null; await new Promise(setImmediate) } }
const place = (p, slot) => { p.selected = slot; const had = p.slot(slot)[1]; for (let i = 0; i < 24 && p.slot(slot)[1] === had; i++) { p.yaw = i * 0.7; p.pitch = -0.6 - (i % 3) * 0.15; p.input(256, 256); world.tick(); p.input(0); world.tick(); if (p.screen) p.act(2) } assert.equal(p.slot(slot)[1], had - 1, 'placed') }
// they stand on the same spot, so they can use the same block with the same look
const use = (p, like) => { p.yaw = like.yaw; p.pitch = like.pitch; p.input(256, 256); world.tick(); p.input(0); world.tick() }

place(a, 0); a.selected = b.selected = 8
use(a, a); use(b, a); assert.deepEqual([a.screen, b.screen], [4, 4])
let r = 12345; const rnd = (n) => (r = Math.imul(r, 1103515245) + 12345 >>> 0, (r >>> 8) % n)
const total = (id) => a.count(id) + b.count(id) + a.count(id, 49, 76)
for (let i = 0; i < 3000; i++) {
  const p = rnd(2) ? a : b; p.act(0, rnd(2) ? 49 + rnd(6) : rnd(12), rnd(3))
  if (rnd(3) === 0) { both(); assert.deepEqual([total(65), total(66), total(64)], [64, 33, 9], `after ${i} clicks`); for (let k = 49; k < 76; k++) assert.deepEqual(a.slot(k), b.slot(k)) }
}
// leaving with a full hand loses nothing
for (let k = 0; k < 40 && !(b.hudWords[6] >> 8); k++) { b.act(0, rnd(2) ? k % 12 : 49 + k % 6, 0); both() }
world.leave(b); const mine = saved.players.size; await world.save(); assert.equal(saved.players.size, mine)
b = await enter('bo'); both(); assert.deepEqual([total(65), total(66), total(64)], [64, 33, 9])
a.act(2); both(2); assert.equal(a.screen, 0)
await quit(); setTime(12600); edit('ann', d => { assert.equal(d[54], 0); d[54] = d[27]; d[27] = item(37, 1) }); world = await start(); a = await enter('ann'); b = await enter('bo'); await warm()

// night: one asleep is not enough
place(a, 8); a.selected = b.selected = 8; const time = () => a.hudWords[95]
use(a, a); assert.ok(a.hudWords[96] > 0, 'asleep'); const evening = time(); both(150); assert.equal(time(), evening + 150); assert.ok(a.hudWords[96] > 100)
b.pitch = a.pitch; b.yaw = a.yaw; use(b, a); assert.ok(b.hudWords[96] > 0); both(110); assert.ok(time() >= 24000 && time() < 24100, `it is ${time()}`); assert.deepEqual([a.hudWords[96], b.hudWords[96]], [0, 0])

// a deadly fall: things stay behind for the other, the dead one wakes at the bed
await quit()
const coal = [a.count(65), b.count(65)], all = a.count(66) + b.count(66)
edit('ann', d => { f64(d, 3, 120); f64(d, 7, 2) }) // y, health
world = await start(); a = await enter('ann'); b = await enter('bo'); await warm(); both(60)
assert.equal(a.hudWords[5], 1); assert.equal(a.count(65), 0); assert.equal(b.friends, 0, 'the dead are not drawn')
// what fell about has to be fetched; now and then sideways, round obstacles
for (let i = 0; i < 3000 && b.hudWords[93]; i++) {
  const [x, , z] = b.w.view('f64', b.view, 3), at = b.w.view('f32', b.bx + (b.boxes - 1) * 64, 3)
  if (i % 40 === 0) b.yaw = rnd(4) ? Math.atan2(x - at[0], z - at[2]) : rnd(63) / 10
  tick(1, () => { a.input(0); b.input(1 | 16) })
}
assert.equal(b.count(65), coal[0] + coal[1]); assert.equal(b.count(66), all)
a.act(3); both(40); assert.equal(a.hudWords[5], 0); assert.equal(a.hudWords[0], 20); assert.equal(b.friends, 1)
a.w.e.bc_frame(a.h, 1, a.view, 12, a.hp, 104, a.bx, 8192); assert.ok(a.w.view('f64', a.view, 3)[1] < 99)

// a trap ends this copy only; the last save opens again
await world.save(); assert.throws(() => { world.guard(() => world.e.bc_state(world.h, 0, world.state, 10)); throw world.failed }, /requires violated/)
assert.deepEqual([a.closed, b.closed], [4012, 4012]); assert.equal(logs.length, 1)
world = await start(); b = await enter('bo'); tick(10, () => b.input(0)); assert.equal(b.count(65), coal[0] + coal[1])
console.log('shared: ok'); process.exit(0)
