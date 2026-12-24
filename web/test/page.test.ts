import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium, type Browser, type Page } from 'playwright-core';
import { PNG } from 'pngjs';
import { build, preview, type PreviewServer } from 'vite';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PRESETS } from '../../src/shape.ts';
import { rubberLeft, STATUS_TEXT, wearLevel } from '../../src/wear.ts';
import { describe3mf } from '../../test/readback.ts';
import { readSettings, writeSettings } from '../settings.ts';

// Tests a fresh build, or a deployed page when TELLTALE_URL is set.
let url = process.env.TELLTALE_URL ?? '';
let server: PreviewServer | undefined;
let browser: Browser;

beforeAll(async () => {
  if (!url) {
    const configFile = fileURLToPath(new URL('../vite.config.ts', import.meta.url));
    await build({ configFile, logLevel: 'error' });
    server = await preview({ configFile, logLevel: 'error' });
    url = server.resolvedUrls!.local[0]!;
  }
  const args = ['--enable-unsafe-swiftshader'];
  // CI runners have no graphics card. Use Chrome's software GPU for the whole
  // page there, or it copies each WebGL frame back and logs warnings about it.
  if (process.env.CI) args.push('--use-angle=swiftshader', '--ignore-gpu-blocklist');
  browser = await chromium.launch({ channel: 'chrome', args });
  // Open the page once, so the first timed test does not also pay for Chrome
  // starting its graphics.
  const warm = await browser.newPage();
  await warm.goto(url, { waitUntil: 'networkidle' });
  await warm.close();
}, 60_000);

afterAll(async () => {
  await browser?.close();
  await server?.close();
});

const PHONE = { width: 390, height: 844 };
const DESKTOP = { width: 1440, height: 900 };

/** Open the page and record everything that goes wrong, and every request. */
async function open(query = '', viewport = PHONE, waitUntil: 'load' | 'networkidle' = 'load') {
  const page = await browser.newPage({ viewport });
  const problems: string[] = [];
  const requests: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error' || m.type() === 'warning') problems.push(`${m.type()}: ${m.text()}`);
  });
  page.on('pageerror', (e) => problems.push(`uncaught: ${e.message}`));
  page.on('requestfailed', (r) => problems.push(`failed: ${r.url()}`));
  page.on('response', (r) => {
    if (r.status() >= 400) problems.push(`${r.status()}: ${r.url()}`);
  });
  page.on('request', (r) => requests.push(r.url()));
  await page.goto(url + query, { waitUntil });
  return { page, problems, requests };
}

const status = (page: Page, id = 'curved') => page.locator(`#${id} strong`).innerText();

/** Count pixels of the exact yellow and red that the worn and cut faces use. */
async function countColors(page: Page, part: 'all' | 'left' | 'right' = 'all') {
  const { data, width, height } = PNG.sync.read(await page.locator('#stage').screenshot());
  const x0 = part === 'right' ? width / 2 : 0;
  const x1 = part === 'left' ? width / 2 : width;
  const near = (i: number, rgb: number[]) => rgb.every((c, k) => Math.abs(data[i + k]! - c) <= 3);
  let yellow = 0;
  let red = 0;
  for (let y = 0; y < height; y++) {
    for (let x = Math.ceil(x0); x < x1; x++) {
      const i = (y * width + x) * 4;
      if (near(i, [0xf5, 0xbd, 0x02])) yellow++;
      if (near(i, [0xcf, 0x23, 0x18])) red++;
    }
  }
  return { yellow, red };
}

/** Address for a size and angle with a set amount of rubber left. */
function queryFor(preset: keyof typeof PRESETS, angle: number, left: number, more = ''): string {
  const p = PRESETS[preset];
  const fresh = rubberLeft(wearLevel(0, angle, p), angle, p);
  return `?preset=${preset}&angle=${angle}&wear=${100 * (1 - left / fresh)}${more}`;
}

describe.each([PHONE, DESKTOP])('page at $width px', (viewport) => {
  it('loads with no console errors', async () => {
    const { page, problems, requests } = await open('', viewport, 'networkidle');
    expect(await page.locator('h1').innerText()).toBe('Rubber feet that show red when they are worn out.');
    expect(await page.locator('.warning').innerText()).toBe(
      'Not printed yet. Do not walk on it until its grip has been tested.',
    );
    const source = page.getByRole('link', { name: 'Source on GitHub' });
    expect(await source.getAttribute('href')).toBe('https://github.com/SohamJuneja/telltale');
    expect(requests.filter((r) => /manifold|download-|\.wasm/.test(r))).toEqual([]);
    expect(problems).toEqual([]);
    await page.close();
  });

  it('opens with a move that ends on red', async () => {
    const { page, problems } = await open('', viewport);
    await page.waitForFunction(() => document.querySelector('#curved strong')?.textContent === 'Change it now');
    expect(problems).toEqual([]);
    await page.close();
  });

  it('runs the buttons, sliders and size with no console errors', async () => {
    const { page, problems, requests } = await open('?wear=80', viewport);
    expect(await status(page)).toBe('Change it now');
    for (const [name, size] of [['Hiking pole', '12'], ['Chair leg', '25'], ['Walking stick', '19']] as const) {
      await page.getByRole('button', { name }).click();
      await page.waitForFunction((v) => (document.getElementById('size') as HTMLInputElement).value === v, size);
    }
    await page.getByLabel('Wear it down').fill('0');
    await page.waitForFunction((t) => document.querySelector('#curved strong')?.textContent === t, STATUS_TEXT.good);
    await page.getByLabel('Walking angle').fill('20');
    await page.getByLabel('Size').fill('30');
    await page.waitForTimeout(100);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
    expect(requests.filter((r) => /manifold|download-|\.wasm/.test(r))).toEqual([]);
    expect(problems).toEqual([]);
    await page.close();
  });

  it('runs the cut and compare switches with no console errors', async () => {
    const { page, problems, requests } = await open('?wear=0&angle=20&size=30', viewport);
    expect(await status(page)).toBe('Good');
    expect(await page.getByLabel('Size').inputValue()).toBe('30');
    await page.getByLabel('Cut it open').check();
    await page.getByLabel('Compare with a flat layer').check();
    // Controls redraw on the next frame, so wait for it.
    await page.locator('#flat').waitFor({ state: 'visible', timeout: 1000 });
    expect(await page.locator('#flat').isVisible()).toBe(true);
    await page.waitForTimeout(100);

    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
    expect(requests.filter((r) => /manifold|download-|\.wasm/.test(r))).toEqual([]);
    expect(problems).toEqual([]);
    await page.close();
  });
});

