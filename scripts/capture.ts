// Makes the images in media/ from the real page. Run with: npm run media
// Needs Google Chrome and ffmpeg.
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { preview } from 'vite';

const root = fileURLToPath(new URL('..', import.meta.url));
const media = join(root, 'media');
mkdirSync(media, { recursive: true });
const temp = mkdtempSync(join(tmpdir(), 'telltale-'));
const server = await preview({ configFile: join(root, 'web/vite.config.ts'), logLevel: 'error' });
const url = server.resolvedUrls!.local[0]!;
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] });
// Everything is drawn at 3x and scaled down, which gives smooth edges.
const deviceScaleFactor = 3;
const ffmpeg = (...args: string[]) => execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...args]);

const POSTER = `
  body { overflow: hidden; }
  main { display: block; height: 540px; min-height: 0; padding: 0; }
  .controls, .get, .left { display: none !important; }
  .verdicts:not([data-compare]) { display: none; }
  .stage { position: absolute; inset: 0 auto 0 0; width: var(--stage); border: 0; }
  h1 {
    position: absolute; left: calc(var(--stage) + 16px); right: 28px; top: 0; height: 100%;
    display: grid; align-content: center; padding: 0 0 28px; font-size: var(--headline); line-height: 1.02;
  }
  .made { position: absolute; left: calc(var(--stage) + 16px); bottom: 36px; font-size: 22px; }
  .verdicts { position: absolute; left: 0; bottom: 26px; width: var(--stage); padding: 0; gap: 0; }
  .verdicts .verdict { justify-self: center; }
  .verdicts[data-compare] .design { font-size: 19px; }
  .verdicts[data-compare] .verdict strong { padding: 8px 14px 9px; font-size: 23px; }
`;

async function poster(name: string, query: string, stage: number, headline: number, text?: string) {
  const page = await browser.newPage({ viewport: { width: 960, height: 540 }, deviceScaleFactor });
  await page.goto(url + query);
  await page.addStyleTag({ content: `:root { --stage: ${stage}px; --headline: ${headline}px; } ${POSTER}` });
  await page.evaluate((title) => {
    if (title) document.querySelector('h1')!.textContent = title;
    const made = document.createElement('p');
    made.className = 'made';
    made.textContent = 'Made for the Snapmaker U1';
    document.querySelector('main')!.append(made);
  }, text);
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(400);
  const raw = join(temp, `${name}.png`);
  await page.screenshot({ path: raw });
  await page.close();
  ffmpeg('-i', raw, '-vf', 'scale=1920:1080:flags=lanczos', join(media, `${name}.png`));
}

async function wearGif() {
  const fps = 20;
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor });
  await page.goto(`${url}?wear=0&angle=10`);
  await page.evaluate(() => document.fonts.ready);
  const slider = (await page.locator('#wear').boundingBox())!;
  const clip = { x: 0, y: 0, width: 390, height: Math.ceil((slider.y + slider.height + 6) / 2) * 2 };
  // Half a second new, 3.2 s of wear, then 1.3 s on red.
  const wear = Array.from({ length: 5 * fps }, (_, i) => {
    const k = Math.min(1, Math.max(0, (i / fps - 0.5) / 3.2));
    return Math.round(76 * k * 2) / 2;
  });
  for (const [i, value] of wear.entries()) {
    await page.locator('#wear').evaluate(async (el, v) => {
      (el as HTMLInputElement).value = String(v);
      el.dispatchEvent(new Event('input', { bubbles: true }));
      await new Promise(requestAnimationFrame);
      await new Promise(requestAnimationFrame);
    }, value);
    await page.screenshot({ path: join(temp, `f${String(i).padStart(3, '0')}.png`), clip });
  }
  await page.close();
  ffmpeg(
    '-framerate', String(fps), '-i', join(temp, 'f%03d.png'),
    '-vf', 'scale=560:-2:flags=lanczos,split[a][b];[a]palettegen=stats_mode=full[p];[b][p]paletteuse=dither=none:diff_mode=rectangle',
    '-loop', '0', join(media, 'wear.gif'),
  );
}

try {
  await Promise.all([
    poster('cover', '?wear=82&angle=8', 520, 62),
    poster('cut', '?wear=30&angle=10&cut=1', 540, 56, 'The layers follow the end of the stick.'),
    poster('compare', '?wear=50&angle=14&compare=1', 600, 52, 'A flat layer turns red too early.'),
    wearGif(),
  ]);
  for (const file of ['cover.png', 'cut.png', 'compare.png', 'wear.gif']) {
    console.log(`media/${file}  ${(statSync(join(media, file)).size / 1000).toFixed(0)} KB`);
  }
} finally {
  await browser.close();
  await server.close();
  rmSync(temp, { recursive: true, force: true });
}
process.exit(0);
