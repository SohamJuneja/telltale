// Usage: node scripts/export3mf.ts [--preset walkingStick] [--out out/tip.3mf] [--application Telltale]
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { export3mf } from '../src/export3mf.ts';
import { makeTip, PRESETS } from '../src/tip.ts';

const { values } = parseArgs({
  options: {
    preset: { type: 'string', default: 'walkingStick' },
    out: { type: 'string', default: 'out/telltale.3mf' },
    application: { type: 'string', default: 'Telltale' },
  },
});
if (!Object.hasOwn(PRESETS, values.preset)) {
  throw new Error(`Unknown preset ${values.preset}. Use one of: ${Object.keys(PRESETS).join(', ')}`);
}
const params = PRESETS[values.preset as keyof typeof PRESETS];
const bytes = export3mf(makeTip(params), {
  application: values.application,
  name: `Telltale ${values.preset}`,
});
const file = resolve(values.out);
mkdirSync(dirname(file), { recursive: true });
writeFileSync(file, bytes);
console.log(`${file}  ${(bytes.length / 1e6).toFixed(2)} MB`);
