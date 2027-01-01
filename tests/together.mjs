// Two real pages in one shared world.
import assert from 'node:assert/strict'
import { mkdirSync, readFileSync } from 'node:fs'
import { chromium } from 'playwright'
import { serve } from '../scripts/serve.mjs'
import { startServer, until } from './lib/guest.mjs'
mkdirSync('test-results', { recursive: true })
let api = await startServer({ MEMORY: '1' })
const s = await serve(0, new URL(api.url).port), b = await chromium.launch(), errors = [], base = `http://localhost:${s.address().port}/`
const page = async () => { const p = await (await b.newContext({ viewport: { width: 640, height: 480 } })).newPage(); p.on('pageerror', e => errors.push(e.message)); return p }
const enter = async (p, name) => {
  await p.waitForSelector('#join:not([hidden])'); await p.fill('#name', name); await p.click('#join button')
  await p.waitForSelector('body[data-ready],body[data-error]', { timeout: 30000 }); assert.equal(await p.evaluate(() => document.body.dataset.error), undefined)
}
try {
  const a = await page(), c = await page()
  await a.goto(base); await a.waitForSelector('body[data-menu]'); await a.fill('#seed', '1'); await a.click('#together'); await a.waitForSelector('#join:not([hidden])')
  const link = a.url().replace('/#', '/?rd=3&debug#'); assert.match(link, /#w=[\w-]{22}$/)
  for (const [p, n] of [[a, 'Ann'], [c, 'Bo']]) { await p.goto('about:blank'); await p.goto(link); await enter(p, n) }
  const label = '#names div:not([hidden])'
  // both start on the same spot, so one steps away and they face each other
  await a.evaluate(() => { game.input.yaw = 0; game.input.buttons = 1 | 16 }); await a.waitForTimeout(1500); await a.evaluate(() => { game.input.buttons = 0 }); await a.waitForTimeout(400)
  const eye = (p) => p.evaluate(() => [...game.view().slice(0, 3)])
  const face = (p, me, to) => p.evaluate(([m, t]) => { game.input.yaw = Math.atan2(m[0] - t[0], m[2] - t[2]); game.input.pitch = Math.atan2(t[1] - m[1], Math.hypot(m[0] - t[0], m[2] - t[2])) }, [me, to])
  const pa = await eye(a), pc = await eye(c)
  await face(c, pc, pa); await face(a, pa, pc)
  await c.waitForSelector(label); await a.waitForSelector(label)
  assert.equal(await c.textContent(label), 'Ann'); assert.equal(await a.textContent(label), 'Bo')
  await c.screenshot({ path: 'test-results/together.png' })
  // a new skin shows at once, and only there
  const emo = (p) => p.evaluate(() => { const v = game.w.view('f32', game.boxPtr, game.boxes() * 16); let n = 0; for (let i = 11; i < v.length; i += 16) if (v[i] >= 160) n++; return n })
  assert.equal(await emo(c), 0)
  const pick = async (v) => { await a.keyboard.press('Escape'); await a.waitForSelector('#menu:not([hidden])'); await a.selectOption('#s-skin', v); await a.click('#resume') }
  await pick('1'); await until('emo', async () => await emo(c) === 6); assert.equal(await emo(a), 0); await c.screenshot({ path: 'test-results/emo.png' })
  assert.equal(await a.evaluate(() => JSON.parse(localStorage.getItem('bloodcraft')).skin), 1)
  // drop by hand: one digs, both see the hole
  const hole = (p, at) => p.evaluate(([x, y, z]) => { const { w, h } = game, c = w.alloc(32768), o = w.alloc(34825), n = w.e.bc_chunk(h, x >> 4, z >> 4, c, 32768, o, 34825); return n ? w.view('u8', c, 32768)[(z & 15) << 11 | (x & 15) << 7 | y] : -1 }, at)
  const under = [Math.floor(pa[0]), Math.floor(pa[1]) - 2, Math.floor(pa[2])]
  assert.ok(await hole(c, under) > 0)
  await a.evaluate(() => { game.input.pitch = -1.5; game.input.buttons = 128 }); await until('hole', async () => await hole(c, under) === 0 && await hole(a, under) === 0, 15000); await a.evaluate(() => { game.input.buttons = 0 })
  // the menu does not stop the world
  await c.keyboard.press('Escape'); await c.waitForSelector('#menu:not([hidden])')
  const t = await c.evaluate(() => game.hud()[95]); await c.waitForTimeout(500); assert.ok(await c.evaluate(() => game.hud()[95]) > t)
  assert.match(await c.textContent('#saved'), /2 of 4/)
  // the whole world in a file
  await c.setViewportSize({ width: 640, height: 900 }); const [down] = await Promise.all([c.waitForEvent('download'), c.click('#keep')]), file = await down.path()
  await c.screenshot({ path: 'test-results/keep.png' })
  await c.click('#quit'); await c.waitForSelector('#start:not([hidden])'); assert.match(await c.textContent('#worlds'), /Shared world 1 /)
  await c.setInputFiles('#file', { name: 'x.world', mimeType: 'application/octet-stream', buffer: readFileSync(file) }); await c.waitForURL(/seed=1/); await c.goto(`${base}?seed=1&rd=3&debug`)
  await c.waitForSelector('body[data-ready],body[data-error]', { timeout: 30000 }); assert.equal(await c.evaluate(() => document.body.dataset.error), undefined); assert.equal(await hole(c, under), 0)
  await until('label gone', () => a.evaluate((l) => !document.querySelector(l), label))
  // server gone: said so, and no crash
  await api.stop(); await a.waitForSelector('#line:not([hidden])'); assert.equal(await a.evaluate(() => document.body.dataset.error), undefined)
  // no server at all
  const d = await page(); await d.goto(base); await d.waitForSelector('body[data-menu]'); await d.click('#together')
  await until('told', async () => /not available/.test(await d.textContent('#saved')))
  assert.deepEqual(errors, []); console.log('together: ok')
} catch (e) { console.error(api.out.join('')); throw e } finally { await b.close(); s.close(); await api.stop() }
process.exit(0)
