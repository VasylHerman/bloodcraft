// Reads chat commands, see docs/spec/chat.md. What they do is decided in pkg/sim/order.blood.
import { nameOf } from './names.js'

const TIME = 1, ADD_TIME = 2, GIVE = 3, TP = 4, KILL = 5, KILL_MOBS = 6, SUMMON = 7, CLEAR = 8, HEAL = 9, MODE = 10, HOME = 11, ALL_NIGHT = 255
const plain = (s) => s.toLowerCase().replace(/^minecraft:/, '').replaceAll(' ', '_')
const ITEMS = new Map(Array.from({ length: 256 }, (_, id) => [plain(nameOf(id)), id]).filter(([n]) => n))
for (const [other, ours] of Object.entries({ oak_log: 'log', oak_planks: 'planks', oak_door: 'door', oak_leaves: 'leaves', oak_sapling: 'sapling', oak_fence: 'fence', oak_slab: 'wooden_slab', oak_stairs: 'wooden_stairs', oak_fence_gate: 'fence_gate', white_wool: 'wool', white_bed: 'bed', porkchop: 'raw_pork', cooked_porkchop: 'cooked_pork', mutton: 'raw_mutton', chicken: 'raw_chicken', rotten_flesh: 'rotten_meat' })) if (ITEMS.has(ours)) ITEMS.set(other, ITEMS.get(ours))
const MOBS = new Map(Object.entries({ pig: 0, zombie: 1, sheep: 2, skeleton: 4, spider: 5, chicken: 6 }))
const TIMES = new Map(Object.entries({ day: 1000, noon: 6000, night: 13000, midnight: 18000 }))
const USAGE = {
  clear: '/clear [who]', gamemode: '/gamemode creative or survival [who]', give: '/give [who] item [count]', heal: '/heal [who]', help: '/help', home: '/home [who]', kill: '/kill [who, a mob or mobs]', list: '/list', say: '/say text', seed: '/seed',
  summon: '/summon mob [x y z]', time: '/time set day, noon, night, midnight or 0-23999 · /time add ticks · /time query', tp: '/tp [who] x y z · /tp [who] other',
}
class Refused extends Error {}
const no = (why) => { throw new Refused(why) }
const whole = (s) => /^\d{1,7}$/.test(s) ? Number(s) : null

/// `world`: seed, names by place, me, order(kind, who, id, n, x, y, z), where(place) → [x, y, z, dead, time, ground].
/// Returns the answer, and whether something was changed that others should hear of.
export function run(text, world) {
  try {
    const [word, ...rest] = text.slice(1).trim().split(/\s+/), name = word.toLowerCase()
    if (!Object.hasOwn(USAGE, name)) no(`There is no command /${word}. Try /help.`)
    return DO[name](rest, world, () => no(`Usage: ${USAGE[name]}`))
  } catch (err) { if (err instanceof Refused) return { text: err.message }; throw err }
}

// Players named by the first words, longest name first, and the words left over.
function who(words, { names, me }) {
  if (words[0] === '@s' || words[0] === '@p') return [[me], words.slice(1)]
  if (words[0] === '@a') return [names.flatMap((n, i) => n ? [i] : []), words.slice(1)]
  for (let k = words.length; k > 0; k--) {
    const i = names.findIndex(n => n && n.toLowerCase() === words.slice(0, k).join(' ').toLowerCase())
    if (i >= 0) return [[i], words.slice(k)]
  }
  return [null, words]
}
const only = (words, world, usage) => { const [list, left] = who(words, world); if (left.length) return no(list ? usage() : `Nobody here is called ${left.join(' ')}.`); return list ?? [world.me] }
function place(words, world) {
  if (words.length !== 3 || !words.every(w => /^(~-?\d*\.?\d*|-?\d+\.?\d*)$/.test(w))) return null
  const from = world.where(world.me)
  return words.map((w, i) => w[0] === '~' ? from[i] + (Number(w.slice(1)) || 0) : Number(w) + (i !== 1 && !w.includes('.') ? 0.5 : 0))
}
const called = (list, { names }) => list.map(i => names[i]).join(', ')
const each = (list, world, f, done, not) => { const ok = list.filter(i => f(i) >= 0); return ok.length ? { text: done(called(ok, world)), all: true } : no(not) }

