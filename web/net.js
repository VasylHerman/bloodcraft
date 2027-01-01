// The connection to a shared world. Messages are lists of 32-bit words; the module knows what they mean.
const RETRY = new Set([1001, 1005, 1006, 1011, 1012, 1013, 4006, 4012]), SILENT = 5000

export function createNet({ url, hello, onDown = () => {}, onEnd }) {
  const waiting = [], wants = new Map(), stats = { bytes: 0, states: 0, joins: 0 }
  let ws, on = null, tries = 0, over = false, up = false, heard = 0, timer, greeted = null

  function open() {
    const me = ws = new WebSocket(url)
    me.binaryType = 'arraybuffer'; heard = performance.now()
    waiting.length = 0
    me.onopen = () => me.send(JSON.stringify({ t: 'hello', ...hello }))
    me.onmessage = ({ data }) => {
      if (me !== ws || over) return
      heard = performance.now(); stats.bytes += data.byteLength ?? data.length
      if (on) take(data); else { waiting.push(data); greet(data) }
    }
    me.onclose = ({ code, reason }) => { if (me === ws) lost(code, reason) }
  }
  const greet = (m) => { if (greeted && typeof m === 'string') { const w = JSON.parse(m); if (w.t === 'welcome') { greeted(w); greeted = null } } }
  function lost(code, reason) {
    ws = null; up = false; clearTimeout(timer)
    if (over) return
    if (!RETRY.has(code)) { over = true; return onEnd(reason || 'The connection was closed.') }
    onDown(reason || 'Connection lost. Trying again…')
    timer = setTimeout(open, Math.min(5000, 300 * 2 ** tries++))
  }
  function take(data) {
    if (typeof data === 'string') {
      const m = JSON.parse(data)
      if (m.t === 'welcome') { up = true; tries = 0; stats.joins++; wants.clear(); on.welcome(m) } else if (m.t === 'names') on.names(m.names, m.skins); else if (m.t === 'chat') on.chat(m.text); else if (m.t === 'places') on.places?.(m.places); else if (m.t === 'where') on.where?.(m.at); else on.voice?.(m)
      return
    }
    const d = new Uint32Array(data)
    if (d[0] === 1) { stats.states++; on.state(d.subarray(1)) } else if (d[0] === 2) {
      const k = `${d[1] | 0},${d[2] | 0}`, got = wants.get(k)
      wants.delete(k); got?.(d[3] ? new Uint8Array(data, 16, d[3]) : null)
    }
  }
  const send = (words) => { if (up && ws?.readyState === 1 && ws.bufferedAmount < 65536) ws.send(words) }
  const watch = setInterval(() => { if (ws && performance.now() - heard > SILENT) { const old = ws; lost(1006, ''); old.close() } }, 1000)
  open()
  return {
    stats,
    get up() { return up },
    // the welcome, without using up the message
    peek(f) { greeted = f; for (const m of waiting) greet(m) },
    start(handlers) { on = handlers; for (const m of waiting.splice(0)) take(m) },
    input(seq, buttons, pressed, yaw, pitch, selected) {
      const d = new Uint32Array(7), f = new Float32Array(d.buffer)
      d[0] = 1; d[1] = seq; d[2] = buttons; d[3] = pressed; f[4] = yaw; f[5] = pitch; d[6] = selected; send(d)
    },
    chat(text) { if (!up || ws?.readyState !== 1) return false; ws.send(JSON.stringify({ t: 'chat', text })); return true },
    // kept in hello for the next connection
    skin(n) { hello.skin = n; if (up && ws?.readyState === 1) ws.send(JSON.stringify({ t: 'skin', skin: n })) },
    // voice and map messages
    tell(m) { if (up && ws?.readyState === 1) ws.send(JSON.stringify(m)) },
    act: (kind, a, b) => send(new Uint32Array([2, kind, a, b])),
    want: (cx, cz) => new Promise((ok) => { wants.set(`${cx},${cz}`, ok); if (up) ws.send(new Int32Array([3, cx, cz])) }),
    close() { over = true; clearInterval(watch); clearTimeout(timer); ws?.close(1000) },
  }
}
