import type { Tip } from './tip.ts';

export interface LayerCount {
  total: number;
  /** Layers that contain exactly two colors. */
  two: number;
  /** Layers that contain all three colors. */
  three: number;
  /** Fewest filament changes for one tip on a printer with a single nozzle. */
  swaps: number;
}

/**
 * Count the colors in each print layer, from the real part meshes. Every part is
 * one connected piece, so it is in each layer between its lowest and highest
 * point. A layer counts a color even if the part fills only some of its height.
 */
export function countLayers(tip: Tip, layerHeight: number): LayerCount {
  const ranges = [tip.black, tip.yellow, tip.red].map((part) => {
    const { min, max } = part.boundingBox();
    return [min[2], max[2]] as const;
  });
  const count: LayerCount = { total: Math.ceil(tip.params.height / layerHeight - 1e-9), two: 0, three: 0, swaps: 0 };
  for (let i = 0; i < count.total; i++) {
    const bottom = i * layerHeight;
    const inLayer = ([low, high]: readonly [number, number]) =>
      Math.min(high, bottom + layerHeight) - Math.max(low, bottom) > 1e-6;
    const colors = ranges.filter(inLayer).length;
    if (colors === 2) count.two++;
    if (colors === 3) count.three++;
    // Starting each layer with the color that ended the last one saves a change.
    count.swaps += Math.max(0, colors - 1);
  }
  return count;
}
