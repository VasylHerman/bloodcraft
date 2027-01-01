// One shared world: a private wasm instance, its players, and what still has to reach the store.
import { open } from '../web/wasm.js'
import { run, addPlace, FULL } from '../web/commands.js'

export const RADIUS = 4, PLAYERS = 4
const SAVE = 49152, ENCODED = 34825, STATE = 32768, PLAYER = 114, CHUNK = 32768
const LOAD_MS = 3 // per tick
const now = () => performance.now(), keyOf = (cx, cz) => `${cx},${cz}`

export class World {
  static async open(module, store, row, log) {
    const w = new World(module, store, row, log)
    for (const [cx, cz] of await store.changed(row.id)) w.changed.add(keyOf(cx, cz))
    w.places = await store.places(row.id)
    if (row.state) {
      w.w.view('u8', w.saveBuf, row.state.length).set(row.state)
      if (row.state.length % 4 || !w.e.bc_load(w.h, w.saveBuf, row.state.length / 4)) throw Error(`world ${row.id}: the save is unreadable`)
    }
    return w
  }

  constructor(module, store, row, log) {
    const w = this.w = open(module), e = this.e = w.e
    Object.assign(this, { store, id: row.id, seed: row.seed, land: row.land, log, players: new Map(), changed: new Set(), staged: new Map(), known: new Map(), reading: new Set(), copies: new Set(), ticks: [], loads: [], saving: null, savedAt: Date.now(), failed: null, saveError: null, places: [], moved: false })
    this.at = w.alloc(8); this.cells = w.alloc(CHUNK); this.enc = w.alloc(ENCODED); this.saveBuf = w.alloc(SAVE * 4); this.state = w.alloc(STATE * 4); this.spot = w.alloc(48)
    this.h = e.bc_open(row.seed, row.land, RADIUS)
  }

  // Joining takes one step, so the welcome matches the world it describes.
  join(peer) {
    const { w, e } = this, words = this.known.get(peer.key)?.state
    if (words) w.view('u8', this.saveBuf, words.length).set(words)
    const i = e.bc_join(this.h, this.saveBuf, words ? words.length / 4 : 0)
    if (i < 0) return i
    this.drain()
    Object.assign(peer, { place: i, queue: [], inputs: 0, allow: 5, idle: 0, seq: 0, yaw: 0, pitch: 0 })
    this.players.set(i, peer)
    peer.send(JSON.stringify({ t: 'welcome', seed: this.seed, land: this.land, you: i, voice: peer.canTalk, changed: [...this.changed].flatMap(k => k.split(',').map(Number)) }))
    this.names(); peer.send(JSON.stringify({ t: 'places', places: this.places }))
    peer.dead = this.where(i)[3]
    this.tell(`${peer.name} joined.`)
    return i
  }

  names() {
    const names = Array.from({ length: PLAYERS }, (_, i) => this.players.get(i)?.name ?? '')
    const skins = Array.from({ length: PLAYERS }, (_, i) => this.players.get(i)?.skin ?? 0)
    for (const p of this.players.values()) p.send(JSON.stringify({ t: 'names', names, skins }))
  }
  // `who` stays the same when a player returns
  voices() {
    const people = Array.from({ length: PLAYERS }, (_, i) => { const p = this.players.get(i); return p?.voice ? { id: p.voice, who: new Bun.CryptoHasher('sha256').update(`${this.id} ${p.key}`).digest('hex').slice(0, 16) } : null })
    for (const p of this.players.values()) if (p.voice) p.send(JSON.stringify({ t: 'voice', people }))
  }
  dress(peer, skin) { if (skin !== peer.skin && (skin === 0 || skin === 1)) { peer.skin = skin; this.names() } }

  tell(text, except) { for (const p of this.players.values()) if (p !== except) p.send(JSON.stringify({ t: 'chat', text })) }
  where(i) { this.e.bc_where(this.h, i, this.spot, 6); return [...this.w.view('f64', this.spot, 6)] }

  // for the map
  positions(peer) { peer.send(JSON.stringify({ t: 'where', at: Array.from({ length: PLAYERS }, (_, i) => { if (!this.players.has(i)) return null; const [x, , z] = this.where(i); return [x, z] }) })) }
  place(peer, name) {
    const list = addPlace(this.places, name, this.where(peer.place))
    if (!list) return peer.send(JSON.stringify({ t: 'chat', text: FULL }))
    if (list !== this.places) this.mark(list, `${peer.name} named a place: ${list.at(-1).name}.`)
  }
  forget(peer, id) {
    const p = this.places.find(p => p.id === id)
    if (p) this.mark(this.places.filter(x => x !== p), `${peer.name} removed the place ${p.name}.`)
  }
  mark(places, text) {
    this.places = places; this.moved = true
    for (const p of this.players.values()) p.send(JSON.stringify({ t: 'places', places }))
    this.tell(text)
  }

