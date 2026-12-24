import './style.css';
import { PRESETS, resolveParams, type TipParams } from '../src/shape.ts';
import { formatRubber, rubberLeft, STATUS_TEXT, wearLevel, wearStatus, type Design } from '../src/wear.ts';
import { createScene, type Anchor } from './scene.ts';
import { clamp, readSettings, SIZE, writeSettings, type PresetName } from './settings.ts';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const wear = $<HTMLInputElement>('wear');
const angle = $<HTMLInputElement>('angle');
const size = $<HTMLInputElement>('size');
const cut = $<HTMLInputElement>('cut');
const compare = $<HTMLInputElement>('compare');
const download = $<HTMLButtonElement>('download');
const presets = [...document.querySelectorAll<HTMLButtonElement>('[data-preset]')];

const state = readSettings(location.search);

let scene: ReturnType<typeof createScene> | undefined;
try {
  scene = createScene($<HTMLCanvasElement>('view'));
} catch {
  $('stage').dataset.broken = '';
}

const params = (): TipParams => resolveParams({ ...PRESETS[state.preset], stickD: state.size });

function setText(el: Element, text: string) {
  // Skip equal text, so screen readers only hear real changes.
  if (el.textContent !== text) el.textContent = text;
}

function showVerdict(design: Design, left: number, p: TipParams) {
  const el = $(design);
  const status = wearStatus(left, state.angle, p, design);
  el.dataset.state = status;
  setText(el.querySelector('strong')!, STATUS_TEXT[status]);
}

function showLabels(anchors: Anchor[]) {
  const svg = document.getElementById('labels')!;
  const node = (tag: string, attributes: Record<string, string | number>) => {
    const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [k, v] of Object.entries(attributes)) el.setAttribute(k, String(v));
    return el;
  };
  // Names stand in a column at the right, evenly spaced, each with a line to its layer.
  const edge = svg.clientWidth - 16;
  const gap = 24;
  const middle = anchors.reduce((sum, a) => sum + a.y, 0) / anchors.length;
  svg.replaceChildren(
    ...anchors.flatMap(({ text, x, y }, i) => {
      const labelY = middle + ((anchors.length - 1) / 2 - i) * gap;
      const name = node('text', { x: edge, y: labelY, 'dominant-baseline': 'central', 'text-anchor': 'end' });
      name.textContent = text;
      const points = `${edge - 54},${labelY} ${edge - 66},${labelY} ${x},${y}`;
      return [
        name,
        node('polyline', { points, class: 'halo' }),
        node('polyline', { points }),
        node('circle', { cx: x, cy: y, r: 3.5 }),
      ];
    }),
  );
}

function update() {
  const p = params();
  const level = wearLevel(state.wear / 100, state.angle, p);
  const left = rubberLeft(level, state.angle, p);

  wear.value = String(state.wear);
  angle.value = String(state.angle);
  $('angle-out').textContent = `${Math.round(state.angle)}°`;
  if (document.activeElement !== size) size.value = String(state.size);
  cut.checked = state.cut;
  compare.checked = state.compare;
  for (const b of presets) {
    const on = b.dataset.preset === state.preset && state.size === PRESETS[state.preset].stickD;
    b.setAttribute('aria-pressed', String(on));
  }

  $('verdicts').toggleAttribute('data-compare', state.compare);
  $('flat').hidden = !state.compare;
  showVerdict('curved', left, p);
  showVerdict('flat', left, p);
  setText($('left'), `${formatRubber(left)} mm`);
  wear.setAttribute('aria-valuetext', `${formatRubber(left)} mm of rubber left`);

  showLabels(scene?.draw({ params: p, level, tiltDeg: state.angle, cut: state.cut, compare: state.compare }) ?? []);
}

let queued = false;
function refresh() {
  if (queued) return;
  queued = true;
  requestAnimationFrame(() => {
    queued = false;
    update();
  });
}

/** Keep the address in step, so any view can be shared or captured. */
function saveSettings() {
  history.replaceState(null, '', writeSettings(state));
}

wear.addEventListener('input', () => {
  state.wear = wear.valueAsNumber;
  refresh();
});
angle.addEventListener('input', () => {
  state.angle = angle.valueAsNumber;
  refresh();
});
size.addEventListener('input', () => {
  const v = size.valueAsNumber;
  if (v >= SIZE.min && v <= SIZE.max) {
    state.size = v;
    refresh();
  }
});
size.addEventListener('change', () => {
  if (Number.isFinite(size.valueAsNumber)) state.size = clamp(size.valueAsNumber, SIZE.min, SIZE.max);
  size.value = String(state.size);
  refresh();
});
cut.addEventListener('change', () => {
  state.cut = cut.checked;
  refresh();
});
compare.addEventListener('change', () => {
  state.compare = compare.checked;
  refresh();
});
for (const b of presets) {
  b.addEventListener('click', () => {
    state.preset = b.dataset.preset as PresetName;
    state.size = PRESETS[state.preset].stickD;
    size.value = String(state.size);
    refresh();
    saveSettings();
  });
}
const controls = $<HTMLFormElement>('controls');
controls.addEventListener('change', saveSettings);
controls.addEventListener('submit', (e) => e.preventDefault());

// Drag sideways to look around the tip.
const canvas = $<HTMLCanvasElement>('view');
canvas.addEventListener('pointerdown', (e) => canvas.setPointerCapture(e.pointerId));
canvas.addEventListener('pointermove', (e) => {
  if (!canvas.hasPointerCapture(e.pointerId)) return;
  scene?.turn(e.movementX);
  refresh();
});

download.addEventListener('click', async () => {
  const label = download.textContent;
  const p = params();
  const note = $('note');
  download.disabled = true;
  download.textContent = 'Making the file...';
  note.textContent = '';
  try {
    const { make3mf } = await import('./download.ts');
    // Let the new button text paint before the kernel takes over the thread.
    await new Promise((done) => setTimeout(done, 50));
    const link = document.createElement('a');
    link.href = URL.createObjectURL(make3mf(p));
    link.download = `telltale-${p.stickD}mm.3mf`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
    note.textContent = `Saved ${link.download}. Set up three filaments: black, yellow, red.`;
  } catch {
    note.textContent = 'The file could not be made. Check your connection and try again.';
  } finally {
    download.disabled = false;
    download.textContent = label;
  }
});

new ResizeObserver(refresh).observe($('stage'));
update();

// With no wear in the address, show what the slider does once, then hand over.
if (!new URLSearchParams(location.search).has('wear')) {
  const end = 72;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
    state.wear = end;
    refresh();
  } else {
    let running = true;
    const stop = () => {
      running = false;
    };
    addEventListener('pointerdown', stop, { once: true });
    addEventListener('keydown', stop, { once: true });
    const begin = performance.now() + 700;
    const step = (now: number) => {
      if (!running) return;
      const k = clamp((now - begin) / 2600, 0, 1);
      state.wear = Math.round(end * k * k * (3 - 2 * k) * 2) / 2;
      update();
      if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
}
