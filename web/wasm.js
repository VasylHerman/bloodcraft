// Module loading and linear-memory helpers, shared by the page and the workers.
const TRAPS = { 1: 'integer overflow', 2: 'division by zero', 3: 'shift out of range', 4: 'index out of bounds', 5: 'requires violated', 6: 'ensures violated', 9: 'assertion failed', 11: 'heap budget exceeded', 18: 'use after free', 19: 'double free' }
const KINDS = { u8: Uint8Array, u32: Uint32Array, i32: Int32Array, f32: Float32Array, f64: Float64Array }

export function open(module) {
  if (WebAssembly.Module.imports(module).length) throw Error('unexpected wasm imports')
  const e = new WebAssembly.Instance(module, {}).exports
  e.__wasm_call_ctors()
  // views are recreated on every use: growth detaches them
  const view = (kind, ptr, n) => new KINDS[kind](e.memory.buffer, ptr, n)
  const alloc = (bytes) => {
    const p = e.blood_alloc(bytes, 16) >>> 0
    if (!p) throw Error(`wasm allocation of ${bytes} bytes failed`)
    return p
  }
  const trap = (err) => {
    if (!(err instanceof WebAssembly.RuntimeError)) return err
    const v = new DataView(e.memory.buffer, e.__blood_last_trap_ptr() >>> 0, 16)
    const kind = v.getUint32(0, true), fn = v.getUint32(8, true), len = v.getUint32(12, true)
    const name = len ? new TextDecoder().decode(view('u8', fn, len)) : `#${fn}`
    return Error(`wasm trap: ${TRAPS[kind] ?? `kind ${kind}`} in ${name} (expr ${v.getUint32(4, true)})`)
  }
  return { e, view, alloc, trap }
}
/// What new worlds are made of, see docs/spec/terrain.md.
export const LAND = 2
export const CHUNK = 32768, PAD = 5832, QUAD = 32, MAX_SOLID = 24576, MAX_WATER = 12288
