// Usage: node scripts/gcode-report.ts file.gcode
// Exits with 1 if the tip has sparse infill, and with 2 if the file cannot be read.
import { existsSync, readFileSync } from 'node:fs';
import { readGcode, type GcodeReport } from '../src/gcode.ts';

const file = process.argv[2];
if (!file) {
  console.error('Usage: node scripts/gcode-report.ts file.gcode');
  process.exit(2);
}
if (!existsSync(file)) {
  console.error(`File not found: ${file}`);
  process.exit(2);
}

let r: GcodeReport;
try {
  r = readGcode(readFileSync(file, 'utf8'));
} catch (error) {
  console.error((error as Error).message);
  process.exit(2);
}

const row = (label: string, value: string | number) => console.log(`${label.padEnd(36)}${value}`);
console.log(file);
row('Layers', r.layers);
row('Toolhead changes', r.toolChanges);
row('Tip layers with 2 or more toolheads', r.twoTools + r.threeOrMoreTools);
row('  with 2', r.twoTools);
row('  with 3 or more', r.threeOrMoreTools);
const range = r.sharedRange;
row('Height range of those layers', range ? `${range.from.toFixed(2)} to ${range.to.toFixed(2)} mm` : 'none');
row('Estimated time', r.time);
for (const f of r.filament) {
  row(`Filament, toolhead ${f.toolhead}`, `${f.grams.toFixed(2)} g, ${(f.mm / 1000).toFixed(2)} m ${f.type}`.trim());
}
console.log('  (filament includes the prime tower)');

const s = r.sparseInfill;
if (s.layers > 0) {
  row('Sparse infill in the tip', `YES, in ${s.layers} layers, toolheads ${s.toolheads.join(', ')}`);
  console.error('\nFAIL: the tip is not solid. Worn rubber would show holes.');
  process.exitCode = 1;
} else {
  row('Sparse infill in the tip', 'none');
}
