/**
 * Pictures of the pages of the Observatory, laid side by side on one sheet: every address at every width, on day and on
 * night paper. For looking at them; nothing is compared.
 *
 *     npx vite --port 5199 --strictPort
 *     node test/ui-pictures.mjs --at "observe/a/river,observe/a/town/170" --widths 1440,390 --paper day,night --out out/tmp/ui/x.png
 *
 * `--do "hover 600 300; key Enter; click text=Close; to .rhyme"` is done on every page before the picture is taken; `maybe text=Larger`
 * clicks only where there is such a thing. `--zoom 0.5` says how small the pictures become on the sheet. Needs playwright, which is not among the packages of this project: a global one is found.
 */
import { execSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname } from 'node:path';

const args = process.argv.slice(2);
const opt = (name, otherwise) => (args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] : otherwise);
const base = opt('url', 'http://localhost:5199/');
const at = opt('at', 'observe/a').split(',');
const widths = opt('widths', '1440').split(',').map(Number);
const papers = opt('paper', 'day').split(',');
const steps = opt('do', '').split(';').map((s) => s.trim()).filter(Boolean);
const out = opt('out', 'out/tmp/ui/pictures.png');
const zoom = Number(opt('zoom', '0.5'));
const columns = Number(opt('columns', '0'));
const dense = Number(opt('dense', '1'));
const rest = Number(opt('rest', '500'));
const highs = { 1440: 900, 1100: 800, 390: 844 };

const { chromium } = createRequire(import.meta.url)(`${execSync('npm root -g').toString().trim()}/playwright`);
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const shots = [];
const wrong = new Set();
try {
  for (const width of widths) {
    const size = { width, height: Number(opt('height', highs[width] ?? 900)) };
    const context = await browser.newContext({ viewport: size, deviceScaleFactor: dense, hasTouch: width < 500 });
    // The development server tells its pages to load anew whenever anybody changes a file. These pages do not hear it.
    await context.routeWebSocket(/./, () => {});
    const page = await context.newPage();
    page.on('pageerror', (e) => wrong.add(String(e.stack ?? e).slice(0, 600)));
    page.on('console', (m) => m.type() === 'error' && wrong.add(m.text().slice(0, 300)));
    for (const paper of papers) {
      await page.emulateMedia({ colorScheme: paper === 'night' ? 'dark' : 'light', reducedMotion: opt('motion', '') === 'none' ? 'reduce' : 'no-preference' });
      for (const address of at) {
        const url = `${base}#/${address}`;
        const since = Date.now();
        if (page.url().startsWith(base)) await page.evaluate((h) => (location.hash = h), `#/${address}`);
        else await page.goto(url);
        await page.waitForFunction(() => !document.querySelector('.prologue, .wait, .late, .coming, .waiting') && document.querySelector('main'), undefined, { timeout: 240000 }).catch(() => wrong.add(`${address}: still waiting`));
        await page.evaluate(() => document.fonts.ready);
        await page.waitForTimeout(rest);
        const waited = Date.now() - since;
        for (const s of steps) {
          const [verb, ...what] = s.split(' ');
          const n = what.map(Number);
          if (verb === 'hover') await page.mouse.move(n[0], n[1], { steps: 3 });
          else if (verb === 'click' && n.every(Number.isFinite)) await page.mouse.click(n[0], n[1]);
          else if (verb === 'click') await page.locator(what.join(' ')).first().click();
          else if (verb === 'maybe') await page.locator(what.join(' ')).first().click({ timeout: 400 }).catch(() => {});
          else if (verb === 'tap') await page.touchscreen.tap(n[0], n[1]);
          else if (verb === 'key') await page.keyboard.press(what[0]);
          else if (verb === 'type') await page.keyboard.type(what.join(' '));
          else if (verb === 'wheel') {
            await page.mouse.move(n[0], n[1]);
            for (let i = 0; i < 6; i++) await page.mouse.wheel(0, n[2] / 6);
          } else if (verb === 'drag') {
            await page.mouse.move(n[0], n[1]);
            await page.mouse.down();
            await page.mouse.move(n[2], n[3], { steps: 6 });
            await page.mouse.up();
          } else if (verb === 'wait') await page.waitForTimeout(n[0]);
          else if (verb === 'to') await page.evaluate((x) => document.querySelector(x)?.scrollIntoView({ block: 'start' }), what.join(' '));
          else if (verb === 'scroll') await page.evaluate((y) => document.querySelector('.sheet .body, main')?.scrollBy(0, y), n[0]);
          await page.waitForTimeout(260);
        }
        if (steps.length) await page.waitForTimeout(rest);
        const png = await page.screenshot({ ...(args.includes('--clip') ? { clip: Object.fromEntries(opt('clip').split(' ').map(Number).map((v, i) => [['x', 'y', 'width', 'height'][i], v])) } : {}) });
        shots.push({ png, name: `${address} · ${width} · ${paper} · ${waited} ms`, width: size.width });
      }
    }
    await context.close();
  }
  mkdirSync(dirname(out), { recursive: true });
  if (shots.length === 1 && zoom === 1) writeFileSync(out, shots[0].png);
  else {
    const page = await browser.newPage({ viewport: { width: 2200, height: 800 } });
    const cells = shots.map((s) => `<figure><img src="data:image/png;base64,${s.png.toString('base64')}" style="width:${Math.round((args.includes('--clip') ? Number(opt('clip').split(' ')[2]) : s.width) * zoom)}px"><figcaption>${s.name}</figcaption></figure>`).join('');
    await page.setContent(`<style>body{margin:10px;background:#888;display:inline-grid;grid-template-columns:repeat(${columns || shots.length},auto);gap:10px;font:12px sans-serif}figure{margin:0}img{display:block}figcaption{padding:2px}</style>${cells}`);
    await page.waitForFunction(() => [...document.images].every((i) => i.complete));
    await page.locator('body').screenshot({ path: out });
  }
  console.log(out, shots.map((s) => s.name).join('\n'));
} finally {
  if (wrong.size) console.log([...wrong].slice(0, 6).join('\n'));
  await browser.close();
}
