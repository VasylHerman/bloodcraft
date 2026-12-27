# Terrain

| Behaviour | Value | Confidence | Test |
|---|---|---|---|
| Chunk 16x16, sections 16^3 | height 128, constant `world.H` (more needs wider `y` bits in `Grid`) | brief | codec round trips |
| Generation depends only on seed and chunk | byte-identical across instances, order, native and wasm | requirement | golden terrain hash, `tests/wasm.mjs` |
| Sea level | 62 | recalled | - |
| Height, biomes | gradient noise: continents, hills, ridges; temperature and wetness pick plains, forest, desert, snowy, mountains | guess | - |
| Caves | where two 3D noise fields are both near zero, sampled every 4 blocks; never opens a lake or sea bed | guess | point cave query agrees |
| Ores | random walks through stone. Tops: coal 110, iron 64, gold 32, diamond 16 | guess | - |
| Trees | 4-6 log trunk, two wide and two narrow leaf layers, from a jittered world grid | guess | tree canopies continue |

Gaps: veins are clipped at chunk borders. No lava, structures, rivers or saplings.
