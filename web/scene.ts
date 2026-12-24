import {
  BufferGeometry,
  CylinderGeometry,
  DirectionalLight,
  DoubleSide,
  Group,
  HemisphereLight,
  LatheGeometry,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  PerspectiveCamera,
  Plane,
  PlaneGeometry,
  Scene,
  ShaderChunk,
  ShaderMaterial,
  Vector2,
  Vector3,
  WebGLRenderer,
} from 'three';
import { outerProfile, type TipParams } from '../src/shape.ts';
import { planeNormal } from '../src/wear.ts';
import { fragmentShader, vertexShader } from './shader.ts';

export interface View {
  params: TipParams;
  /** Wear plane, as in src/wear.ts. */
  level: number;
  tiltDeg: number;
  cut: boolean;
  compare: boolean;
}

export interface Anchor {
  text: string;
  x: number;
  y: number;
}

/** Exact screen colors of the worn and cut faces. */
export const COLORS = { black: 0x3d3a36, yellow: 0xf5bd02, red: 0xcf2318, stick: 0xcdbb9f };

const rgb = (hex: number) => new Vector3((hex >> 16) & 255, (hex >> 8) & 255, hex & 255).divideScalar(255);
const rad = (deg: number) => (deg * Math.PI) / 180;

/** How far below the horizon the camera sits. */
const LOOK_UP = rad(30);
const DISTANCE = 280;
/** The view always fits this many mm, so a larger size looks larger. */
const FIT = { width: 58, height: 55, below: 14.5 };
const STICK_TOP = 260;
const NO_CUT = 1e6;

