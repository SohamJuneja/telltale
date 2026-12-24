// Draws one real layer from a sliced G-code file, one colour per toolhead.
// Usage: node scripts/layer-image.ts file.gcode 6.05 media/layer.png
// Needs Google Chrome and ffmpeg.
import { execFileSync } from 'node:child_process';
import { readFileSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const [file, height, out] = process.argv.slice(2);
if (!file || !height || !out) {
  console.error('Usage: node scripts/layer-image.ts file.gcode 6.05 media/layer.png');
  process.exit(2);
}

const COLOURS = ['#3d3a34', '#f5bd02', '#cf2318', '#8a8375'];
const SKIP = new Set(['Prime tower', 'Custom', 'Skirt', 'Brim']);
const paths: { tool: number; width: number; d: string }[] = [];
let [tool, type, width, x, y, inLayer] = [0, 'Custom', 0.42, 0, 0, false];
let open = false;

for (const raw of readFileSync(file, 'utf8').split('\n')) {
  const line = raw.trim();
  const select = /^T(\d+)\b/.exec(line);
  if (select) {
    tool = Number(select[1]);
    open = false;
  } else if (line.startsWith(';Z:')) {
    inLayer = Number(line.slice(3)) === Number(height);
    open = false;
  } else if (line.startsWith(';TYPE:')) {
    type = line.slice(6);
    open = false;
  } else if (line.startsWith(';WIDTH:')) {
    width = Number(line.slice(7));
    open = false;
  } else if (/^G[0123] /.test(line)) {
    const value = (key: string) => new RegExp(` ${key}(-?[\\d.]+)`).exec(line)?.[1];
    const nx = Number(value('X') ?? x);
    const ny = Number(value('Y') ?? y);
    if (inLayer && Number(value('E') ?? 0) > 0 && (nx !== x || ny !== y) && !SKIP.has(type)) {
      if (!open) paths.push({ tool, width, d: `M${x} ${-y}` });
      open = true;
      const i = value('I');
      const j = value('J');
      if (/^G[23]/.test(line) && (i || j)) {
        const [ci, cj] = [Number(i ?? 0), Number(j ?? 0)];
        const a0 = Math.atan2(-cj, -ci);
        const a1 = Math.atan2(ny - y - cj, nx - x - ci);
        const ccw = line.startsWith('G3');
        const sweep = (((ccw ? a1 - a0 : a0 - a1) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
        paths.at(-1)!.d += `A${Math.hypot(ci, cj)} ${Math.hypot(ci, cj)} 0 ${sweep > Math.PI ? 1 : 0} ${ccw ? 0 : 1} ${nx} ${-ny}`;
      } else {
        paths.at(-1)!.d += `L${nx} ${-ny}`;
      }
    } else {
      open = false;
    }
    [x, y] = [nx, ny];
  }
}
if (paths.length === 0) throw new Error(`No printed lines at ${height} mm.`);

const tools = new Set(paths.map((p) => p.tool)).size;
const font = (weight: number) =>
  `@font-face{font-family:A;font-weight:${weight};src:url(data:font/woff2;base64,${readFileSync(
    fileURLToPath(new URL(`../node_modules/@fontsource/atkinson-hyperlegible/files/atkinson-hyperlegible-latin-${weight}-normal.woff2`, import.meta.url)),
  ).toString('base64')})}`;
const lines = paths
  .map((p) => `<path d="${p.d}" stroke="${COLOURS[p.tool]}" stroke-width="${(p.width * 0.86).toFixed(3)}"/>`)
  .join('');
const html = `<style>${font(400)}${font(700)}body{margin:0;width:1920px;height:1080px;background:#f4efe4;color:#1b1a18;font:400 44px/1.25 A;position:relative}
svg{position:absolute;left:70px;top:70px;width:940px;height:940px}h1{position:absolute;left:1090px;top:300px;font-size:122px;line-height:1.02;margin:0}
p{position:absolute;left:1090px;top:830px;width:760px;margin:0}</style>
<svg viewBox="114.7 -155.3 40.6 40.6" fill="none" stroke-linecap="round" stroke-linejoin="round">${lines}</svg>
<h1>One layer.<br>${['', 'One toolhead', 'Two toolheads', 'Three toolheads'][tools] ?? tools}.</h1>
<p>The ${Number(height).toFixed(0)} mm layer, drawn from the file sliced in Snapmaker Orca for the U1.</p>`;

const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 2 });
await page.setContent(html);
await page.evaluate(() => document.fonts.ready);
const big = `${out}.2x.png`;
await page.screenshot({ path: big });
await browser.close();
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', big, '-vf', 'scale=1920:1080:flags=lanczos', out]);
rmSync(big);
console.log(`${out}: ${paths.length} lines, ${tools} toolheads`);
