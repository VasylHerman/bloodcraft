# Mobs and combat

| Behaviour | Value | Confidence | Test |
|---|---|---|---|
| Pig | 10 health, 0.9 x 0.9, drops 1-3 pork, flees when hit | recalled | - |
| Sheep | 8 health, 0.9 x 1.3, drops 1 wool and 1-2 raw mutton, flees when hit; spawns like pigs | recalled | sheep drop wool |
| Zombie | 20 health, 0.6 x 1.95, 3 damage per second in reach, burns by day under open sky | recalled | zombie reaches the player |
| Zombie spawning | block light 0 and internal sky light <= 7 | documented (wiki "Light") | zombies avoid light |
| Skeleton | see bows.md | | |
| Spider | 16 health, 1.4 x 0.9, 2 damage per second within 1.9 blocks; appears where zombies do | recalled / guess | spiders climb walls |
| Spider's temper | hunts where the internal light is 11 or less, or once hit; in brighter light gives up at 1 in 100 a tick; does not burn | recalled | spiders are calm by day |
| Spider's way | straight at the player, up walls at 0.2 a tick; leaps from 2 to 4 blocks, 1 in 5 a tick | recalled | spiders climb walls |
| Spider loot | 0 to 2 string | recalled | spiders and chickens drop things |
| Chicken | 4 health, 0.4 x 0.7, falls slowly (speed * 0.6 a tick); spawns like pigs | recalled | chickens fall slowly |
| Chicken loot | 1 raw chicken, 0 to 2 feathers | recalled | spiders and chickens drop things |
| Pig spawning | grass, light >= 9 | recalled | - |
| Distance | spawn 24+ blocks away; despawn over 72 at once, over 32 at random | recalled / guess | - |
| Caps | 12 night mobs, of them 4 skeletons and 3 spiders; 8 pigs, 8 sheep, 8 chickens | guess | - |
| Speeds | zombie 2.3 m/s, spider 3.0, pig 1.3, fleeing pig 2.6 | guess | - |
| Path finding | A* over walkable cells, one block up, three down, 400 nodes | guess | path goes round a wall |
| Attack charge | damage * (0.2 + 0.8 * charge^2); full after 5 ticks bare, 13 sword, 20 axe | recalled | - |
| Critical | x1.5 while falling | recalled | - |
| Knockback | 0.4 away, up to 0.4 up | recalled | - |
| Immunity | 10 ticks after a hit | recalled | - |
| Zombie groan | when it starts chasing within 18 blocks, then every 3-5 s; heard to 24 blocks | guess | zombies are heard coming |
| Mob steps | one per 1.6 blocks walked, heard to 16 blocks | guess | zombies are heard coming |
| Direction | sounds pan left and right of the view | guess | sounds pan |

| Saving | position, facing, health of mobs; stack, age, pickup delay of dropped items | our own | mobs and drops survive a save |

Feeding, young and shearing are in animals.md.

Gaps: sheep are all white. Speed, panic and paths of mobs are not saved. Spiders have no eyes that
glow, drop no eyes and never carry riders. Chickens lay no eggs.
