# Water

Source: wiki "Water".

| Behaviour | Value | Confidence | Test |
|---|---|---|---|
| Spread | 7 blocks from a source on flat ground | documented | water spreads 7 blocks |
| Rate | one step per 5 ticks | documented | water spreads 7 blocks |
| Down first | an open cell below fills with falling water, and only then does it spread sideways | documented | water falls |
| Slope search | flows only toward the nearest drop within 4 blocks | documented | water prefers a drop |
| New source | two source neighbours over a solid block or a source | documented | infinite source |
| Drain | flowing water recedes when its source goes | recalled | water drains |
| Current | each water cell points to lower water beside it, or to water one below an open side | recalled | flowing water carries things |
| Push | the cells a body touches, summed, made unit length, times 0.014 per tick: about 1.4 m/s with the 0.8 drag | recalled | flowing water carries things |
| Bucket | takes a source block only, looking through flowing water; pours a source into the clicked cell or beside it | recalled | buckets move water |

Gaps: falling water does not drag bodies down. Dropped items use the same 0.8 drag in water (guess).
