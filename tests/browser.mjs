import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { chromium } from 'playwright'
import { serve } from '../scripts/serve.mjs'
mkdirSync('test-results', { recursive: true })
const s = await serve(0), b = await chromium.launch(), errors = []
const p = await b.newPage({ viewport: { width: 640, height: 360 } })
p.on('pageerror', e => errors.push(e.message))
await p.goto(`http://localhost:${s.address().port}/`)
await p.waitForSelector('body[data-ready="1"]', { timeout: 20000 })
await p.screenshot({ path: 'test-results/smoke.png' })
await b.close(); s.close()
assert.deepEqual(errors, [])
console.log('browser: ok')
