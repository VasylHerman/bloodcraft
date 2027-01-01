// Where shared worlds are kept: Postgres, or memory for tests.
import { SQL } from 'bun'

export function memoryStore() {
  const worlds = [], store = {
    down: false,
    check() { if (store.down) throw Error('store is down') },
    async create(link, seed, land) { store.check(); worlds.push({ id: worlds.length + 1, link: String(link), seed, land, state: null, chunks: new Map(), players: new Map(), places: [] }) },
    async find(link) { store.check(); const w = worlds.find(x => x.link === String(link)); return w ? { id: w.id, seed: w.seed, land: w.land, state: w.state } : null },
    async count() { store.check(); return worlds.length },
    async changed(id) { store.check(); return [...worlds[id - 1].chunks.keys()].map(k => k.split(',').map(Number)) },
    async chunk(id, cx, cz) { store.check(); return worlds[id - 1].chunks.get(`${cx},${cz}`) },
    async page(id, [x, z], n) { store.check(); return [...worlds[id - 1].chunks].map(([k, b]) => [...k.split(',').map(Number), b]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).filter(([cx, cz]) => cx > x || (cx === x && cz > z)).slice(0, n) },
    async player(id, key) { store.check(); return worlds[id - 1].players.get(String(key))?.state ?? null },
    async places(id) { store.check(); return worlds[id - 1].places },
    async commit(id, state, chunks, players, places) {
      store.check()
      const w = worlds[id - 1]; w.state = state
      for (const [cx, cz, b] of chunks) w.chunks.set(`${cx},${cz}`, b)
      for (const p of players) w.players.set(p.key, p)
      if (places) w.places = places
    },
    async close() {},
  }
  return store
}

export async function postgresStore(url) {
  const sql = new SQL({ url, max: 4, idleTimeout: 60, connectionTimeout: 5 })
  await sql`create table if not exists worlds (id serial primary key, link text not null unique, seed bigint not null, state bytea, made timestamptz not null default now(), saved timestamptz)`
  // worlds from before are land 1
  await sql`alter table worlds add column if not exists land int not null default 1`
  await sql`create table if not exists chunks (world int not null references worlds on delete cascade, cx int not null, cz int not null, cells bytea not null, primary key (world, cx, cz))`
  await sql`create table if not exists players (world int not null references worlds on delete cascade, key text not null, name text not null, state bytea not null, primary key (world, key))`
  await sql`create table if not exists places (world int not null references worlds on delete cascade, id int not null, name text not null, x float8 not null, y float8 not null, z float8 not null, primary key (world, id))`
  return {
    async create(link, seed, land) { await sql`insert into worlds (link, seed, land) values (${link}, ${seed}, ${land})` },
    async find(link) { const [w] = await sql`select id, seed, land, state from worlds where link = ${link}`; return w ? { id: w.id, seed: Number(w.seed), land: w.land, state: w.state } : null },
    async count() { return Number((await sql`select count(*) as n from worlds`)[0].n) },
    async changed(id) { return (await sql`select cx, cz from chunks where world = ${id}`).map(r => [r.cx, r.cz]) },
    async chunk(id, cx, cz) { const [r] = await sql`select cells from chunks where world = ${id} and cx = ${cx} and cz = ${cz}`; if (!r) throw Error(`chunk ${cx},${cz} is missing`); return r.cells },
    async page(id, [x, z], n) { return (await sql`select cx, cz, cells from chunks where world = ${id} and (cx, cz) > (${x}::int, ${z}::int) order by cx, cz limit ${n}`).map(r => [r.cx, r.cz, r.cells]) },
    async player(id, key) { return (await sql`select state from players where world = ${id} and key = ${key}`)[0]?.state ?? null },
    async places(id) { return (await sql`select id, name, x, y, z from places where world = ${id} order by id`).map(({ id, name, x, y, z }) => ({ id, name, x, y, z })) },
    async commit(id, state, chunks, players, places) {
      await sql.begin(async (t) => {
        await t`update worlds set state = ${Buffer.from(state)}, saved = now() where id = ${id}`
        for (let i = 0; i < chunks.length; i += 100) {
          const rows = chunks.slice(i, i + 100).map(([cx, cz, b]) => ({ world: id, cx, cz, cells: Buffer.from(b) }))
          await t`insert into chunks ${t(rows)} on conflict (world, cx, cz) do update set cells = excluded.cells`
        }
        const rows = players.map(p => ({ world: id, key: p.key, name: p.name, state: Buffer.from(p.state) }))
        if (rows.length) await t`insert into players ${t(rows)} on conflict (world, key) do update set name = excluded.name, state = excluded.state`
        if (places) {
          await t`delete from places where world = ${id}`
          if (places.length) await t`insert into places ${t(places.map(p => ({ world: id, ...p })))}`
        }
      })
    },
    close: () => sql.close({ timeout: 5 }),
  }
}
