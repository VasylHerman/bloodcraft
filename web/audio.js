// Every sound is synthesised. Kinds match the SND_ constants in pkg/sim/game.blood.
const FILTER = [1400, 420, 750, 2600, 4200, 3200] // stone earth wood sand glass leaves

export function createAudio() {
  let ctx = null, out = null, dest = null, noise = null, volume = 0.6
  const start = () => {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return }
    if (!globalThis.AudioContext) return
    ctx = new AudioContext(); out = ctx.createGain(); out.gain.value = volume; out.connect(ctx.destination)
    noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate)
    const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
  }
  const envelope = (vol, time, len) => {
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, time)
    g.gain.linearRampToValueAtTime(vol, time + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, time + len)
    g.connect(dest); return g
  }
  const hiss = (vol, len, freq, q = 1, delay = 0, type = 'bandpass') => {
    const t = ctx.currentTime + delay, s = ctx.createBufferSource(), f = ctx.createBiquadFilter()
    s.buffer = noise; f.type = type; f.frequency.value = freq * (0.9 + Math.random() * 0.2); f.Q.value = q
    s.connect(f).connect(envelope(vol, t, len)); s.start(t, Math.random() * 0.5, len + 0.05)
  }
  const tone = (vol, len, from, to, type = 'sine', delay = 0) => {
    const t = ctx.currentTime + delay, o = ctx.createOscillator(), k = 0.94 + Math.random() * 0.12
    o.type = type; o.frequency.setValueAtTime(from * k, t); o.frequency.exponentialRampToValueAtTime(to * k, t + len)
    o.connect(envelope(vol, t, len)); o.start(t); o.stop(t + len + 0.05)
  }
  const play = {
    1: (v, m) => hiss(v * 0.35, 0.07, FILTER[m], 1.5),
    2: (v, m) => { hiss(v * 0.9, 0.18, FILTER[m]); if (m === 4) for (const f of [2100, 3100, 4300]) tone(v * 0.12, 0.2, f, f * 0.9, 'triangle', Math.random() * 0.05) },
    3: (v, m) => { hiss(v * 0.7, 0.1, FILTER[m] * 0.8); tone(v * 0.3, 0.08, 170, 90) },
    4: (v, m) => hiss(v * 0.22, 0.08, FILTER[m] * 0.7),
    5: (v) => { tone(v * 0.5, 0.18, 330, 130, 'square'); hiss(v * 0.3, 0.1, 700) },
    6: (v) => { tone(v * 0.25, 0.12, 190, 260, 'sawtooth'); tone(v * 0.25, 0.16, 250, 150, 'sawtooth', 0.13) },
    // mostly 200 to 900 Hz, for small speakers
    7: (v, hit) => {
      const n = hit ? 0.3 : 0.9, f = hit ? 260 : 190
      tone(v * 0.4, n, f, f * 0.6, 'sawtooth'); tone(v * 0.3, n, f * 1.52, f * 0.86, 'square'); hiss(v * 0.7, n, 620, 4)
    },
    8: (v) => hiss(v * 0.5, 0.08, 1100, 3),
    9: (v) => tone(v * 0.25, 0.09, 620, 1250),
    10: (v) => hiss(v * 0.6, 0.45, 900, 0.6, 0, 'lowpass'),
    11: (v) => { hiss(v * 0.7, 0.09, 500); tone(v * 0.5, 0.09, 150, 70) },
    12: (v) => { hiss(v * 0.6, 0.1, 2800, 2); tone(v * 0.3, 0.12, 900, 300, 'square') },
    15: (v) => { for (let i = 0; i < 4; i++) tone(v * 0.25, 0.11, 430, i & 1 ? 390 : 460, 'sawtooth', i * 0.09) },
    16: (v) => { for (const t of [0, 0.17]) { hiss(v * 0.9, 0.09, 420, 1, t); tone(v * 0.6, 0.12, 210, 95, 'triangle', t) } },
    // bones knocking
    17: (v, hit) => { for (let i = 0; i < (hit ? 2 : 5); i++) { tone(v * 0.35, 0.05, 900 - i * 90, 520, 'triangle', i * 0.075); hiss(v * 0.5, 0.04, 1900, 3, i * 0.075) } },
    18: (v) => { tone(v * 0.4, 0.14, 420, 150, 'triangle'); hiss(v * 0.5, 0.16, 1700, 1) },
    19: (v, hit) => { hiss(v * 0.7, hit ? 0.2 : 0.5, 3000, 2); tone(v * 0.2, hit ? 0.2 : 0.45, 640, 420, 'sawtooth') },
    20: (v, hit) => { for (let i = 0; i < (hit ? 1 : 3); i++) tone(v * 0.25, 0.09, i === 2 ? 760 : 560, 430, 'square', i * 0.13) },
    14: (v, open) => { tone(v * 0.15, 0.16, open ? 320 : 420, open ? 460 : 300, 'sawtooth'); hiss(v * 0.7, 0.1, 600, 1.5, 0.1); tone(v * 0.4, 0.08, 160, 80, 'sine', 0.1) },
  }
  return {
    start,
    setVolume: (v) => { volume = v; if (out) out.gain.value = v },
    play: (word) => {
      if (ctx?.state !== 'running' || volume <= 0) return
      dest = ctx.createStereoPanner(); dest.pan.value = ((word >>> 24) - 128) / 127 * 0.8; dest.connect(out)
      play[word & 255]?.((word >>> 16 & 255) / 255, word >> 8 & 255)
    },
    state: () => ctx?.state ?? 'off',
  }
}
