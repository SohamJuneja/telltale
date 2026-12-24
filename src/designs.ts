import type { Solid } from './kernel.ts';
import { makeTip, resolveParams, revolve, type TipParams } from './tip.ts';
import { rubberLeftAtRed } from './wear.ts';

/** A flat red slab, z = floor - redAt to z = floor, across the full width. */
export function makeFlatRed(overrides: Partial<TipParams> = {}): Solid {
  const p = resolveParams(overrides);
  const r = p.stickD / 2 + p.flare;
  const bottom = p.floor - p.redAt;
  return revolve([[0, bottom], [r, bottom], [r, p.floor], [0, p.floor]]);
}

export interface WearRow {
  tiltDeg: number;
  flat: number;
  curved: number;
}

/** Compare both designs over a list of tilts. */
export function compareDesigns(tilts: number[], overrides: Partial<TipParams> = {}): WearRow[] {
  const { params, red } = makeTip(overrides);
  const flatRed = makeFlatRed(params);
  return tilts.map((tiltDeg) => ({
    tiltDeg,
    flat: rubberLeftAtRed(flatRed, tiltDeg, params),
    curved: rubberLeftAtRed(red, tiltDeg, params),
  }));
}
