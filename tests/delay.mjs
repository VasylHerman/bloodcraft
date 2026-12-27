// Play over a slow line: 100 ms each way with jitter, then cut lines.
import assert from 'node:assert/strict'
import { startServer, join, until, sleep } from './lib/guest.mjs'

const Real = globalThis.WebSocket, live = new Set()
class Slow {
  constructor(url) {
    const s = this.s = new Real(url); s.binaryType = 'arraybuffer'; live.add(this)
    const later = this.later(); this.out = this.later()
    s.onopen = () => later(() => this.onopen?.()); s.onmessage = (e) => later(() => this.onmessage?.(e)); s.onclose = (e) => { live.delete(this); later(() => this.onclose?.(e)) }
  }
  // in order, like the real thing
  later() { let last = 0; const q = []; return (f) => { q.push(f); last = Math.max(last, performance.now() + 85 + Math.random() * 30); setTimeout(() => q.shift()(), last - performance.now()) } }
  send(m) { this.out(() => { if (this.s.readyState === 1) this.s.send(m) }) }
  close(c) { this.s.close(c) }
  get readyState() { return this.s.readyState } get bufferedAmount() { return 0 } set binaryType(_) {}
}
globalThis.WebSocket = Slow
const s = await startServer({ MEMORY: '1' })
try {
  const world = await s.create(1), a = await join(s, world), b = await join(s, world)
  await until('sight', () => a.friends().length === 1)
  const z = a.eye()[2]; a.buttons = 1; await sleep(120); assert.ok(a.eye()[2] < z - 0.02, 'own movement does not wait for the server')
  a.off.length = 0; let t = 0
  while (t++ < 40) { a.buttons = [1, 65, 17, 81, 5, 9, 2, 0][Math.floor(Math.random() * 8)]; a.yaw += Math.random() * 2 - 1; await sleep(250) }
  a.buttons = 0
  const off = a.off.toSorted((x, y) => x - y), share = off.filter(o => o < 0.001).length / off.length
  assert.ok(share > 0.97, `only ${(share * 100).toFixed(1)}% of the guesses held`); assert.ok(off.at(-1) < 1.5, `jumped ${off.at(-1)}`)
  const kb = a.net.stats.bytes
  // cut both lines
  for (const k of [...live]) k.close()
  await until('drop noticed', () => a.downs && b.downs); await until('back', () => a.net.up && b.net.up)
  assert.equal(a.ended, null); await until('sight again', () => a.friends().length === 1 && b.friends().length === 1)
  const at = a.eye(); a.buttons = 1 | 16
  // a tree may be in the way
  await until('moves again', async () => { a.yaw += 1.6; await sleep(700); return Math.hypot(a.eye()[0] - at[0], a.eye()[2] - at[2]) > 0.5 }); a.buttons = 0
  console.log(`delay: ok (${(share * 100).toFixed(1)}% exact, worst ${off.at(-1).toFixed(2)} blocks, ${(kb / a.net.stats.states * 20 / 1024).toFixed(1)} KB/s with the join)`)
  a.leave(); b.leave()
} catch (err) { console.error(s.out.join('')); throw err } finally { await s.stop() }
process.exit(0)
