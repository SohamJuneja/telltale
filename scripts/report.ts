import { countLayers } from '../src/layers.ts';
import { makeTip, PRESETS } from '../src/tip.ts';
import { compareDesigns } from '../src/wear.ts';

const tip = makeTip();
const total = tip.solid.volume();

console.log(`Part volumes, stickD ${tip.params.stickD} mm`);
for (const name of ['red', 'yellow', 'black', 'solid'] as const) {
  const v = tip[name].volume();
  console.log(`${name.padEnd(7)}${v.toFixed(1).padStart(10)} mm3${((100 * v) / total).toFixed(2).padStart(8)}%`);
}

console.log('\nRubber left when red first shows (mm)');
console.log('t (deg)    flat  curved');
for (const row of compareDesigns(Array.from({ length: 11 }, (_, i) => i * 2))) {
  console.log(
    String(row.tiltDeg).padStart(7) + row.flat.toFixed(3).padStart(8) + row.curved.toFixed(3).padStart(8),
  );
}

console.log('\nColors in each 0.2 mm layer');
console.log('preset         layers  2 colors  3 colors  fewest swaps on one nozzle');
for (const [name, params] of Object.entries(PRESETS)) {
  const c = countLayers(makeTip(params), 0.2);
  console.log(
    name.padEnd(13) + [[c.total, 8], [c.two, 10], [c.three, 10], [c.swaps, 28]].map(([v, w]) => String(v).padStart(w!)).join(''),
  );
}
