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
| Hurting players | off: clicks pass through other players | our own choice | - |

Gaps: other players do not push each other, do not show armour or the item in hand, and items on the ground
vanish when every player still in the world is more than 72 blocks away.

## Chunks

| Behaviour | Value | Test |
|---|---|---|
| Browser | a window of 16 or 32 chunks a side, found by wrapping coordinates | coordinates round trip through the torus |
| Server | a pool looked up by position; players may be any distance apart | a pool holds chunks far apart and reuses its slots |
| Same world | both give the same blocks, light and edit marks | a pool lights and marks like a window |
| Loading | square round every player, taking turns, nearest first; dropped 2 chunks beyond everybody's square | players far apart both get their chunks and only lonely chunks go |
