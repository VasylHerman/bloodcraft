import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join, normalize } from 'node:path'
const root = new URL('../web', import.meta.url).pathname
const types = { '.html': 'text/html', '.js': 'text/javascript', '.wasm': 'application/wasm', '.css': 'text/css' }
export const serve = (port) => new Promise(ok => {
  const s = createServer(async (q, r) => {
    const p = normalize(decodeURIComponent(new URL(q.url, 'http://x').pathname))
    try {
      const f = join(root, p === '/' ? 'index.html' : p)
      const body = await readFile(f)
      r.writeHead(200, { 'content-type': types[extname(f)] ?? 'application/octet-stream', 'cache-control': 'no-store' }).end(body)
    } catch { r.writeHead(404).end() }
  })
  s.listen(port, '127.0.0.1', () => ok(s))
})
if (process.argv[1] === new URL(import.meta.url).pathname) {
  const port = Number(process.env.PORT ?? 8080)
  await serve(port)
  console.log(`http://localhost:${port}`)
}
