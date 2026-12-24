import { XMLParser, XMLValidator } from 'fast-xml-parser';
import { strFromU8, unzipSync } from 'fflate';
import { beforeAll, describe, expect, it } from 'vitest';
import { distanceToStick, makeTip, outerProfile, type Point, type TipParams } from '../src/tip.ts';

type Vec = [number, number, number];
interface ReadPart {
  id: number;
  name: string;
  extruder: number;
  subtype: string;
  vertices: Vec[];
  triangles: Vec[];
}

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '',
  isArray: (tag) => ['object', 'component', 'item', 'part', 'metadata', 'vertex', 'triangle'].includes(tag),
});

function parseXml(files: Record<string, Uint8Array>, path: string) {
  const bytes = files[path];
  if (!bytes) throw new Error(`missing ${path}`);
  const text = strFromU8(bytes);
  expect(XMLValidator.validate(text)).toBe(true);
  return parser.parse(text);
}

/** Read a 3MF the way a slicer does: build item, components, then part settings. */
function read3mf(bytes: Uint8Array) {
  const files = unzipSync(bytes);
  const { model } = parseXml(files, '3D/3dmodel.model');
  const { config } = parseXml(files, 'Metadata/model_settings.config');
  parseXml(files, '[Content_Types].xml');
  parseXml(files, '_rels/.rels');

  expect(model.build.item).toHaveLength(1);
  const item = model.build.item[0];
  const parent = model.resources.object.find((o: any) => o.id === item.objectid);
  expect(config.object).toHaveLength(1);
  expect(config.object[0].id).toBe(parent.id);

  const get = (list: any[], key: string) => list.find((m) => m.key === key)?.value;
  const parts: ReadPart[] = parent.components.component.map((c: any) => {
    const mesh = model.resources.object.find((o: any) => o.id === c.objectid);
    const settings = config.object[0].part.filter((p: any) => p.id === c.objectid);
    expect(settings).toHaveLength(1);
    return {
      id: Number(mesh.id),
      name: get(settings[0].metadata, 'name'),
      extruder: Number(get(settings[0].metadata, 'extruder')),
      subtype: settings[0].subtype,
      vertices: mesh.mesh.vertices.vertex.map((v: any) => [Number(v.x), Number(v.y), Number(v.z)]),
      triangles: mesh.mesh.triangles.triangle.map((t: any) => [Number(t.v1), Number(t.v2), Number(t.v3)]),
    };
  });
  return {
    unit: model.unit,
    application: model.metadata.find((m: any) => m.name === 'Application')['#text'],
    transform: item.transform.split(' ').map(Number) as number[],
    partSettings: config.object[0].part.length as number,
    infill: {
      density: get(config.object[0].metadata, 'sparse_infill_density'),
      pattern: get(config.object[0].metadata, 'sparse_infill_pattern'),
    },
    parts,
  };
}

/** Edges without exactly one matching edge in the opposite direction. */
function openEdges(part: ReadPart): number {
  // Compare by position, so split vertices or collapsed triangles are caught.
  const key = part.vertices.map((v) => v.join(' '));
  const edges = new Map<string, number>();
  for (const [a, b, c] of part.triangles) {
    for (const [p, q] of [[a, b], [b, c], [c, a]] as const) {
      const e = `${key[p]}|${key[q]}`;
      edges.set(e, (edges.get(e) ?? 0) + 1);
    }
  }
  let bad = 0;
  for (const [e, n] of edges) {
    const [p, q] = e.split('|');
    if (n !== 1 || p === q || edges.get(`${q}|${p}`) !== 1) bad++;
  }
  return bad;
}

function volume(part: ReadPart): number {
  let six = 0;
  for (const [a, b, c] of part.triangles) {
    const [p, q, r] = [part.vertices[a]!, part.vertices[b]!, part.vertices[c]!];
    six +=
      p[0] * (q[1] * r[2] - q[2] * r[1]) +
      p[1] * (q[2] * r[0] - q[0] * r[2]) +
      p[2] * (q[0] * r[1] - q[1] * r[0]);
  }
  return six / 6;
}

function distanceToLine(r: number, z: number, line: Point[]): number {
  let best = Infinity;
  for (let i = 1; i < line.length; i++) {
    const [r0, z0] = line[i - 1]!;
    const [r1, z1] = line[i]!;
    const len2 = (r1 - r0) ** 2 + (z1 - z0) ** 2;
    const s = Math.min(1, Math.max(0, ((r - r0) * (r1 - r0) + (z - z0) * (z1 - z0)) / len2));
    best = Math.min(best, Math.hypot(r - r0 - s * (r1 - r0), z - z0 - s * (z1 - z0)));
  }
  return best;
}

