import { describe, expect, it } from 'vitest';
import { PRESETS } from '../src/shape.ts';
import { formatRubber, planeNormal, rubberLeft, STATUS_TEXT, wearLevel, wearStatus } from '../src/wear.ts';

const cases = Object.entries(PRESETS).flatMap(([name, p]) =>
  [0, 10, 20].map((angle) => ({ name, p, angle })),
);

describe.each(cases)('status of $name at $angle degrees', ({ p, angle }) => {
  /** Status with a set amount of rubber left, going through the plane level. */
  const at = (left: number) => {
    const [nx, , nz] = planeNormal(angle);
    const level = (p.stickD / 2) * nx + p.floor * nz - left;
    return STATUS_TEXT[wearStatus(rubberLeft(level, angle, p), angle, p)];
  };

  it('changes at exactly 5.5 mm and 4.0 mm', () => {
    expect(at(5.5 + 1e-6)).toBe('Good');
    expect(at(5.5)).toBe('Change it soon');
    expect(at(4 + 1e-6)).toBe('Change it soon');
    expect(at(4)).toBe('Change it now');
  });

  it('wear runs from a new tip to the stick', () => {
    const t = (angle * Math.PI) / 180;
    const fresh = p.floor * Math.cos(t) + p.flare * Math.sin(t);
    expect(rubberLeft(wearLevel(0, angle, p), angle, p)).toBeCloseTo(fresh, 9);
    expect(rubberLeft(wearLevel(1, angle, p), angle, p)).toBeCloseTo(0, 9);
  });

  it('a flat layer changes at redAt*cos(t) + flare*sin(t)', () => {
    const t = (angle * Math.PI) / 180;
    const red = p.redAt * Math.cos(t) + p.flare * Math.sin(t);
    expect(wearStatus(red, angle, p, 'flat')).toBe('now');
    expect(wearStatus(red + 1e-6, angle, p, 'flat')).toBe('soon');
  });
});

it('the shown number agrees with the status', () => {
  expect([5.501, 5.5, 4.001, 4, 0].map(formatRubber)).toEqual(['5.6', '5.5', '4.1', '4.0', '0.0']);
});
