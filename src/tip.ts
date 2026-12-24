import { Manifold, type Solid } from './kernel.ts';

/** All lengths in mm. z = 0 is the floor. */
export interface TipParams {
  /** Stick diameter. The bore has the same diameter. */
  stickD: number;
  /** Rubber thickness under the stick, so the bore starts at z = floor. */
  floor: number;
  /** How far the base extends past the bore radius. */
  flare: number;
  /** Wall thickness of the straight sleeve. */
  wall: number;
  /** Total height. */
  height: number;
  /** Red fills the zone within this distance of the stick. */
  redAt: number;
  /** Yellow fills the zone from redAt to this distance. */
  yellowAt: number;
}

export const DEFAULTS: Readonly<TipParams> = Object.freeze({
  stickD: 19,
  floor: 9,
  flare: 10,
  wall: 4,
  height: 40,
  redAt: 4,
  yellowAt: 5.5,
});

/**
 * Starting sizes for common uses. These are not standards: measure the real
 * stick, pole or leg and change any value to suit, for example
 * makeTip({ ...PRESETS.hikingPole, stickD: 11.5 }).
 */
export const PRESETS = {
  walkingStick: { ...DEFAULTS, stickD: 19 },
  hikingPole: { ...DEFAULTS, stickD: 12 },
  chairLeg: { ...DEFAULTS, stickD: 25 },
} satisfies Record<string, TipParams>;

/** Height at which the taper from the flared base meets the straight sleeve. */
export const TAPER_TOP = 22;

/** Segments per full turn. */
const SEGMENTS = 256;
/** Segments in each quarter-circle of the offset profile. */
const ARC_SEGMENTS = 32;

/** Profile point as [r, z]. */
export type Point = [number, number];

export interface Tip {
  params: TipParams;
  /** The whole tip, before it is split. */
  solid: Solid;
  red: Solid;
  yellow: Solid;
  black: Solid;
}

export function resolveParams(overrides: Partial<TipParams> = {}): TipParams {
  const p = { ...DEFAULTS, ...overrides };
  for (const [name, value] of Object.entries(p)) {
    if (!Number.isFinite(value) || value <= 0) {
      throw new RangeError(`${name} must be a positive number, got ${value}`);
    }
  }
  if (p.redAt >= p.yellowAt) throw new RangeError('redAt must be less than yellowAt');
  if (p.yellowAt >= p.floor) throw new RangeError('yellowAt must be less than floor');
  if (p.yellowAt >= p.flare) throw new RangeError('yellowAt must be less than flare');
  if (p.floor >= TAPER_TOP) throw new RangeError(`floor must be less than ${TAPER_TOP}`);
  if (p.height <= TAPER_TOP) throw new RangeError(`height must be more than ${TAPER_TOP}`);
  return p;
}

/** D(p): shortest distance from the point (r, z) to the stick. */
export function distanceToStick(r: number, z: number, p: TipParams): number {
  return Math.hypot(Math.max(0, r - p.stickD / 2), Math.max(0, p.floor - z));
}

/** Outer edge of the tip, from the base up to the top. */
export function outerProfile(p: TipParams): Point[] {
  const boreR = p.stickD / 2;
  return [
    [boreR + p.flare, 0],
    [boreR + p.flare, p.floor],
    [boreR + p.wall, TAPER_TOP],
    [boreR + p.wall, p.height],
  ];
}

/**
 * Region with z <= floor and D <= d: flat under the stick, then a true
 * quarter-circle of radius d centered on the stick's bottom edge.
 */
export function offsetProfile(d: number, p: TipParams): Point[] {
  const boreR = p.stickD / 2;
  const arc = Array.from({ length: ARC_SEGMENTS + 1 }, (_, i): Point => {
    const a = (i / ARC_SEGMENTS) * (Math.PI / 2);
    return i === ARC_SEGMENTS
      ? [boreR + d, p.floor]
      : [boreR + d * Math.sin(a), p.floor - d * Math.cos(a)];
  });
  return [[0, p.floor - d], ...arc, [0, p.floor]];
}

/** Revolve a counterclockwise [r, z] profile around the z axis. */
export function revolve(profile: Point[]): Solid {
  return Manifold.revolve([profile], SEGMENTS);
}

export function makeTip(overrides: Partial<TipParams> = {}): Tip {
  const params = resolveParams(overrides);
  const boreR = params.stickD / 2;

  const solid = revolve([
    [0, 0],
    ...outerProfile(params),
    [boreR, params.height],
    [boreR, params.floor],
    [0, params.floor],
  ]);
  const red = revolve(offsetProfile(params.redAt, params));
  const redAndYellow = revolve(offsetProfile(params.yellowAt, params));

  return {
    params,
    solid,
    red,
    yellow: redAndYellow.subtract(red),
    black: solid.subtract(redAndYellow),
  };
}
