# Player movement

Sources: mcpk.wiki "Vertical Movement Formulas", "Horizontal Movement Formulas"; wiki "Hunger".
Units are blocks and ticks (20 per second).

| Behaviour | Value | Confidence | Test |
|---|---|---|---|
| Box, eye | 0.6 x 1.8, eye 1.62 | brief | - |
| Order per tick | accelerate, move, then drag | documented | - |
| Vertical | jump sets 0.42; after moving `v = (v - 0.08) * 0.98` | documented | jump apex, fall distance |
| Jump apex | 1.252 blocks | documented | jump apex |
| Terminal speed | 3.92 per tick | documented | fall distance |
| Ground | `v = v * 0.546 + 0.1 * m` (slipperiness 0.6 * 0.91) | documented | walking speed |
| Air | `v = v * 0.91 + 0.02 * m` | documented | - |
| `m` | 0.98 walk (recalled), * 1.3 sprint, * 0.3 sneak | documented | walking speed |
| Speeds | walk 4.317, sprint 5.612, sneak 1.295 m/s | derived | walking speed |
| Sprint jump | +0.2 along facing | documented | - |
| Auto-Jump | a setting, on by default on touch screens: a normal jump when walking on the ground into something one block high with room above; not when sneaking, in water, on a ladder, along a wall, or at a fence | recalled; distance 0.45 is a guess | auto-jump climbs one block, tests/touch.mjs |
| Sneaking | cannot step off an edge | brief | sneaking stops at edges |
| Water | drag 0.8, gravity 0.02, swim up 0.04, move 0.02 | recalled | swimming floats |
| Fall damage | `ceil(distance - 3)`, none in water | recalled | fall damage |
| Air supply | 300 ticks, then 2 damage per second | recalled | drowning |
| Reach | 4.5 blocks, 3 for mobs | brief / recalled | raycast |

Hunger: exhaustion 4 costs 1 saturation, or 1 hunger when saturation is 0. Costs: sprint 0.1/m, swim
0.01/m, jump 0.05, sprint jump 0.2, break 0.005, attack 0.1, damage 0.1, regeneration 6 per health.
Regeneration: 1 health per 80 ticks at hunger >= 18; at hunger 20 with saturation, every 10 ticks.
Starvation: 1 per 80 ticks at hunger 0, down to 1 health. No sprinting at hunger <= 6. (documented)

Gap: the box stays 1.8 high while sneaking.
