// Talking in a shared world: browser to browser through a relay, heard only while the key is held.
const AGAIN = 5000, MUTED = 'bloodcraft-muted'

export function createVoice({ on, send, say, onChange }) {
  const links = new Map(), muted = new Set() // voice id → link; muted: players
  let ready = false, want = on, mic = null, me = 0, setup = null, people = [], talking = false, turn = 0
  try { for (const x of JSON.parse(localStorage.getItem(MUTED) ?? '[]')) muted.add(x) } catch { /* unreadable */ }

  const signal = (to, m) => send({ t: 'signal', to, data: JSON.stringify(m) })
  function cut(id) { const l = links.get(id); if (!l) return; links.delete(id); clearTimeout(l.timer); l.pc.close(); l.out.srcObject = null }
  function drop() { for (const id of [...links.keys()]) cut(id); me = 0; people = []; talk(false); onChange() }

  function link(id) {
    cut(id)
    const pc = new RTCPeerConnection({ iceServers: setup.ice, iceTransportPolicy: setup.direct ? 'all' : 'relay' }), out = new Audio()
    const l = { pc, out, talks: false, work: Promise.resolve(), timer: 0 }
    links.set(id, l); out.autoplay = true; hush(id)
    if (mic) pc.addTrack(mic.getAudioTracks()[0], mic); else if (me > id) pc.addTransceiver('audio', { direction: 'recvonly' })
    pc.onicecandidate = ({ candidate }) => { if (candidate && links.get(id) === l) signal(id, { ice: candidate }) }
    pc.ontrack = ({ track }) => { if (track.kind !== 'audio') return; out.srcObject = new MediaStream([track]); out.play().catch(() => addEventListener('pointerup', () => out.play().catch(() => {}), { once: true })) }
    pc.onconnectionstatechange = () => { if (pc.connectionState === 'failed' && me > id) l.timer = setTimeout(() => call(id), AGAIN) }
    return l
  }
  // one step at a time, so candidates wait for the description
  const then = (l, f) => { l.work = l.work.then(f).catch((e) => { if (l.pc.signalingState !== 'closed') console.warn('voice:', e.message) }) }
  function call(id) { const l = link(id); then(l, async () => { await l.pc.setLocalDescription(); signal(id, { sdp: l.pc.localDescription }) }) }
  function heard(id, m) {
    if (!people.some(p => p?.id === id)) return
    if (m.sdp?.type === 'offer') { const l = link(id); return then(l, async () => { await l.pc.setRemoteDescription(m.sdp); await l.pc.setLocalDescription(); signal(id, { sdp: l.pc.localDescription }) }) }
    const l = links.get(id)
    if (l && m.sdp) then(l, () => l.pc.setRemoteDescription(m.sdp)); else if (l && m.ice) then(l, () => l.pc.addIceCandidate(m.ice))
  }
  const hush = (id) => { const l = links.get(id), p = people.find(p => p?.id === id); if (l) l.out.muted = !p || muted.has(p.who) }

  async function start() {
    const mine = ++turn
    if (!mic) {
      let got = null
      try { got = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }) } catch { /* listens only */ }
      if (mine !== turn) return got?.getTracks().forEach(t => t.stop())
      mic = got
      if (mic) mic.getAudioTracks()[0].enabled = false
      else say('The browser gives no microphone. You can only listen.')
    }
    send({ t: 'voice', on: true })
  }
  function talk(v) {
    v = v && !!me && !!mic
    if (v === talking) return
    talking = v; if (mic) mic.getAudioTracks()[0].enabled = v
    if (me) send({ t: 'talk', on: v })
    onChange()
  }

  return {
    links, talk,
    get ready() { return ready }, get on() { return want && !!me }, get talking() { return talking },
    // after every connection, also a repeated one
    welcome(offered) { ready = offered; drop(); if (ready && want) start() },
    set(v) {
      want = v
      if (v) { if (ready) start(); return }
      turn++; drop(); send({ t: 'voice', on: false }); mic?.getTracks().forEach(t => t.stop()); mic = null
    },
    take(m) {
      if (!want) return
      if (m.t === 'signal') { try { heard(m.from, JSON.parse(m.data)) } catch { /* not for us */ } return }
      if (m.t === 'talk') { const l = links.get(m.from); if (l) { l.talks = m.on; onChange() } return }
      if (m.error) return say(m.error)
      if (m.me) { drop(); me = m.me; setup = m; return }
      if (!me) return
      people = m.people
      for (const id of [...links.keys()]) if (!people.some(p => p?.id === id)) cut(id)
      for (const p of people) if (p && p.id < me && !links.has(p.id)) call(p.id)
      onChange()
    },
    mute(who) {
      if (!muted.delete(who)) muted.add(who)
      try { localStorage.setItem(MUTED, JSON.stringify([...muted].slice(-200))) } catch { /* for now only */ }
      for (const id of links.keys()) hush(id)
      onChange()
    },
    // by place in the world; null without voice
    others: () => people.map(p => p && p.id !== me ? { who: p.who, muted: muted.has(p.who), talks: !muted.has(p.who) && !!links.get(p.id)?.talks } : null),
  }
}
