# Map

Written before the code. Our own design: the original's craftable maps were not copied.

| Behaviour | Value | Test |
|---|---|---|
| Opening | M, or Map on a phone; M, E, Escape or Close shuts it. The world goes on meanwhile | tests/map.mjs |
| Picture | one dot per block, north up: the topmost block, without plants and torches, in the mean colour of its top | the map shows the top of the land |
| Hills | lighter than the block to the north if higher, darker if lower | the map shows the top of the land |
| Filling in | only land this browser has loaded; all of it is looked at again every few seconds, so buildings appear | tests/map.mjs |
| Kept | by the browser, per world, in a database of its own; written every 10 s and when leaving | tests/map.mjs |
| Moving about | drag, wheel, pinch, + and −; "Me" goes back to the middle | tests/map.mjs |
| Oneself | an arrow pointing where one looks | - |
| Other players | at any distance, asked for once a second while the map is open | tests/server.mjs |
| Out of the picture | shown at its edge with the distance in blocks | - |

## Places

| Behaviour | Value | Test |
|---|---|---|
| Naming | the spot one stands on, or the ground or water below when in the air | tests/server.mjs, orders obey the rules |
| Limits | 30 in a world, 24 characters; in a shared world as fast as chat | tests/server.mjs |
| Shared worlds | everybody sees, adds and removes the same places, and is told in chat | tests/server.mjs |
| Kept | with the shared world on the server; by the browser for a world alone | tests/store.mjs, tests/map.mjs |
| Going | "Go" beside a place or player is `/tp` | tests/map.mjs |
| `/home who`, Home | to one's bed, or the start of the world if there is none; health, hunger and things stay | going home |

Gaps: caves are not shown. World files hold neither the map nor the places. Another browser starts with an empty map.
