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

Gaps: currents do not push entities; there is no bucket, so sources cannot be moved.
