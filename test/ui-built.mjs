/**
 * Whether the built page runs where it knows nothing: in a subfolder, in a frame without an origin (no storage, no modules,
 * no workers from files), without a request to anybody else. Makes a world from nothing, opens the river, begins a game;
 * says when what was there, and how much the build weighs.
 *
 *     npx vite build
 *     node test/ui-built.mjs                    # the frame: some three minutes
 *     node test/ui-built.mjs --plain            # the same page by itself, with storage
 *     node test/ui-built.mjs --dir out/tmp/x --seed c --pictures out/tmp/ui/built
 *     node test/ui-built.mjs --seed f --lose tongues    # a world that lies ready, but for the files with this in their name
 *
 * Needs playwright, like ui-pictures.mjs.
 */
import { execSync } from 'node:child_process';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { extname, join, resolve } from 'node:path';

const args = process.argv.slice(2);
const opt = (name, otherwise) => (args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] : otherwise);
const dir = resolve(opt('dir', 'dist'));
const seed = opt('seed', 'c');
const pictures = opt('pictures', '');
const plain = args.includes('--plain');
const lose = opt('lose', '');

const files = readdirSync(dir, { recursive: true }).map(String).filter((f) => statSync(join(dir, f)).isFile());
const weights = files.map((f) => statSync(join(dir, f)).size);
const mb = (n) => `${(n / 1e6).toFixed(1)} MB`;
const total = (list) => mb(list.reduce((a, f) => a + statSync(join(dir, f)).size, 0));
console.log(`${files.length} files, ${total(files)} together, the largest ${mb(Math.max(...weights))}; of it worlds that lie ready ${total(files.filter((f) => f.startsWith('world-')))}`);

// An ordinary file server that says nothing about who may read what.
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.txt': 'text/plain; charset=utf-8', '.png': 'image/png', '.svg': 'image/svg+xml' };
const missing = new Set();
const server = createServer((q, r) => {
  const path = decodeURIComponent(new URL(q.url, 'http://x').pathname);
  if (path === '/') return r.writeHead(200, { 'content-type': TYPES['.html'] }).end('<!doctype html><style>body{margin:0}iframe{border:0;width:100vw;height:100vh;display:block}</style><iframe sandbox="allow-scripts" src="some/where/index.html"></iframe>');
  const file = files.find((f) => path === `/some/where/${f}`);
  if (!file) {
    missing.add(path);
    return r.writeHead(404).end();
  }
  if (lose && file.startsWith('world-') && file.includes(lose)) return r.writeHead(404).end();
  r.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' }).end(readFileSync(join(dir, file)));
});
await new Promise((go) => server.listen(0, '127.0.0.1', go));
const base = `http://127.0.0.1:${server.address().port}/`;

const { chromium } = createRequire(import.meta.url)(`${execSync('npm root -g').toString().trim()}/playwright`);
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const wrong = new Set();
const since = Date.now();
const say = (what) => console.log(`${((Date.now() - since) / 1000).toFixed(1).padStart(6)} s  ${what}`);
let shots = 0;
try {
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
  page.on('pageerror', (e) => wrong.add(String(e.stack ?? e).slice(0, 400)));
  page.on('console', (m) => m.type() === 'error' && !(lose && /404/.test(m.text())) && wrong.add(m.text().slice(0, 400)));
  page.on('request', (q) => !/^(blob|data):/.test(q.url()) && !q.url().startsWith(base) && wrong.add(`asked elsewhere: ${q.url()}`));
  await page.goto(plain ? `${base}some/where/index.html` : base);
  const frame = plain ? page.mainFrame() : page.frames().find((f) => f !== page.mainFrame());
  const shot = async () => pictures && (await page.screenshot({ path: `${pictures}-${++shots}.png` }));
  const words = () => frame.evaluate(() => document.querySelector('main, .dig')?.innerText.replace(/\s+/g, ' ').slice(0, 150) ?? '');
  /** Waits for something, and says meanwhile what the page says; a page that says nothing for long is wrong. */
  const until = async (name, there) => {
    let heard = '';
    let silent = 0;
    for (const from = Date.now(); Date.now() - from < 600_000; await page.waitForTimeout(500)) {
      if (await frame.evaluate(there)) return say(name);
      const now = await words();
      if (now.trim() === '') silent++;
      if (silent === 4) wrong.add(`Two seconds without a word before: ${name}`);
      if (now.slice(-60).replace(/[\d\s]/g, '') !== heard.slice(-60).replace(/[\d\s]/g, '')) say(`   ${now}`);
      heard = now;
    }
    throw new Error(`Never came: ${name}`);
  };

  await until('the first page', () => document.querySelector('.worlds') !== null);
  say(`origin ${await frame.evaluate(() => self.origin)}`);
  await until('the tablet', () => document.querySelector('.plate .dark') === null);
  await shot();
  await frame.locator('.own input').fill(seed);
  await frame.locator('text=Open the Observatory').click();
  await until('the world', () => document.querySelector('.corner') !== null && document.querySelector('.engraving') === null);
  await until('names on the map', () => !/being looked up/.test(document.querySelector('.key')?.textContent ?? 'being looked up'));
  await shot();
  await frame.locator('text=The river of languages').click();
  await until('the river', () => document.querySelector('.river') !== null && document.querySelector('.river .wait') === null);
  await page.waitForTimeout(1500);
  await shot();
  await frame.locator('text=About this world').click();
  await until('the sheet of the world', () => document.querySelector('.sheet h1') !== null);
  await frame.locator('text=Leave').click();
  await until('the first page again', () => document.querySelector('.worlds') !== null);
  await frame.locator('text=Begin an expedition').click();
  await until('the first morning', () => document.querySelector('.morning, .dig:not(.opening)') !== null);
  await shot();
  await frame.locator('.morning button').last().click();
  await until('the map of the expedition', () => document.querySelector('.dig:not(.opening)') !== null);
  await page.waitForTimeout(3000);
  await shot();
  await frame.evaluate(() => (document.querySelector('a[href="#/"]') ?? {}).click?.());
  await page.waitForTimeout(800);
  say(await words());
} catch (e) {
  wrong.add(String(e.message ?? e));
} finally {
  if (missing.size) wrong.add(`not there: ${[...missing].join(', ')}`);
  console.log(wrong.size ? `Wrong:\n${[...wrong].join('\n')}` : 'Nothing was wrong.');
  await browser.close();
  server.close();
}