export function createScene(canvas: HTMLCanvasElement) {
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.localClippingEnabled = true;
  renderer.autoClear = false;
  renderer.setClearColor(0, 0);

  const scene = new Scene();
  const camera = new PerspectiveCamera(20, 1, 50, 800);
  camera.up.set(0, 0, 1);

  scene.add(new HemisphereLight(0xffffff, 0xffffff, 1.1));
  const key = new DirectionalLight(0xffffff, 2.6);
  key.position.set(1, 0.7, 0.35);
  const under = new DirectionalLight(0xffffff, 1.1);
  under.position.set(-0.5, 0.6, -1);
  scene.add(key, under);

  const wearClip = new Plane(new Vector3(0, 0, 1), 0);
  const cutClip = new Plane(new Vector3(0, -1, 0), NO_CUT);
  const clippingPlanes = [wearClip, cutClip];
  const rubber = new MeshStandardMaterial({ color: 0x262422, roughness: 0.85, side: DoubleSide, clippingPlanes });
  const wood = new MeshStandardMaterial({ color: 0xbfa988, roughness: 0.9, side: DoubleSide, clippingPlanes });

  // Clip by a point inside each triangle. By default the smoothed edge of a
  // clipped triangle can use a point just outside it, which leaves stray dots.
  const declaration = 'varying vec3 vClipPosition;';
  const centroid = (chunk: string) => chunk.replace(declaration, `centroid ${declaration}`);
  for (const material of [rubber, wood]) {
    material.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader.replace(
        '#include <clipping_planes_pars_vertex>',
        centroid(ShaderChunk.clipping_planes_pars_vertex),
      );
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <clipping_planes_pars_fragment>',
        centroid(ShaderChunk.clipping_planes_pars_fragment),
      );
    };
  }

  const uniforms = {
    uProfile: { value: [new Vector2(), new Vector2(), new Vector2(), new Vector2()] },
    uBoreR: { value: 0 },
    uFloor: { value: 0 },
    uRedAt: { value: 0 },
    uYellowAt: { value: 0 },
    uNormal: { value: new Vector3() },
    uLevel: { value: 0 },
    uCut: { value: false },
    uFlat: { value: false },
    uBlack: { value: rgb(COLORS.black) },
    uYellow: { value: rgb(COLORS.yellow) },
    uRed: { value: rgb(COLORS.red) },
    uStick: { value: rgb(COLORS.stick) },
  };
  const faceGeometry = new PlaneGeometry(2 * STICK_TOP, 2 * STICK_TOP);
  const makeFace = () => {
    const uToTip = { value: new Matrix4() };
    const material = new ShaderMaterial({ vertexShader, fragmentShader, side: DoubleSide, uniforms: { ...uniforms, uToTip } });
    const mesh = new Mesh(faceGeometry, material);
    uToTip.value = mesh.matrix;
    return mesh;
  };
  const wornFace = makeFace();
  const cutFace = makeFace();
  cutFace.rotation.x = Math.PI / 2;

  /** Moves with the tip. Its origin is the center of the tip's base. */
  const tip = new Group();
  const body = new Group();
  tip.add(body, wornFace, cutFace);
  scene.add(tip);

  let builtFor = '';
  function build(p: TipParams) {
    const id = JSON.stringify(p);
    if (id === builtFor) return;
    builtFor = id;
    for (const mesh of body.children as Mesh<BufferGeometry>[]) mesh.geometry.dispose();
    body.clear();

    const boreR = p.stickD / 2;
    const outer = outerProfile(p);
    const outline = [[0, 0], ...outer, [boreR, p.height]] as [number, number][];
    for (let i = 1; i < outline.length; i++) {
      // One lathe per straight run keeps the edges between them crisp.
      const run = [outline[i - 1]!, outline[i]!].map(([r, z]) => new Vector2(r, z));
      body.add(new Mesh(new LatheGeometry(run, 160).rotateX(Math.PI / 2), rubber));
    }
    const length = STICK_TOP - p.floor;
    const stick = new CylinderGeometry(boreR, boreR, length, 96, 1, true);
    body.add(new Mesh(stick.rotateX(Math.PI / 2).translate(0, 0, p.floor + length / 2), wood));

    outer.forEach(([r, z], i) => uniforms.uProfile.value[i]!.set(r, z));
    uniforms.uBoreR.value = boreR;
    uniforms.uFloor.value = p.floor;
    uniforms.uRedAt.value = p.redAt;
    uniforms.uYellowAt.value = p.yellowAt;
  }

  /**
   * Sideways turn of the camera, in radians. At 0 it looks along -y, so the
   * stick (which leans to +x) leans left, off the edge of the page.
   */
  let yaw = rad(18);

  function placeCamera(width: number, height: number, count: number) {
    const pxPerMm = Math.min(width / count / FIT.width, height / FIT.height);
    const seen = height / pxPerMm;
    const out = new Vector3(-Math.sin(yaw) * Math.cos(LOOK_UP), Math.cos(yaw) * Math.cos(LOOK_UP), -Math.sin(LOOK_UP));
    const up = new Vector3(-Math.sin(yaw) * Math.sin(LOOK_UP), Math.cos(yaw) * Math.sin(LOOK_UP), Math.cos(LOOK_UP));
    const center = up.multiplyScalar(seen / 2 - FIT.below - (seen - FIT.height) * 0.4);
    camera.position.copy(center).addScaledVector(out, DISTANCE);
    camera.lookAt(center);
    camera.fov = (2 * Math.atan(seen / 2 / DISTANCE) * 180) / Math.PI;
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  }

  /** Draw once. Returns where to put the layer names in the cut view. */
  function draw(view: View): Anchor[] {
    const { params: p, level, tiltDeg } = view;
    build(p);

    // Lean the stick by the walking angle around its lower end. The wear plane
    // is then level, like the ground.
    const t = rad(tiltDeg);
    tip.rotation.y = t;
    tip.position.set(-p.floor * Math.sin(t), 0, p.floor * (1 - Math.cos(t)));
    const normal = uniforms.uNormal.value.set(...planeNormal(tiltDeg));
    uniforms.uLevel.value = level;
    wornFace.position.copy(normal).multiplyScalar(level);
    wornFace.rotation.y = -t;
    wearClip.constant = -(level + tip.position.z);
    cutClip.constant = view.cut ? 0 : NO_CUT;
    uniforms.uCut.value = view.cut;
    cutFace.visible = view.cut;

    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (!width || !height) return [];
    renderer.setPixelRatio(Math.min(3, Math.max(2, window.devicePixelRatio)));
    renderer.setSize(width, height, false);

    const count = view.compare ? 2 : 1;
    placeCamera(width, height, count);
    renderer.clear();
    for (let i = 0; i < count; i++) {
      // Slide the picture so each tip is centered in its share of the width.
      const shift = width / 2 - ((i + 0.5) * width) / count;
      camera.setViewOffset(width, height, shift, 0, width, height);
      uniforms.uFlat.value = i === 1;
      renderer.clearDepth();
      renderer.render(scene, camera);
    }

    if (!view.cut || view.compare) return [];
    const x = -0.55 * (p.stickD / 2);
    const layers: [string, number][] = [
      ['Black', (p.floor - p.yellowAt) / 2],
      ['Yellow', p.floor - (p.redAt + p.yellowAt) / 2],
      ['Red', p.floor - p.redAt / 2],
    ];
    return layers.flatMap(([text, z]) => {
      const at = new Vector3(x, 0, z);
      if (at.dot(normal) < level + 0.3) return [];
      at.applyMatrix4(tip.matrixWorld).project(camera);
      return [{ text, x: ((at.x + 1) / 2) * width, y: ((1 - at.y) / 2) * height }];
    });
  }

  return {
    draw,
    turn(dx: number) {
      yaw = Math.min(rad(60), Math.max(rad(-60), yaw - dx * 0.008));
    },
  };
}
