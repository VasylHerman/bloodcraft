// A world as a file: gzip over JSON, see docs/spec/files.md.
import { open, CHUNK, LAND } from './wasm.js'
const FORMAT = 'bloodcraft-world', SAVE = 49152, bad = () => Error('This is not a BloodCraft world file, or it is damaged.')
const through = (blob, s) => new Response(blob.stream().pipeThrough(s))
const toText = (b) => { let s = ''; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); return btoa(s) }
const toBytes = (t) => Uint8Array.from(atob(t), c => c.charCodeAt(0))

export async function pack({ seed, land = 1, saved, player, chunks }) {
  const { words, yaw, pitch, selected } = player
  const text = JSON.stringify({ format: FORMAT, version: 2, seed, land, saved, player: { words: [...words], yaw, pitch, selected }, chunks: chunks.map(([cx, cz, b]) => [cx, cz, toText(b)]) })
  return through(new Blob([text]), new CompressionStream('gzip')).blob()
}

// What the server sends for a shared world, see `copy` in server/world.mjs.
export function gather(buffer) {
  const chunks = new Map()
  for (let at = 0; at + 12 <= buffer.byteLength;) {
    const [cx, cz, n] = new Int32Array(buffer, at, 3); at += 12
    if (n < 0) { if (at - n * 4 !== buffer.byteLength) break; return { words: new Uint32Array(buffer, at, -n), chunks: [...chunks.values()] } }
    if (at + n > buffer.byteLength) break
    chunks.set(`${cx},${cz}`, [cx, cz, new Uint8Array(buffer, at, n)]); at += n + 3 & ~3
  }
  throw Error('The server did not send all of it.')
}

export async function unpack(file, module) {
  let m
  try {
    m = JSON.parse(await through(file, new DecompressionStream('gzip')).text())
    m.player.words = Uint32Array.from(m.player.words)
    m.chunks = m.chunks.map(([cx, cz, t]) => [cx, cz, toBytes(t)])
  } catch { throw bad() }
  const { format, version, seed, land = 1, saved, player: { words, yaw, pitch, selected }, chunks } = m
  if (format === FORMAT && (version > 2 || land > LAND)) throw Error('This file comes from a newer BloodCraft.')
  const numbers = [yaw, pitch, saved].every(Number.isFinite) && [selected, ...chunks.flatMap(c => [c[0], c[1]])].every(Number.isInteger)
  if (format !== FORMAT || ![1, 2].includes(version) || ![1, 2].includes(land) || seed !== seed >>> 0 || !numbers || selected < 0 || selected > 8 || words.length > SAVE) throw bad()
  const w = open(module), h = w.e.bc_init(seed, land, 3), data = w.alloc(SAVE * 4), cells = w.alloc(CHUNK)
  w.view('u32', data, words.length).set(words)
  if (!w.e.bc_load(h, data, words.length)) throw bad()
  for (const [, , b] of chunks) {
    if (b.length > SAVE * 4) throw bad()
    w.view('u8', data, b.length).set(b)
    if (!w.e.bc_decode(data, b.length, cells, CHUNK)) throw bad()
  }
  return { seed, land, saved, player: { words, yaw, pitch, selected }, chunks }
}
