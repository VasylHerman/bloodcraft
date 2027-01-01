// IndexedDB saves. The player and the edited chunks go in one transaction.
export const done = (r) => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error) })

export async function openStorage() {
  const r = indexedDB.open('bloodcraft', 1)
  r.onupgradeneeded = () => { r.result.createObjectStore('worlds', { keyPath: 'seed' }); r.result.createObjectStore('chunks') }
  const db = await done(r)
  const pending = new Map() // chunks not yet on disk
  let last = Promise.resolve()

  const write = async (seed, land, player) => {
    const batch = [...pending]
    const t = db.transaction(['worlds', 'chunks'], 'readwrite', { durability: 'strict' })
    t.objectStore('worlds').put({ seed, land, player, saved: Date.now() })
    for (const [k, v] of batch) t.objectStore('chunks').put(v, k)
    await new Promise((ok, no) => { t.oncomplete = ok; t.onabort = t.onerror = () => no(t.error ?? Error('save aborted')) })
    for (const [k, v] of batch) if (pending.get(k) === v) pending.delete(k)
    return batch.length
  }
  const mine = (seed) => IDBKeyRange.bound(`${seed},`, `${seed},\uffff`)
  return {
    // for files, see backup.js
    async dump(seed) {
      const t = db.transaction(['worlds', 'chunks']), c = t.objectStore('chunks')
      const [world, keys, values] = await Promise.all([done(t.objectStore('worlds').get(seed)), done(c.getAllKeys(mine(seed))), done(c.getAll(mine(seed)))])
      return { ...world, chunks: keys.map((k, i) => [...k.split(',').slice(1).map(Number), values[i]]) }
    },
    async restore({ seed, land, player, saved, chunks }) {
      const t = db.transaction(['worlds', 'chunks'], 'readwrite', { durability: 'strict' }), c = t.objectStore('chunks')
      c.delete(mine(seed))
      for (const [cx, cz, b] of chunks) c.put(b, `${seed},${cx},${cz}`)
      t.objectStore('worlds').put({ seed, land, player, saved })
      await new Promise((ok, no) => { t.oncomplete = ok; t.onabort = t.onerror = () => no(t.error ?? Error('the world could not be stored')) })
    },
    worlds: () => done(db.transaction('worlds').objectStore('worlds').getAll()),
    // no land: made before there were two
    world: async (seed) => { const w = await done(db.transaction('worlds').objectStore('worlds').get(seed)); return w && { land: 1, ...w } },
    chunk: async (seed, cx, cz) => { const k = `${seed},${cx},${cz}`; return pending.get(k) ?? await done(db.transaction('chunks').objectStore('chunks').get(k)) ?? null },
    stage: (seed, cx, cz, bytes) => pending.set(`${seed},${cx},${cz}`, bytes),
    // a failed write keeps its chunks staged for the next one
    commit: (seed, land, player) => (last = last.catch(() => {}).then(() => write(seed, land, player))),
  }
}
