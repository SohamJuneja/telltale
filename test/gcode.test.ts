import { describe, expect, it } from 'vitest';
import { readGcode } from '../src/gcode.ts';

/** A tiny print in Orca's layout: warm-up, three layers, a prime tower, totals. */
const gcode = (infill: string) => `
;TYPE:Custom
T0
T1
T0
G1 X5 Y5 E9
;LAYER_CHANGE
;Z:0.25
;TYPE:Outer wall
G1 X1 Y0 E.5
;LAYER_CHANGE
;Z:0.45
;TYPE:${infill}
G1 X2 Y0 E.5 ; line
;TYPE:Prime tower
G1 X9 Y9 E1
M104 S90 T0
T1
G1 X8 E1
;TYPE:Inner wall
G1 E1.5 F1200
G1 X3 Y1 E.25
;LAYER_CHANGE
;Z:0.65
;TYPE:Prime tower
T2
G1 X9 E1
T0
G1 X8 E1
;TYPE:Top surface
G2 X4 Y1 I1 J0 E.2
G1 X5 Y1 E-.3
; filament used [mm] = 100.00, 20.00, 5.00, 0.00
; filament used [g] = 0.30, 0.06, 0.01, 0.00
; estimated printing time (normal mode) = 1m 2s
; filament_type = TPU;TPU;TPU;PLA
`;

describe('G-code report', () => {
  it('reads a solid print and ignores the prime tower', () => {
    expect(readGcode(gcode('Internal solid infill'))).toEqual({
      layers: 3,
      toolChanges: 3,
      twoTools: 1,
      threeOrMoreTools: 0,
      sharedRange: { from: 0.25, to: 0.45 },
      time: '1m 2s',
      filament: [
        { toolhead: 1, type: 'TPU', mm: 100, grams: 0.3 },
        { toolhead: 2, type: 'TPU', mm: 20, grams: 0.06 },
        { toolhead: 3, type: 'TPU', mm: 5, grams: 0.01 },
      ],
      sparseInfill: { layers: 0, toolheads: [], filamentMm: 0 },
    });
  });

  it('finds sparse infill in the tip', () => {
    expect(readGcode(gcode('Sparse infill')).sparseInfill).toEqual({ layers: 1, toolheads: [1], filamentMm: 0.5 });
  });

  it('rejects a file with no layers', () => {
    expect(() => readGcode('G28\nM104 S200')).toThrow('No layers found');
  });
});
