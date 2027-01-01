# Playing together

Written before the code, from memory of how shared worlds behave; no page was read. The wire format and
the server are our own design and claim no likeness.

## Rules

| Behaviour | Value | Confidence | Test |
|---|---|---|---|
| Players | up to 4 in a world, each with their own body, health, inventory, bed and screen | our own limit | players move on their own input |
| Hunting | a zombie goes for the nearest living player | recalled | zombies hunt the nearest living player |
| Spawning | mobs appear 24 to 54 blocks round every player, never within 22 of another; limits count per player | guess | - |
| Night | skipped once everybody alive has slept 100 ticks; the dead do not count | recalled | night passes when everybody alive sleeps |
| Waking | a bed holds a sleeper until morning, a hit, or jump | recalled | night passes when everybody alive sleeps |
| Chests and furnaces | several players may use one at once; every click works on the shared contents, never on a stale copy | recalled | a shared chest never doubles items, both see the same furnace |
| Breaking an open chest | closes it for everybody and spills once | recalled | a shared chest never doubles items |
| Placing | a solid block cannot go where any player or mob stands | recalled | nobody is walled in and pickups go to one |
| Pickup | an item goes to one player only | recalled | nobody is walled in and pickups go to one |
| Sound | heard from where each player stands and looks | recalled | each player hears from where they stand |
| Leaving | the held item goes back to the inventory | guess | leaving frees the place and drops nothing held |
| Hitting players | as hitting a mob: weapon, charge, criticals, reach, knockback; armour softens it, a hit wakes a sleeper | recalled | players fight |
| Arrows | hit other players, never the one who shot them | recalled / our own | arrows hit other players |
| Eggs | break on a player and do no harm | recalled | arrows hit other players |

| Looks | armour, the item in hand and lying in bed show on other players | recalled | guests see gear and sleepers |
| Skin | normal or emo, picked in the settings and kept by the browser; a change shows to the others at once, armour goes on top | our own choice | a skin changes the body and keeps the armour, tests/together.mjs |

Gaps: other players do not push each other. Sneaking, eating and looking up or down do not show on them.
Nobody sees their own skin, as there is no view from outside.

## Chunks

| Behaviour | Value | Test |
|---|---|---|
| Browser | a window of 16 or 32 chunks a side, found by wrapping coordinates | coordinates round trip through the torus |
| Server | a pool looked up by position; players may be any distance apart | a pool holds chunks far apart and reuses its slots |
| Same world | both give the same blocks, light and edit marks | a pool lights and marks like a window |
| Loading | square round every player, taking turns, nearest first; dropped 2 chunks beyond everybody's square | players far apart both get their chunks and only lonely chunks go |

## Server

`server/` runs the same module as the page, one instance per open world. It moves messages and never decides a rule.

| Behaviour | Value | Test |
|---|---|---|
| Link | 16 random bytes in the part of the address after `#`, which browsers do not send; stored as a SHA-256 hash | tests/server.mjs |
| Player | a random key kept by the browser brings back the same body and things; also stored as a hash | tests/server.mjs |
| Tick | 20 a second; one input per player, two when more than three wait, at most 1.05 a tick over time | tests/delay.mjs |
| Silence | after 20 ticks without input the keys are let go | - |
| Own movement | shown at once; each state replaces it with the server's and replays the inputs not yet confirmed | own movement is guessed right in spite of delay, tests/delay.mjs |
| Everything else | glides half the remaining way to its last known place each tick | guests see blocks, items, health and each other |
| Sent | own body every tick; screen values, mobs and items only when changed; mobs within 72 blocks, players within 110 | quiet ticks cost little |
| Chunks | fresh terrain is made from the seed in the browser; only chunks that differ are sent | changes to a chunk on its way are kept for it |
| Saving | every 10 s, when the last player leaves and on shutdown, in one transaction; what fails waits for the next try while play goes on | tests/store.mjs |
| Lost line | the page keeps trying; the world is loaded again from scratch on return | tests/delay.mjs |
| Bad messages | close that connection only; if the module ever traps, the world restarts from its last save | tests/server.mjs, mangled states and players are refused or harmless |
| Limits | 4 players a world, 40 connections, 8 per address, 6 open worlds, 500 worlds, 10 new worlds per address an hour, 16 KB a message, 80 messages a second | tests/server.mjs |

There are no database backups.

## Page

| Behaviour | Value | Test |
|---|---|---|
| Joining | "Create shared world" makes a link; opening it asks for a name | tests/together.mjs |
| Names | shown above other players up to 64 blocks away, also through walls | tests/together.mjs |
| Menu | does not stop a shared world | tests/together.mjs |
| Server away | says so and keeps trying; single player does not need the server | tests/together.mjs |

## Together

| Behaviour | Value | Test |
|---|---|---|
| Two at one chest | 3000 mixed clicks keep every item, and both see the same slots | tests/shared.mjs |
| Leaving with a full hand | what was held comes back on return | tests/shared.mjs |
| Sleeping alone | the screen stays dark and says the others are awaited; jump gets up | tests/shared.mjs |
| Death | things drop for anybody to take; the dead are not drawn; waking is at their own bed | tests/shared.mjs |

## On the host

`scripts/publish.sh` sends the page and `deploy/server` to the Mac host. The server is one container: not root,
read-only, 768 MB and 2 cores at most, reachable only through Caddy at `/api/`. It has its own database and login in
the shared Postgres (8 connections at most), kept in `server/.env` on the host. `/api/status` shows worlds, players,
tick times and the age of the oldest save. A page of another version is told to reload.
