import { createServer, request } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join, normalize } from 'node:path'
const root = new URL('../web', import.meta.url).pathname
const types = { '.html': 'text/html', '.js': 'text/javascript', '.wasm': 'application/wasm', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png' }
// `api`: port of server/main.mjs, for shared worlds
export const serve = (port, api) => new Promise(ok => {
  const s = createServer(async (q, r) => {
    const p = normalize(decodeURIComponent(new URL(q.url, 'http://x').pathname))
    if (api && p.startsWith('/api/')) {
      const up = request({ port: api, path: q.url, method: q.method, headers: q.headers }, a => { r.writeHead(a.statusCode, a.headers); a.pipe(r) })
      up.on('error', () => r.writeHead(502).end()); q.pipe(up); return
    }
    try {
      const f = join(root, p === '/' ? 'index.html' : p)
      const body = await readFile(f)
      r.writeHead(200, { 'content-type': types[extname(f)] ?? 'application/octet-stream', 'cache-control': 'no-store' }).end(body)
    } catch { r.writeHead(404).end() }
  })
  s.on('upgrade', (q, socket, head) => {
    if (!api) return socket.destroy()
    const up = request({ port: api, path: q.url, headers: q.headers })
    up.on('upgrade', (a, back, first) => {
      socket.write(`HTTP/1.1 101 Switching Protocols\r\n${Object.entries(a.headers).map(([k, v]) => `${k}: ${v}\r\n`).join('')}\r\n`)
      back.write(head); socket.write(first); back.pipe(socket).pipe(back)
      for (const [x, y] of [[back, socket], [socket, back]]) { x.on('error', () => y.destroy()); x.on('close', () => y.destroy()) }
    })
    up.on('response', () => socket.destroy()); up.on('error', () => socket.destroy()); up.end()
  })
  s.listen(port, '127.0.0.1', () => ok(s))
})
if (process.argv[1] === new URL(import.meta.url).pathname) {
  const port = Number(process.env.PORT ?? 8080)
  await serve(port, process.env.API)
  console.log(`http://localhost:${port}`)
}
