// Reads the G-code that Snapmaker Orca writes for the U1.

/** Printed lines that are not part of the tip itself. */
const NOT_TIP = new Set([
  'Prime tower',
  'Custom',
  'Skirt',
  'Brim',
  'Support',
  'Support interface',
  'Support transition',
]);

export interface GcodeReport {
  layers: number;
  /** Times the active toolhead changes after printing starts. */
  toolChanges: number;
  /** Layers of the tip by the number of toolheads that print it. */
  twoTools: number;
  threeOrMoreTools: number;
  /** Lowest and highest z printed in layers that use 2 or more toolheads. */
  sharedRange: { from: number; to: number } | null;
  time: string;
  /** Orca's own totals for each toolhead, prime tower included. */
  filament: { toolhead: number; type: string; mm: number; grams: number }[];
  sparseInfill: { layers: number; toolheads: number[]; filamentMm: number };
}

export function readGcode(text: string): GcodeReport {
  const footer = new Map<string, string>();
  const layers: { top: number; bottom: number; tools: Set<number> }[] = [];
  const sparse = { layers: new Set<number>(), tools: new Set<number>(), mm: 0 };
  let tool = -1;
  let type = 'Custom';
  let toolChanges = 0;

  for (const raw of text.split('\n')) {
    const line = raw.trim();

    if (line.startsWith(';')) {
      if (line === ';LAYER_CHANGE') {
        const bottom = layers.at(-1)?.top ?? 0;
        layers.push({ top: bottom, bottom, tools: new Set() });
      } else if (line.startsWith(';Z:')) {
        const layer = layers.at(-1);
        if (layer) layer.top = Number(line.slice(3));
      } else if (line.startsWith(';TYPE:')) {
        type = line.slice(6);
      } else {
        const setting = /^; ([^=]+?) = (.*)$/.exec(line);
        if (setting) footer.set(setting[1]!, setting[2]!);
      }
      continue;
    }

    const select = /^T(\d+)\b/.exec(line);
    if (select) {
      const next = Number(select[1]);
      if (layers.length > 0 && next !== tool) toolChanges++;
      tool = next;
      continue;
    }

    // Only moves that lay down plastic: X or Y movement with E going forward.
    if (!/^G[123] /.test(line) || NOT_TIP.has(type)) continue;
    const move = line.split(';')[0]!;
    const e = Number(/ E(-?[\d.]+)/.exec(move)?.[1] ?? 0);
    const layer = layers.at(-1);
    if (!layer || !(e > 0) || !/ [XY]-?[\d.]/.test(move)) continue;
    layer.tools.add(tool);
    if (type === 'Sparse infill') {
      sparse.layers.add(layers.length);
      sparse.tools.add(tool);
      sparse.mm += e;
    }
  }

  if (layers.length === 0) throw new Error('No layers found. Is this G-code from Snapmaker Orca?');

  const numbers = (key: string) => (footer.get(key) ?? '').split(',').map(Number);
  const types = (footer.get('filament_type') ?? '').split(';');
  const grams = numbers('filament used [g]');
  const shared = layers.filter((l) => l.tools.size >= 2);
  return {
    layers: layers.length,
    toolChanges,
    twoTools: shared.filter((l) => l.tools.size === 2).length,
    threeOrMoreTools: shared.filter((l) => l.tools.size > 2).length,
    sharedRange: shared.length
      ? { from: Math.min(...shared.map((l) => l.bottom)), to: Math.max(...shared.map((l) => l.top)) }
      : null,
    time: footer.get('estimated printing time (normal mode)') ?? 'not stated',
    filament: numbers('filament used [mm]')
      .map((mm, i) => ({ toolhead: i + 1, type: types[i] ?? '', mm, grams: grams[i] ?? NaN }))
      .filter((f) => f.mm > 0),
    sparseInfill: {
      layers: sparse.layers.size,
      toolheads: [...sparse.tools].sort((a, b) => a - b).map((t) => t + 1),
      filamentMm: sparse.mm,
    },
  };
}
