// The page: loads the module, runs 20 ticks a second, draws in between, saves.
import { open, LAND } from './wasm.js'
import { createRenderer } from './gl.js'
import { createStream } from './stream.js'
import { BIT, createInput } from './input.js'
import { createAudio } from './audio.js'
import { openStorage } from './storage.js'
import { createUi } from './ui.js'
import { createNet } from './net.js'
import { createVoice } from './voice.js'
import { createAtlas } from './atlas.js'
import { createMap } from './map.js'
import { createChat } from './chat.js'
import { run, tidy, addPlace, FULL } from './commands.js'
import { pack, unpack, gather } from './backup.js'

const $ = (id) => document.getElementById(id), q = new URLSearchParams(location.search)
const TICK = 50, HUD = 104, BOXES = 1024, SAVE = 49152, ENCODED = 34825
const settings = { radius: 8, fov: 70, sensitivity: 1, volume: 0.6, skin: 0, voice: false, name: '', hop: matchMedia('(pointer: coarse)').matches }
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
$('s-hop').checked = settings.hop
$('s-hop').onchange = (e) => { settings.hop = e.target.checked; e.target.blur(); localStorage.setItem('bloodcraft', JSON.stringify(settings)) }
let dress = () => {}
$('s-skin').value = settings.skin === 1 ? 1 : 0
$('s-skin').onchange = (e) => { settings.skin = Number(e.target.value); e.target.blur(); dress(); localStorage.setItem('bloodcraft', JSON.stringify(settings)) }
const store = await openStorage().catch((e) => { console.warn('saves are off:', e.message); return null })
if (!store) $('saved').textContent = 'This browser blocks storage: the world will not be saved.'

// what follows # never leaves the browser
const link = /^#w=([\w-]{22})$/.exec(location.hash)?.[1]
const remember = (k, v) => { try { return v === undefined ? localStorage.getItem(k) : localStorage.setItem(k, v) } catch { return null } }
const seedOf = () => {
  const t = $('seed').value.trim()
  let h = 2166136261; for (const c of t) h = Math.imul(h ^ c.codePointAt(0), 16777619)
  return !t ? crypto.getRandomValues(new Uint32Array(1))[0] : /^\d{1,9}$/.test(t) ? Number(t) : h >>> 0
}
addEventListener('hashchange', () => location.reload())

if (link) {
  $('menu').hidden = $('join').hidden = false; $('name').value = settings.name
  $('join').onsubmit = (e) => {
    e.preventDefault(); settings.name = $('name').value.trim(); remember('bloodcraft', JSON.stringify(settings))
    $('join').hidden = true; $('saved').textContent = 'Joining…'
    audio.start(); visit(link).catch(fail)
  }
  document.body.dataset.menu = '1'
} else if (q.has('seed')) await play(Number(q.get('seed')) >>> 0).catch(fail)
else {
  $('menu').hidden = $('start').hidden = false
  const go = (seed) => { location.search = `?seed=${seed}` }
  $('start').onsubmit = (e) => {
    e.preventDefault(); go(seedOf())
  }
  $('together').onclick = async () => {
    try {
      const r = await fetch('api/worlds', { method: 'POST', body: JSON.stringify({ seed: seedOf() }) }), m = await r.json().catch(() => ({}))
      if (!m.world) throw Error(m.error ?? 'Shared worlds are not available right now.')
      location.hash = `w=${m.world}`
    } catch (err) { $('saved').textContent = err instanceof TypeError ? 'Shared worlds are not available right now.' : err.message }
  }
  for (const w of shared()) {
    const b = document.createElement('button'); b.type = 'button'; b.textContent = `Shared world ${w.seed} · ${new Date(w.at).toLocaleString()}`; b.onclick = () => { location.hash = `w=${w.world}` }; $('worlds').append(b)
  }
  for (const w of (await store?.worlds() ?? []).sort((a, b) => b.saved - a.saved)) {
    const b = document.createElement('button'); b.type = 'button'; b.textContent = `World ${w.seed} · ${new Date(w.saved).toLocaleString()}`; b.onclick = () => go(w.seed)
    const f = document.createElement('button'); f.type = 'button'; f.textContent = 'Save to file'; f.dataset.file = w.seed
    f.onclick = async () => {
      try {
        await download(await store.dump(w.seed))
      } catch (err) { $('saved').textContent = `The file could not be made: ${err.message}` }
    }
    const row = document.createElement('div'); row.className = 'row'; row.append(b, f); $('worlds').append(row)
  }
  $('import').hidden = !store
  $('import').onclick = () => $('file').click()
  $('file').onchange = async () => {
    const [file] = $('file').files; $('file').value = ''
    if (!file) return
    try {
      const m = await unpack(file, await WebAssembly.compileStreaming(fetch('game.wasm'))), was = (await store.worlds()).find(w => w.seed === m.seed), at = (t) => new Date(t).toLocaleString()
      if (was && !confirm(`World ${m.seed} is already here, saved ${at(was.saved)}. Replace it with the file, saved ${at(m.saved)}?`)) return
      await store.restore(m); go(m.seed)
    } catch (err) { $('saved').textContent = err.message }
  }
  document.body.dataset.menu = '1'
}

