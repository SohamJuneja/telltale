import { expect, it } from 'vitest';
import { countLayers } from '../src/layers.ts';
import { makeTip, PRESETS } from '../src/tip.ts';

// Yellow starts at z = 3.5, red at z = 5, and both end at z = 9. In 0.2 mm
// layers that is 8 layers with two colors, then 20 layers with three.
it.each(Object.entries(PRESETS))('counts the colors in each 0.2 mm layer of %s', (_name, params) => {
  expect(countLayers(makeTip(params), 0.2)).toEqual({ total: 200, two: 8, three: 20, swaps: 48 });
});