  // Commands wait for the next tick, like clicks.
  chat(peer, text) {
    if (text[0] !== '/') return this.tell(`<${peer.name}> ${text}`)
    peer.queue.push({ command: text })
  }
  command(peer, text) {
    const names = Array.from({ length: PLAYERS }, (_, i) => this.players.get(i)?.name ?? '')
    const r = run(text, { seed: this.seed, names, me: peer.place, order: (kind, who, id, n, x, y, z) => this.e.bc_order(this.h, kind, who, id, n, x, y, z), where: (i) => this.where(i) })
    if (r.say) return this.tell(`<${peer.name}> ${r.say}`)
    peer.send(JSON.stringify({ t: 'chat', text: r.text }))
    if (r.all) this.tell(`[${peer.name}: ${r.text}]`, peer)
  }

  leave(peer) {
    if (this.players.get(peer.place) !== peer) return
    this.players.delete(peer.place)
    if (this.failed) return
    this.guard(() => {
      // the hand and the crafting grid are emptied before saving
      this.e.bc_do(this.h, peer.place, 2, 0, 0)
      this.keep(peer)
      this.e.bc_leave(this.h, peer.place)
    })
    this.names(); if (peer.voice) this.voices(); this.tell(`${peer.name} left.`)
  }

  keep(peer) {
    const n = this.e.bc_save_player(this.h, peer.place, this.saveBuf, PLAYER)
    this.known.set(peer.key, { name: peer.name, state: this.w.view('u8', this.saveBuf, n * 4).slice(), stale: true })
  }

  // Players stay known while the world is open, so a quick return never races the store.
  async meet(key) {
    if (this.known.has(key)) return
    const state = await this.store.player(this.id, key)
    if (state && !this.known.has(key)) this.known.set(key, { state })
  }
  get unsaved() { return this.staged.size + [...this.known.values()].filter(p => p.stale).length + (this.moved ? 1 : 0) }

  // After a trap the instance is worthless: everybody reconnects to the last save.
  guard(f) {
    try { return f() } catch (err) {
      this.failed = this.w.trap(err)
      this.log(`world ${this.id} stopped: ${this.failed.message}`)
      for (const p of [...this.players.values()]) p.close(4012, 'The world had a problem and starts again from its last save.')
      this.players.clear()
    }
  }

  // Messages wait here for the next tick.
  take(peer, m) {
    if (m[0] === 1 && m.length === 7) { peer.inputs++; peer.queue.push(m) } else if (m[0] === 2 && m.length === 4) peer.queue.push(m)
    else if (m[0] === 3 && m.length === 3) this.guard(() => this.want(peer, m[1] | 0, m[2] | 0))
    else return false
    return peer.queue.length < 200
  }

  tick() {
    if (this.failed || !this.players.size) return
    this.guard(() => {
      const { e, h, w } = this, t0 = now()
      e.bc_start(h)
      for (const p of this.players.values()) this.move(p)
      e.bc_finish(h)
      for (const p of this.players.values()) { const dead = this.where(p.place)[3]; if (dead > p.dead) this.tell(`${p.name} died.`); p.dead = dead }
      for (const p of this.players.values()) {
        const n = e.bc_state(h, p.place, this.state, STATE), out = new Uint32Array(n + 1)
        out[0] = 1; out.set(w.view('u32', this.state, n), 1); p.send(out)
      }
      const t1 = now(); this.note(this.ticks, t1 - t0)
      this.load(t1 + LOAD_MS); this.note(this.loads, now() - t1)
    })
  }
  note(list, ms) { if (list.length >= 1200) list.shift(); list.push(ms) }

  // One input a tick, two when behind, but never faster than time allows.
  move(p) {
    const { e, h } = this
    p.allow = Math.min(p.allow + 1.05, 10)
    let left = p.inputs > 3 && p.allow >= 2 ? 2 : 1
    while (p.queue.length) {
      const m = p.queue[0]
      if (m[0] === 1 && !left) break
      p.queue.shift()
      if (m.command) { this.command(p, m.command); continue }
      if (m[0] === 2) { e.bc_do(h, p.place, m[1], m[2], m[3]); continue }
      const f = new Float32Array(m.buffer, m.byteOffset)
      p.inputs--; left--; p.allow--; p.idle = 0; p.seq = m[1]; p.yaw = f[4]; p.pitch = f[5]; p.selected = m[6]
      e.bc_play(h, p.place, m[1], m[2], m[3], p.yaw, p.pitch, m[6])
    }
    // silent for a second: let go of the keys
    if (left && ++p.idle > 20) e.bc_play(h, p.place, p.seq, 0, 0, p.yaw, p.pitch, 9)
  }

  load(end) {
    const { e, h, w } = this
    while (now() < end && this.reading.size < 32 && e.bc_next_chunk(h, this.at, 2)) {
      const [cx, cz] = w.view('i32', this.at, 2), k = keyOf(cx, cz)
      if (this.staged.has(k)) this.put(cx, cz, this.staged.get(k))
      else if (this.changed.has(k)) this.read(cx, cz)
      else { e.bc_generate(this.seed, this.land, cx, cz, this.cells, CHUNK); e.bc_put_chunk(h, cx, cz, this.cells, CHUNK, 0) }
    }
    for (let i = 0; i < 4 && e.bc_next_unload(h, this.at, 2); i++);
  }

