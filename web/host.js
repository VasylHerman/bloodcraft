// The page: loads the module, runs 20 ticks a second, draws in between, saves.
import { open } from './wasm.js'
import { createRenderer } from './gl.js'
import { createStream } from './stream.js'
import { createInput } from './input.js'
import { createAudio } from './audio.js'
import { openStorage } from './storage.js'
import { createUi } from './ui.js'

const $ = (id) => document.getElementById(id), q = new URLSearchParams(location.search)
const TICK = 50, HUD = 100, BOXES = 512, SAVE = 40960, ENCODED = 34825
const settings = { radius: 8, fov: 70, sensitivity: 1, volume: 0.6 }
try { Object.assign(settings, JSON.parse(localStorage.getItem('bloodcraft') ?? '{}')) } catch { /* unreadable settings */ }
const radius = Math.max(3, Math.min(12, Math.round(Number(q.get('rd') ?? settings.radius)) || 8))
const audio = createAudio(); audio.setVolume(settings.volume)

let stopped = false
function fail(e) {
  if (stopped) return
  stopped = true; console.error(e)
  document.exitPointerLock?.(); $('message').textContent = e.message; $('error').hidden = false; document.body.dataset.error = e.message
}

for (const k of ['radius', 'fov', 'sensitivity', 'volume']) {
  const i = $(`s-${k}`), out = i.parentElement.querySelector('output'), show = () => { out.textContent = i.value }
  i.value = settings[k]; show()
  i.oninput = () => { settings[k] = Number(i.value); show(); audio.setVolume(settings.volume); localStorage.setItem('bloodcraft', JSON.stringify(settings)) }
}
const store = await openStorage().catch((e) => { console.warn('saves are off:', e.message); return null })
if (!store) $('saved').textContent = 'This browser blocks storage: the world will not be saved.'

if (q.has('seed')) await play(Number(q.get('seed')) >>> 0).catch(fail)
else {
  $('menu').hidden = $('start').hidden = false
  const go = (seed) => { location.search = `?seed=${seed}` }
  $('start').onsubmit = (e) => {
    e.preventDefault(); const t = $('seed').value.trim()
    let h = 2166136261; for (const c of t) h = Math.imul(h ^ c.codePointAt(0), 16777619)
    go(!t ? crypto.getRandomValues(new Uint32Array(1))[0] : /^\d{1,9}$/.test(t) ? Number(t) : h >>> 0)
  }
  for (const w of (await store?.worlds() ?? []).sort((a, b) => b.saved - a.saved)) {
    const b = document.createElement('button'); b.type = 'button'; b.textContent = `World ${w.seed} · ${new Date(w.saved).toLocaleString()}`; b.onclick = () => go(w.seed); $('worlds').append(b)
  }
  document.body.dataset.menu = '1'
}

