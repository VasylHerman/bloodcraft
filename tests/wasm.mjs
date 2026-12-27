import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const mod = new WebAssembly.Module(readFileSync(new URL('../web/game.wasm', import.meta.url)))
assert.deepEqual(WebAssembly.Module.imports(mod), [])
const e = new WebAssembly.Instance(mod, {}).exports
e.__wasm_call_ctors()
assert.equal(e.bc_add(2, 40), 42)
assert.equal(e.bc_wrap_mul(0xdeadbeef, 0x9e3779b1) | 0, Math.imul(0xdeadbeef, 0x9e3779b1))
const p = e.blood_alloc(1024, 16) >>> 0
assert.equal(e.bc_fill(p, 256, 16, 16), 256)
const h = e.bc_open()
assert.equal(e.bc_tick(h), 1)
assert.equal(e.bc_tick(h), 2)
const kind = () => new DataView(e.memory.buffer).getUint32(e.__blood_last_trap_ptr() >>> 0, true)
assert.throws(() => e.bc_add(0x7fffffff, 1), WebAssembly.RuntimeError); assert.equal(kind(), 1)
assert.throws(() => e.bc_fill(p, 4, 16, 16), WebAssembly.RuntimeError); assert.equal(kind(), 4)
assert.equal(e.bc_tick(h), 3)
console.log('wasm: ok')
