// Places a chest, fills it, reloads the page and finds the items again.
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { chromium } from 'playwright'
import { serve } from '../scripts/serve.mjs'
mkdirSync('test-results', { recursive: true })
const s = await serve(0), b = await chromium.launch(), errors = []
const p = await (await b.newContext({ viewport: { width: 800, height: 600 } })).newPage()
p.on('pageerror', e => errors.push(e.message))
const start = async () => {
  await p.goto(`http://localhost:${s.address().port}/?seed=1&rd=3&debug`)
  await p.waitForSelector('body[data-ready],body[data-error]', { timeout: 30000 })
}
const until = (f, arg) => p.waitForFunction(f, arg, { timeout: 8000 })
const use = async () => { await p.mouse.move(400, 300); await p.mouse.down({ button: 'right' }); await p.waitForTimeout(80); await p.mouse.up({ button: 'right' }) }
const aim = () => p.evaluate(() => Object.assign(game.input, { yaw: 0.6, pitch: -0.7 }))

await start()
await p.evaluate(() => {
  const { w, h, saveBuf, SAVE } = game, n = w.e.bc_save(h, saveBuf, SAVE), d = w.view('u32', saveBuf, n)
  d[19] = 35 | 1 << 8; d[20] = 66 | 12 << 8
  if (!w.e.bc_load(h, saveBuf, n)) throw Error('load')
})
await aim(); await p.click('#resume')
await until(() => game.hud()[95] > 1010)
await use(); await until(() => (game.hud()[16] & 255) === 0)
await p.waitForTimeout(150); await use()
await p.waitForSelector('#panel [data-slot="75"]')
await p.click('#panel [data-slot="1"]', { modifiers: ['Shift'] })
await until(() => game.hud()[16 + 49] === (66 | 12 << 8))
await p.screenshot({ path: 'test-results/chest.png' })
await p.setViewportSize({ width: 740, height: 360 })
await p.screenshot({ path: 'test-results/chest-small.png' })
await p.setViewportSize({ width: 800, height: 600 })
await p.keyboard.press('KeyE'); await until(() => game.hud()[4] === 0)
await p.screenshot({ path: 'test-results/chest-world.png' })
await p.evaluate(() => game.save())

await start(); await aim(); await p.click('#resume'); await p.waitForTimeout(300)
await use()
await p.waitForSelector('#panel [data-slot="75"]')
await until(() => game.hud()[16 + 49] === (66 | 12 << 8) && game.hud()[17] === 0)
await b.close(); s.close()
assert.deepEqual(errors, [])
console.log('chest: ok')
