# Talking

Written before the code. Our own design; the original game has no voice.

| Behaviour | Value | Test |
|---|---|---|
| Talking | hold V, or Talk on a phone; the microphone is silent at all other times | tests/voice.mjs |
| Off at first | nothing is sent or heard until a player ticks "Voice chat"; the browser remembers the choice | tests/voice.mjs |
| Who talks | a mark on the name over the head, and a line on the screen, also for oneself | tests/voice.mjs |
| Muting | a button per player in the menu; kept by this browser, also when they leave and return | tests/voice.mjs |
| No microphone | one can still listen, and is told so | - |
| Letting go | opening the menu, chat or a chest, dying or leaving the window stops talking | tests/voice.mjs |
| Loudness | the same at any distance | - |

## How it travels

| Part | Value | Test |
|---|---|---|
| Sound | WebRTC, one link per pair of players, never through the game server | tests/voice.mjs |
| Relay | Cloudflare TURN. Pages use nothing but the relay, so players do not learn each other's addresses | needs the real relay |
| Relay login | made by the server, good for a day, a new one each hour, given only to players in a world who turn voice on | needs the real relay |
| Set-up messages | passed on by the game server within one world, at most 8 KB, only between players with voice on | tests/server.mjs |
| Who calls | the one who turned voice on later | tests/voice.mjs |
| Lost link | the caller tries again after 5 s; a lost game connection sets up everything again | - |
| Storage | nothing is recorded, by page or server | - |

`TURN_KEY_ID` and `TURN_KEY_API_TOKEN` in `server/.env` turn voice on; without them the page does not show it.
`VOICE_DIRECT=1` links browsers without a relay. It is for tests: it shows addresses.