/** Distance from a point to the nearest exact surface that this part should have. */
function surfaceError(name: string, [x, y, z]: Vec, p: TipParams): number {
  const r = Math.hypot(x, y);
  const b = p.stickD / 2;
  const curve = (d: number) => Math.abs(distanceToStick(r, z, p) - d);
  const top = (from: number, to: number) => distanceToLine(r, z, [[from, p.floor], [to, p.floor]]);
  if (name === 'red') return Math.min(curve(p.redAt), top(0, b + p.redAt));
  if (name === 'yellow') {
    return Math.min(curve(p.redAt), curve(p.yellowAt), top(b + p.redAt, b + p.yellowAt));
  }
  const walls: Point[] = [[0, 0], ...outerProfile(p), [b, p.height], [b, p.floor], [b + p.yellowAt, p.floor]];
  return Math.min(curve(p.yellowAt), distanceToLine(r, z, walls));
}

/** The full set of checks for one 3MF, whether it came from Node or a browser. */
export function describe3mf(
  title: string,
  params: TipParams,
  load: () => Uint8Array | Promise<Uint8Array>,
): void {
  describe(title, () => {
    const tip = makeTip(params);
    let bytes: Uint8Array;
    let read: ReturnType<typeof read3mf>;
    const file = () => read;
    beforeAll(async () => {
      bytes = await load();
      read = read3mf(bytes);
    });

    it('has one object with 3 parts, in mm', () => {
      expect(file().unit).toBe('millimeter');
      expect(file().application).toBe('Telltale');
      expect(file().parts).toHaveLength(3);
      expect(file().partSettings).toBe(3);
      expect(file().parts.map((p) => p.subtype)).toEqual(Array(3).fill('normal_part'));
    });

    it('gives black, yellow and red the extruders 1, 2 and 3', () => {
      expect(file().parts.map((p) => [p.name, p.extruder])).toEqual([['black', 1], ['yellow', 2], ['red', 3]]);
    });

    it('asks the slicer for a solid inside', () => {
      expect(file().infill).toEqual({ density: '100%', pattern: 'rectilinear' });
    });

    it('every mesh is closed', () => {
      for (const part of file().parts) expect(openEdges(part), part.name).toBe(0);
    });

    it('volumes are within 0.5% of the model', () => {
      for (const part of file().parts) {
        const expected = tip[part.name as 'black' | 'yellow' | 'red'].volume();
        expect(Math.abs(volume(part) - expected) / expected, part.name).toBeLessThan(0.005);
      }
    });

    it('sits on z=0, centered on the 270 x 270 bed', () => {
      const [, , , , , , , , , dx, dy, dz] = file().transform as number[];
      expect(file().transform.slice(0, 9)).toEqual([1, 0, 0, 0, 1, 0, 0, 0, 1]);
      const all = file().parts.flatMap((p) => p.vertices);
      const range = (axis: 0 | 1 | 2, shift: number) => {
        const values = all.map((v) => v[axis] + shift);
        return [values.reduce((a, b) => Math.min(a, b)), values.reduce((a, b) => Math.max(a, b))] as const;
      };
      const [x0, x1] = range(0, dx!);
      const [y0, y1] = range(1, dy!);
      const [z0, z1] = range(2, dz!);
      expect((x0 + x1) / 2).toBeCloseTo(135, 3);
      expect((y0 + y1) / 2).toBeCloseTo(135, 3);
      expect(z0).toBe(0);
      expect(z1).toBeCloseTo(params.height, 4);
    });

    it('stays within 0.02 mm of the true shape', () => {
      for (const part of file().parts) {
        let worst = 0;
        for (const [a, b, c] of part.triangles) {
          const [p, q, r] = [part.vertices[a]!, part.vertices[b]!, part.vertices[c]!];
          const mix = (u: number, v: number, w: number): Vec =>
            [0, 1, 2].map((i) => u * p[i]! + v * q[i]! + w * r[i]!) as Vec;
          // Corners, edge midpoints and center: a chord is farthest off in its middle.
          for (const point of [p, q, r, mix(0.5, 0.5, 0), mix(0, 0.5, 0.5), mix(0.5, 0, 0.5), mix(1 / 3, 1 / 3, 1 / 3)]) {
            worst = Math.max(worst, surfaceError(part.name, point, params));
          }
        }
        expect(worst, part.name).toBeLessThan(0.02);
      }
    });

    it('is under 5 MB', () => {
      expect(bytes.length).toBeLessThan(5_000_000);
    });
  });
}
