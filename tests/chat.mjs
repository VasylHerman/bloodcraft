// Typing in a real page, and every command read the right way.
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { chromium } from 'playwright'
import { serve } from '../scripts/serve.mjs'
import { run, complete, tidy } from '../web/commands.js'
mkdirSync('test-results', { recursive: true })

const orders = [], world = { seed: 7, names: ['Ann Lee', 'Bo', '', '5'], me: 1, order: (...a) => { orders.push(a); return a[0] === 1 ? a[3] : 1 }, where: (i) => [i * 10 + 0.5, 64, -3.5, 0, 99] }
const says = (text) => { orders.length = 0; return run(text, world) }
for (const [text, ...want] of [
  ['/give diamond', [3, 1, 68, 1, 0, 0, 0]], ['/give Ann Lee minecraft:oak_log 9', [3, 0, 8, 9, 0, 0, 0]], ['/give @a iron_pickaxe', [3, 0, 88, 1, 0, 0, 0], [3, 1, 88, 1, 0, 0, 0], [3, 3, 88, 1, 0, 0, 0]],
  ['/tp 1 70 -2', [4, 1, 0, 0, 1.5, 70, -1.5]], ['/tp ~ ~5 ~-1.5', [4, 1, 0, 0, 10.5, 69, -5]], ['/tp ann lee', [4, 1, 0, 0, 0.5, 64, -3.5]], ['/tp 5 bo', [4, 3, 0, 0, 10.5, 64, -3.5]], ['/tp Ann Lee 1.25 2 3', [4, 0, 0, 0, 1.25, 2, 3.5]],
  ['/time set noon', [1, 1, 0, 6000, 0, 0, 0]], ['/time add 10', [2, 1, 0, 10, 0, 0, 0]], ['/kill', [5, 1, 0, 0, 0, 0, 0]], ['/kill mobs', [6, 1, 255, 0, 0, 0, 0]], ['/kill pig', [6, 1, 0, 0, 0, 0, 0]], ['/SUMMON sheep', [7, 1, 2, 0, 10.5, 64, -3.5]], ['/heal @s', [9, 1, 0, 0, 0, 0, 0]], ['/clear Bo', [8, 1, 0, 0, 0, 0, 0]], ['/gamemode Creative', [10, 1, 0, 1, 0, 0, 0]], ['/gamemode survival ann lee', [10, 0, 0, 0, 0, 0, 0]], ['/home', [11, 1, 0, 0, 0, 0, 0]], ['/home Ann Lee', [11, 0, 0, 0, 0, 0, 0]],
]) { says(text); assert.deepEqual(orders, want, text) }
for (const text of ['/', '/give', '/give Bo', '/give bo diamond x', '/give diamond 1 2', '/tp', '/tp 1 2', '/tp x y z', '/tp nobody', '/tp @a @a', '/time set', '/time set -1', '/time go 5', '/kill who', '/summon', '/summon cow', '/summon pig 1 2', '/toString', '/gamemode', '/gamemode spectator', '/gamemode creative nobody', '/say']) { const r = says(text); assert.ok(r.text && !r.all && !orders.length, text) }
assert.equal(says('/seed').text, 'Seed: 7'); assert.equal(says('/say hello all').say, 'hello all'); assert.match(says('/help').text, /\/give/)
assert.deepEqual(complete('/ti', []), ['time']); assert.deepEqual(complete('/give diamond_p', []), ['diamond_pickaxe']); assert.deepEqual(complete('/tp b', ['Bo']), ['Bo']); assert.deepEqual(complete('hello', []), [])
assert.equal(tidy(' a\n\u0000b\u202e '), 'a b'); assert.equal(tidy('x'.repeat(500)).length, 200)

const s = await serve(0), b = await chromium.launch(), errors = []
const p = await (await b.newContext({ viewport: { width: 800, height: 600 } })).newPage(); p.on('pageerror', e => errors.push(e.message))
await p.goto(`http://localhost:${s.address().port}/?seed=1&rd=3&debug`); await p.waitForSelector('body[data-ready],body[data-error]', { timeout: 30000 }); await p.click('#resume')
const line = (t) => p.waitForFunction((t) => document.querySelector('#chat>div').textContent.includes(t), t)
await p.keyboard.press('t'); await p.waitForSelector('#chat form:not([hidden])'); await p.keyboard.type('wasd <b>e</b>')
assert.equal(await p.inputValue('#chat input'), 'wasd <b>e</b>'); assert.equal(await p.evaluate(() => game.input.buttons), 0); assert.equal(await p.evaluate(() => game.hud()[4]), 0)
await p.keyboard.press('Enter'); await line('<You> wasd <b>e</b>'); assert.equal(await p.locator('#chat b').count(), 0); assert.ok(await p.isHidden('#chat form'))
await p.keyboard.press('/'); await p.keyboard.type('gi'); await p.keyboard.press('Tab'); await p.keyboard.type(' diamond_sw'); await p.keyboard.press('Tab'); assert.equal(await p.inputValue('#chat input'), '/give diamond_sword'); await p.keyboard.press('Enter')
await line('Gave 1 × Diamond sword'); await p.waitForFunction(() => (game.hud()[16] & 255) === 99)
await p.keyboard.press('/'); await p.keyboard.type('time set night'); await p.keyboard.press('Enter'); await line('The time is now 13000.')
await p.keyboard.press('t'); await p.keyboard.press('ArrowUp'); assert.equal(await p.inputValue('#chat input'), '/time set night'); await p.screenshot({ path: 'test-results/chat.png' })
await p.keyboard.press('Escape'); await p.waitForSelector('#chat form', { state: 'hidden' }); assert.ok(await p.isHidden('#menu'), 'Escape only closes the chat')
await p.keyboard.down('w'); assert.equal(await p.evaluate(() => game.input.buttons & 1), 1); await p.keyboard.up('w')
await p.keyboard.press('/'); await p.keyboard.type('tp ~ ~30 ~'); const y = await p.evaluate(() => game.view()[1]); await p.keyboard.press('Enter'); await p.waitForFunction((y) => game.view()[1] > y + 15, y)
await p.keyboard.press('/'); await p.keyboard.type('kill'); await p.keyboard.press('Enter'); await p.waitForSelector('#dead:not([hidden])')
await b.close(); s.close(); assert.deepEqual(errors, [])
console.log('chat: ok')
