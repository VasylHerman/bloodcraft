// node scripts/demo.mjs outdir : staged screenshots of the running game
import { chromium } from 'playwright'
import { serve } from './serve.mjs'
const out = process.argv[2], s = await serve(0)
const b = await chromium.launch({ args: ['--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist'] })
const tool = (t, c) => 80 + t * 4 + c | 1 << 8
const scene = async (name, { time, pitch = -0.15, yaw = 0.6, act }) => {
  const p = await (await b.newContext({ viewport: { width: 1280, height: 720 } })).newPage()
  p.on('pageerror', e => console.log(name, e.message))
  await p.goto(`http://localhost:${s.address().port}/?seed=1&rd=8&debug`)
  await p.waitForSelector('body[data-ready],body[data-error]', { timeout: 30000 })
  await p.evaluate(({ time, pitch, yaw, slots }) => {
    const { w, h, saveBuf, SAVE, input } = game, n = w.e.bc_save(h, saveBuf, SAVE), d = w.view('u32', saveBuf, SAVE)
    d[2] = time; slots.forEach((x, i) => { d[19 + i] = x })
    if (!w.e.bc_load(h, saveBuf, n)) throw Error('load')
    input.pitch = pitch; input.yaw = yaw
  }, { time, pitch, yaw, slots: [tool(2, 3), tool(1, 0), tool(2, 2), 28 | 32 << 8, 5 | 64 << 8, 26 | 1 << 8, 25 | 1 << 8, 71 | 5 << 8, 10 | 12 << 8, 12 | 9 << 8, 65 | 7 << 8] })
  await p.click('#resume'); await p.waitForTimeout(600)
  await act?.(p)
  await p.screenshot({ path: `${out}/${name}.png` })
  console.log(name, JSON.stringify(await p.evaluate(() => ({ err: document.body.dataset.error, mobs: game.hud()[92], drops: game.hud()[93], health: game.hud()[0], pos: [...game.view().slice(0, 3)].map(Math.round) }))))
}
const place = async (p, slot, yaw, pitch) => { await p.evaluate(([s, y, q]) => Object.assign(game.input, { selected: s, yaw: y, pitch: q }), [slot, yaw, pitch]); await p.waitForTimeout(150); await p.mouse.click(640, 360, { button: 'right', delay: 60 }); await p.waitForTimeout(150) }
await Promise.all([
  scene('day', { time: 5000, act: p => p.waitForTimeout(9000) }),
  scene('dusk', { time: 12700, yaw: 1.57, pitch: 0.05 }),
  scene('night', { time: 17000, act: async p => { for (const y of [0.2, 1.4]) await place(p, 3, y, -0.75); await p.evaluate(() => Object.assign(game.input, { yaw: 0.8, pitch: -0.3 })); await p.waitForTimeout(9000) } }),
  scene('furnace', { time: 6000, act: async p => { await place(p, 5, 0.6, -0.7); await place(p, 4, 0.6, -0.9); await p.evaluate(() => { game.input.pitch = -0.7 }); await p.waitForTimeout(150); await p.mouse.click(640, 360, { button: 'right', delay: 60 }); await p.waitForTimeout(400) } }),
  scene('dig', { time: 6000, pitch: -1.0, act: async p => { await p.mouse.down(); await p.waitForTimeout(450) } }),
])
await b.close(); s.close()