const DO = {
  help: () => ({ text: Object.values(USAGE).join('\n') }),
  seed: (_, w) => ({ text: `Seed: ${w.seed}` }),
  list: (_, w) => ({ text: `Here: ${w.names.filter(Boolean).join(', ')}` }),
  say: (words, w, usage) => words.length ? { say: words.join(' ') } : usage(),
  time([what, value, more], w, usage) {
    if ((!what || what === 'query') && !value) return { text: `The time is ${w.where(w.me)[4]}.` }
    const n = what === 'set' && TIMES.has(value) ? TIMES.get(value) : whole(value ?? '')
    if (n === null || more || (what !== 'set' && what !== 'add')) usage()
    const now = w.order(what === 'set' ? TIME : ADD_TIME, w.me, 0, n, 0, 0, 0)
    return now < 0 ? no(what === 'set' ? 'A day has the times 0 to 23999.' : 'At most 240000 ticks at once.') : { text: `The time is now ${now}.`, all: true }
  },
  give(words, w, usage) {
    let [list, left] = ITEMS.has(plain(words[0] ?? '')) ? [null, words] : who(words, w)
    if (!left.length || left.length > 2) usage()
    const id = ITEMS.get(plain(left[0])), n = left[1] === undefined ? 1 : whole(left[1])
    if (id === undefined) no(`There is no item called ${left[0]}.`)
    if (n === null) usage()
    return each(list ?? [w.me], w, i => w.order(GIVE, i, id, n, 0, 0, 0), (p) => `Gave ${n} × ${nameOf(id)} to ${p}.`, 'That could not be given: 1 to 6400 at once, or 36 of what does not stack, and not to the dead.')
  },
  tp(words, w, usage) {
    if (!words.length) usage()
    let list = [w.me], left = words, to = place(words, w)
    if (!to) {
      const [first, others] = who(words, w)
      if (!first) no(words.length > 2 ? USAGE.tp : `Nobody here is called ${words.join(' ')}.`)
      if (others.length) { list = first; left = others } else left = words
      to = place(left, w)
      if (!to) { const [goal, extra] = who(left, w); if (!goal || goal.length !== 1 || extra.length) usage(); to = w.where(goal[0]).slice(0, 3) }
    }
    return each(list, w, i => w.order(TP, i, 0, 0, ...to), (p) => `Moved ${p} to ${to.map(v => Math.floor(v)).join(' ')}.`, 'Nobody could be moved there.')
  },
  kill(words, w, usage) {
    const kind = words.length === 1 ? words[0].toLowerCase() : ''
    if (kind === 'mobs' || MOBS.has(kind)) return { text: `Removed ${w.order(KILL_MOBS, w.me, MOBS.get(kind) ?? ALL_NIGHT, 0, 0, 0, 0)}.`, all: true }
    return each(only(words, w, usage), w, i => w.order(KILL, i, 0, 0, 0, 0, 0), (p) => `Killed ${p}.`, 'Already dead.')
  },
  summon([mob, ...at], w, usage) {
    const id = MOBS.get(mob?.toLowerCase()), to = at.length ? place(at, w) : w.where(w.me).slice(0, 3)
    if (!to || !mob) usage()
    if (id === undefined) no(`There is no mob called ${mob}. There are: ${[...MOBS.keys()].join(', ')}.`)
    return w.order(SUMMON, w.me, id, 0, ...to) < 0 ? no('There is no room for it there.') : { text: `Summoned a ${mob.toLowerCase()}.`, all: true }
  },
  clear: (words, w, usage) => each(only(words, w, usage), w, i => w.order(CLEAR, i, 0, 0, 0, 0, 0), (p) => `Cleared the things of ${p}.`, 'Nothing was cleared.'),
  gamemode([mode, ...words], w, usage) {
    const n = ['survival', 'creative'].indexOf(mode?.toLowerCase())
    if (n < 0) usage()
    return each(only(words, w, usage), w, i => w.order(MODE, i, 0, n, 0, 0, 0), (p) => `${p}: ${n ? 'creative mode. Press jump twice to fly.' : 'survival mode.'}`, 'That did not work.')
  },
  home: (words, w, usage) => each(only(words, w, usage), w, i => w.order(HOME, i, 0, 0, 0, 0, 0), (p) => `Took ${p} home.`, 'The dead go home by respawning.'),
  heal: (words, w, usage) => each(only(words, w, usage), w, i => w.order(HEAL, i, 0, 0, 0, 0, 0), (p) => `Healed ${p}.`, 'The dead cannot be healed.'),
}

/// What the last word of a command could be.
export function complete(text, names) {
  if (text[0] !== '/') return []
  const words = text.slice(1).split(' '), last = plain(words.at(-1)), [name] = words, people = [...names.filter(n => n && !n.includes(' ')), '@s', '@a'], n = words.length
  const options = n === 1 ? Object.keys(USAGE) : name === 'time' ? (n === 2 ? ['set', 'add', 'query'] : n === 3 && words[1] === 'set' ? [...TIMES.keys()] : [])
    : name === 'give' ? (n === 2 ? [...ITEMS.keys(), ...people] : n === 3 ? [...ITEMS.keys()] : []) : name === 'summon' ? (n === 2 ? [...MOBS.keys()] : [])
      : name === 'gamemode' ? (n === 2 ? ['creative', 'survival'] : n === 3 ? people : []) : name === 'kill' ? (n === 2 ? ['mobs', ...MOBS.keys(), ...people] : []) : ['tp', 'clear', 'heal', 'home'].includes(name) && n < 4 ? people : []
  return options.filter(o => o.toLowerCase().startsWith(last)).sort()
}

export const LONGEST = 200
/// Takes out what could disturb the page or the reader.
export const tidy = (text) => String(text ?? '').replace(/[\p{C}\p{Z}]+/gu, ' ').trim().slice(0, LONGEST)

export const FULL = 'There are 30 places already. Remove one first.'
/// The list with `name` added at `at`, as `where` gives it; null if it is full, the same list without a name.
export function addPlace(list, name, at) {
  const text = [...tidy(name)].slice(0, 24).join('').trim()
  if (!text) return list
  return list.length >= 30 ? null : [...list, { id: Math.max(0, ...list.map(p => p.id)) + 1, name: text, x: at[0], y: at[5], z: at[2] }]
}