  put(cx, cz, bytes) {
    const { e, h, w } = this
    w.view('u8', this.enc, bytes.length).set(bytes)
    if (!e.bc_decode(this.enc, bytes.length, this.cells, CHUNK)) { this.log(`world ${this.id}: chunk ${cx},${cz} was unreadable and was regenerated`); e.bc_generate(this.seed, this.land, cx, cz, this.cells, CHUNK) }
    e.bc_put_chunk(h, cx, cz, this.cells, CHUNK, 1)
  }

  // Unread chunks stay void, so nobody can walk into or change them.
  async read(cx, cz) {
    const k = keyOf(cx, cz)
    this.reading.add(k)
    for (;;) {
      try {
        const bytes = await this.store.chunk(this.id, cx, cz)
        if (!this.failed && !this.closed) this.guard(() => this.put(cx, cz, this.staged.get(k) ?? bytes))
        break
      } catch (err) { this.saveError = err.message; await Bun.sleep(1000); if (this.failed || this.closed) break }
    }
    this.reading.delete(k)
  }

  want(peer, cx, cz) {
    const k = keyOf(cx, cz), n = this.e.bc_chunk(this.h, cx, cz, this.cells, CHUNK, this.enc, ENCODED)
    const send = (b) => {
      const out = new Uint8Array(16 + (b ? b.length + 3 & ~3 : 0))
      new Int32Array(out.buffer, 0, 4).set([2, cx, cz, b?.length ?? 0]); if (b) out.set(b, 16)
      peer.send(out)
    }
    if (n) return send(this.w.view('u8', this.enc, n).slice())
    if (this.staged.has(k)) return send(this.staged.get(k))
    if (!this.changed.has(k)) return send(null)
    // it may have been loaded and changed meanwhile, so ask again before using the stored copy
    this.store.chunk(this.id, cx, cz).then((b) => {
      if (this.failed || this.closed) return
      this.guard(() => { const n = this.e.bc_chunk(this.h, cx, cz, this.cells, CHUNK, this.enc, ENCODED); send(n ? this.w.view('u8', this.enc, n).slice() : this.staged.get(k) ?? b) })
    }, () => setTimeout(() => { if (!this.failed && !this.closed && peer.open) this.want(peer, cx, cz) }, 1000))
  }

  drain() {
    const { e, h, w } = this
    for (let n; (n = e.bc_next_save(h, this.at, 2, this.cells, CHUNK, this.enc, ENCODED));) {
      const k = keyOf(...w.view('i32', this.at, 2)), bytes = w.view('u8', this.enc, n).slice()
      this.changed.add(k); this.staged.set(k, bytes)
      for (const c of this.copies) c.set(k, bytes)
    }
  }

  // Everything as records of cx, cz, length and bytes; later ones win. Last: 0, 0, minus the number of save words.
  async *copy(peer) {
    const fresh = new Map(this.staged), record = (a, b, n, bytes) => { const r = Buffer.alloc(12 + (bytes.length + 3 & ~3)); [a, b, n].forEach((v, i) => r.writeInt32LE(v, i * 4)); r.set(bytes, 12); return r }
    this.copies.add(fresh)
    try {
      for (let rows, last = [-(2 ** 31), 0]; (rows = await this.store.page(this.id, last, 100)).length; last = rows.at(-1)) yield Buffer.concat(rows.map(([cx, cz, b]) => record(cx, cz, b.length, b)))
      let words
      if (this.players.get(peer.place) === peer) this.guard(() => { this.drain(); words = this.w.view('u8', this.saveBuf, this.e.bc_export(this.h, peer.place, this.saveBuf, SAVE) * 4).slice() })
      if (!words?.length) throw Error('the player left')
      yield Buffer.concat([...[...fresh].map(([k, b]) => record(...k.split(',').map(Number), b.length, b)), record(0, 0, -words.length / 4, words)])
    } finally { this.copies.delete(fresh) }
  }

  // One transaction; what fails stays staged for the next try.
  save() { return this.saving ??= this.write().finally(() => { this.saving = null }) }
  async write() {
    if (this.failed) return false
    let state
    this.guard(() => {
      this.drain()
      for (const p of this.players.values()) this.keep(p)
      state = this.w.view('u8', this.saveBuf, this.e.bc_save(this.h, this.saveBuf, SAVE) * 4).slice()
    })
    if (!state) return false
    const places = this.moved ? this.places : null
    const chunks = [...this.staged], players = [...this.known].filter(([, p]) => p.stale)
    try {
      await this.store.commit(this.id, state, chunks.map(([k, bytes]) => [...k.split(',').map(Number), bytes]), players.map(([key, p]) => ({ key, name: p.name, state: p.state })), places)
    } catch (err) {
      if (!this.saveError) this.log(`world ${this.id}: saving failed, will retry: ${err.message}`)
      this.saveError = err.message; return false
    }
    for (const [k, b] of chunks) if (this.staged.get(k) === b) this.staged.delete(k)
    for (const [, p] of players) p.stale = false
    if (places === this.places) this.moved = false
    this.saveError = null; this.savedAt = Date.now()
    return true
  }

  close() { this.closed = true }
}
