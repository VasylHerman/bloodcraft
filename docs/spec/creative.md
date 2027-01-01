# Creative mode

Written before the code, from memory; no page was read.

| Behaviour | Value | Confidence | Test |
|---|---|---|---|
| Switching | `/gamemode creative` or `/gamemode survival`, for oneself or another; anybody may | recalled / our own | creative keeps its own things |
| Things | each mode has its own slots and armour; the others wait untouched, also in saves | our own | creative keeps its own things |
| Health and hunger | stand still in creative, and go on from there in survival | our own | nothing hurts in creative |
| Harm | none from falls, water, cactus, mobs, players or arrows; `/kill` still works and nothing is dropped | recalled / our own | nothing hurts in creative |
| Mobs | take no notice; arrows and blows of others pass through | recalled / our own | mobs leave creative players alone |
| Flying | jump pressed again within 7 ticks starts or stops it; touching the ground stops it | recalled | flying |
| Flying speed | 0.05 a tick gained, doubled when sprinting, times 0.91: about 10.9 and 21.8 m/s | recalled | flying |
| Up and down | jump and sneak, 0.15 a tick gained, times 0.6; no higher than y 250 | recalled / our own | flying |
| Water and ladders | do not slow or carry a flyer | recalled | flying |
| Breaking | at once, then every 5 ticks while held; leaves nothing, but chests and furnaces spill | recalled | breaking and placing are free |
| Bedrock | cannot be broken, so nobody falls out of the world | our own, the original lets it | breaking and placing are free |
| Using | blocks, buckets, eggs, seeds, tools and bows are not used up; a bow needs no arrow, and its arrows cannot be picked up | recalled | breaking and placing are free |
| The list | every item, with search. Click: a full stack into the hand, or throws away what the hand holds; right click: one; shift click or a tap: a full stack into the bar | recalled / our own | the list gives what exists, tests/creative.mjs |

Gaps: no pick-block button, no instant kill, no saved bars. Others do not see that somebody is flying, only that they are in the air.
