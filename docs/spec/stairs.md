# Stairs and slabs

Written before the code, from memory of how they behave; no page was read. The corner rule is worked out from
geometry, so that tall parts always meet.

| Behaviour | Value | Confidence | Test |
|---|---|---|---|
| Materials | planks, cobblestone, stone; hardness, tool and sound of the full block | recalled | slabs and stairs are made and give themselves back |
| Recipes | three in a row give 6 slabs; a flight of six gives 4 stairs, either way round | recalled | slabs and stairs are made and give themselves back |
| Fuel | wooden stairs burn 300 ticks, wooden slabs 150 | recalled | slabs and stairs are made and give themselves back |
| Slab | half a cell: on the floor when put on top of something, at the top when put under, otherwise by where the side is clicked | recalled | slabs go where they are aimed |
| Double slab | a second one on the open side fills the cell; gives 2 back | recalled | two slabs make a block |
| Stairs | half a cell plus a tall half away from the player; upside down as slabs go to the top | recalled | stairs face the player |
| Outer corner | with stairs turned sideways behind its tall side, only the quarter towards both tall sides stays tall; not when the same stairs go on past the corner | derived | corners join |
| Inner corner | with stairs turned sideways in front, the quarter they touch is tall too; not when the same stairs go on past it | derived | corners join |
| Walking up | on the ground, up to 0.6 without a jump, players and mobs alike; items do not | recalled | walking up stairs needs no jump |
| Auto-Jump | does not hop where a step will do | our own choice | walking up stairs needs no jump |
| Mobs | paths go over low slabs and up stairs, and stop at high slabs and upside-down stairs | recalled | mobs climb stairs |
| Light | stops at the sides that are full: the flat side of a slab, the flat and the back side of stairs | recalled | roofs of stairs keep light out, light removal leaves no residue |
| Holding | the flat top of high slabs and upside-down stairs holds torches, doors and beds | recalled | slabs go where they are aimed |

Gaps: corners stop light as straight stairs do. Fences do not join stairs, and torches and ladders do not stick to
them. Nothing spawns on slabs, high ones included. Water does not share a cell with them. A cell of its own height
is lit evenly, without soft corners. The selection outline and the cracks are a full block for stairs.
