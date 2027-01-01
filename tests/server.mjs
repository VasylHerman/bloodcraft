// The server in memory with real sockets: joining, seeing each other, delay, bad messages, coming back.
import assert from 'node:assert/strict'
import { startServer, join, until, sleep, newKey } from './lib/guest.mjs'
import { gather } from '../web/backup.js'

const s = await startServer({ MEMORY: '1', VOICE_DIRECT: '1' })
try {
  const world = await s.create(1)
  assert.match(world, /^[\w-]{22}$/)
  assert.match((await join(s, 'A'.repeat(22))).ended, /no world/)
  assert.match((await join(s, world, { v: 'old' })).ended, /updated/)
  const a = await join(s, world, { name: '  Ann\u0000\n Lee ' }), b = await join(s, world, { name: 'Bo' })
  await until('names', () => a.names[1] === 'Bo'); assert.deepEqual(b.names.slice(0, 2), ['Ann Lee', 'Bo'])
  await until('sight', () => a.friends().length === 1 && b.friends().length === 1)

  // walking shows at once here and soon there
  const z = a.eye()[2]; a.buttons = 1 | 16; await sleep(150)
  assert.ok(a.eye()[2] < z - 0.05, 'own movement is immediate')
  await sleep(1500); a.buttons = 0
  await until('seen where they are', () => { const p = a.eye(), q = b.friends()[0]; return Math.hypot(p[0] - q[1], p[2] - q[3]) < 0.2 }, 3000); await sleep(500)

  // a broken block is broken for everybody, and for those who come later
  a.pitch = -1.5; a.buttons = 128
  const [x, y, zz] = a.eye().map(Math.floor), floor = y - 2, before = b.block(x, floor, zz)
  assert.ok(before > 0); await until('digging', () => b.block(x, floor, zz) === 0, 12000); a.buttons = 0
  await until('own copy', () => a.block(x, floor, zz) === 0)
  const c = await join(s, world, { name: 'Cy' })
  await until('late copy', () => c.block(x, floor, zz) === 0)

  // talking and commands
  const heard = (g, what) => until(`chat ${what}`, () => g.chat.some(x => typeof what === 'string' ? x === what : what.test(x)))
  await heard(a, 'Cy joined.'); a.net.chat('hi\u202e <b>there</b>'); await heard(b, '<Ann Lee> hi <b>there</b>'); await heard(a, '<Ann Lee> hi <b>there</b>')
  b.net.chat('/time set night'); await heard(b, 'The time is now 13000.'); await heard(a, '[Bo: The time is now 13000.]')
  a.net.chat('/give ann lee diamond 5'); await heard(a, 'Gave 5 × Diamond to Ann Lee.'); await until('diamonds', () => [...Array(36).keys()].some(i => a.slot(i).id === 68 && a.slot(i).n === 5))
  await sleep(1500); c.net.chat('/tp cy bo'); await heard(c, /^Moved Cy to/); await until('beside Bo', () => Math.hypot(...c.eye().map((v, i) => v - b.eye()[i])) < 0.6)
  // a blow lands on the other, once
  c.pressed = 128; await until('a blow', () => b.hud()[0] < 20); assert.ok(b.hud()[0] > 15 && c.hud()[0] === 20); b.net.chat('/heal bo')
  c.net.chat('/nonsense'); await heard(c, /no command \/nonsense/); c.net.chat('/give bo zzz'); await heard(c, /no item called zzz/); c.net.chat('/constructor'); await heard(c, /no command \/constructor/)
  b.net.chat('/time set day'); a.net.chat('/kill cy'); await heard(b, 'Cy died.'); c.net.act(3, 0, 0); await until('up again', () => c.hud()[5] === 0)
  for (let i = 0; i < 12; i++) b.net.chat(`spam ${i}`); await heard(b, /Too fast/); assert.ok(a.chat.filter(x => /spam/.test(x)).length < 9)

  // places are named, seen and removed by anybody; positions come at any distance
  const named = (g, n) => until(`${n} places`, () => g.places?.length === n)
  await named(a, 0); await sleep(3000); b.net.chat('/tp bo ~ ~20 ~'); await sleep(400); b.net.tell({ t: 'place', name: ' Bo\u202e  <b>house</b> and very long words ' })
  await named(a, 1); await heard(a, 'Bo named a place: Bo <b>house</b> and very.'); const [spot] = a.places; assert.equal(spot.name, 'Bo <b>house</b> and very'); assert.ok(Math.abs(spot.x - b.eye()[0]) < 1)
  await sleep(2500); assert.ok(Math.abs(spot.y + 1.62 - b.eye()[1]) < 1.1, 'on the ground, not in the air')
  for (const name of ['', ' \n ', null, {}]) a.net.tell({ t: 'place', name }); for (const id of [99, null, '1']) a.net.tell({ t: 'forget', id })
  await sleep(2500); assert.ok(a.places.length <= 2)
  b.net.chat('/heal bo'); b.net.chat('/tp bo 3000 90 3000'); await until('far', () => b.eye()[0] > 2900); a.net.tell({ t: 'where' })
  await until('positions', () => a.at); assert.ok(a.at[1][0] > 2900 && a.at[1][1] > 2900 && Math.abs(a.at[0][0] - a.eye()[0]) < 1 && a.at[3] === null); assert.equal(a.friends().length, 1)
  c.net.tell({ t: 'forget', id: spot.id }); await until('removed', () => !a.places.some(p => p.id === spot.id)); await heard(a, `Cy removed the place ${spot.name}.`)
  b.net.chat('/home'); await until('home', () => b.eye()[0] < 1000 && b.eye()[1] < 99)

  // set-up messages for voice reach one player of the same world who turned it on, and nobody else
  const far = await join(s, await s.create(2), { name: 'Far' }), on = async (g) => { g.net.tell({ t: 'voice', on: true }); return (await until('voice', () => g.voice.find(m => m.me))).me }
  const ia = await on(a), ib = await on(b), iFar = await on(far); assert.ok(a.canTalk)
  await until('both listed', () => a.voice.at(-1).people?.filter(Boolean).length === 2); assert.deepEqual(far.voice.at(-1).people.filter(Boolean).map(p => p.id), [iFar])
  const got2 = (g) => g.voice.filter(m => m.t === 'signal' || m.t === 'talk')
  for (const to of [iFar, ia, 0, null, ib]) a.net.tell({ t: 'signal', to, data: 'x' }); a.net.tell({ t: 'signal', to: ib, data: 'x'.repeat(9000) }); a.net.tell({ t: 'signal', to: ib, data: 7 }); c.net.tell({ t: 'signal', to: ib, data: 'sneaky' }); c.net.tell({ t: 'talk', on: true }); a.net.tell({ t: 'talk', on: true })
  await until('talk', () => got2(b).some(m => m.t === 'talk')); await sleep(200)
  assert.deepEqual(got2(b), [{ t: 'signal', from: ia, data: 'x' }, { t: 'talk', from: ia, on: true }]); assert.deepEqual([...got2(a), ...c.voice, ...got2(far)], [])
  a.net.tell({ t: 'voice', on: false }); await until('off the list', () => b.voice.at(-1).people?.filter(Boolean).length === 1); far.leave()

  // the whole world as one player's own
  const file = (world, key) => fetch(`${s.url}/api/file`, { method: 'POST', body: JSON.stringify({ world, key }) })
  assert.equal((await file(world, newKey())).status, 403); assert.equal((await file('A'.repeat(22), a.key)).status, 403); assert.equal((await fetch(`${s.url}/api/file`, { method: 'POST', body: 'x' })).status, 400)
  const [got, again] = await Promise.all([file(world, a.key), file(world, a.key)]); assert.deepEqual([got.status, again.status].sort(), [200, 429])
  const m = gather(await (got.ok ? got : again).arrayBuffer()), { e: copied, view, alloc } = a.w, h = copied.bc_init(1, 2, 3), buf = alloc(49152 * 4), cells = alloc(32768)
  view('u32', buf, m.words.length).set(m.words); assert.ok(copied.bc_load(h, buf, m.words.length))
  const own = m.chunks.find(([cx, cz]) => cx === x >> 4 && cz === zz >> 4); view('u8', buf, own[2].length).set(own[2]); assert.ok(copied.bc_decode(buf, own[2].length, cells, 32768))
  assert.equal(view('u8', cells, 32768)[(zz & 15) << 11 | (x & 15) << 7 | floor], 0)
  const pos = new Float64Array(m.words.slice(4, 10).buffer); assert.ok(Math.hypot(pos[0] - a.eye()[0], pos[2] - a.eye()[2]) < 0.6)

  // four at most
  const d = await join(s, world); assert.equal(d.ended, null); assert.match((await join(s, world)).ended, /full/)

  // nonsense closes one connection and nothing else
  const raw = (first) => new Promise((ok) => { const k = new WebSocket(s.url.replace('http', 'ws') + '/api/play'); k.onopen = () => first(k); k.onclose = (e) => ok(e.code) })
  const codes = await Promise.all([raw(k => k.send('{')), raw(k => k.send(new Uint8Array(7))), raw(k => k.send('x'.repeat(5000))), raw(k => k.send(JSON.stringify({ t: 'hello', world, key: 'zz' })))])
  assert.ok(codes.every(x => x !== 1000 && x !== 1005), codes.join())
  d.net.act(0xffffffff, 7, 7); d.net.act(0, 0xffffffff, 0xffffffff); d.net.act(4, 1, 1); d.net.input(0xffffffff, 0xffffffff, 0xffffffff, NaN, Infinity, 99)
  await sleep(200); assert.equal(d.ended, null)
  for (let i = 0; i < 1200; i++) d.net.act(9, 0, 0)
  await until('flood closed', () => d.ended); d.leave()

  // the same body and things after coming back, also right away
  await until('pickup', () => [...Array(36).keys()].some(i => a.slot(i).n > 0), 5000).catch(() => {})
  const had = Array.from({ length: 36 }, (_, i) => a.slot(i)), at = a.eye(); a.leave()
  const a2 = await join(s, world, { key: a.key, name: 'Ann' })
  assert.deepEqual(Array.from({ length: 36 }, (_, i) => a2.slot(i)), had)
  assert.ok(Math.hypot(...at.map((v, i) => v - a2.eye()[i])) < 0.6)
  // a second window takes over
  const a3 = await join(s, world, { key: a.key }); await until('takeover', () => a2.ended); assert.equal(a3.ended, null)

  const st = await s.status()
  assert.ok(st.ok && st.worlds === 1 && st.players === 3, JSON.stringify(st)); assert.ok(st.tickMs.p50 < 5, JSON.stringify(st))
  for (const g of [a2, a3, b, c]) g.leave()
  await until('empty world closes', async () => (await s.status()).worlds === 0)
  // and opens again as it was
  const e = await join(s, world, { key: b.key }); await until('kept block', () => e.block(x, floor, zz) === 0); e.leave()
  assert.ok(!s.out.join('').includes('stopped'), s.out.join(''))
  console.log('server: ok')
} catch (err) { console.error(s.out.join('')); throw err } finally { await s.stop() }
process.exit(0)
