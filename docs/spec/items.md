# Items, crafting, furnace

Food values: wiki pages "Apple", "Raw Porkchop", "Rotten Flesh", "Hunger".

| Behaviour | Value | Confidence | Test |
|---|---|---|---|
| Slots | 9 hotbar, 27 storage, 2x2 or 3x3 grid, stacks of 64, tools 1 | recalled | - |
| Shaped recipes | match anywhere in the grid, mirrored too | recalled | recipes |
| Furnace | 200 ticks per item; coal 1600, wood 300, stick 100, wooden tool 200 | recalled | furnace |
| Chest | 8 planks in a ring; 27 slots; drops its contents when broken | recalled | chests |
| Durability | wood 59, stone 131, iron 250, gold 32, diamond 1561 | recalled | tools wear out |
| Bucket | 3 iron in a V; empty ones stack to 16, full ones do not stack | recalled | buckets move water |
| Food | apple 4 / 2.4, raw pork 3 / 1.8, cooked pork 8 / 12.8, rotten flesh 4 / 0.8, raw mutton 2 / 1.2, cooked mutton 6 / 9.6, raw chicken 2 / 1.2, cooked chicken 6 / 7.2 (mutton and chicken recalled), bread in farming.md | documented | eating |
| Eating | 32 ticks | recalled | eating |
| Drops | despawn after 6000 ticks, pick up after 10 (40 if thrown) | recalled | drops |
| Far drops | wait, without ageing, while their chunk is not loaded | recalled | far drops wait |
| Most drops | 512 in a world; a new one then replaces the oldest | our own limit | far drops wait |

Gaps: chests do not join into doubles, and fill the whole block. iron and gold ore drop themselves. Smelting gives no experience. Rotten flesh and raw chicken have no hunger effect.
