# Trees: leaf decay and saplings

| Behaviour | Value | Confidence | Test |
|---|---|---|---|
| Leaves stay | a log within 6 steps through leaves | recalled | natural trees never decay |
| Decay | after a nearby block changes, checked 0.5-4 s later; spreads leaf by leaf, 48 checks per tick at most | guess | leaves decay once the trunk is gone |
| Leaf drops | 1 in 20 a sapling, 1 in 200 an apple, broken or decayed | recalled | leaves decay once the trunk is gone |
| Planting | on grass, dirt or snowy grass | recalled | saplings need soil |
| Growth | light 9 or more and a clear column; checked every 10 s, 1 chance in 30 (5 minutes on average) | guess | saplings grow into trees |
| Tree | 4-6 logs, same canopy as generated trees | guess | saplings grow into trees |

Gaps: one kind of tree. Leaf blocks cannot be collected. Decay cut short by leaving can strand a few
leaves across a chunk border until something next to them changes. Trees grow only while loaded.
