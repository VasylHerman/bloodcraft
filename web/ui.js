// HUD, inventory screens and menus. Shows state from wasm and sends back clicks; no rules here.
import { nameOf } from './names.js'
// armour slots sit after the other words
const word = (i) => i < 76 ? 16 + i : 24 + i
const $ = (id) => document.getElementById(id)
const range = (a, b) => Array.from({ length: b - a }, (_, i) => a + i)
const NOTES = ['', 'Respawn point set. You can only sleep at night.', 'You cannot sleep now, monsters are near.', 'Your bed is gone.', 'Waiting for the others to sleep. Jump to get up.']
const TITLES = ['', 'Inventory', 'Crafting table', 'Furnace', 'Chest']

export function createUi({ tiles, items, act }) {
  const urls = new Map()
  const icon = (id) => {
    const t = items[id] & 0xffff
    if (urls.has(t)) return urls.get(t)
    const c = document.createElement('canvas'); c.width = c.height = 16
    const g = c.getContext('2d'), d = g.createImageData(16, 16)
    // tiles are stored bottom row first
    for (let y = 0; y < 16; y++) d.data.set(tiles.subarray(t * 1024 + (15 - y) * 64, t * 1024 + (16 - y) * 64), y * 64)
    g.putImageData(d, 0, 0); const u = `url(${c.toDataURL()})`; urls.set(t, u); return u
  }
  const slot = () => { const e = document.createElement('div'); e.className = 'slot'; e.append(document.createElement('i'), document.createElement('b'), document.createElement('u')); return e }
  const paint = (e, w) => {
    if (e.word === w) return
    e.word = w
    const id = w & 255, n = w >>> 8 & 255, dmg = w >>> 16, max = items[id] >>> 16
    e.children[0].style.backgroundImage = n ? icon(id) : ''
    e.children[1].textContent = n > 1 ? n : ''
    e.children[2].style.width = n && max && dmg ? `${Math.max(4, (1 - dmg / max) * 84)}%` : '0'
    e.title = n ? nameOf(id) : ''; e.classList.toggle('full', n > 0)
  }

  const bar = range(0, 9).map((i) => { const e = slot(); e.dataset.pick = i; $('bar').append(e); return e })
  const pips = (id) => range(0, 10).map(() => { const e = document.createElement('i'), f = document.createElement('b'); e.append(f); $(id).append(e); return f })
  const hearts = pips('health'), food = pips('hunger'), bubbles = pips('air'), shields = pips('armor')
  const fill = (list, v, was) => { if (v !== was) list.forEach((p, i) => { p.style.width = `${Math.max(0, Math.min(2, v - i * 2)) * 50}%` }) }

  const cells = new Map(), rank = (id) => id >= 147 ? 63.5 : id // slabs and stairs beside the blocks
  const ALL = range(1, items.length).filter(nameOf).sort((a, b) => rank(a) - rank(b) || a - b)
  let list = true
  const layout = (screen, creative) => {
    const all = creative && screen === 1 && list
    const p = $('panel'); p.replaceChildren(); cells.clear()
    const h = document.createElement('h2'); h.textContent = all ? 'All items' : TITLES[screen]
    const x = document.createElement('button'); x.textContent = 'Close'; x.id = 'shut'
    if (creative && screen === 1) { const s = document.createElement('button'); s.textContent = all ? 'My things' : 'All items'; s.id = 'swap'; h.append(s) }
    h.append(x); p.append(h)
    const group = (cls, ids) => { const g = document.createElement('div'); g.className = `grid ${cls}`; for (const i of ids) { const e = slot(); e.dataset.slot = i; g.append(e); cells.set(i, e) } return g }
    if (all) {
      const find = document.createElement('input'), box = document.createElement('div'); find.id = 'find'; find.placeholder = 'Search'; find.autocomplete = 'off'; box.className = 'grid w9 all'
      for (const id of ALL) { const e = slot(); e.dataset.item = id; paint(e, id | 1 << 8); box.append(e) }
      find.oninput = () => { const t = find.value.trim().toLowerCase(); for (const e of box.children) e.hidden = !e.title.toLowerCase().includes(t) }
      find.onkeydown = (e) => { if (e.key === 'Escape') act(2, 0, 0); else if (e.key === 'Enter') find.blur() }
      p.append(find, box, group('w9 hot', range(0, 9))); return
    }
    const top = document.createElement('div'); top.className = 'top'
    if (screen === 3) {
      const mid = document.createElement('div'); mid.className = 'burn'; mid.innerHTML = '<p>Fire<s id="burn"></s></p><p>Progress<s id="cook"></s></p>'
      top.append(group('w1', [46, 47]), mid, group('w1', [48]))
    } else if (screen === 4) top.append(group('w9', range(49, 76)))
    else {
      const arrow = document.createElement('span'); arrow.textContent = '→'
      if (screen === 1) { const worn = group('w2 worn', range(76, 80)); [...worn.children].forEach((e, i) => { e.dataset.hint = ['head', 'body', 'legs', 'feet'][i] }); top.append(worn) }
      top.append(screen === 2 ? group('w3', range(36, 45)) : group('w2', [36, 37, 39, 40]), arrow, group('w1', [45]))
    }
    p.append(top, group('w9', range(9, 36)), group('w9 hot', range(0, 9)))
  }
  let hold = 0, long = false
  $('panel').addEventListener('pointerdown', (e) => {
    const any = e.target.closest('[data-item]'); if (any && e.button === 2) { move(e); act(5, Number(any.dataset.item), 1) }
    const s = e.target.closest('[data-slot]'); if (!s) return
    e.preventDefault(); const i = Number(s.dataset.slot); long = false; move(e)
    if (e.pointerType === 'touch') { hold = setTimeout(() => { long = true; act(0, i, 1) }, 350); return }
    act(0, i, e.button === 2 ? 1 : e.shiftKey ? 2 : 0)
  })
  $('panel').addEventListener('pointerup', (e) => {
    if (e.pointerType !== 'touch') return
    clearTimeout(hold); const s = e.target.closest('[data-slot]'); if (s && !long) act(0, Number(s.dataset.slot), 0)
  })
  $('panel').addEventListener('click', (e) => {
    if (e.target.id === 'shut') act(2, 0, 0)
    if (e.target.id === 'swap') { list = !list; layout(1, true) }
    const any = e.target.closest('[data-item]'); if (any) { move(e); act(5, Number(any.dataset.item), e.pointerType === 'touch' || e.shiftKey ? 2 : 0) }
  })
  const held = slot(); held.id = 'held'; $('screen').append(held)
  const move = (e) => { held.style.transform = `translate(${e.clientX - 20}px,${e.clientY - 20}px)` }
  addEventListener('pointermove', move)

  let last = {}, label = 0
  function show(h, view) {
    const v = { health: h[0], hunger: h[1], air: Math.ceil(h[2] / 15), selected: h[3], screen: h[4], dead: h[5], armor: h[97] & 255, creative: h[97] > 255 }
    if (v.creative !== last.creative) $('stats').hidden = v.creative
    fill(hearts, v.health, last.health); fill(food, v.hunger, last.hunger); fill(bubbles, v.air, last.air)
    fill(shields, v.armor, last.armor); if (v.armor !== last.armor) $('armor').hidden = !v.armor
    if (v.air !== last.air) $('air').hidden = v.air >= 20
    for (let i = 0; i < 9; i++) paint(bar[i], h[16 + i])
    const id = h[16 + v.selected] & 255
    if (v.selected !== last.selected || id !== last.id) {
      bar.forEach((e, i) => e.classList.toggle('on', i === v.selected))
      $('label').textContent = nameOf(id); $('label').classList.add('on'); clearTimeout(label); label = setTimeout(() => $('label').classList.remove('on'), 1500)
      $('hand').style.backgroundImage = id ? icon(id) : ''; $('hand').classList.toggle('empty', !id)
    }
    v.id = id
    if (v.screen !== last.screen) { $('screen').hidden = !v.screen; if (v.screen) layout(v.screen, v.creative) }
    if (v.screen) {
      for (const [i, e] of cells) paint(e, h[word(i)])
      paint(held, h[6])
      if (v.screen === 3) { $('burn').style.setProperty('--v', h[7] / 1000); $('cook').style.setProperty('--v', h[8] / 1000) }
    }
    if (v.dead !== last.dead) $('dead').hidden = !v.dead
    $('hand').style.translate = id === 118 ? `${-h[14] * 4}px ${-h[14] * 2}px` : ''
    $('hand').classList.toggle('swing', h[9] > 0 || h[15] < 5)
    $('water').style.opacity = view[5]; $('hurt').style.opacity = Math.max(0, view[8] - 4) / 14
    $('sleep').style.opacity = h[96] / 80
    if (h[96] > 100 && !$('note').classList.contains('on')) notice(4)
    const was = last; last = v
    return was.screen !== undefined && (was.screen !== v.screen || was.dead !== v.dead)
  }
  let noteTimer = 0
  const notice = (k) => { $('note').textContent = NOTES[k] ?? ''; $('note').classList.add('on'); clearTimeout(noteTimer); noteTimer = setTimeout(() => $('note').classList.remove('on'), 3500) }
  return { show, notice, bar: $('bar') }
}
