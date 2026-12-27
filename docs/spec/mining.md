# Mining and placing

Source: wiki "Breaking".

Damage per tick is `speed / hardness / 30` if the tool can harvest the block, else `/ 100`.
The block breaks when the sum reaches 1. (documented)

| Behaviour | Value | Confidence | Test |
|---|---|---|---|
| Tool speed | wood 2, stone 4, iron 6, diamond 8, gold 12; 1 with the wrong tool | documented | mining times |
| Penalty | /5 with the head under water, /5 when airborne; they stack | documented | - |
| Pause between blocks | 5 ticks unless the block broke instantly | recalled | - |
| Hardness | stone 1.5, ore 3, furnace 3.5 documented, chest 2.5 recalled; the others recalled | mixed | mining times |
| Placing | every 4 ticks while held; not inside an entity | recalled | - |
| Support | torches, plants and cactus break without a block below; sand and gravel fall | recalled | sand falls |
| Leaves | 1 in 200 drops an apple | recalled | - |

Gaps: falling sand moves cell by cell, not as an entity. Leaves do not decay. Torches only stand on floors.
