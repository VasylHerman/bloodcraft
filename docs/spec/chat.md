# Chat and commands

Written before the code, from memory; no page was read. The words are our own.

## Chat

| Behaviour | Value | Confidence | Test |
|---|---|---|---|
| Opening | T, or / to start a command; a button on a phone | recalled | tests/chat.mjs |
| Keys | Enter sends, Escape closes, arrows bring back earlier lines, Tab completes | recalled | tests/chat.mjs |
| Lines | stay 10 s, all of them show while typing | recalled | tests/chat.mjs |
| Shared worlds | everybody sees `<name> text`, and who joins, leaves or dies | recalled | tests/server.mjs |
| Limits | 200 characters; 5 at once, then 2 a second, the rest is refused | our own | tests/server.mjs |

## Commands

`who` is a player's name, `@s` for yourself or `@a` for everybody, and is yourself if left out. `~` is where you are, `~5` is 5 further.

| Command | Does | Confidence | Test |
|---|---|---|---|
| `/help` | lists the commands | recalled | tests/server.mjs |
| `/time set day, noon, night, midnight or 0-23999`, `/time add ticks`, `/time query` | moves on to that time, never back, so nothing that waits is held up | recalled / our own | orders obey the rules |
| `/give who item count` | at most 6400; what does not fit falls at the feet | recalled | orders obey the rules |
| `/tp who x y z`, `/tp who other` | | recalled | orders obey the rules |
| `/kill who`, `/kill zombie`, `/kill mobs` | a player dies and drops everything; mobs of a kind, or all night mobs, go without loot; looked-after animals are spared | recalled / our own | orders obey the rules |
| `/home who` | see map.md | our own | tests/map.mjs |
| `/summon mob x y z` | up to the world's 128 mobs | recalled | orders obey the rules |
| `/gamemode creative who`, `/gamemode survival who` | see creative.md | recalled | tests/chat.mjs, tests/creative.mjs |
| `/clear who`, `/heal who` | empties all slots; full health and hunger | recalled / our own | orders obey the rules |
| `/seed`, `/list`, `/say text` | | recalled | tests/server.mjs |

Everybody in a shared world may use commands, and the others are told what was done.

Gaps: no weather. `/give` takes our item names, and a few of the usual ones. Two
players may have the same name; commands then mean the first. Deaths do not say what killed. Chat is not kept.
