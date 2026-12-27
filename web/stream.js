// Moves chunks and meshes between the main instance, the workers, storage and the GPU.
import { CHUNK, PAD, QUAD, MAX_SOLID, MAX_WATER } from './wasm.js'

export const keyOf = (cx, sy, cz) => `${cx},${sy},${cz}`

export function createStream({ w, h, module, seed, land, renderer, load, onError }) {
  const n = Math.min(Math.max((navigator.hardwareConcurrency || 4) - 1, 2), 6)
  const at = w.alloc(16), blocks = w.alloc(PAD), light = w.alloc(PAD), cells = w.alloc(CHUNK)
  const solid = w.alloc(MAX_SOLID * QUAD), water = w.alloc(MAX_WATER * QUAD), counts = w.alloc(16)
  const versions = new Map(), arrived = [], meshed = []
  const stats = { genMs: 0, gens: 0, meshMs: 0, meshes: 0, meshMax: 0, insertMs: 0, inserts: 0, insertMax: 0, pending: 0 }
  let next = 0, inGen = 0, inMesh = 0, epoch = 0
  const workers = Array.from({ length: n }, () => {
    const k = new Worker(new URL('worker.js', import.meta.url), { type: 'module' })
    k.onmessage = ({ data: m }) => {
      if (m.type === 'error') onError(Error(m.message))
      else if (m.type === 'chunk') { stats.genMs += m.ms; stats.gens++; arrived.push(m) }
      else { inMesh--; stats.meshMs += m.ms; stats.meshes++; stats.meshMax = Math.max(stats.meshMax, m.ms); meshed.push(m) }
    }
    k.onerror = (e) => onError(Error(e.message))
    k.postMessage({ type: 'init', module })
    return k
  })
  const send = (m, t = []) => workers[next++ % n].postMessage(m, t)
  const e = w.e

  function show(key, m) { const [cx, sy, cz] = key.split(',').map(Number); renderer.setSection(key, cx, sy, cz, m) }

  function pump(budgetMs) {
    const end = performance.now() + budgetMs
    for (let r; inGen < n * 3 && (r = e.bc_next_chunk(h, at, 2));) {
      const [cx, cz] = w.view('i32', at, 2), mine = epoch; inGen++
      load(cx, cz, r).then(saved => { if (mine === epoch) send({ type: 'chunk', seed, land, cx, cz, saved, epoch }) }, onError)
    }
    while (arrived.length && performance.now() < end) {
      const m = arrived.shift(), t = performance.now()
      if (m.epoch !== epoch) continue
      inGen--
      if (m.corrupt) console.warn(`saved chunk ${m.cx},${m.cz} was unreadable and was regenerated`)
      w.view('u8', cells, CHUNK).set(m.cells)
      e.bc_put_chunk(h, m.cx, m.cz, cells, CHUNK, m.saved ? 1 : 0)
      const ms = performance.now() - t; stats.insertMs += ms; stats.inserts++; stats.insertMax = Math.max(stats.insertMax, ms)
    }
    while (meshed.length && performance.now() < end) {
      const m = meshed.shift()
      if (versions.get(m.key) === m.version) show(m.key, m)
    }
    while (inMesh < n * 4 && performance.now() < end) {
      const r = e.bc_next_mesh(h, at, 3, blocks, PAD, light, PAD)
      if (!r) break
      const key = keyOf(...w.view('i32', at, 3)), version = (versions.get(key) ?? 0) + 1
      versions.set(key, version)
      if (r === 2) { show(key, null); continue }
      const b = w.view('u8', blocks, PAD).slice(), l = w.view('u8', light, PAD).slice()
      inMesh++; send({ type: 'mesh', key, version, blocks: b, light: l }, [b.buffer, l.buffer])
    }
    for (let i = 0; i < 4 && e.bc_next_unload(h, at, 2); i++) {
      const [cx, cz] = w.view('i32', at, 2)
      for (let sy = 0; sy < 8; sy++) { const key = keyOf(cx, sy, cz); versions.delete(key); show(key, null) }
    }
    stats.pending = inGen + inMesh + arrived.length + meshed.length
  }

  // Edits near the player are meshed at once, so a broken block never lags a frame behind.
  function meshNow(limit) {
    for (let i = 0; i < limit; i++) {
      const r = e.bc_next_mesh(h, at, 3, blocks, PAD, light, PAD)
      if (!r) return
      const key = keyOf(...w.view('i32', at, 3))
      versions.set(key, (versions.get(key) ?? 0) + 1)
      if (r === 2) { show(key, null); continue }
      e.bc_mesh(blocks, PAD, light, PAD, solid, MAX_SOLID * 8, water, MAX_WATER * 8, counts, 3)
      const [opaque, cutout, fluid] = w.view('u32', counts, 3)
      show(key, { opaque, cutout, fluid, parts: [w.view('u8', solid, opaque * QUAD), w.view('u8', solid + (MAX_SOLID - cutout) * QUAD, cutout * QUAD), w.view('u8', water, fluid * QUAD)] })
    }
  }
  // forget what is on its way
  const reset = () => { epoch++; inGen = 0 }
  return { pump, meshNow, reset, stats, close: () => workers.forEach(k => k.terminate()) }
}
