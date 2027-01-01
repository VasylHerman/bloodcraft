// The same worlds in a throwaway Postgres: a restart, and the database going away and coming back.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { startServer, join, until, sleep } from './lib/guest.mjs'
import { createHash } from 'node:crypto'
import { gather } from '../web/backup.js'

const docker = (...a) => execFileSync('docker', a, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim()
try { docker('info') } catch { console.log('store: SKIPPED, docker is not running'); process.exit(0) }
const name = `bloodcraft-test-${process.pid}`, port = 45000 + process.pid % 10000
docker('run', '-d', '--rm', '--name', name, '--tmpfs', '/var/lib/postgresql', '-e', 'POSTGRES_PASSWORD=test', '-p', `127.0.0.1:${port}:5432`, 'postgres:18-alpine')
const env = { DATABASE_URL: `postgres://postgres:test@127.0.0.1:${port}/postgres` }
let s
try {
  // a database from before there were two lands
  const old = Buffer.alloc(16, 7).toString('base64url'), sql = (q) => docker('exec', name, 'psql', '-h', '127.0.0.1', '-U', 'postgres', '-Atqc', q)
  await until('postgres', () => { try { return sql('select 1') } catch { return false } }, 30000)
  sql('create table worlds (id serial primary key, link text not null unique, seed bigint not null, state bytea, made timestamptz not null default now(), saved timestamptz)')
  sql(`insert into worlds (link, seed) values ('${createHash('sha256').update(old).digest('hex')}', 42)`)
  s = await startServer(env)
  const o = await join(s, old), fresh = await s.create(42), f = await join(s, fresh)
  assert.deepEqual([o.land, f.land], [1, 2]); assert.ok(o.eye()[1] > 40); o.leave(); f.leave()
  const world = await s.create(7), a = await join(s, world, { name: 'Ann' })
  a.pitch = -1.5; a.buttons = 128
  const [x, y, z] = a.eye().map(Math.floor), floor = y - 2
  await until('digging', () => a.block(x, floor, z) === 0, 12000); a.buttons = 0; await sleep(1500)
  a.net.tell({ t: 'place', name: 'One' }); a.net.tell({ t: 'place', name: 'Two' }); await until('places', () => a.places?.length === 2); a.net.tell({ t: 'forget', id: 1 }); await until('one left', () => a.places.length === 1); await sleep(1000)
  const two = a.places, had = a.slot(0), hp = a.hud()[0]
  await s.stop(); await until('drop noticed', () => a.downs); a.leave()

  s = await startServer(env)
  const b = await join(s, world, { key: a.key })
  assert.equal(b.block(x, floor, z), 0); assert.deepEqual(b.slot(0), had); assert.equal(b.hud()[0], hp)
  await until('places kept', () => b.places); assert.deepEqual(b.places, two); assert.equal(two[0].name, 'Two')

  // a file holds every stored chunk, also over several pages of them
  const stored = () => Number(docker('exec', name, 'psql', '-U', 'postgres', '-Atc', 'select count(*) from chunks'))
  docker('exec', name, 'psql', '-U', 'postgres', '-qc', 'insert into chunks select world, 500 + g / 20, g % 20 - 10, cells from generate_series(0, 249) g, (select * from chunks limit 1) c')
  const copy = await fetch(`${s.url}/api/file`, { method: 'POST', body: JSON.stringify({ world, key: a.key }) }), m = gather(await copy.arrayBuffer())
  assert.equal(new Set(m.chunks.map(c => `${c[0]},${c[1]}`)).size, m.chunks.length); assert.ok(m.chunks.length >= 251 && m.chunks.length >= stored(), `${m.chunks.length} of ${stored()}`)
  assert.ok(m.chunks.some(c => c[0] === x >> 4 && c[1] === z >> 4))

  // no database: play goes on, saving waits
  docker('pause', name); b.buttons = 1 | 16
  await until('saving fails or hangs', async () => (await s.status()).oldestSave >= 2)
  const at = b.eye(); await sleep(1000); assert.ok(Math.hypot(...at.map((v, i) => v - b.eye()[i])) > 0.1, 'still moving')
  docker('unpause', name); b.buttons = 0
  await until('saving again', async () => { const t = await s.status(); return t.saving && t.oldestSave <= 1 }, 15000)
  // connections cut
  docker('exec', name, 'psql', '-U', 'postgres', '-qc', 'select pg_terminate_backend(pid) from pg_stat_activity where pid <> pg_backend_pid() and usename is not null')
  await sleep(1200); await until('recovers', async () => (await s.status()).ok, 15000); assert.equal(b.ended, null)
  b.leave(); await until('closed', async () => (await s.status()).worlds === 0)
  assert.equal(docker('exec', name, 'psql', '-U', 'postgres', '-Atc', `select count(*) from players p join worlds w on w.id = p.world where seed = 7`), '1')
  console.log('store: ok')
} catch (err) { console.error(s?.out.join('')); throw err } finally { await s?.stop(); docker('rm', '-f', name) }
process.exit(0)
