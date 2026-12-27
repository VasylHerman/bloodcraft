// node scripts/shot.mjs out.png 'seed=1&x=8' : screenshot plus stats
import { chromium } from 'playwright'
import { serve } from './serve.mjs'
const [out, query = ''] = process.argv.slice(2)
const s = await serve(0), b = await chromium.launch({ channel: process.env.CHANNEL, args: ['--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist'] })
const p = await b.newPage({ viewport: { width: 1280, height: 720 } })
p.on('console', m => console.log('page:', m.text())); p.on('pageerror', e => console.log('error:', e.message))
await p.goto(`http://localhost:${s.address().port}/?${query}`)
await p.waitForSelector('body[data-ready],body[data-error]', { timeout: 40000 }).catch(() => console.log('not ready'))
await p.screenshot({ path: out })
console.log(JSON.stringify(await p.evaluate(() => { const f = perf.frames.slice(-60).sort((a, b) => a - b); const g = document.createElement('canvas').getContext('webgl2'); const d = g.getExtension('WEBGL_debug_renderer_info'); return { ready: document.body.dataset.ready, frameJsMedian: f[f.length >> 1], stream: perf.stream, gl: perf.gl, gpu: d && g.getParameter(d.UNMASKED_RENDERER_WEBGL) } }), null, 1))
await b.close(); s.close()
