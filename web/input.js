// Keyboard, mouse and touch to button bits. Bits match pkg/sim/game.blood.
export const BIT = { forward: 1, back: 2, left: 4, right: 8, jump: 16, sneak: 32, sprint: 64, attack: 128, use: 256, hop: 512 }
// no Ctrl: Ctrl+W closes the tab
const KEYS = { KeyW: 1, ArrowUp: 1, KeyS: 2, ArrowDown: 2, KeyA: 4, ArrowLeft: 4, KeyD: 8, ArrowRight: 8, Space: 16, ShiftLeft: 32, KeyR: 64 }

export function createInput({ canvas, touch, settings, active, on, talk }) {
  const s = { yaw: 0, pitch: 0, buttons: 0, pressed: 0, selected: 0 }
  let lastW = -1e9
  const down = (b) => { s.buttons |= b; s.pressed |= b }
  const up = (b) => { s.buttons &= ~b }
  const look = (dx, dy, k) => {
    s.yaw = (s.yaw - dx * k * settings.sensitivity) % (Math.PI * 2)
    s.pitch = Math.max(-1.57, Math.min(1.57, s.pitch - dy * k * settings.sensitivity))
  }
  const release = () => { s.buttons = 0; s.pressed = 0; talk(false) }

  addEventListener('keydown', (e) => {
    if (e.target instanceof HTMLInputElement) return
    if (e.code === 'KeyE' || e.code === 'Escape' || (e.code === 'KeyM' && !e.ctrlKey && !e.metaKey)) { if (!e.repeat && on(e.code)) e.preventDefault(); return }
    if (!active()) return
    if (!e.repeat && !e.ctrlKey && !e.metaKey && (e.code === 'KeyT' || e.key === '/')) { if (on(e.key === '/' ? 'Command' : 'Chat')) e.preventDefault(); return }
    const b = KEYS[e.code]
    if (b) {
      e.preventDefault(); if (e.repeat) return
      if (b === 1) { const t = performance.now(); if (t - lastW < 300) down(BIT.sprint); lastW = t }
      down(b)
    } else if (/^Digit[1-9]$/.test(e.code)) s.selected = Number(e.code[5]) - 1
    else if (e.code === 'KeyV' && !e.ctrlKey && !e.metaKey) { e.preventDefault(); if (!e.repeat) talk(true) }
    else if (e.code === 'KeyQ') { e.preventDefault(); on(e.shiftKey ? 'ThrowAll' : 'Throw') }
  })
  addEventListener('keyup', (e) => { if (e.code === 'KeyV') talk(false); const b = KEYS[e.code]; if (b) up(b === 1 ? BIT.forward | BIT.sprint : b) })
  addEventListener('blur', release)

  const MOUSE = { 0: BIT.attack, 2: BIT.use }
  canvas.addEventListener('mousedown', (e) => { if (active() && MOUSE[e.button]) down(MOUSE[e.button]) })
  addEventListener('mouseup', (e) => up(MOUSE[e.button] ?? 0))
  addEventListener('contextmenu', (e) => e.preventDefault())
  addEventListener('mousemove', (e) => { if (document.pointerLockElement === canvas && active()) look(e.movementX, e.movementY, 0.0025) })
  addEventListener('wheel', (e) => { if (active() && e.deltaY) s.selected = (s.selected + (e.deltaY > 0 ? 1 : 8)) % 9 }, { passive: true })

  // touch: left stick, right side looks, buttons act
  const stick = touch.querySelector('#stick'), knob = stick.firstElementChild
  const MOVE = 15
  const steer = (e) => {
    const r = stick.getBoundingClientRect(), R = r.width / 2
    let x = (e.clientX - r.left - R) / R, y = (e.clientY - r.top - R) / R
    const n = Math.hypot(x, y), m = Math.max(n, 1); x /= m; y /= m
    knob.style.transform = `translate(${x * R * 0.6}px,${y * R * 0.6}px)`
    let b = 0
    if (n > 0.25) { if (y < -0.38) b |= 1; if (y > 0.38) b |= 2; if (x < -0.38) b |= 4; if (x > 0.38) b |= 8 }
    if (n > 1.25 && b & 1) b |= BIT.sprint
    s.buttons = s.buttons & ~(MOVE | BIT.sprint) | b
  }
  stick.addEventListener('pointerdown', (e) => { stick.setPointerCapture(e.pointerId); steer(e) })
  stick.addEventListener('pointermove', (e) => { if (stick.hasPointerCapture(e.pointerId)) steer(e) })
  const rest = () => { up(MOVE | BIT.sprint); knob.style.transform = '' }
  stick.addEventListener('pointerup', rest); stick.addEventListener('pointercancel', rest)

  for (const el of touch.querySelectorAll('[data-bit]')) {
    const b = BIT[el.dataset.bit]
    el.addEventListener('pointerdown', (e) => {
      e.preventDefault(); el.setPointerCapture(e.pointerId)
      if (b === BIT.sneak) { s.buttons ^= b; el.classList.toggle('on', !!(s.buttons & b)) } else down(b)
    })
    const off = () => { if (b !== BIT.sneak) up(b) }
    el.addEventListener('pointerup', off); el.addEventListener('pointercancel', off)
  }
  const mouth = touch.querySelector('#t-talk'), quiet = () => talk(false)
  mouth.addEventListener('pointerdown', (e) => { e.preventDefault(); mouth.setPointerCapture(e.pointerId); if (active()) talk(true) })
  mouth.addEventListener('pointerup', quiet); mouth.addEventListener('pointercancel', quiet)
  const fingers = new Map()
  canvas.addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') { canvas.setPointerCapture(e.pointerId); fingers.set(e.pointerId, [e.clientX, e.clientY]) } })
  canvas.addEventListener('pointermove', (e) => {
    const p = fingers.get(e.pointerId); if (!p) return
    if (active()) look(e.clientX - p[0], e.clientY - p[1], 0.006)
    p[0] = e.clientX; p[1] = e.clientY
  })
  const lift = (e) => fingers.delete(e.pointerId)
  canvas.addEventListener('pointerup', lift); canvas.addEventListener('pointercancel', lift)
  return { state: s, release }
}
