// The map: alone with keys and mouse, kept over a reload; and two players by touch.
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { chromium } from 'playwright'
import { serve } from '../scripts/serve.mjs'
import { addPlace } from '../web/commands.js'
import { startServer, join } from './lib/guest.mjs'
mkdirSync('test-results', { recursive: true })
let many = []; for (let i = 0; i < 30; i++) many = addPlace(many, `p${i}`, [1, 2, 3, 0, 0, 1]); assert.equal(many.length, 30); assert.equal(addPlace(many, 'x', [1, 2, 3, 0, 0, 1]), null); assert.equal(addPlace([], '\u0000 ', []).length, 0)

const api = await startServer({ MEMORY: '1' }), s = await serve(0, new URL(api.url).port), b = await chromium.launch(), errors = [], base = `http://localhost:${s.address().port}/`
const ready = async (p) => { p.on('pageerror', e => errors.push(e.message)); await p.waitForSelector('body[data-ready],body[data-error]', { timeout: 30000 }); assert.equal(await p.evaluate(() => document.body.dataset.error), undefined) }
const wait = (p, f, a) => p.waitForFunction(f, a, { timeout: 10000 })
// how many different colours the picture has, and how much of it is filled
const seen = (p) => p.evaluate(() => { const c = document.querySelector('#map canvas'), d = new Uint32Array(c.getContext('2d').getImageData(0, 0, c.width, c.height).data.buffer), n = new Map(); for (const v of d) n.set(v, (n.get(v) ?? 0) + 1); return { colors: [...n.values()].filter(k => k > 50).length, filled: 1 - (n.get(0xff1a1615) ?? 0) / d.length } })
async function alone() {
  const p = await (await b.newContext({ viewport: { width: 900, height: 640 } })).newPage(); await p.goto(`${base}?seed=1&rd=4&debug`); await ready(p); await p.click('#resume')
  const x = () => p.evaluate(() => game.view()[0]), say = async (t) => { await p.keyboard.press('/'); await p.waitForSelector('#chat form:not([hidden])'); await p.keyboard.type(t); await p.keyboard.press('Enter') }
  await wait(p, () => game.atlas.stats.scans > 12); await p.keyboard.press('m'); await p.waitForSelector('#map:not([hidden])'); assert.ok(await p.isHidden('#menu'), 'not the menu')
  await p.waitForTimeout(300); const first = await seen(p); assert.ok(first.colors >= 4 && first.filled > 0.03, JSON.stringify(first))
  await p.fill('#m-name', 'Home base'); await p.keyboard.press('Enter'); await p.waitForSelector('#m-list div'); assert.match(await p.textContent('#m-list'), /Home base/); assert.ok(await p.isVisible('#map'))
  // zoom, drag and back
  const z = await p.evaluate(() => game.map.scale); await p.click('#m-in'); await p.click('#m-in'); await p.mouse.move(300, 300); await p.mouse.wheel(0, 100); assert.ok(await p.evaluate(() => game.map.scale) > z)
  await p.mouse.down(); await p.mouse.move(-400 + 500, 200, { steps: 4 }); await p.mouse.up(); await p.screenshot({ path: 'test-results/map.png' }); await p.click('#m-me')
  for (const k of ['Escape', 'm', 'e']) { await p.keyboard.press(k); await p.waitForSelector('#map', { state: k === 'm' ? 'visible' : 'hidden' }); assert.ok(await p.isHidden('#menu') && await p.isHidden('#screen')) }
  // walking again, then lost far away
  await p.keyboard.down('w'); assert.equal(await p.evaluate(() => game.input.buttons & 1), 1); await p.keyboard.up('w')
  const near = await x(); await say('tp 700 90 20'); await wait(p, () => game.view()[0] > 690); await p.waitForTimeout(3000); await p.keyboard.press('m'); await p.waitForTimeout(1200); assert.match(await p.textContent('#m-list'), /[←↙↖] \d{3}/)
  await p.screenshot({ path: 'test-results/map-far.png' })
  await p.click('#m-list button:text("Go")'); await p.waitForSelector('#map', { state: 'hidden' }); await wait(p, (v) => Math.abs(game.view()[0] - v) < 3, near)
  await say('tp 700 90 20'); await wait(p, () => game.view()[0] > 690); await p.keyboard.press('m'); await p.click('#m-home'); await wait(p, () => game.view()[0] < 300 && game.view()[1] < 99)
  // both kept
  await p.evaluate(() => Promise.all([game.save(), game.atlas.save()])); await p.reload(); await ready(p); await p.click('#resume'); await p.keyboard.press('m'); for (let i = 0; i < 5; i++) await p.click('#m-out')
  await p.waitForTimeout(500); assert.match(await p.textContent('#m-list'), /Home base/); assert.ok(await p.evaluate(() => !!game.atlas.picture(2, 0)), 'the far land is still there')
  await p.click('.off'); assert.equal(await p.textContent('.off'), 'Remove?'); await p.click('.off'); await p.waitForSelector('#m-list div', { state: 'detached' })
  const ms = await p.evaluate(() => game.atlas.stats.ms); assert.ok(ms < 25, `slowest look at the land: ${ms} ms`)
}
async function together() {
  const world = await api.create(1), far = await join(api, world, { name: 'Bo' }), c = await b.newContext({ viewport: { width: 740, height: 360 }, hasTouch: true, isMobile: true }), p = await c.newPage()
  await p.goto(`${base}?rd=3&debug#w=${world}`); await p.waitForSelector('#join:not([hidden])'); await p.fill('#name', 'Ann'); await p.tap('#join button'); await ready(p)
  far.net.chat('/tp 900 90 900'); await wait(p, () => game.atlas.stats.scans > 12)
  await p.tap('#t-map'); await p.waitForSelector('#map:not([hidden])'); await wait(p, () => /Bo.*\d{4}/.test(document.querySelector('#m-list').textContent))
  await p.fill('#m-name', 'Castle'); await p.tap('#m-add button'); await wait(p, () => /Castle/.test(document.querySelector('#m-list').textContent)); await p.waitForTimeout(300); await p.screenshot({ path: 'test-results/map-touch.png' }); assert.equal(far.places[0].name, 'Castle')
  await p.setViewportSize({ width: 390, height: 740 }); await p.waitForTimeout(300); await p.screenshot({ path: 'test-results/map-tall.png' }); const size = await p.locator('#map canvas').boundingBox(); assert.ok(size.width > 380 && size.height > 350, JSON.stringify(size)); await p.setViewportSize({ width: 740, height: 360 })
  await p.tap('#m-list button:text("Go")'); await wait(p, () => game.view()[0] > 890); await p.tap('#t-map'); await p.tap('#m-shut'); await p.waitForSelector('#map', { state: 'hidden' })
  // the menu closes it
  await p.tap('#t-map'); await p.evaluate(() => document.getElementById('t-menu').onclick()); await p.waitForSelector('#menu:not([hidden])'); assert.ok(await p.isHidden('#map')); far.leave()
}
try { await Promise.all([alone(), together()]); assert.deepEqual(errors, []); console.log('map: ok') } catch (e) { console.error(api.out.join('')); throw e } finally { await b.close(); s.close(); await api.stop() }
process.exit(0)
