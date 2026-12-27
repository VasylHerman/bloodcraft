// Runs the real module in Node: determinism, seams, budgets and trap reporting.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { open, CHUNK, PAD, MAX_SOLID, MAX_WATER } from '../web/wasm.js'
const module = new WebAssembly.Module(readFileSync(new URL('../web/game.wasm', import.meta.url)))
const fnv = (b) => { let h = 0x811c9dc5; for (const x of b) h = Math.imul(h ^ x, 0x01000193) >>> 0; return h }
const a = open(module), b = open(module)
const chunk = (w, seed, cx, cz) => { w.buf ??= w.alloc(CHUNK); w.e.bc_generate(seed, cx, cz, w.buf, CHUNK); return w.view('u8', w.buf, CHUNK) }

// b generates in another order: no hidden state
const at = [[0, 0], [5, -3], [-100, 77], [1000, 1000]]
const first = at.map(([x, z]) => fnv(chunk(a, 42, x, z)))
assert.deepEqual([...at].reverse().map(([x, z]) => fnv(chunk(b, 42, x, z))).reverse(), first)
// same value as `golden terrain hash` in pkg/world/world_tests.blood (native build)
const golden = Number(/golden: u32 = (\d+)/.exec(readFileSync(new URL('../pkg/world/world_tests.blood', import.meta.url), 'utf8'))[1])
assert.equal(first[0], golden, `chunk hash ${first[0]}`)

const p = a.alloc(PAD), l = a.alloc(PAD), s = a.alloc(MAX_SOLID * 32), t = a.alloc(MAX_WATER * 32), n = a.alloc(16)
assert.throws(() => { try { a.e.bc_mesh(p, 4, l, 4, s, MAX_SOLID * 8, t, MAX_WATER * 8, n, 3) } catch (e) { throw a.trap(e) } }, /wasm trap/)
console.log('wasm: ok')
