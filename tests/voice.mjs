// Two pages with pretend microphones that beep: silent, heard while held, muted, back again.
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { chromium } from 'playwright'
import { serve } from '../scripts/serve.mjs'
import { startServer, until } from './lib/guest.mjs'
mkdirSync('test-results', { recursive: true })
const api = await startServer({ MEMORY: '1', VOICE_DIRECT: '1' }), s = await serve(0, new URL(api.url).port), errors = []
const b = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] })
const open = async (name, touch) => {
  const c = await b.newContext({ viewport: { width: 740, height: 360 }, hasTouch: touch, isMobile: touch }), p = await c.newPage()
  p.on('pageerror', e => errors.push(e.message)); p.name = name; await enter(p); return p
}
const world = await api.create(1)
const enter = async (p) => {
  await p.goto('about:blank'); await p.goto(`http://localhost:${s.address().port}/?rd=3&debug#w=${world}`); await p.waitForSelector('#join:not([hidden])'); await p.fill('#name', p.name); await p.click('#join button')
  await p.waitForSelector('body[data-ready],body[data-error]', { timeout: 30000 }); assert.equal(await p.evaluate(() => document.body.dataset.error), undefined)
}
const menu = async (p, f) => { await p.evaluate(() => document.getElementById('t-menu').onclick()); await p.waitForSelector('#menu:not([hidden])'); await f(); await p.click('#resume') }
const linked = (p) => p.evaluate(() => { const l = [...game.voice.links.values()]; return l.length === 1 && l[0].pc.connectionState === 'connected' && !!l[0].out.srcObject })
// sound energy that came in during 1.5 s; the pretend microphone beeps once a second
const energy = (p) => p.evaluate(async () => {
  const [l] = game.voice.links.values(), sum = async () => { for (const r of (await l.pc.getStats()).values()) if (r.type === 'inbound-rtp') return r.totalAudioEnergy; return 0 }
  const a = await sum(); await new Promise(ok => setTimeout(ok, 1500)); return await sum() - a
})
const line = (p) => p.textContent('#talk'), HEARD = 1e-2, SILENT = 1e-4
try {
  const a = await open('Ann', false), c = await open('Bo', true)
  // off at first
  assert.equal(await a.isChecked('#s-voice'), false); await a.keyboard.down('v'); await a.keyboard.up('v'); assert.equal(await line(a), ''); assert.equal(await c.isVisible('#t-talk'), false)
  await menu(a, () => a.check('#s-voice')); await until('Ann on', () => a.evaluate(() => game.voice.on)); assert.equal(await a.evaluate(() => game.voice.links.size), 0)
  await menu(c, () => c.check('#s-voice')); await until('linked', async () => await linked(a) && await linked(c), 20000)
  await new Promise(ok => setTimeout(ok, 1000))
  const still = await energy(c); assert.ok(still < SILENT, `silent: ${still}`)
  // a key here, a button there
  await a.keyboard.down('v'); await until('mark', async () => await line(c) === '🔊 Ann'); assert.equal(await line(a), '🎤 You')
  const loud = await energy(c); assert.ok(loud > HEARD, `heard: ${loud}`); await c.screenshot({ path: 'test-results/voice.png' })
  await a.keyboard.up('v'); await until('mark gone', async () => await line(c) === ''); await new Promise(ok => setTimeout(ok, 500))
  const after = await energy(c); assert.ok(after < SILENT, `let go: ${after}`)
  const r = await c.locator('#t-talk').boundingBox(), cdp = await c.context().newCDPSession(c)
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: r.x + 20, y: r.y + 15 }] }); await until('button', async () => await line(a) === '🔊 Bo')
  const back = await energy(a); assert.ok(back > HEARD, `heard back: ${back}`)
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await until('button up', async () => await line(a) === '')
  // the menu and the chat let go
  for (const k of ['Escape', 't']) { await a.keyboard.down('v'); await until('talks', async () => await line(c) === '🔊 Ann'); await a.keyboard.press(k); await until(`${k} lets go`, async () => await line(c) === ''); await a.keyboard.up('v'); if (k === 'Escape') await a.click('#resume'); else await a.keyboard.press('Escape') }
  // muted, also after both come back
  const quiet = () => c.evaluate(() => [...game.voice.links.values()].every(l => l.out.muted))
  assert.equal(await quiet(), false); await menu(c, async () => { await c.click('#mutes button'); assert.equal(await c.textContent('#mutes button'), 'Unmute Ann'); await c.screenshot({ path: 'test-results/mute.png' }) }); assert.equal(await quiet(), true)
  await enter(a); await until('linked again', async () => await linked(a) && await linked(c), 20000); assert.equal(await quiet(), true)
  await enter(c); await until('linked once more', async () => await linked(a) && await linked(c), 20000); assert.equal(await quiet(), true)
  await menu(c, () => c.click('#mutes button')); assert.equal(await quiet(), false)
  await menu(c, () => c.uncheck('#s-voice')); await until('off', () => a.evaluate(() => game.voice.links.size === 0)); assert.equal(await c.isVisible('#t-talk'), false)
  assert.deepEqual(errors, []); console.log('voice: ok')
} catch (e) { console.error(api.out.join('')); throw e } finally { await b.close(); s.close(); await api.stop() }
process.exit(0)
