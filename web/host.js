import { open } from './wasm.js'
import { createRenderer } from './gl.js'
import { createStream } from './stream.js'
const q = new URLSearchParams(location.search), seed = Number(q.get('seed') ?? 1), radius = Number(q.get('rd') ?? 8)
const module = await WebAssembly.compileStreaming(fetch('game.wasm')), w = open(module)
const px = w.alloc(72 * 1024), n = w.e.bc_paint(px, 72 * 256)
const renderer = createRenderer(document.getElementById('gl'), w.view('u8', px, n * 1024), n)
const h = w.e.bc_init(seed, radius)
const fail = (e) => { console.error(e.message); document.body.dataset.error = e.message }
const stream = createStream({ w, h, module, seed, renderer, load: async () => null, onError: fail })
const cam = { x: Number(q.get('x') ?? 8), y: Number(q.get('y') ?? 95), z: Number(q.get('z') ?? 8), yaw: Number(q.get('yaw') ?? 0.7), pitch: Number(q.get('pitch') ?? -0.3) }
const keys = new Set()
addEventListener('keydown', e => keys.add(e.code)); addEventListener('keyup', e => keys.delete(e.code))
const canvas = document.getElementById('gl')
canvas.onclick = () => canvas.requestPointerLock()
addEventListener('mousemove', e => { if (document.pointerLockElement) { cam.yaw -= e.movementX * 0.0025; cam.pitch = Math.max(-1.55, Math.min(1.55, cam.pitch - e.movementY * 0.0025)) } })
const perf = window.perf = { frames: [], stream: stream.stats, gl: renderer.stats, start: performance.now() }
let last = performance.now()
function frame(t) {
  const dt = Math.min((t - last) / 1000, 0.1); last = t
  const f = (keys.has('KeyW') ? 1 : 0) - (keys.has('KeyS') ? 1 : 0), s = (keys.has('KeyD') ? 1 : 0) - (keys.has('KeyA') ? 1 : 0), v = 20 * dt
  cam.x += (-Math.sin(cam.yaw) * f + Math.cos(cam.yaw) * s) * v; cam.z += (-Math.cos(cam.yaw) * f - Math.sin(cam.yaw) * s) * v
  cam.y += ((keys.has('Space') ? 1 : 0) - (keys.has('ShiftLeft') ? 1 : 0)) * v
  const c0 = performance.now()
  try {
    w.e.bc_move(h, cam.x, cam.y, cam.z); stream.pump(4)
    renderer.resize(devicePixelRatio)
    renderer.draw({ eye: [cam.x, cam.y, cam.z], yaw: cam.yaw, pitch: cam.pitch, fov: 1.22, far: radius * 16, dark: 0, sun: [0.5, 0.86, 0], sky: [0.72, 0.84, 1], zenith: [0.36, 0.58, 0.95], time: t / 1000, target: null, boxCount: 0 })
  } catch (e) { return fail(w.trap(e)) }
  perf.frames.push(performance.now() - c0)
  if (stream.stats.gens > 4 && stream.stats.pending === 0) document.body.dataset.ready ??= String(performance.now() - perf.start)
  requestAnimationFrame(frame)
}
requestAnimationFrame(frame)