describe.each(Object.keys(PRESETS) as (keyof typeof PRESETS)[])('status on the page, %s', (preset) => {
  it.each([0, 10, 20])('changes at 5.5 mm and 4.0 mm at %d degrees', async (angle) => {
    const steps = [[5.51, 'Good'], [5.5, 'Change it soon'], [4.01, 'Change it soon'], [4, 'Change it now']] as const;
    const seen = await Promise.all(
      steps.map(async ([left]) => {
        const { page } = await open(queryFor(preset, angle, left));
        const text = await status(page);
        await page.close();
        return text;
      }),
    );
    expect(seen).toEqual(steps.map(([, text]) => text));
  }, 20_000);
});

describe('what the 3D view shows', () => {
  const look = async (query: string, part?: 'left' | 'right') => {
    const { page } = await open(query);
    const colors = await countColors(page, part);
    await page.close();
    return colors;
  };

  it('worn face goes black, yellow, red in step with the status', async () => {
    const [good, soon, now] = await Promise.all(
      [5.6, 4.1, 3.5].map((left) => look(queryFor('walkingStick', 10, left))),
    );
    expect(good).toEqual({ yellow: 0, red: 0 });
    expect(soon!.yellow).toBeGreaterThan(100);
    expect(soon!.red).toBe(0);
    expect(now!.red).toBeGreaterThan(50);
  }, 20_000);

  it('cut face shows the layers of D(p): areas match the formula', async () => {
    const { page } = await open('?wear=0&angle=0&cut=1', DESKTOP);
    const { yellow, red } = await countColors(page);
    const { stickD, redAt, yellowAt } = PRESETS.walkingStick;
    const area = (d: number) => stickD * d + (Math.PI * d * d) / 2;
    const expected = (area(yellowAt) - area(redAt)) / area(redAt);
    // Label lines and antialiased edges cover a few pixels.
    expect(Math.abs(yellow / red - expected) / expected).toBeLessThan(0.12);
    await page.close();
  }, 20_000);

  it('the flat design turns red while the curved one is still good', async () => {
    const query = queryFor('walkingStick', 14, 5.6, '&compare=1');
    const { page } = await open(query);
    expect(await status(page)).toBe('Good');
    expect(await status(page, 'flat')).toBe('Change it now');
    expect(await countColors(page, 'left')).toEqual({ yellow: 0, red: 0 });
    expect((await countColors(page, 'right')).red).toBeGreaterThan(20);
    await page.close();
  }, 20_000);
});

describe('address settings', () => {
  it('reads every setting and writes it back', () => {
    const q = '?preset=hikingPole&size=13.5&wear=80&angle=10&cut=1&compare=1';
    const s = readSettings(q);
    expect(s).toEqual({ preset: 'hikingPole', size: 13.5, wear: 80, angle: 10, cut: true, compare: true });
    expect(writeSettings(s)).toBe(q);
  });

  it('ignores bad values and keeps numbers in range', () => {
    expect(readSettings('?preset=toString&size=99&wear=-5&angle=abc')).toEqual({
      preset: 'walkingStick', size: 30, wear: 0, angle: 10, cut: false, compare: false,
    });
  });
});

for (const [query, params] of [
  ...Object.entries(PRESETS).map(([name, p]) => [`?preset=${name}&wear=0`, p] as const),
  ['?size=23.5&wear=0', { ...PRESETS.walkingStick, stickD: 23.5 }] as const,
]) {
  describe3mf(`browser 3MF, ${params.stickD} mm`, params, async () => {
    const { page, problems, requests } = await open(query);
    const [file] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Download for Snapmaker U1' }).click(),
    ]);
    expect(file.suggestedFilename()).toBe(`telltale-${params.stickD}mm.3mf`);
    expect(requests.some((r) => r.endsWith('.wasm'))).toBe(true);
    const bytes = new Uint8Array(await readFile(await file.path()));
    expect(problems).toEqual([]);
    await page.close();
    return bytes;
  });
}
