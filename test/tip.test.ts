import { describe, expect, it } from 'vitest';
import { Manifold, type Solid } from '../src/kernel.ts';
import {
  distanceToStick,
  makeTip,
  outerProfile,
  PRESETS,
  resolveParams,
  revolve,
  type TipParams,
} from '../src/tip.ts';
import { firstContactLevel, makeFlatRed, planeNormal, rubberLeftAtRed } from '../src/wear.ts';

const TILTS = Array.from({ length: 11 }, (_, i) => i * 2);

/**
 * Smallest distance from a body to the space outside the tip. The bore is
 * filled in, so it does not count as outside. A result of 0 means the body
 * shows on the outside.
 */
function depthBelowSurface(body: Solid, p: TipParams): number {
  const filled = revolve([[0, 0], ...outerProfile(p), [0, p.height]]);
  const size = p.stickD + 2 * p.flare + 40;
  const outside = Manifold.cube([size, size, p.height + 40], true)
    .translate([0, 0, p.height / 2])
    .subtract(filled);
  return body.minGap(outside, 10);
}

/** Volume of z < floor, D <= d, by exact integration. */
function offsetVolume(d: number, p: TipParams): number {
  const b = p.stickD / 2;
  return Math.PI * (b * b * d + (Math.PI * b * d * d) / 2 + (2 * d ** 3) / 3);
}

// The default size, the three test 6 sizes, and every preset. Cases with the
// same parameters are merged so that no size is tested twice.
const cases = new Map<string, { label: string; params: TipParams }>();
for (const [name, overrides] of [
  ['default', {}],
  ['test 6', { stickD: 16 }],
  ['test 6', { stickD: 22 }],
  ['test 6', { stickD: 25 }],
  ...Object.entries(PRESETS),
] as [string, Partial<TipParams>][]) {
  const params = resolveParams(overrides);
  const key = JSON.stringify(params);
  const label = cases.get(key)?.label;
  cases.set(key, { label: label ? `${label}, ${name}` : name, params });
}

describe.each([...cases.values()])('stickD $params.stickD ($label)', ({ params }) => {
  const tip = makeTip(params);
  const p = tip.params;
  const parts = { red: tip.red, yellow: tip.yellow, black: tip.black };

  it('1. every part is a valid manifold with volume > 0', () => {
    for (const part of Object.values(parts)) {
      expect(part.status()).toBe('NoError');
      expect(part.isEmpty()).toBe(false);
      expect(part.volume()).toBeGreaterThan(0);
      expect(part.decompose()).toHaveLength(1);
    }
  });

  it('2. parts do not overlap and sum to the solid within 0.1%', () => {
    const { red, yellow, black } = parts;
    for (const [a, b] of [[red, yellow], [red, black], [yellow, black]] as const) {
      expect(Math.abs(a.intersect(b).volume())).toBeLessThan(1e-3);
    }
    const sum = red.volume() + yellow.volume() + black.volume();
    const whole = tip.solid.volume();
    expect(Math.abs(sum - whole) / whole).toBeLessThan(0.001);
  });

  it('2b. red and yellow match the exact offset volumes within 0.1%', () => {
    const red = offsetVolume(p.redAt, p);
    const yellow = offsetVolume(p.yellowAt, p) - red;
    expect(Math.abs(parts.red.volume() - red) / red).toBeLessThan(0.001);
    expect(Math.abs(parts.yellow.volume() - yellow) / yellow).toBeLessThan(0.001);
  });

  it('2c. every red and yellow vertex respects D(p) and z <= floor', () => {
    const range = (body: Solid) => {
      const { vertProperties: v, numProp } = body.getMesh();
      let min = Infinity;
      let max = -Infinity;
      let top = -Infinity;
      for (let i = 0; i < v.length; i += numProp) {
        const d = distanceToStick(Math.hypot(v[i]!, v[i + 1]!), v[i + 2]!, p);
        min = Math.min(min, d);
        max = Math.max(max, d);
        top = Math.max(top, v[i + 2]!);
      }
      return { min, max, top };
    };
    const red = range(parts.red);
    const yellow = range(parts.yellow);
    expect(red.max).toBeCloseTo(p.redAt, 3);
    expect(yellow.min).toBeCloseTo(p.redAt, 3);
    expect(yellow.max).toBeCloseTo(p.yellowAt, 3);
    expect(red.top).toBeCloseTo(p.floor, 4);
    expect(yellow.top).toBeCloseTo(p.floor, 4);
  });

  it('3a. no red shows on the outside when new', () => {
    expect(depthBelowSurface(parts.red, p)).toBeGreaterThan(0.01);
  });

  it('3b. no yellow shows on the outside when new', () => {
    expect(depthBelowSurface(parts.yellow, p)).toBeGreaterThan(0.01);
  });

  // Control: the check must catch a body that does show, like the flat slab.
  it('3c. the check for test 3 catches a flat slab', () => {
    expect(depthBelowSurface(makeFlatRed(p), p)).toBeLessThan(1e-6);
  });

  it.each(TILTS)('4. curved gives redAt within 0.1 mm at t=%d', (t) => {
    expect(Math.abs(rubberLeftAtRed(parts.red, t, p) - p.redAt)).toBeLessThanOrEqual(0.1);
  });

  it.each([0, 10, 20])('4b. cutting the real mesh first exposes red there, t=%d', (t) => {
    const level = firstContactLevel(parts.red, t);
    const whole = parts.red.volume();
    const worn = (at: number) => parts.red.trimByPlane(planeNormal(t), at).volume();
    expect(Math.abs(whole - worn(level - 0.01))).toBeLessThan(1e-6);
    expect(whole - worn(level + 0.05)).toBeGreaterThan(1e-4);
  });
});

describe('flat slab, default size', () => {
  const p = makeTip().params;
  const flat = makeFlatRed(p);
  it.each(TILTS)('5. flat matches redAt*cos(t) + flare*sin(t) at t=%d', (t) => {
    const a = (t * Math.PI) / 180;
    const expected = p.redAt * Math.cos(a) + p.flare * Math.sin(a);
    expect(Math.abs(rubberLeftAtRed(flat, t, p) - expected)).toBeLessThanOrEqual(0.1);
  });
});

describe('parameter checks', () => {
  it.each([
    { stickD: 0 },
    { stickD: NaN },
    { redAt: 6 },
    { yellowAt: 9 },
    { flare: 5 },
    { floor: 22 },
    { height: 20 },
  ])('rejects %o', (bad) => {
    expect(() => makeTip(bad)).toThrow(RangeError);
  });
});
