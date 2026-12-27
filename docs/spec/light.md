# Light

Source: wiki "Light".

| Behaviour | Value | Confidence | Test |
|---|---|---|---|
| Levels | 0-15, separate sky and block light | documented | - |
| Falloff | 1 per block of taxicab distance | documented | torch light falls off |
| Sky light | 15 straight down through clear blocks, 1 less sideways or up | documented | sky light is full |
| Water, leaves | cost 1 sky level going down, no effect on block light | documented | sky light is full |
| Emission | torch 14, lit furnace 13 | documented | torch light |
| Removal | leaves exactly what a fresh flood gives | requirement | light removal leaves no residue |
| Darkening | sky minus 0 by day and 11 by night: 15 from tick 23961 to 12040, 4 from 13670 to 22330 | documented; linear in between is a guess | day length |
| Brightness | `0.24 + 0.76 * 0.87^(15 - level)`, tuned so nights are playable | guess | - |

Smooth light and occlusion: each face corner averages the four cells in front of it; occlusion is
`3 - (side + side + corner)`, or 0 when both sides are solid (guess, a widely described method).
