import { Manifold, type Solid } from './kernel.ts';
import { offsetProfile, outerProfile, resolveParams, type Point, type TipParams } from './shape.ts';

export * from './shape.ts';

/** Segments per full turn. */
const SEGMENTS = 256;

export interface Tip {
  params: TipParams;
  /** The whole tip, before it is split. */
  solid: Solid;
  red: Solid;
  yellow: Solid;
  black: Solid;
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
