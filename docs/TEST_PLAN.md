# Test plan: the first week with a real U1

Nothing here has been done yet. Every result says "not measured yet" until there is a real number to put there.

## Rules

- **No person walks on a test tip.** Not at any point in this plan.
- Write down every result, including failures.
- Do not change a pass limit after seeing the result.
- For each print, record the filament brand, the profile, the file and the date.

All tips are the 19 mm walking stick size, in 0.2 mm layers. Before each new print file is used, run `npm run gcode -- file.gcode`. It must report no sparse infill.

## Day 1: print one tip

**Question:** do three TPU heads feed without jams?

1. Load black, yellow and red TPU on toolheads 1, 2 and 3.
2. Print one tip. Watch the layers between 3.4 and 9 mm. That is where the colours share a layer.
3. Cut the tip in half. Look for gaps, holes and colours in the wrong place.

**Pass:** the print finishes with no jam. The cut face is solid, and all three colours are where they should be.

| Check | Result |
|---|---|
| Jams or failed feeds | not measured yet |
| Print time | not measured yet |
| Holes in the cut face | not measured yet |
| Colours in the right place | not measured yet |
| Fit on a 19 mm stick | not measured yet |

## Day 2: sand tips at an angle

**Question:** does red show at the same rubber thickness at every angle?

1. Print nine tips, three for each angle.
2. Hold the tip on a 19 mm rod in a jig, at 0, 10 or 20 degrees from upright.
3. Sand it on a flat surface. Stop and look often. Stop for good when red first shows.
4. Cut the tip in half along the direction it leans.
5. Measure the shortest distance from the sanded face to the bottom corner of the hole. Use calipers.

**Pass:** 4.0 mm, plus or minus 0.4 mm, for every tip.

| Angle | Tip 1 | Tip 2 | Tip 3 |
|---:|---|---|---|
| 0° | not measured yet | not measured yet | not measured yet |
| 10° | not measured yet | not measured yet | not measured yet |
| 20° | not measured yet | not measured yet | not measured yet |

## Day 3: pull test

**Question:** how strong is the bond between colours?

1. Print three kinds of flat strip: one colour, black joined to yellow, and yellow joined to red. The join is in the middle.
2. Use the same settings as the tip. Make five of each kind.
3. Pull each strip until it breaks. Use a hanging scale.
4. Record the force, and where it broke.

**Pass:** no limit is set. We do not know yet how strong the bond needs to be. Report the two-colour strength as a percentage of the one-colour strength.

| Strip | Average force at break | Where it broke |
|---|---|---|
| One colour | not measured yet | not measured yet |
| Black to yellow | not measured yet | not measured yet |
| Yellow to red | not measured yet | not measured yet |

## Day 4: grip

**Question:** does it grip as well as a shop-bought tip?

1. Fix a floor tile to a board that tilts.
2. Put the tip under a frame with a weight on it. Use the same frame and weight every time.
3. Raise the board slowly. Record the angle where the tip starts to slide.
4. Do this ten times for each tip, on dry tile and on wet tile.
5. Test a new Telltale tip, one worn to red, and a new shop-bought tip.

A weight does the work. No person stands or walks on it.

**Pass:** on dry tile and on wet tile, the average slide angle is at least as high as for the shop-bought tip.

| Tip | Dry tile | Wet tile |
|---|---|---|
| Telltale, new | not measured yet | not measured yet |
| Telltale, worn to red | not measured yet | not measured yet |
| Shop-bought, new | not measured yet | not measured yet |

A pass here does not make the tip safe to walk on. It only means that more testing is worth doing.

## Days 5 to 7: fix, reprint, publish

1. List everything that failed.
2. Fix the worst problem first. Change one thing at a time.
3. Print again and repeat the test that failed.
4. Publish all data in this repository: numbers, photos, print files and settings. Include the failures.
5. Update the README so it says only what was measured.

| Problem | Change | Result after the change |
|---|---|---|
| not measured yet | not measured yet | not measured yet |
