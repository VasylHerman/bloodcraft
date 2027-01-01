// What the map remembers of a world: pictures of the land and, for a world alone, its places. See docs/spec/map.md.
import { done } from './storage.js'
export const SIDE = 256 // blocks in one picture
const SHADES = [0.78, 0.9, 1], BATCH = 12

async function openBase() {
  const r = indexedDB.open('bloodcraft-map', 1)
  r.onupgradeneeded = () => { r.result.createObjectStore('parts'); r.result.createObjectStore('places') }
  return done(r)
}

export async function createAtlas({ w, h, tiles, radius, id }) {
  const db = await openBase().catch((err) => { console.warn('the map is not kept:', err.message); return null })
  const mine = IDBKeyRange.bound(`${id},`, `${id},\uffff`), kept = new Set(db ? await done(db.transaction('parts').objectStore('parts').getAllKeys(mine)).catch(() => []) : [])
  let places = db ? await done(db.transaction('places').objectStore('places').get(id)).catch(() => null) ?? [] : []
  const parts = new Map(), out = w.alloc(1024), stats = { scans: 0, ms: 0 }

  const palette = new Uint32Array(tiles.length / 1024 * 3)
  for (let t = 0; t < palette.length / 3; t++) {
    const sum = [0, 0, 0]; let n = 0
    for (let i = t * 1024; i < (t + 1) * 1024; i += 4) if (tiles[i + 3]) { n++; for (let c = 0; c < 3; c++) sum[c] += tiles[i + c] }
    SHADES.forEach((k, s) => { const [r, g, b] = sum.map(v => Math.round(v / (n || 1) * k)); palette[t * 3 + s] = (255 << 24 | b << 16 | g << 8 | r) >>> 0 })
  }

  const keyOf = (rx, rz) => `${id},${rx},${rz}`
  function part(rx, rz, make) {
    const k = keyOf(rx, rz); let p = parts.get(k)
    if (p || !(make || kept.has(k))) return p
    p = { data: new ImageData(SIDE, SIDE), ready: !kept.has(k), changed: true, dirty: false, canvas: null }
    p.px = new Uint32Array(p.data.data.buffer); parts.set(k, p)
    if (!p.ready) done(db.transaction('parts').objectStore('parts').get(k)).then((v) => { if (v?.length === p.px.length) p.px.set(v) }, (err) => console.warn('a part of the map was unreadable:', err.message)).then(() => { p.ready = p.changed = true })
    return p
  }

  function look(cx, cz) {
    if (!w.e.bc_map(h, cx, cz, out, 256)) return false
    const p = part(cx >> 4, cz >> 4, true); if (!p.ready) return false
    const v = w.view('u32', out, 256), at = (cz & 15) * 16 * SIDE + (cx & 15) * 16
    for (let i = 0; i < 256; i++) {
      const c = palette[(v[i] & 255) * 3 + (v[i] >> 8)], k = at + (i >> 4) * SIDE + (i & 15)
      if (p.px[k] !== c) { p.px[k] = c; p.changed = p.dirty = true }
    }
    return true
  }

  // nearest first, then all over again
  let queue = [], from = null
  const ring = []
  for (let z = -radius; z <= radius; z++) for (let x = -radius; x <= radius; x++) ring.push([x, z])
  ring.sort((a, b) => Math.hypot(...b) - Math.hypot(...a))
  function scan(x, z) {
    const cx = x >> 4, cz = z >> 4, t = performance.now()
    if (!queue.length || Math.max(Math.abs(from[0] - cx), Math.abs(from[1] - cz)) > 3) { queue = ring.slice(); from = [cx, cz] }
    for (let n = 0; n < BATCH && queue.length;) { const [dx, dz] = queue.pop(); if (look(from[0] + dx, from[1] + dz)) n++ }
    stats.scans++; stats.ms = Math.max(stats.ms, performance.now() - t)
  }

  async function save() {
    const list = [...parts].filter(([, p]) => p.dirty && p.ready)
    if (!db || !list.length) return
    const t = db.transaction('parts', 'readwrite')
    for (const [k, p] of list) { t.objectStore('parts').put(p.px, k); p.dirty = false }
    await new Promise((ok) => { t.oncomplete = ok; t.onabort = () => { console.warn('the map was not kept:', t.error?.message); for (const [, p] of list) p.dirty = true; ok() } })
    for (const [k] of list) kept.add(k)
  }

  /// A picture to draw, or nothing where nobody has been.
  function picture(rx, rz) {
    const p = part(rx, rz, false); if (!p?.ready) return null
    if (p.changed) { p.canvas ??= Object.assign(document.createElement('canvas'), { width: SIDE, height: SIDE }); p.canvas.getContext('2d').putImageData(p.data, 0, 0); p.changed = false }
    return p.canvas
  }
  return {
    scan, save, picture, stats,
    get places() { return places },
    setPlaces(list) { places = list; db?.transaction('places', 'readwrite').objectStore('places').put(list, id) },
  }
}
