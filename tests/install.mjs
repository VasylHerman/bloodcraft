// The install button and the picture guide, with pretended phones.
import assert from 'node:assert/strict'
import { mkdirSync, readFileSync } from 'node:fs'
import { chromium } from 'playwright'
import { serve } from '../scripts/serve.mjs'
mkdirSync('test-results', { recursive: true })
const s = await serve(0), b = await chromium.launch(), base = `http://localhost:${s.address().port}/`, errors = []
const IOS = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) '
const open = async ({ agent, path = '', standalone, size = { width: 390, height: 700 } }) => {
  const c = await b.newContext({ userAgent: agent, viewport: size, hasTouch: true, isMobile: true }), p = await c.newPage()
  p.on('pageerror', e => errors.push(e.message))
  if (agent) await p.addInitScript((v) => {
    Object.defineProperty(Document.prototype, 'fullscreenEnabled', { get: () => undefined })
    Object.defineProperty(Navigator.prototype, 'standalone', { get: () => v })
  }, !!standalone)
  await p.goto(base + path); await p.waitForSelector('body[data-menu]')
  return p
}
const phones = [
  ['right', 'Version/26.1 Mobile/15E148 Safari/604.1', true],
  ['middle', 'Version/18.6 Mobile/15E148 Safari/604.1', false],
  ['top', 'CriOS/143.0.0.0 Mobile/15E148 Safari/604.1', false],
]
await Promise.all([
  ...phones.map(async ([at, end, dots]) => {
    const p = await open({ agent: IOS + end })
    await p.tap('#install')
    assert.equal(await p.getAttribute('#guide', 'data-at'), at)
    assert.equal(await p.isVisible('#g-dots'), dots)
    assert.equal(await p.locator('link[rel=manifest]').count(), 0, 'the icon keeps the address')
    await p.screenshot({ path: `test-results/guide-${at}.png` })
    await p.setViewportSize({ width: 740, height: 340 })
    await p.screenshot({ path: `test-results/guide-${at}-wide.png` })
    await p.tap('#g-close')
    assert.equal(await p.isVisible('#guide'), false)
  }),
  (async () => {
    const p = await open({ agent: IOS + phones[0][1], path: '#w=AAAAAAAAAAAAAAAAAAAAAA' })
    assert.ok(await p.isVisible('#install'), 'offered before joining')
    const q = await open({ agent: IOS + phones[0][1], standalone: true })
    assert.equal(await q.isVisible('#install'), false, 'not from the icon')
  })(),
  (async () => {
    const p = await open({})
    assert.equal(await p.isVisible('#install'), false, 'nothing to offer yet')
    await p.evaluate(() => { const e = new Event('beforeinstallprompt', { cancelable: true }); e.prompt = () => { window.asked = 1 }; dispatchEvent(e) })
    await p.tap('#install')
    assert.equal(await p.evaluate(() => window.asked), 1)
    assert.equal(await p.isVisible('#install'), false)
    // Chrome's own opinion of the manifest
    const cdp = await p.context().newCDPSession(p)
    const { errors: bad, manifest } = await cdp.send('Page.getAppManifest')
    assert.deepEqual(bad, []); assert.equal(manifest?.startUrl ?? base, base)
    const { installabilityErrors: no } = await cdp.send('Page.getInstallabilityErrors')
    assert.deepEqual(no.filter(e => e.errorId !== 'in-incognito'), [])
  })(),
])
for (const i of JSON.parse(readFileSync('web/manifest.json')).icons) assert.equal(`${readFileSync(`web/${i.src}`).readUInt32BE(16)}x${readFileSync(`web/${i.src}`).readUInt32BE(20)}`, i.sizes)
await b.close(); s.close()
assert.deepEqual(errors, [])
console.log('install: ok')
