# Worlds as files

Our own design; it claims no likeness.

| Behaviour | Value | Test |
|---|---|---|
| Writing | the start menu saves any single-player world to `bloodcraft-<seed>.world` | tests/backup.mjs |
| Content | gzip over JSON: format, version 2, seed, land (version 1 had none and means land 1), time saved, player words, every changed chunk as stored | tests/backup.mjs |
| Reading | the player and every chunk are checked by the module first; a bad file changes nothing | tests/backup.mjs |
| Same seed | asks before replacing the world here; its old chunks go in the same transaction | tests/backup.mjs |
| Shared worlds | the menu of a shared world saves all of it, with the time, chests, animals and the player who asks | tests/together.mjs |
| One moment | chunks changed while the file is being sent replace the ones already sent, and the rest is taken last | tests/server.mjs |
| Who | only somebody who is in the world, one file at a time and one in 10 s | tests/server.mjs |
| Loading it | gives a single-player copy; the shared world goes on without it | tests/together.mjs |

Gaps: the file is the last save, so leave a single-player world before writing it. The things other
players carry are not in a shared world's file, and a file cannot be turned into a shared world.
