import type { Solid } from './kernel.ts';
import { makeTip, resolveParams, revolve, type TipParams } from './tip.ts';

/**
 * Wear is a plane tilted by t degrees that rises from the floor and removes
 * everything below it. The tilt leans toward +x; the tip is round, so the
 * direction does not matter. The plane's upward normal is (-sin t, 0, cos t),
 * and "level" is its signed distance from the origin along that normal.
 */
export function planeNormal(tiltDeg: number): [number, number, number] {
  const t = (tiltDeg * Math.PI) / 180;
  return [-Math.sin(t), 0, Math.cos(t)];
}

/** Level at which the rising plane first touches a body, read from its mesh. */
export function firstContactLevel(body: Solid, tiltDeg: number): number {
  const [nx, ny, nz] = planeNormal(tiltDeg);
  const { vertProperties, numProp } = body.getMesh();
  let level = Infinity;
  for (let i = 0; i < vertProperties.length; i += numProp) {
    const x = vertProperties[i]!;
    const y = vertProperties[i + 1]!;
    const z = vertProperties[i + 2]!;
    level = Math.min(level, x * nx + y * ny + z * nz);
  }
  return level;
}

/** Shortest distance from the plane to the stick (0 once it reaches it). */
export function rubberLeft(level: number, tiltDeg: number, p: TipParams): number {
  // The point of the stick nearest the plane is on its bottom edge at +x.
  const [nx, , nz] = planeNormal(tiltDeg);
  return Math.max(0, (p.stickD / 2) * nx + p.floor * nz - level);
}

/** A flat red slab, z = floor - redAt to z = floor, across the full width. */
export function makeFlatRed(overrides: Partial<TipParams> = {}): Solid {
  const p = resolveParams(overrides);
  const r = p.stickD / 2 + p.flare;
  const bottom = p.floor - p.redAt;
  return revolve([[0, bottom], [r, bottom], [r, p.floor], [0, p.floor]]);
}

/** Rubber left when wear at this tilt first reaches the red body. */
export function rubberLeftAtRed(red: Solid, tiltDeg: number, p: TipParams): number {
  return rubberLeft(firstContactLevel(red, tiltDeg), tiltDeg, p);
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
