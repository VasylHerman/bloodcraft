# Farming

Written before the code, from memory; no page was read.

| Behaviour | Value | Confidence | Test |
|---|---|---|---|
| Hoe | 2 of a material over 2 sticks; lasts as long as other tools of its tier | recalled | hoes till |
| Tilling | grass or dirt with air above, not from below; wears the hoe by 1 | recalled | hoes till |
| Water | within 4 blocks sideways, level with the farmland or one above, keeps it wet | recalled | farmland follows water |
| Freshly tilled | wet at once if water is near | guess | hoes till |
| Dry farmland | turns to dirt at a check if nothing grows on it, or at once under a solid block | recalled | farmland follows water |
| Trampling | landing after a fall of f blocks ruins it with chance f - 0.5 | recalled | jumping ruins farmland |
| Seeds | 1 in 8 tall grass | recalled | seeds, wheat and bread |
| Wheat | 8 stages, on farmland only | recalled | wheat ripens |
| Checks | each cell every 1000 to 1730 ticks, 1365 on average | derived from recalled random ticks | - |
| Growth | light 9 or more; chance 1 / (floor(25 / p) + 1) | recalled | wheat ripens |
| `p` | farmland below 2, or 4 wet; each of 8 around +0.25, or +0.75 wet; halved unless planted in rows | recalled | rows grow faster |
| Harvest | ripe: 1 wheat and 1 to 4 seeds; otherwise 1 seed | recalled | seeds, wheat and bread |
| Bread | 3 wheat in a row; 5 hunger, 6 saturation | recalled | seeds, wheat and bread |

Gaps: farmland is a full block high. Only players trample it. No bone meal, no other crops, animals do not
follow wheat. Nothing grows in chunks that are not loaded.
