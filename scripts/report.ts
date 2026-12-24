import { makeTip } from '../src/tip.ts';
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
