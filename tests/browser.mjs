// Plays the real page: move, dig, place, craft, save, reload, trap.
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { chromium } from 'playwright'
import { serve } from '../scripts/serve.mjs'
mkdirSync('test-results', { recursive: true })
const s = await serve(0), b = await chromium.launch(), errors = []
const base = `http://localhost:${s.address().port}/`
const ctx = await b.newContext({ viewport: { width: 800, height: 600 } })
const p = await ctx.newPage()
p.on('pageerror', e => errors.push(e.message))
await p.addInitScript(() => {
  window.seen = []
  for (const t of ['focus', 'blur', 'mousedown', 'mouseup']) addEventListener(t, () => seen.push([Math.round(performance.now()), t]), true)
  for (const t of ['pointerlockchange', 'pointerlockerror', 'visibilitychange']) document.addEventListener(t, () => seen.push([Math.round(performance.now()), t]))
})
const ready = async (page) => {
  await page.waitForSelector('body[data-ready],body[data-error]', { timeout: 30000 })
  assert.equal(await page.evaluate(() => document.body.dataset.error), undefined)
}
const until = async (page, f, arg) => {
  try { return await page.waitForFunction(f, arg, { timeout: 15000 }) } catch (e) {
    console.error('browser: timed out on', String(f), JSON.stringify(await page.evaluate(() => window.game && {
      hud: [...game.hud()].slice(0, 20), time: game.hud()[95], view: [...game.view().slice(0, 5)],
      buttons: game.input.buttons, pitch: game.input.pitch, screen: { ...document.body.dataset },
      focus: document.hasFocus(), locked: !!document.pointerLockElement, events: window.seen,
    })))
    await page.screenshot({ path: 'test-results/timeout.png' })
    throw e
  }
}

// menu makes a world
await p.goto(base)
await p.waitForSelector('body[data-menu]')
await p.fill('#seed', '1'); await p.click('#start button')
await p.waitForURL(/seed=1/)
await p.goto(`${base}?seed=1&rd=3&debug`)
await ready(p)
assert.equal(await p.isChecked('#s-hop'), false, 'auto-jump is off with a mouse')
await p.click('#s-hop'); await p.reload(); await ready(p)
assert.equal(await p.isChecked('#s-hop'), true, 'auto-jump is kept')
await p.click('#s-hop')
await p.click('#resume')
await until(p, () => game.hud()[95] > 1005)

// walk
const x0 = await p.evaluate(() => [...game.view().slice(0, 3)])
await p.keyboard.down('KeyS'); await p.waitForTimeout(700); await p.keyboard.up('KeyS')
const x1 = await p.evaluate(() => [...game.view().slice(0, 3)])
assert.ok(Math.hypot(x1[0] - x0[0], x1[2] - x0[2]) > 0.8, 'walks')

// dig down, pick it up
// mid-block, or the drop stays out of reach
await p.evaluate(() => {
  const { w, h, saveBuf, SAVE } = game, n = w.e.bc_save(h, saveBuf, SAVE), at = w.view('f64', saveBuf + 16, 3)
  at[0] = Math.floor(at[0]) + 0.5; at[2] = Math.floor(at[2]) + 0.5
  if (!w.e.bc_load(h, saveBuf, n)) throw Error('load')
})
await p.evaluate(() => { game.input.pitch = -1.5 })
await p.mouse.move(400, 300); await p.mouse.down()
await until(p, () => game.hud()[9] > 0)
await until(p, () => (game.hud()[16] & 255) !== 0)
await p.mouse.up()
await p.screenshot({ path: 'test-results/play.png' })
const dug = await p.evaluate(() => game.hud()[16])

// logs to planks by hand
await p.evaluate(() => {
  const { w, h, saveBuf, SAVE } = game, n = w.e.bc_save(h, saveBuf, SAVE), d = w.view('u32', saveBuf, SAVE)
  d[19 + 1] = 8 | 3 << 8; d[19 + 2] = 25 | 1 << 8
  if (!w.e.bc_load(h, saveBuf, n)) throw Error('load')
})
await p.keyboard.press('KeyE')
await p.waitForSelector('#panel [data-slot="45"]')
await p.click('#panel [data-slot="1"]'); await p.click('#panel [data-slot="36"]')
await until(p, () => game.hud()[16 + 45] === (5 | 4 << 8))
await p.click('#panel [data-slot="45"]', { modifiers: ['Shift'] })
await until(p, () => [...game.hud().slice(16, 52)].some(x => x === (5 | 12 << 8)))
await p.screenshot({ path: 'test-results/inventory.png' })
await p.keyboard.press('KeyE')
await until(p, () => game.hud()[4] === 0)

// save and reload: same place, same items, hole still there
const before = await p.evaluate(async () => { await game.save(); return { hud: [...game.hud().slice(16, 52)], view: [...game.view().slice(0, 3)] } })
await p.reload(); await ready(p)
const after = await p.evaluate(() => ({ hud: [...game.hud().slice(16, 52)], view: [...game.view().slice(0, 3)] }))
assert.deepEqual(after.hud, before.hud)
for (let i = 0; i < 3; i++) assert.ok(Math.abs(after.view[i] - before.view[i]) < 0.7, `position ${i}: ${after.view} vs ${before.view}`)
await p.click('#resume'); await p.waitForTimeout(400)
assert.ok(await p.evaluate(y => game.view()[1] <= y + 0.05, before.view[1]), 'the hole was saved')
assert.ok(dug & 255)

// a trap stops the game, shows the error and leaves the save alone
await p.evaluate(() => { game.len.hud = 8 })
await p.waitForSelector('#error:not([hidden])')
assert.match(await p.textContent('#message'), /wasm trap/)
await p.screenshot({ path: 'test-results/trap.png' })
await p.goto(`${base}?seed=1&rd=3&debug`); await ready(p)
assert.deepEqual(await p.evaluate(() => [...game.hud().slice(16, 52)]), before.hud)

await b.close(); s.close()
assert.deepEqual(errors, [])
console.log('browser: ok')