async function download(world) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(await pack(world)); a.download = `bloodcraft-${world.seed}.world`; a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 60000)
}

function shared() { try { return JSON.parse(remember('bloodcraft-shared') ?? '[]') } catch { return [] } }

async function visit(world) {
  let key = remember('bloodcraft-me')
  if (!/^[0-9a-f]{32}$/.test(key ?? '')) { key = [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join(''); remember('bloodcraft-me', key) }
  // page and server must run the same module
  const sum = await crypto.subtle?.digest('SHA-256', await (await fetch('game.wasm')).arrayBuffer())
  const v = sum && [...new Uint8Array(sum, 0, 8)].map(b => b.toString(16).padStart(2, '0')).join('')
  $('kept').textContent = 'The shared world keeps your things.'; $('again').textContent = 'Join again'
  const net = createNet({
    url: new URL('api/play', location.href.replace(/^http/, 'ws').split('#')[0]).href, hello: { v, world, key, name: settings.name, skin: settings.skin },
    onDown: (why) => { $('line').textContent = why; $('line').hidden = false }, onEnd: (why) => fail(Error(why)),
  })
  dress = () => net.skin(settings.skin)
  const { seed, land } = await new Promise((ok) => net.peek(ok))
  remember('bloodcraft-shared', JSON.stringify([{ world, seed, at: Date.now() }, ...shared().filter(x => x.world !== world)].slice(0, 20)))
  await play(seed, net, { world, key }, land)
}

async function play(seed, net, me, land) {
  const was = net ? null : await store?.world(seed), player = was?.player
  land ??= was?.land ?? LAND
  const module = await WebAssembly.compileStreaming(fetch('game.wasm')), w = open(module), e = w.e
  const px = w.alloc(166 * 1024), count = e.bc_paint(px, 166 * 256), itemPtr = w.alloc(640)
  e.bc_items(itemPtr, 160)
  const tiles = w.view('u8', px, count * 1024).slice(), items = w.view('u32', itemPtr, 160).slice()
  const canvas = $('gl'), renderer = createRenderer(canvas, tiles, count)
  const h = e.bc_init(seed, land, radius)
  const view = w.alloc(96), hud = w.alloc(HUD * 4), boxes = w.alloc(BOXES * 64), events = w.alloc(1024)
  const saveBuf = w.alloc(SAVE * 4), cellBuf = w.alloc(32768), encBuf = w.alloc(ENCODED), at = w.alloc(8)

  let input
  if (player) {
    w.view('u32', saveBuf, player.words.length).set(player.words)
    if (!e.bc_load(h, saveBuf, player.words.length)) throw Error('The saved player is unreadable. It was left as it is.')
  }
  const act = net ? net.act : (kind, a, b) => { if (!stopped) try { e.bc_act(h, kind, a, b) } catch (err) { fail(w.trap(err)) } }
  const ui = createUi({ tiles, items, act })
  const stream = createStream({ w, h, module, seed, land, renderer, load: async (cx, cz, r) => net ? r === 2 ? net.want(cx, cz) : null : await store?.chunk(seed, cx, cz) ?? null, onError: fail })

  let names = [], seq = 0
  const spot = w.alloc(48), alone = {
    seed, names: ['You'], me: 0, order: (kind, who, id, n, x, y, z) => e.bc_order(h, kind, who, id, n, x, y, z),
    where: (i) => { e.bc_where(h, i, spot, 6); return [...w.view('f64', spot, 6)] },
  }
  const send = (line) => {
    const text = tidy(line)
    if (stopped || !text) return
    if (net) { if (!net.chat(text)) chat.add('Not sent: there is no connection.'); return }
    if (text[0] !== '/') return chat.add(`<You> ${text}`)
    try { const r = run(text, alone); chat.add(r.say ? `<You> ${r.say}` : r.text) } catch (err) { fail(w.trap(err)) }
  }
  const chat = createChat({ names: () => net ? names : alone.names, send, onClose() { if (active()) lock() } })
  const atlas = await createAtlas({ w, h, tiles, radius, id: me?.world ?? String(seed) })
  let you = 0
  const map = createMap({
    atlas, go(line) { shut(); send(line) }, ask: () => net?.tell({ t: 'where' }),
    name(text) {
      if (net) { if (!net.up) chat.add('Not added: there is no connection.'); return net.tell({ t: 'place', name: text }) }
      const r = addPlace(atlas.places, text, alone.where(0)); if (!r) return chat.add(FULL)
      atlas.setPlaces(r); map.setPlaces(r)
    },
    forget(id) { if (net) return net.tell({ t: 'forget', id }); atlas.setPlaces(atlas.places.filter(p => p.id !== id)); map.setPlaces(atlas.places) },
  })
  if (!net) map.setPlaces(atlas.places)
  const voice = net && createVoice({
    on: settings.voice === true, send: net.tell, say: (text) => chat.add(text),
    onChange() {
      const all = voice?.others() ?? [], mine = !!voice?.talking
      $('talk').textContent = [mine && '🎤 You', ...all.map((p, i) => p?.talks && `🔊 ${names[i]}`)].filter(Boolean).join(' · ')
      $('t-talk').hidden = !voice?.on; $('t-talk').classList.toggle('on', mine)
      $('mutes').replaceChildren(...all.flatMap((p, i) => { if (!p) return []; const b = document.createElement('button'); b.type = 'button'; b.textContent = `${p.muted ? 'Unmute' : 'Mute'} ${names[i]}`; b.onclick = () => voice.mute(p.who); return [b] }))
    },
  })
  $('s-voice').checked = settings.voice === true
  $('s-voice').onchange = (e) => { settings.voice = e.target.checked; e.target.blur(); voice?.set(settings.voice); localStorage.setItem('bloodcraft', JSON.stringify(settings)) }
  if (net) {
    const words = w.alloc(32768 * 4)
    net.start({
      welcome(m) {
        const p = w.alloc(m.changed.length * 4 + 4)
        try { w.view('i32', p, m.changed.length).set(m.changed); e.bc_visit(h, p, m.changed.length) } catch (err) { return fail(w.trap(err)) }
        seq = 0; you = m.you; stream.reset(); $('line').hidden = true; $('voice').hidden = !m.voice; voice.welcome(m.voice)
      },
      state(d) {
        if (stopped) return
        try { w.view('u32', words, d.length).set(d); if (!e.bc_apply(h, words, d.length)) throw Error('The server sent something unreadable.') } catch (err) { fail(w.trap(err)) }
      },
      chat: (text) => chat.add(text), voice: voice.take, places: map.setPlaces, where: (at) => map.setPeople(at, names, you),
      names(list, skins) { names = list; if (!stopped) skins.forEach((k, i) => e.bc_skin(h, i, k)); $('saved').textContent = `${list.filter(Boolean).length} of 4 players here. The world goes on while this menu is open.` },
    })
    $('link').hidden = false; $('quit').textContent = 'Leave'
    $('link').onclick = async () => { try { await navigator.clipboard.writeText(location.href); $('link').textContent = 'Copied' } catch { prompt('Send this to your friends:', location.href) } }
  }
  $('keep').hidden = !net
  $('keep').onclick = async () => {
    $('keep').disabled = true; $('saved').textContent = 'Saving the world to a file…'
    try {
      const r = await fetch('api/file', { method: 'POST', body: JSON.stringify(me) })
      if (!r.ok) throw Error((await r.json().catch(() => ({}))).error ?? 'the server did not answer')
      const { words, chunks } = gather(await r.arrayBuffer()), { yaw, pitch, selected } = input.state
      await download({ seed, land, saved: Date.now(), player: { words, yaw, pitch, selected }, chunks })
      $('saved').textContent = 'Saved. Load the file from the start menu to play a copy alone.'
    } catch (err) { $('saved').textContent = `The file could not be made: ${err.message}` }
    $('keep').disabled = false
  }
  const labels = Array.from({ length: 4 }, () => { const d = document.createElement('div'); d.hidden = true; $('names').append(d); return d }), friends = w.alloc(128)
  function label(t) {
    const mouths = voice.others()
    const n = e.bc_friends(h, t, friends, 16), v = w.view('f64', friends, 16)
    labels.forEach((d, i) => {
      const p = i < n && renderer.project(v[i * 4 + 1], v[i * 4 + 2], v[i * 4 + 3])
      d.hidden = !p || p[2] > 64 || !names[v[i * 4]]; if (d.hidden) return
      d.textContent = names[v[i * 4]] + (mouths[v[i * 4]]?.talks ? ' 🔊' : '')
      d.style.transform = `translate(${p[0] * innerWidth}px,${p[1] * innerHeight}px) translate(-50%,-100%)`
    })
  }

  let paused = true, screen = 0, dead = 0
  const touch = matchMedia('(pointer: coarse)').matches || q.has('touch')
  const active = () => !paused && !screen && !dead && !stopped && !chat.typing() && !map.open
  const lock = () => { if (!touch) canvas.requestPointerLock()?.catch?.(() => {}) }
  const pause = () => { if (paused || stopped) return; chat.close(); map.hide(); paused = true; input.release(); $('menu').hidden = false; document.exitPointerLock?.(); save() }
  const resume = () => { paused = false; $('menu').hidden = true; audio.start(); if (!screen && !dead) lock() }
  const look = () => { if (active()) { input.release(); map.show(); document.exitPointerLock?.() } }, shut = () => { if (map.open) { map.hide(); if (active()) lock() } }
  input = createInput({
    canvas, touch: $('touch'), settings, active, talk: (v) => voice?.talk(v),
    on: (k) => {
      if (stopped || dead) return false
      if (map.open) { shut(); return true }
      if (k === 'KeyM') { if (!active()) return false; look(); return true }
      if (k === 'Throw' || k === 'ThrowAll') act(4, k === 'Throw' ? 0 : 1, 0)
      else if (k === 'Chat' || k === 'Command') { input.release(); chat.open(k === 'Chat' ? '' : '/') }
      else if (screen) act(2, 0, 0)
      else if (k === 'Escape') paused ? resume() : pause()
      else if (!paused) act(1, 0, 0)
      return true
    },
  })
  if (player) { input.state.yaw = player.yaw; input.state.pitch = player.pitch; input.state.selected = player.selected }
  $('resume').onclick = resume
  $('respawn').onclick = () => { act(3, 0, 0); lock() }
  $('quit').onclick = async () => { net?.close(); await Promise.all([save(), atlas.save()]); location.href = location.pathname }
  $('t-bag').onclick = () => { if (active()) act(1, 0, 0) }
  $('t-menu').onclick = pause
  $('t-map').onclick = look; $('m-shut').onclick = shut
  $('t-chat').onclick = () => { if (active()) { input.release(); chat.open() } }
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
  document.addEventListener('pointerlockchange', () => { if (document.pointerLockElement) return; if (chat.typing()) chat.close(); else if (active()) pause() })
  document.addEventListener('visibilitychange', () => { if (document.hidden) { pause(); save() } })
  addEventListener('pagehide', () => { save(); atlas.save() })
  $('resume').hidden = $('quit').hidden = $('hud').hidden = $('menu').hidden = false; $('touch').hidden = !touch

  const perf = window.perf = { frames: [], gaps: [], ticks: [], tickMax: 0, saves: 0, saveMs: 0, stream: stream.stats, gl: renderer.stats, start: performance.now(), memory: () => e.memory.buffer.byteLength, audio: audio.state }
  const keep = (list, v) => { if (list.length >= 1200) list.shift(); list.push(v) }

  // after a trap the state is gone, so nothing is saved
  async function save() {
    if (net || !store || stopped) return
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
    try { await store.commit(seed, land, { words, yaw, pitch, selected }); perf.saves++; $('saved').textContent = `Saved at ${new Date().toLocaleTimeString()}` }
    catch (err) { console.warn('save failed:', err); $('saved').textContent = `Save failed: ${err.message}` }
  }
  setInterval(() => { if (!paused) save(); atlas.save() }, 10000)
  let here = null
  setInterval(() => { if (here && !stopped) try { atlas.scan(...here) } catch (err) { fail(w.trap(err)) } }, 250)

  const len = { hud: HUD } // shrunk by the trap test
  const mix = (a, b, t) => a.map((x, i) => x + (b[i] - x) * t)
  let last = performance.now(), acc = 0, held = 0, open_ = 1, wide = 0
  function frame(now) {
    if (stopped) return
    const dt = Math.min(now - last, 250); last = now
    const t0 = performance.now(), s = input.state
    try {
      if (!paused || net) {
        acc += dt
        for (; acc >= TICK; acc -= TICK) {
          const t = performance.now()
          // both sides must use the very same angles
          const yaw = net ? Math.fround(s.yaw) : s.yaw, pitch = net ? Math.fround(s.pitch) : s.pitch
          // jump let go and pressed again between two ticks: one tick without it
          const again = s.pressed & held & BIT.jump
          const keys = (again ? s.buttons & ~BIT.jump : s.buttons | s.pressed & BIT.jump) | (settings.hop ? BIT.hop : 0)
          e.bc_tick(h, keys, s.pressed, yaw, pitch, s.selected); net?.input(++seq, keys, s.pressed, yaw, pitch, s.selected); s.pressed = again; held = keys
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
      if (ui.show(u, v)) { input.release(); chat.close(); map.hide(); if (screen || dead) document.exitPointerLock?.(); else if (was && !paused) lock() }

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
        target: u[10] ? [u[11] | 0, u[12] | 0, u[13] | 0, u[10]] : null, boxes: w.view('f32', boxes, n * 16), boxCount: n,
      })
      if (net) label(acc / TICK)
      here = [Math.floor(v[0]), Math.floor(v[2])]; map.draw(v[0], v[2], s.yaw)
    } catch (err) { return fail(w.trap(err)) }
    keep(perf.frames, performance.now() - t0); keep(perf.gaps, dt)
    if (stream.stats.gens > 4 && stream.stats.pending === 0) document.body.dataset.ready ??= String(performance.now() - perf.start)
    requestAnimationFrame(frame)
  }
  // tests and benchmarks drive the same instance
  let shown = 0
  if (q.has('debug')) window.game = { w, h, boxPtr: boxes, boxes: () => shown, input: input.state, save, resume, hud: () => w.view('u32', hud, HUD).slice(), view: () => w.view('f64', view, 12).slice(), saveBuf, SAVE, len, net, voice, atlas, map, names: () => names }
  if (net) resume()
  requestAnimationFrame(frame)
}
