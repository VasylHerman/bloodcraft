// Draws the game icon: a red drop on dark stone, 16 x 16 pixels scaled up.
import { deflateSync, crc32 } from 'node:zlib'
import { writeFileSync } from 'node:fs'
const DROP = [
  '................', '................', '.......o........', '......oro.......',
  '......oro.......', '.....orrro......', '....orrrrro.....', '....orrrrro.....',
  '...orhrrrrro....', '...orhrrrrdo....', '...orhhrrrdo....', '....orrrrdo.....',
  '.....oddddo.....', '......oooo......', '................', '................',
]
const INK = { o: [58, 10, 16], r: [205, 38, 46], h: [255, 142, 138], d: [150, 22, 32] }
let n = 7
const noise = () => (n = Math.imul(n, 1103515245) + 12345 >>> 0) >>> 16 & 15
const pixels = DROP.map((row, y) => [...row].map((c, x) => {
  const g = 62 + noise() + (y % 8 === 7 || (x + (y >> 3) * 4) % 8 === 7 ? -26 : 0)
  return INK[c] ?? [g, g + 2, g + 8]
}))
const chunk = (type, body) => {
  const b = Buffer.concat([Buffer.from(type), body]), out = Buffer.alloc(b.length + 8)
  out.writeUInt32BE(body.length); b.copy(out, 4); out.writeUInt32BE(crc32(b), b.length + 4)
  return out
}
for (const size of [192, 512]) {
  const k = size / 16, raw = Buffer.alloc(size * (size * 3 + 1))
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) raw.set(pixels[Math.floor(y / k)][Math.floor(x / k)], y * (size * 3 + 1) + 1 + x * 3)
  const head = Buffer.alloc(13); head.writeUInt32BE(size); head.writeUInt32BE(size, 4); head.set([8, 2, 0, 0, 0], 8)
  writeFileSync(new URL(`../web/icon-${size}.png`, import.meta.url), Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), chunk('IHDR', head), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]))
}
