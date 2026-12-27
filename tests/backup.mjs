// A world goes to a file and comes back in another browser; bad files change nothing.
import assert from 'node:assert/strict'
import { mkdirSync, readFileSync } from 'node:fs'
import { gzipSync, gunzipSync } from 'node:zlib'
import { chromium } from 'playwright'
import { serve } from '../scripts/serve.mjs'
mkdirSync('test-results', { recursive: true })
const s = await serve(0), b = await chromium.launch(), errors = [], base = `http://localhost:${s.address().port}/`
const page = async () => { const p = await (await b.newContext({ viewport: { width: 800, height: 700 } })).newPage(); p.on('pageerror', e => errors.push(e.message)); return p }
const menu = async (p) => { await p.goto(base); await p.waitForSelector('body[data-menu]') }
const play = async (p) => { await p.goto(`${base}?seed=1&rd=3&debug`); await p.waitForSelector('body[data-ready],body[data-error]', { timeout: 30000 }); assert.equal(await p.evaluate(() => document.body.dataset.error), undefined) }
const stored = (p) => p.evaluate(async () => {
  const db = await new Promise(ok => { const r = indexedDB.open('bloodcraft', 1); r.onsuccess = () => ok(r.result) }), get = (r) => new Promise(ok => { r.onsuccess = () => ok(r.result) }), t = db.transaction(['worlds', 'chunks'])
  const [w, k, c] = await Promise.all([get(t.objectStore('worlds').getAll()), get(t.objectStore('chunks').getAllKeys()), get(t.objectStore('chunks').getAll())]); db.close()
  return { worlds: w.map(x => ({ ...x, player: { ...x.player, words: [...x.player.words] } })), chunks: k.map((x, i) => [x, [...c[i]].join()]) }
})

// dig a hole with a shovel in hand, then leave
const a = await page(); await play(a)
await a.evaluate(() => {
  const { w, h, saveBuf, SAVE } = game, n = w.e.bc_save(h, saveBuf, SAVE); w.view('u32', saveBuf, SAVE)[19] = 97 | 1 << 8
  if (!w.e.bc_load(h, saveBuf, n)) throw Error('load')
  game.resume(); game.input.pitch = -1.5; game.input.buttons = 128
})
await a.waitForFunction(() => game.hud()[17] & 255 || game.hud()[16] >>> 16, null, { timeout: 15000 })
await a.evaluate(async () => { game.input.buttons = 0; await game.save() })
await menu(a); await a.screenshot({ path: 'test-results/worlds.png' })
const first = await stored(a); assert.equal(first.worlds.length, 1); assert.ok(first.chunks.length > 0)
const [down] = await Promise.all([a.waitForEvent('download'), a.click('[data-file="1"]')])
assert.equal(down.suggestedFilename(), 'bloodcraft-1.world'); const file = readFileSync(await down.path())

// another browser
const c = await page(), load = (p, buffer) => p.setInputFiles('#file', { name: 'x.world', mimeType: 'application/octet-stream', buffer })
await menu(c)
const m = JSON.parse(gunzipSync(file)), twist = (f) => { const d = structuredClone(m); f(d); return gzipSync(JSON.stringify(d)) }
const mangled = [Buffer.from('hello'), file.subarray(0, file.length / 2), twist(d => { d.format = 'x' }), twist(d => { d.seed = 2 }), twist(d => { d.land = 0 }), twist(d => { d.player.words[0] = 99 }), twist(d => { d.chunks[0][2] = btoa('abc') }), twist(d => { delete d.player }), twist(d => { d.chunks[0][0] = '1,1' })]
for (const x of mangled) { await c.evaluate(() => { document.getElementById('saved').textContent = '' }); await load(c, x); await c.waitForFunction(() => /not a BloodCraft world/.test(document.getElementById('saved').textContent)) }
assert.deepEqual(await stored(c), { worlds: [], chunks: [] })
await load(c, file); await c.waitForURL(/seed=1/); await play(c)
assert.equal(await c.evaluate(() => game.hud()[16] & 255), 97)
await menu(c); const second = await stored(c)
assert.deepEqual(second.chunks, first.chunks); assert.equal(second.worlds.length, 1)

// already there: asks first, and leaves nothing of the old world
await c.evaluate(async () => { const db = await new Promise(ok => { const r = indexedDB.open('bloodcraft', 1); r.onsuccess = () => ok(r.result) }), t = db.transaction('chunks', 'readwrite'); t.objectStore('chunks').put(new Uint8Array(3), '1,900,900'); t.objectStore('chunks').put(new Uint8Array(3), '12,0,0'); await new Promise(ok => { t.oncomplete = ok }); db.close() })
let asked = 0; c.once('dialog', d => { asked++; d.dismiss() }); await load(c, file); await c.waitForTimeout(500)
assert.equal(asked, 1); assert.equal((await stored(c)).chunks.length, first.chunks.length + 2)
c.once('dialog', d => { asked++; d.accept() }); await load(c, file); await c.waitForURL(/seed=1/); await menu(c)
assert.equal(asked, 2); assert.deepEqual((await stored(c)).chunks.map(x => x[0]).sort(), [...first.chunks.map(x => x[0]), '12,0,0'].sort())

// files and worlds from before there were two lands keep theirs
assert.equal((await stored(c)).worlds[0].land, 2)
const d = await page(), ground = () => d.evaluate(() => { const { w, h } = game, p = w.alloc(32768), q = w.alloc(34825), n = [0, 0]; for (let x = -1; x < 2; x++) for (let z = -1; z < 2; z++) { w.e.bc_chunk(h, x, z, p, 32768, q, 34825); const has = w.view('u8', p, 32768).slice(); for (const land of [1, 2]) { w.e.bc_generate(1, land, x, z, p, 32768); w.view('u8', p, 32768).forEach((b, i) => { if ((i & 127) < 50 && b !== has[i]) n[land - 1]++ }) } } return n })
await menu(d); await load(d, twist(x => { x.version = 1; delete x.land; x.chunks = [] })); await d.waitForURL(/seed=1/); await play(d)
const same = await ground(); assert.equal(same[0], 0); assert.ok(same[1] > 0); await d.evaluate(() => game.save()); await menu(d); assert.equal((await stored(d)).worlds[0].land, 1)
await d.evaluate(async () => { const db = await new Promise(ok => { const r = indexedDB.open('bloodcraft', 1); r.onsuccess = () => ok(r.result) }), t = db.transaction('worlds', 'readwrite'), o = t.objectStore('worlds'); o.get(1).onsuccess = (e) => { const x = e.target.result; delete x.land; o.put(x) }; await new Promise(ok => { t.oncomplete = ok }); db.close() })
await play(d); assert.equal((await ground())[0], 0)

await b.close(); s.close(); assert.deepEqual(errors, [])
console.log('backup: ok')