async function play(seed) {
  const module = await WebAssembly.compileStreaming(fetch('game.wasm')), w = open(module), e = w.e
  const px = w.alloc(128 * 1024), count = e.bc_paint(px, 128 * 256), itemPtr = w.alloc(512)
  e.bc_items(itemPtr, 128)
  const tiles = w.view('u8', px, count * 1024).slice(), items = w.view('u32', itemPtr, 128).slice()
  const canvas = $('gl'), renderer = createRenderer(canvas, tiles, count)
  const h = e.bc_init(seed, radius)
  const view = w.alloc(96), hud = w.alloc(HUD * 4), boxes = w.alloc(BOXES * 64), events = w.alloc(1024)
  const saveBuf = w.alloc(SAVE * 4), cellBuf = w.alloc(32768), encBuf = w.alloc(ENCODED), at = w.alloc(8)

  let input
  const player = await store?.player(seed)
  if (player) {
    w.view('u32', saveBuf, player.words.length).set(player.words)
    if (!e.bc_load(h, saveBuf, player.words.length)) throw Error('The saved player is unreadable. It was left as it is.')
  }
  const act = (kind, a, b) => { if (!stopped) try { e.bc_act(h, kind, a, b) } catch (err) { fail(w.trap(err)) } }
  const ui = createUi({ tiles, items, act })
  const stream = createStream({ w, h, module, seed, renderer, load: async (cx, cz) => await store?.chunk(seed, cx, cz) ?? null, onError: fail })

  let paused = true, screen = 0, dead = 0
  const touch = matchMedia('(pointer: coarse)').matches || q.has('touch')
  const active = () => !paused && !screen && !dead && !stopped
  const lock = () => { if (!touch) canvas.requestPointerLock()?.catch?.(() => {}) }
  const pause = () => { if (paused || stopped) return; paused = true; input.release(); $('menu').hidden = false; document.exitPointerLock?.(); save() }
  const resume = () => { paused = false; $('menu').hidden = true; audio.start(); if (!screen && !dead) lock() }
  input = createInput({
    canvas, touch: $('touch'), settings, active,
    on: (k) => {
      if (stopped || dead) return false
      if (k === 'Throw' || k === 'ThrowAll') act(4, k === 'Throw' ? 0 : 1, 0)
      else if (screen) act(2, 0, 0)
      else if (k === 'Escape') paused ? resume() : pause()
      else if (!paused) act(1, 0, 0)
      return true
    },
  })
  if (player) { input.state.yaw = player.yaw; input.state.pitch = player.pitch; input.state.selected = player.selected }
  $('resume').onclick = resume
  $('respawn').onclick = () => { act(3, 0, 0); lock() }
  $('quit').onclick = async () => { await save(); location.search = '' }
  $('t-bag').onclick = () => { if (active()) act(1, 0, 0) }
  $('t-menu').onclick = pause
  $('full').hidden = !document.fullscreenEnabled // iPhone has none
  $('full').onclick = async () => {
    if (document.fullscreenElement) return document.exitFullscreen()
    try { await document.documentElement.requestFullscreen({ navigationUI: 'hide' }) } catch (err) { console.warn('full screen:', err.message); return }
    if (touch) screenLock()
  }
  // desktops refuse the lock
  const screenLock = () => globalThis.screen.orientation?.lock?.('landscape').catch(() => {})
  document.addEventListener('fullscreenchange', () => { $('full').textContent = document.fullscreenElement ? 'Leave full screen' : 'Full screen' })
  canvas.addEventListener('click', () => { if (active() && !document.pointerLockElement) lock() })
  ui.bar.addEventListener('pointerdown', (ev) => { const s = ev.target.closest('[data-pick]'); if (s) input.state.selected = Number(s.dataset.pick) })
  document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement && active()) pause() })
  document.addEventListener('visibilitychange', () => { if (document.hidden) { pause(); save() } })
  addEventListener('pagehide', () => save())
  $('resume').hidden = $('quit').hidden = $('hud').hidden = $('menu').hidden = false; $('touch').hidden = !touch

  const perf = window.perf = { frames: [], gaps: [], ticks: [], tickMax: 0, saves: 0, saveMs: 0, stream: stream.stats, gl: renderer.stats, start: performance.now(), memory: () => e.memory.buffer.byteLength, audio: audio.state }
  const keep = (list, v) => { if (list.length >= 1200) list.shift(); list.push(v) }

  // after a trap the state is gone, so nothing is saved
  async function save() {
    if (!store || stopped) return
    const t0 = performance.now()
    let words
    try {
      for (let n; (n = e.bc_next_save(h, at, 2, cellBuf, 32768, encBuf, ENCODED));) {
        const [cx, cz] = w.view('i32', at, 2)
        store.stage(seed, cx, cz, w.view('u8', encBuf, n).slice())
      }
      words = w.view('u32', saveBuf, e.bc_save(h, saveBuf, SAVE)).slice()
    } catch (err) { return fail(w.trap(err)) }
    perf.saveMs = performance.now() - t0
    const { yaw, pitch, selected } = input.state
    try { await store.commit(seed, { words, yaw, pitch, selected }); perf.saves++; $('saved').textContent = `Saved at ${new Date().toLocaleTimeString()}` }
    catch (err) { console.warn('save failed:', err); $('saved').textContent = `Save failed: ${err.message}` }
  }
  setInterval(() => { if (!paused) save() }, 10000)

  const len = { hud: HUD } // shrunk by the trap test
  const mix = (a, b, t) => a.map((x, i) => x + (b[i] - x) * t)
  let last = performance.now(), acc = 0, open_ = 1, wide = 0
  function frame(now) {
    if (stopped) return
    const dt = Math.min(now - last, 250); last = now
    const t0 = performance.now(), s = input.state
    try {
      if (!paused) {
        acc += dt
        for (; acc >= TICK; acc -= TICK) {
          const t = performance.now()
          e.bc_tick(h, s.buttons, s.pressed, s.yaw, s.pitch, s.selected); s.pressed = 0
          const ms = performance.now() - t; keep(perf.ticks, ms); perf.tickMax = Math.max(perf.tickMax, ms)
        }
        const n = e.bc_events(h, events, 256)
        for (const x of w.view('u32', events, n)) (x & 255) === 13 ? ui.notice(x >> 8 & 255) : audio.play(x)
        if (s.buttons & 384) stream.meshNow(4)
      }
      stream.pump(4)
      const n = e.bc_frame(h, acc / TICK, view, 12, hud, len.hud, boxes, BOXES * 16); shown = n
      const v = w.view('f64', view, 12).slice(), u = w.view('u32', hud, HUD).slice()
      const was = screen || dead
      screen = u[4]; dead = u[5]
      if (ui.show(u, v)) { input.release(); if (screen || dead) document.exitPointerLock?.(); else if (was && !paused) lock() }

      const day = 1 - v[3] / 11, wet = v[5]
      open_ += (Math.min(1, v[6] / 7) - open_) * Math.min(1, dt / 300)
      wide += (v[7] - wide) * Math.min(1, dt / 100)
      const lit = day * open_, a = v[4] * Math.PI * 2
      const sky = wet ? mix([0.01, 0.02, 0.06], [0.08, 0.2, 0.45], lit) : mix([0.09, 0.12, 0.22], [0.72, 0.84, 1], lit)
      const zenith = wet ? sky : mix([0.04, 0.055, 0.13], [0.36, 0.58, 0.95], lit)
      renderer.resize(Math.min(devicePixelRatio, 2))
      renderer.draw({
        eye: [v[0], v[1], v[2]], yaw: s.yaw, pitch: s.pitch, fov: (settings.fov + wide * 7) * Math.PI / 180, far: wet ? 28 : radius * 16,
        dark: v[3], sun: [Math.cos(a), Math.sin(a), 0], sky, zenith, time: now / 1000,
        target: u[10] ? [u[11] | 0, u[12] | 0, u[13] | 0] : null, boxes: w.view('f32', boxes, n * 16), boxCount: n,
      })
    } catch (err) { return fail(w.trap(err)) }
    keep(perf.frames, performance.now() - t0); keep(perf.gaps, dt)
    if (stream.stats.gens > 4 && stream.stats.pending === 0) document.body.dataset.ready ??= String(performance.now() - perf.start)
    requestAnimationFrame(frame)
  }
  // tests and benchmarks drive the same instance
  let shown = 0
  if (q.has('debug')) window.game = { w, h, boxPtr: boxes, boxes: () => shown, input: input.state, save, resume, hud: () => w.view('u32', hud, HUD).slice(), view: () => w.view('f64', view, 12).slice(), saveBuf, SAVE, len }
  requestAnimationFrame(frame)
}
