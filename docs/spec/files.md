# Worlds as files

Our own design; it claims no likeness.

| Behaviour | Value | Test |
|---|---|---|
| Writing | the start menu saves any single-player world to `bloodcraft-<seed>.world` | tests/backup.mjs |
| Content | gzip over JSON: format, version 1, seed, time saved, player words, every changed chunk as stored | tests/backup.mjs |
| Reading | the player and every chunk are checked by the module first; a bad file changes nothing | tests/backup.mjs |
| Same seed | asks before replacing the world here; its old chunks go in the same transaction | tests/backup.mjs |

Gaps: the file is the last save, so leave a world before writing it. Shared worlds are not included.
