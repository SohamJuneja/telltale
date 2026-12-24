import type { Solid } from './kernel.ts';
import type { TipParams } from './shape.ts';

export { compareDesigns, makeFlatRed, type WearRow } from './designs.ts';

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

/** Level at which the plane reaches the stick, on its bottom edge at +x. */
function stickLevel(tiltDeg: number, p: TipParams): number {
  const [nx, , nz] = planeNormal(tiltDeg);
  return (p.stickD / 2) * nx + p.floor * nz;
}

/** Shortest distance from the plane to the stick (0 once it reaches it). */
export function rubberLeft(level: number, tiltDeg: number, p: TipParams): number {
  return Math.max(0, stickLevel(tiltDeg, p) - level);
}

/** Plane level for a wear amount: 0 just touches a new tip, 1 reaches the stick. */
export function wearLevel(wear: number, tiltDeg: number, p: TipParams): number {
  const [nx] = planeNormal(tiltDeg);
  const start = (p.stickD / 2 + p.flare) * nx;
  return start + wear * (stickLevel(tiltDeg, p) - start);
}

/** Curved layers follow the stick. Flat layers have the same depth under it. */
export type Design = 'curved' | 'flat';
export type WearStatus = 'good' | 'soon' | 'now';

export const STATUS_TEXT: Record<WearStatus, string> = {
  good: 'Good',
  soon: 'Change it soon',
  now: 'Change it now',
};

/** Rubber left when a layer that starts d mm under the stick first shows. */
export function showsAt(d: number, tiltDeg: number, p: TipParams, design: Design): number {
  if (design === 'curved') return d;
  const t = (tiltDeg * Math.PI) / 180;
  return d * Math.cos(t) + p.flare * Math.sin(t);
}

/** Absorbs floating point noise, so exactly 4 mm left counts as 4 mm. */
const EPSILON = 1e-9;

export function wearStatus(
  left: number,
  tiltDeg: number,
  p: TipParams,
  design: Design = 'curved',
): WearStatus {
  if (left <= showsAt(p.redAt, tiltDeg, p, design) + EPSILON) return 'now';
  if (left <= showsAt(p.yellowAt, tiltDeg, p, design) + EPSILON) return 'soon';
  return 'good';
}

/**
 * One decimal, rounded up. The number then reads 5.5 or 4.0 only once the
 * status has changed, so the two never disagree.
 */
export function formatRubber(left: number): string {
  return (Math.ceil(left * 10 - 1e-6) / 10 || 0).toFixed(1);
}

/** Rubber left when wear at this tilt first reaches the red body. */
export function rubberLeftAtRed(red: Solid, tiltDeg: number, p: TipParams): number {
  return rubberLeft(firstContactLevel(red, tiltDeg), tiltDeg, p);
}
