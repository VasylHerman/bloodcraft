// Pure jobs on a private module instance: terrain and meshing.
import { open, CHUNK, PAD, QUAD, MAX_SOLID, MAX_WATER } from './wasm.js'
let w, cells, blocks, light, solid, water, counts, data
onmessage = ({ data: m }) => {
  try {
    if (m.type === 'init') {
      w = open(m.module)
      cells = w.alloc(CHUNK); blocks = w.alloc(PAD); light = w.alloc(PAD); counts = w.alloc(16); data = w.alloc(65536)
      solid = w.alloc(MAX_SOLID * QUAD); water = w.alloc(MAX_WATER * QUAD)
      return
    }
    const t = performance.now()
    if (m.type === 'chunk') {
      let ok = false
      if (m.saved) {
        w.view('u8', data, m.saved.length).set(m.saved)
        ok = w.e.bc_decode(data, m.saved.length, cells, CHUNK)
      }
      if (!ok) w.e.bc_generate(m.seed, m.land, m.cx, m.cz, cells, CHUNK)
      const out = w.view('u8', cells, CHUNK).slice()
      postMessage({ type: 'chunk', cx: m.cx, cz: m.cz, cells: out, saved: ok, epoch: m.epoch, corrupt: !!m.saved && !ok, ms: performance.now() - t }, [out.buffer])
    } else {
      w.view('u8', blocks, PAD).set(m.blocks); w.view('u8', light, PAD).set(m.light)
      w.e.bc_mesh(blocks, PAD, light, PAD, solid, MAX_SOLID * 8, water, MAX_WATER * 8, counts, 3)
      const [opaque, cutout, fluid] = w.view('u32', counts, 3)
      const out = new Uint8Array((opaque + cutout + fluid) * QUAD)
      out.set(w.view('u8', solid, opaque * QUAD))
      out.set(w.view('u8', solid + (MAX_SOLID - cutout) * QUAD, cutout * QUAD), opaque * QUAD)
      out.set(w.view('u8', water, fluid * QUAD), (opaque + cutout) * QUAD)
      postMessage({ type: 'mesh', key: m.key, version: m.version, quads: out, opaque, cutout, fluid, ms: performance.now() - t }, [out.buffer])
    }
  } catch (err) { postMessage({ type: 'error', message: String(w ? w.trap(err).message : err) }) }
}
