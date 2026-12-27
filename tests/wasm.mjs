// Runs the real module in Node: determinism, seams, budgets and trap reporting.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { open, CHUNK, PAD, MAX_SOLID, MAX_WATER } from '../web/wasm.js'
const module = new WebAssembly.Module(readFileSync(new URL('../web/game.wasm', import.meta.url)))
const fnv = (b) => { let h = 0x811c9dc5; for (const x of b) h = Math.imul(h ^ x, 0x01000193) >>> 0; return h }
const a = open(module), b = open(module)
const chunk = (w, seed, cx, cz) => { w.buf ??= w.alloc(CHUNK); w.e.bc_generate(seed, w.land ?? 1, cx, cz, w.buf, CHUNK); return w.view('u8', w.buf, CHUNK) }

// b generates in another order: no hidden state
const at = [[0, 0], [5, -3], [-100, 77], [1000, 1000]]
const first = at.map(([x, z]) => fnv(chunk(a, 42, x, z)))
assert.deepEqual([...at].reverse().map(([x, z]) => fnv(chunk(b, 42, x, z))).reverse(), first)
// same value as `golden terrain hash` in pkg/world/world_tests.blood (native build)
const golden = Number(/golden: u32 = (\d+)/.exec(readFileSync(new URL('../pkg/world/world_tests.blood', import.meta.url), 'utf8'))[1])
assert.equal(first[0], golden, `chunk hash ${first[0]}`)
a.land = 2
const newer = Number(/newer: u32 = (\d+)/.exec(readFileSync(new URL('../pkg/world/world_tests.blood', import.meta.url), 'utf8'))[1])
assert.equal(fnv(chunk(a, 42, 0, 0)), newer, `chunk hash ${fnv(chunk(a, 42, 0, 0))}`)

const p = a.alloc(PAD), l = a.alloc(PAD), s = a.alloc(MAX_SOLID * 32), t = a.alloc(MAX_WATER * 32), n = a.alloc(16)
assert.throws(() => { try { a.e.bc_mesh(p, 4, l, 4, s, MAX_SOLID * 8, t, MAX_WATER * 8, n, 3) } catch (e) { throw a.trap(e) } }, /wasm trap/)
// two games fed the same input end in the same state
const play = (w) => {
  const h = w.e.bc_init(7, 2, 3), at = w.alloc(8), c = w.alloc(CHUNK), out = w.alloc(49152 * 4)
  while (w.e.bc_next_chunk(h, at, 2)) { const [x, z] = w.view('i32', at, 2); w.e.bc_generate(7, 2, x, z, c, CHUNK); w.e.bc_put_chunk(h, x, z, c, CHUNK, 0) }
  for (let i = 0; i < 600; i++) w.e.bc_tick(h, i % 90 < 60 ? 1 | 16 : 128, 0, i * 0.01, -1.2, 0)
  return [...w.view('u32', out, w.e.bc_save(h, out, 49152))]
}
const one = play(a)
assert.deepEqual(play(b), one)
assert.ok(one[2] >= 1600, 'the game ran')
console.log('wasm: ok')
