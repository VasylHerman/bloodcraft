// Voice: who has it on, relay logins, and passing set-up messages. No sound comes through here.
const DAY = 86400, FRESH = 3600000, LONGEST = 8192

export function createVoice(env, log) {
  const direct = env.VOICE_DIRECT === '1' // tests only: shows addresses
  const ready = direct || !!(env.TURN_KEY_ID && env.TURN_KEY_API_TOKEN)
  let login = null, made = 0, ids = 0

  async function ask() {
    const r = await fetch(`https://rtc.live.cloudflare.com/v1/turn/keys/${env.TURN_KEY_ID}/credentials/generate-ice-servers`, {
      method: 'POST', headers: { authorization: `Bearer ${env.TURN_KEY_API_TOKEN}`, 'content-type': 'application/json' }, body: JSON.stringify({ ttl: DAY }), signal: AbortSignal.timeout(5000),
    })
    if (!r.ok) throw Error(`the relay answered ${r.status}`)
    const { iceServers } = await r.json()
    if (!iceServers?.length) throw Error('the relay gave no login')
    return iceServers
  }
  function relay() {
    if (direct) return []
    if (!login || Date.now() - made > FRESH) { made = Date.now(); const l = login = ask(); l.catch(() => { if (login === l) login = null }) }
    return login
  }

  async function turn(peer, on) {
    const world = peer.world, turn = peer.turn = (peer.turn ?? 0) + 1
    if (peer.voice) { peer.voice = 0; world.voices() }
    if (!on || !ready) return
    try {
      const ice = await relay()
      if (peer.turn !== turn || world.players.get(peer.place) !== peer) return
      peer.voice = ++ids
      peer.send(JSON.stringify({ t: 'voice', me: peer.voice, ice, direct }))
      world.voices()
    } catch (err) { log('voice failed:', err.message); peer.send(JSON.stringify({ t: 'voice', error: 'Voice is not working right now. Try again later.' })) }
  }

  // true if the message was about voice
  function take(peer, m) {
    if (m.t === 'voice') { turn(peer, m.on === true); return true }
    if (m.t !== 'talk' && m.t !== 'signal') return false
    if (!peer.voice) return true
    for (const p of peer.world.players.values()) {
      if (!p.voice || p === peer) continue
      if (m.t === 'talk') p.send(JSON.stringify({ t: 'talk', from: peer.voice, on: m.on === true }))
      else if (p.voice === m.to && typeof m.data === 'string' && m.data.length <= LONGEST) p.send(JSON.stringify({ t: 'signal', from: peer.voice, data: m.data }))
    }
    return true
  }
  return { ready, take }
}
