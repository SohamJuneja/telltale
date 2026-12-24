// Loaded on the first click, because this pulls in manifold-3d.
import { export3mf } from '../src/export3mf.ts';
import { makeTip, type TipParams } from '../src/tip.ts';

export function make3mf(params: TipParams): Blob {
  const bytes = export3mf(makeTip(params), { name: `Telltale tip ${params.stickD} mm` });
  return new Blob([bytes as Uint8Array<ArrayBuffer>], { type: 'model/3mf' });
}
