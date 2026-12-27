# Skeletons, bows and arrows

Written before the code, from memory; no page was read.

| Behaviour | Value | Confidence | Test |
|---|---|---|---|
| Skeleton | 20 health, 0.6 x 1.99, burns by day like a zombie, appears where zombies do | recalled | skeletons shoot from a distance |
| Share | 1 attempt in 3, at most 4 of the 12 night mobs near a player | guess | - |
| Aim | within 15 blocks with nothing solid between; backs away inside 5 | recalled / guess | skeletons shoot from a distance |
| Pace | 1 s to draw on sight, then every 2 s | recalled / guess | skeletons shoot from a distance |
| Its arrows | speed 1.6, aimed for the drop at that distance, spread up to 0.1 per axis | recalled / guess | - |
| Loot | 0 to 2 arrows; a worn bow 85 times in 1000 | recalled | skeletons drop arrows |
| Drawing | power (t^2 + 2t) / 3 for t seconds, at most 1; below 0.1 nothing flies | recalled | the bow shoots arrows |
| Player's arrows | speed 3 * power | recalled | the bow shoots arrows |
| Flight | each tick moves, then speed * 0.99 (0.6 in water), then 0.05 down | recalled | arrows fly and stick |
| Damage | ceil(2 * speed); at full draw plus 0 to half of that and 1 more | recalled | the bow shoots arrows |
| Sticking | stays 1200 ticks; falls when its block goes; only a player's own kind can be picked up | recalled | arrows fly and stick |
| Bow | 384 shots | recalled | - |

Gaps: bows and arrows cannot be crafted, they only come from skeletons. Skeletons drop no bones, do not
circle and carry unlimited arrows. Arrows pass through mobs of the same side, and players' arrows through other
players. Drawing does not slow walking. Arrows in the air or stuck in a block are not saved.
