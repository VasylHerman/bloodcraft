// Creative mode by mouse in a world alone, and by touch in a shared one.
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { chromium } from 'playwright'
import { serve } from '../scripts/serve.mjs'
import { startServer, until, sleep } from './lib/guest.mjs'
mkdirSync('test-results', { recursive: true })
const api = await startServer({ MEMORY: '1' }), s = await serve(0, new URL(api.url).port), b = await chromium.launch(), errors = [], base = `http://localhost:${s.address().port}/`
const ready = async (p) => { p.on('pageerror', e => errors.push(e.message)); await p.waitForSelector('body[data-ready],body[data-error]', { timeout: 30000 }); assert.equal(await p.evaluate(() => document.body.dataset.error), undefined) }
const hud = (p, i) => p.evaluate((i) => game.hud()[i], i), y = (p) => p.evaluate(() => game.view()[1]), wait = (p, f, a) => p.waitForFunction(f, a, { timeout: 8000 })
// like fingers: does not wait for the page to answer each press
async function takeOff(p, down, up) {
  const from = await y(p)
  for (let i = 0; i < 3; i++) {
    const sent = [down()]; await sleep(60); sent.push(up()); await sleep(70); sent.push(down()); await Promise.all(sent)
    const flew = await p.waitForFunction((v) => game.view()[1] > v + 6, from, { timeout: 2500 }).catch(() => null)
    await up(); if (flew) return from
    await p.waitForTimeout(1500)
  }
  throw Error('never took off')
}
async function alone() {
  const p = await (await b.newContext({ viewport: { width: 900, height: 640 } })).newPage(); await p.goto(`${base}?seed=1&rd=3&debug`); await ready(p); await p.click('#resume')
  const say = async (t) => { await p.keyboard.press('/'); await p.waitForSelector('#chat form:not([hidden])'); await p.keyboard.type(t); await p.keyboard.press('Enter') }
  await say('give diamond 5'); await wait(p, () => game.hud()[16] === (68 | 5 << 8)); await say('gamemode creative'); await wait(p, () => game.hud()[97] > 255)
  assert.ok(await p.isHidden('#stats')); assert.equal(await hud(p, 16), 0)
  // the list
  await p.keyboard.press('e'); await p.waitForSelector('#find'); assert.ok(await p.locator('[data-item]').count() > 90); await p.screenshot({ path: 'test-results/creative.png' })
  await p.fill('#find', 'wool'); assert.equal(await p.locator('[data-item]:not([hidden])').count(), 1)
  await p.click('[data-item="57"]'); await wait(p, () => game.hud()[6] === (57 | 64 << 8)); await p.click('[data-slot="2"]'); await wait(p, () => game.hud()[18] === (57 | 64 << 8))
  await p.fill('#find', 'glass'); await p.click('[data-item="10"]', { modifiers: ['Shift'] }); await wait(p, () => game.hud()[16] === (10 | 64 << 8)); await p.click('[data-item="10"]', { button: 'right' }); await wait(p, () => game.hud()[6] === (10 | 1 << 8)); await p.click('[data-item="10"]'); await wait(p, () => game.hud()[6] === 0)
  await p.click('#swap'); await p.waitForSelector('[data-slot="45"]'); await p.click('#swap'); await p.click('#find'); await p.keyboard.press('Escape'); await wait(p, () => game.hud()[4] === 0)
  // flying
  const from = await takeOff(p, () => p.keyboard.down('Space'), () => p.keyboard.up('Space'))
  await p.waitForTimeout(500); const high = await y(p); await p.waitForTimeout(700); assert.ok(Math.abs(await y(p) - high) < 0.01, 'hangs in the air'); await p.screenshot({ path: 'test-results/flying.png' })
  await p.keyboard.down('Shift'); await wait(p, (v) => game.view()[1] < v + 0.3, from); await p.keyboard.up('Shift')
  // kept in the save
  await p.evaluate(() => game.save()); await p.reload(); await ready(p); await p.click('#resume'); await wait(p, () => game.hud()[97] > 255 && (game.hud()[18] & 255) === 57)
  await say('gamemode survival'); await wait(p, () => game.hud()[16] === (68 | 5 << 8)); assert.ok(await p.isVisible('#stats'))
}
async function together() {
  const world = await api.create(1), c = await b.newContext({ viewport: { width: 740, height: 360 }, hasTouch: true, isMobile: true }), p = await c.newPage()
  await p.goto(`${base}?rd=3&debug#w=${world}`); await p.waitForSelector('#join:not([hidden])'); await p.fill('#name', 'Ann'); await p.click('#join button'); await ready(p)
  const say = (t) => p.evaluate((t) => game.net.chat(t), t)
  await say('/give diamond 5'); await wait(p, () => game.hud()[16] === (68 | 5 << 8)); await say('/gamemode creative'); await wait(p, () => game.hud()[97] > 255)
  await p.tap('#t-bag'); await p.waitForSelector('#find'); await p.tap('[data-item="5"]'); await wait(p, () => game.hud()[16] === (5 | 64 << 8)); await p.screenshot({ path: 'test-results/creative-touch.png' }); await p.tap('#shut'); await wait(p, () => game.hud()[4] === 0)
  const cdp = await c.newCDPSession(p), r = await p.locator('[data-bit=jump]').boundingBox(), touch = (type) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: r.x + 9, y: r.y + 9 }] })
  await takeOff(p, () => touch('touchStart'), () => touch('touchEnd'))
  await p.waitForTimeout(600); const high = await y(p); await p.waitForTimeout(700); assert.ok(Math.abs(await y(p) - high) < 0.01, 'hangs in the air')
  // back after leaving, still up there
  await p.waitForTimeout(200); await p.goto('about:blank'); await p.goto(`${base}?rd=3&debug#w=${world}`); await p.waitForSelector('#join:not([hidden])'); await p.click('#join button'); await ready(p)
  await until('same height', async () => Math.abs(await y(p) - high) < 0.01); assert.equal(await hud(p, 16), 5 | 64 << 8)
  await say('/gamemode survival'); await wait(p, () => game.hud()[16] === (68 | 5 << 8))
}
try { await Promise.all([alone(), together()]); assert.deepEqual(errors, []); console.log('creative: ok') } catch (e) { console.error(api.out.join('')); throw e } finally { await b.close(); s.close(); await api.stop() }
process.exit(0)
