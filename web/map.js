// The map on the screen: pictures from atlas.js, people, places and the list to go to them.
import { SIDE } from './atlas.js'
const $ = (id) => document.getElementById(id), COLORS = ['#ffd54a', '#4fc3f7', '#ff8a65', '#ba68c8']
const ARROWS = ['↑', '↗', '→', '↘', '↓', '↙', '←', '↖']

/// `go(line)` sends a command, `name(text)` and `forget(id)` change places, `ask()` wants new positions.
export function createMap({ atlas, go, name, forget, ask }) {
  const box = $('map'), canvas = box.querySelector('canvas'), g = canvas.getContext('2d'), rows = $('m-list'), input = $('m-name')
  let open = false, scale = 2, mid = null, me = [0, 0, 0], places = [], people = [], asked = 0, listed = 0, sure = null

  const zoom = (k, x = canvas.clientWidth / 2, y = canvas.clientHeight / 2) => {
    const was = scale; scale = Math.max(0.25, Math.min(8, scale * k))
    // the spot under the finger stays
    if (mid) { const d = 1 / was - 1 / scale; mid = [mid[0] + (x - canvas.clientWidth / 2) * d, mid[1] + (y - canvas.clientHeight / 2) * d] }
  }
  const away = ([x, z]) => Math.round(Math.hypot(x - me[0], z - me[1]))
  const arrow = ([x, z]) => ARROWS[Math.round(Math.atan2(x - me[0], me[1] - z) / (Math.PI / 4)) + 8 & 7]

  function row(color, text, at, command, id) {
    const d = document.createElement('div'), b = document.createElement('button'), t = document.createElement('span'), i = document.createElement('i')
    i.style.background = color; t.textContent = text; t.title = text; const far = document.createElement('small'); far.textContent = `${arrow(at)} ${away(at)}`
    b.type = 'button'; b.textContent = 'Go'; b.onclick = () => go(command); d.append(i, t, far, b)
    if (id !== undefined) {
      const x = document.createElement('button'); x.type = 'button'; x.className = 'off'; x.textContent = sure === id ? 'Remove?' : '×'; x.ariaLabel = `Remove ${text}`
      x.onclick = () => { if (sure === id) { sure = null; forget(id) } else sure = id; list() }
      d.append(x)
    }
    return d
  }
  function list() {
    listed = performance.now()
    rows.replaceChildren(
      ...people.map(p => row(p.color, p.name, p.at, `/tp ${p.name}`)),
      ...places.toSorted((a, b) => away([a.x, a.z]) - away([b.x, b.z])).map(p => row('#fff', p.name, [p.x, p.z], `/tp ${[p.x, p.y, p.z].map(v => v.toFixed(2)).join(' ')}`, p.id)))
  }

  function mark([x, z], color, text, W, H) {
    const px = (x - mid[0]) * scale + W / 2, py = (z - mid[1]) * scale + H / 2, out = px < 8 || py < 8 || px > W - 8 || py > H - 8
    const cx = Math.max(10, Math.min(W - 10, px)), cy = Math.max(12, Math.min(H - 12, py)), label = out ? `${text} ${away([x, z])}` : text, n = g.measureText(label).width
    g.beginPath(); g.arc(cx, cy, 5, 0, 7); g.fillStyle = color; g.fill(); g.lineWidth = 2; g.strokeStyle = '#000'; g.stroke()
    const lx = cx + n + 12 > W ? cx - n - 10 : cx + 10
    g.lineWidth = 3; g.strokeText(label, lx, cy + 4); g.fillStyle = '#fff'; g.fillText(label, lx, cy + 4)
  }

  // once a frame while open
  function draw(x, z, yaw) {
    me = [x, z]
    if (!open) return
    const now = performance.now(), follow = mid === null, dpr = Math.min(devicePixelRatio, 2), W = canvas.clientWidth, H = canvas.clientHeight
    if (now - asked > 1000) { asked = now; ask() }
    if (now - listed > 1000 && !rows.matches(':active')) list()
    if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) { canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr) }
    if (follow) mid = [x, z]
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.imageSmoothingEnabled = false; g.fillStyle = '#15161a'; g.fillRect(0, 0, W, H)
    const side = SIDE * scale, left = W / 2 - mid[0] * scale, up = H / 2 - mid[1] * scale
    for (let rz = Math.floor(-up / side); rz * side + up < H; rz++) for (let rx = Math.floor(-left / side); rx * side + left < W; rx++) {
      const p = atlas.picture(rx, rz); if (!p) continue
      // whole pixels, or seams show
      const a = Math.round((rx * side + left) * dpr) / dpr, b = Math.round((rz * side + up) * dpr) / dpr
      g.drawImage(p, a, b, Math.round(((rx + 1) * side + left) * dpr) / dpr - a, Math.round(((rz + 1) * side + up) * dpr) / dpr - b)
    }
    g.font = '13px system-ui,sans-serif'; g.lineJoin = 'round'
    for (const p of places) mark([p.x, p.z], '#fff', p.name, W, H)
    for (const p of people) mark(p.at, p.color, p.name, W, H)
    g.save(); g.translate(Math.max(10, Math.min(W - 10, (x - mid[0]) * scale + W / 2)), Math.max(10, Math.min(H - 10, (z - mid[1]) * scale + H / 2))); g.rotate(-yaw)
    g.beginPath(); g.moveTo(0, -11); g.lineTo(8, 9); g.lineTo(0, 5); g.lineTo(-8, 9); g.closePath(); g.fillStyle = '#ff3b3b'; g.fill(); g.lineWidth = 2; g.strokeStyle = '#fff'; g.stroke(); g.restore()
    if (follow) mid = null
  }

  const fingers = new Map(), spread = () => { const [a, b] = [...fingers.values()]; return Math.hypot(a[0] - b[0], a[1] - b[1]) }
  canvas.onpointerdown = (e) => { canvas.setPointerCapture(e.pointerId); fingers.set(e.pointerId, [e.offsetX, e.offsetY]); input.blur() }
  canvas.onpointermove = (e) => {
    const p = fingers.get(e.pointerId); if (!p) return
    const was = fingers.size === 2 ? spread() : 0, [dx, dy] = [e.offsetX - p[0], e.offsetY - p[1]]; p[0] = e.offsetX; p[1] = e.offsetY
    if (!dx && !dy) return
    mid ??= [...me]; mid = [mid[0] - dx / scale / fingers.size, mid[1] - dy / scale / fingers.size]
    if (was > 20) { const [a, b] = [...fingers.values()]; zoom(spread() / was, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2) }
  }
  canvas.onpointerup = canvas.onpointercancel = (e) => fingers.delete(e.pointerId)
  canvas.addEventListener('wheel', (e) => { if (e.deltaY) zoom(e.deltaY > 0 ? 0.8 : 1.25, e.offsetX, e.offsetY) }, { passive: true })
  $('m-in').onclick = () => zoom(1.5); $('m-out').onclick = () => zoom(1 / 1.5); $('m-me').onclick = () => { mid = null }; $('m-home').onclick = () => go('/home')
  $('m-add').onsubmit = (e) => { e.preventDefault(); const text = input.value.trim(); input.value = ''; input.blur(); if (text) name(text) }
  input.onkeydown = (e) => { if (e.key === 'Escape') input.blur() }

  return {
    draw,
    get open() { return open },
    get scale() { return scale },
    get places() { return places },
    get people() { return people },
    show() { open = true; mid = null; sure = null; asked = 0; box.hidden = false; list() },
    hide() { if (!open) return; open = false; input.blur(); fingers.clear(); box.hidden = true },
    setPlaces(v) { places = v; if (open) list() },
    // positions by place in the world, and who we are there
    setPeople(at, names, you) { people = at.flatMap((p, i) => p && i !== you && names[i] ? [{ name: names[i], at: p, color: COLORS[i % 4] }] : []) },
  }
}
