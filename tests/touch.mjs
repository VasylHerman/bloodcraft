// Touch controls on a phone-sized screen.
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { chromium } from 'playwright'
import { serve } from '../scripts/serve.mjs'
mkdirSync('test-results', { recursive: true })
const s = await serve(0), b = await chromium.launch(), errors = []
const m = await b.newContext({ viewport: { width: 740, height: 360 }, hasTouch: true, isMobile: true })
const p = await m.newPage(); p.on('pageerror', e => errors.push(e.message))
await p.goto(`http://localhost:${s.address().port}/?seed=1&rd=3&debug`)
await p.waitForSelector('body[data-ready],body[data-error]', { timeout: 30000 })
assert.equal(await p.isChecked('#s-hop'), true, 'auto-jump is on for touch')
await p.tap('#full')
await p.waitForFunction(() => document.fullscreenElement === document.documentElement && document.getElementById('full').textContent === 'Leave full screen')
await p.screenshot({ path: 'test-results/menu.png' })
await p.tap('#resume')
const until = (f, arg) => p.waitForFunction(f, arg, { timeout: 8000 })
await until(() => game.hud()[95] > 1010)
const cdp = await m.newCDPSession(p)
const touch = (type, ...pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts })
const middle = async (sel) => { const r = await p.locator(sel).boundingBox(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 } }

const y0 = await p.evaluate(() => game.view()[1])
await touch('touchStart', await middle('[data-bit=jump]'))
await until(y => game.view()[1] > y + 0.3, y0)
await touch('touchEnd')

const yaw = await p.evaluate(() => game.input.yaw)
await touch('touchStart', { x: 400, y: 120 }); await touch('touchMove', { x: 450, y: 120 }); await touch('touchEnd')
assert.ok(Math.abs(await p.evaluate(() => game.input.yaw) - yaw + 0.3) < 0.05, 'drag looks')

const c = await middle('#stick'), z = await p.evaluate(() => [...game.view().slice(0, 3)])
await touch('touchStart', c); await touch('touchMove', { x: c.x, y: c.y + 50 })
await until(a => Math.hypot(game.view()[0] - a[0], game.view()[2] - a[2]) > 0.5, z)
await touch('touchEnd')
assert.equal(await p.evaluate(() => game.input.buttons), 0)
await p.tap('#t-bag')
await p.waitForSelector('#panel [data-slot="45"]')
await p.screenshot({ path: 'test-results/touch.png' })
assert.equal(await p.evaluate(() => document.body.dataset.error), undefined)
await b.close(); s.close()
assert.deepEqual(errors, [])
console.log('touch: ok')
