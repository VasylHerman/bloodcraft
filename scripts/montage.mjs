// node scripts/montage.mjs out.png a.png b.png ... : contact sheet, for reviewing screenshots
import { chromium } from 'playwright'
import { readFileSync } from 'node:fs'
const [out, ...files] = process.argv.slice(2)
const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1280, height: 360 * Math.ceil(files.length / 2) } })
await p.setContent(`<body style="margin:0;display:grid;grid-template-columns:1fr 1fr">${files.map(f => `<img width=640 height=360 src="data:image/png;base64,${readFileSync(f, 'base64')}">`).join('')}`)
await p.screenshot({ path: out }); await b.close()
