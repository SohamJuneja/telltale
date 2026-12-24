import { strToU8, zipSync } from 'fflate';
import type { Solid } from './kernel.ts';
import type { Tip } from './tip.ts';

/** Snapmaker U1 bed, in mm. */
export const BED = { x: 270, y: 270 } as const;

/** The parts in file order. The filament slot is written as "extruder". */
export const PARTS = [
  { name: 'black', objectId: 1, extruder: 1 },
  { name: 'yellow', objectId: 2, extruder: 2 },
  { name: 'red', objectId: 3, extruder: 3 },
] as const;

/** Object that holds the three meshes as components. */
export const PARENT_ID = 4;

export interface Export3mfOptions {
  /** Value of the Application metadata. */
  application?: string;
  /** Object name shown in the slicer. */
  name?: string;
}

const XML = '<?xml version="1.0" encoding="UTF-8"?>\n';

function escapeXml(s: string): string {
  return s
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

/** Round to 0.00001 mm and drop trailing zeros. */
function coord(v: number): string {
  return String(Number(v.toFixed(5)) || 0);
}

function meshXml(body: Solid): string {
  const { vertProperties: v, triVerts, numProp, mergeFromVert, mergeToVert } = body.getMesh();

  // Join vertices that the kernel keeps apart but marks as the same point.
  const target = Array.from({ length: v.length / numProp }, (_, i) => i);
  mergeFromVert?.forEach((from, i) => {
    target[from] = mergeToVert[i]!;
  });
  const index = new Map<number, number>();
  const vertices: string[] = [];
  const triangles: string[] = [];
  const use = (vert: number): number => {
    const t = target[vert]!;
    let n = index.get(t);
    if (n === undefined) {
      n = index.size;
      index.set(t, n);
      const at = t * numProp;
      vertices.push(
        `<vertex x="${coord(v[at]!)}" y="${coord(v[at + 1]!)}" z="${coord(v[at + 2]!)}"/>`,
      );
    }
    return n;
  };
  for (let i = 0; i < triVerts.length; i += 3) {
    const [a, b, c] = [use(triVerts[i]!), use(triVerts[i + 1]!), use(triVerts[i + 2]!)];
    triangles.push(`<triangle v1="${a}" v2="${b}" v3="${c}"/>`);
  }
  return (
    `<mesh>\n<vertices>\n${vertices.join('\n')}\n</vertices>\n` +
    `<triangles>\n${triangles.join('\n')}\n</triangles>\n</mesh>`
  );
}

function modelXml(tip: Tip, application: string, name: string): string {
  const meshes = PARTS.map(
    (p) =>
      `<object id="${p.objectId}" type="model" name="${p.name}">\n${meshXml(tip[p.name])}\n</object>\n`,
  ).join('');
  const components = PARTS.map((p) => `<component objectid="${p.objectId}"/>\n`).join('');
  return (
    XML +
    '<model unit="millimeter" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02">\n' +
    `<metadata name="Application">${escapeXml(application)}</metadata>\n` +
    `<resources>\n${meshes}` +
    `<object id="${PARENT_ID}" type="model" name="${escapeXml(name)}">\n` +
    `<components>\n${components}</components>\n</object>\n</resources>\n` +
    // The tip is modeled around x = y = 0 with its floor at z = 0.
    `<build>\n<item objectid="${PARENT_ID}" transform="1 0 0 0 1 0 0 0 1 ${BED.x / 2} ${BED.y / 2} 0"/>\n</build>\n` +
    '</model>\n'
  );
}

/**
 * Slicer settings for the whole object. The default sparse infill would leave a
 * hollow grid inside, and worn rubber would then show holes.
 */
export const OBJECT_SETTINGS = {
  sparse_infill_density: '100%',
  sparse_infill_pattern: 'rectilinear',
} as const;

/** Part names, filament slots and infill, in the layout that Orca based slicers read. */
export function modelSettingsXml(name: string): string {
  const parts = PARTS.map(
    (p) =>
      `    <part id="${p.objectId}" subtype="normal_part">\n` +
      `      <metadata key="name" value="${p.name}"/>\n` +
      `      <metadata key="extruder" value="${p.extruder}"/>\n` +
      '    </part>\n',
  ).join('');
  const settings = Object.entries({ name, ...OBJECT_SETTINGS })
    .map(([key, value]) => `    <metadata key="${key}" value="${escapeXml(value)}"/>\n`)
    .join('');
  return (
    `${XML}<config>\n  <object id="${PARENT_ID}">\n` +
    `${settings}${parts}  </object>\n</config>\n`
  );
}

const CONTENT_TYPES =
  XML +
  '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">\n' +
  '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>\n' +
  '<Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/>\n' +
  '<Default Extension="config" ContentType="application/xml"/>\n' +
  '</Types>\n';

const RELATIONSHIPS =
  XML +
  '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">\n' +
  '<Relationship Target="/3D/3dmodel.model" Id="rel-1" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/>\n' +
  '</Relationships>\n';

/** One object with three parts, in mm, centered on the bed with its floor at z = 0. */
export function export3mf(tip: Tip, options: Export3mfOptions = {}): Uint8Array {
  const { application = 'Telltale', name = 'Telltale tip' } = options;
  return zipSync(
    {
      '[Content_Types].xml': strToU8(CONTENT_TYPES),
      '_rels/.rels': strToU8(RELATIONSHIPS),
      '3D/3dmodel.model': strToU8(modelXml(tip, application, name)),
      'Metadata/model_settings.config': strToU8(modelSettingsXml(name)),
    },
    // A fixed date makes the same model always give the same bytes.
    { level: 9, mtime: new Date(2026, 0, 1) },
  );
}
