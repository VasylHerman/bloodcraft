// node scripts/bench.mjs [seconds] [cpu slowdown] [run|idle] : measures the real page on the GPU
import { chromium } from 'playwright'
import { cpus } from 'node:os'
import { serve } from './serve.mjs'
const [seconds = 20, slow = 1, mode = 'run'] = process.argv.slice(2)
const s = await serve(0), b = await chromium.launch({ args: ['--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist', '--enable-precise-memory-info'] })
const p = await b.newPage({ viewport: { width: 1920, height: 1080 } })
p.on('pageerror', e => console.log('error:', e.message))
const cdp = await p.context().newCDPSession(p)
await cdp.send('Emulation.setCPUThrottlingRate', { rate: Number(slow) })
await p.goto(`http://localhost:${s.address().port}/?seed=1&rd=8&debug`)
await p.waitForSelector('body[data-ready],body[data-error]', { timeout: 60000 })
await p.evaluate(() => { const { w, h, saveBuf, SAVE } = game, n = w.e.bc_save(h, saveBuf, SAVE), d = w.view('u32', saveBuf, SAVE); d[2] = 14000; if (!w.e.bc_load(h, saveBuf, n)) throw Error('load') })
await p.click('#resume'); await p.waitForTimeout(3000)
const heap = async () => { await cdp.send('HeapProfiler.collectGarbage'); return p.evaluate(() => ({ wasm: perf.memory(), js: performance.memory.usedJSHeapSize })) }
const m0 = await heap(), from = await p.evaluate(m => { for (const k of ['frames', 'gaps', 'ticks']) perf[k].length = 0; perf.tickMax = 0; if (m === 'run') Object.assign(game.input, { pitch: -0.1, buttons: 1 | 16 | 64 }); return [game.view()[0], game.view()[2]] }, mode)
await p.waitForTimeout(seconds * 1000)
const r = await p.evaluate(([x, z]) => {
  const q = (l, f) => { const a = [...l].sort((i, j) => i - j); return +a[Math.min(a.length - 1, Math.floor(a.length * f))].toFixed(2) }
  const s = perf.stream, v = game.view()
  return {
    fps: +(1000 / (perf.gaps.reduce((a, c) => a + c, 0) / perf.gaps.length)).toFixed(1), frameGap: { p50: q(perf.gaps, 0.5), p99: q(perf.gaps, 0.99) }, frameJs: { p50: q(perf.frames, 0.5), p99: q(perf.frames, 0.99) },
    tick: { p50: q(perf.ticks, 0.5), p99: q(perf.ticks, 0.99), max: +perf.tickMax.toFixed(2) }, mesh: { avg: +(s.meshMs / s.meshes).toFixed(3), max: +s.meshMax.toFixed(2), n: s.meshes }, insertMax: +s.insertMax.toFixed(2),
    moved: Math.round(Math.hypot(v[0] - x, v[2] - z)), mobs: game.hud()[92], health: game.hud()[0], dead: game.hud()[5], ticks: game.hud()[95], draws: perf.gl.draws, quads: perf.gl.quads, saveMs: +perf.saveMs.toFixed(2), error: document.body.dataset.error, saves: perf.saves,
  }
}, from)
console.log(JSON.stringify({ cpu: cpus()[0].model, slow, mode, seconds, ...r, before: m0, after: await heap() }))
await b.close(); s.close()
