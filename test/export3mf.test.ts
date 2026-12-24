import { export3mf } from '../src/export3mf.ts';
import { makeTip, PRESETS } from '../src/tip.ts';
import { describe3mf } from './readback.ts';

for (const [name, params] of Object.entries(PRESETS)) {
  describe3mf(`3MF of ${name}`, params, () => export3mf(makeTip(params)));
}
