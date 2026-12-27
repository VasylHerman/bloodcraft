import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { chromium } from 'playwright'
import { serve } from '../scripts/serve.mjs'
mkdirSync('test-results', { recursive: true })
const s = await serve(0), b = await chromium.launch(), errors = []
const p = await b.newPage({ viewport: { width: 640, height: 360 } })
p.on('pageerror', e => errors.push(e.message))
await p.goto(`http://localhost:${s.address().port}/?rd=3&seed=1`)
await p.waitForSelector('body[data-ready],body[data-error]', { timeout: 20000 })
await p.screenshot({ path: 'test-results/smoke.png' })
assert.equal(await p.evaluate(() => document.body.dataset.error), undefined)
await b.close(); s.close()
assert.deepEqual(errors, [])
console.log('browser: ok')
