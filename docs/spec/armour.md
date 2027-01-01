# Armour

No page was read for this one; everything below is recalled.

| Behaviour | Value | Test |
|---|---|---|
| Pieces | helmet 5, chestplate 8, leggings 7, boots 4 ingots, in the usual shapes | armour recipes |
| Points, head to feet | iron 2 6 5 2, gold 2 5 3 1, diamond 3 8 6 3 | armour softens hits |
| Toughness | 2 per diamond piece, else 0 | armour softens hits |
| Damage left | `d * (1 - min(20, max(p / 5, p - 4 * d / (t + 8))) / 25)` | armour softens hits |
| Counts against | mobs, players, arrows and cactus; not falls, drowning, hunger or the void | armour softens hits |
| Wear | `max(1, d / 4)` per hit on each piece; iron 165 240 225 195, gold 77 112 105 91, diamond 363 528 495 429 | armour wears out |
| Wearing | in its slot, by use with the piece in hand (swaps), or by shift click | armour goes on |
| Death | worn pieces drop too | armour wears out |

Gaps: no leather, chain or netherite. The player is never drawn, so neither is the armour.
