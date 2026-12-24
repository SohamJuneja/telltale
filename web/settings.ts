import { PRESETS } from '../src/shape.ts';

export type PresetName = keyof typeof PRESETS;

export const SIZE = { min: 10, max: 30 } as const;
export const ANGLE = { min: 0, max: 20 } as const;

export interface Settings {
  preset: PresetName;
  /** Stick diameter in mm. */
  size: number;
  /** 0 is new, 100 is worn down to the stick. */
  wear: number;
  /** Walking angle in degrees. */
  angle: number;
  cut: boolean;
  compare: boolean;
}

export const clamp = (v: number, min: number, max: number): number => Math.min(max, Math.max(min, v));

/** Read ?preset=hikingPole&size=12&wear=80&angle=10&cut=1&compare=1 */
export function readSettings(search: string): Settings {
  const q = new URLSearchParams(search);
  const number = (key: string, fallback: number, min: number, max: number): number => {
    const text = q.get(key);
    const value = text === null || text.trim() === '' ? NaN : Number(text);
    return Number.isFinite(value) ? clamp(value, min, max) : fallback;
  };
  const name = q.get('preset') ?? '';
  const preset = Object.hasOwn(PRESETS, name) ? (name as PresetName) : 'walkingStick';
  return {
    preset,
    size: number('size', PRESETS[preset].stickD, SIZE.min, SIZE.max),
    wear: number('wear', 0, 0, 100),
    angle: number('angle', 10, ANGLE.min, ANGLE.max),
    cut: q.get('cut') === '1',
    compare: q.get('compare') === '1',
  };
}

export function writeSettings(s: Settings): string {
  const q = new URLSearchParams({ preset: s.preset });
  if (s.size !== PRESETS[s.preset].stickD) q.set('size', String(s.size));
  q.set('wear', String(s.wear));
  q.set('angle', String(s.angle));
  if (s.cut) q.set('cut', '1');
  if (s.compare) q.set('compare', '1');
  return `?${q}`;
}
