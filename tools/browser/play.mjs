/**
 * Plays the expedition in a real browser by clicking, as somebody would who sees it for the first time: one summer, or with
 * `--years 3` a whole game to the end. Says how long every answer took and what the page complained about.
 *
 *     npx vite --port 5199 --strictPort
 *     node tools/browser/play.mjs --years 1 --shots out/tmp/play
 *
 * Needs playwright, which is not among the packages of this project: a global one is found by itself.
 */
import { execSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';

const args = process.argv.slice(2);
const opt = (name, otherwise) => (args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] : otherwise);
const url = opt('url', 'http://localhost:5199/');
const seed = opt('seed', 'a');
const years = Number(opt('years', '1'));
const shots = opt('shots', '');
const [width, height] = opt('size', '1440x900').split('x').map(Number);

const { chromium } = createRequire(import.meta.url)(`${execSync('npm root -g').toString().trim()}/playwright`);
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await (await browser.newContext({ viewport: { width, height } })).newPage();
const wrong = [];
page.on('pageerror', (e) => wrong.push(String(e.stack ?? e).slice(0, 900)));
page.on('console', (m) => m.type() === 'error' && wrong.push(m.text().slice(0, 300)));

if (shots) mkdirSync(shots, { recursive: true });
process.on('uncaughtException', async (e) => {
  console.log(String(e.message ?? e).split('\n')[0]);
  console.log([...new Set(wrong)].slice(0, 6).join('\n'));
  if (shots) await page.screenshot({ path: `${shots}/stuck.png` }).catch(() => undefined);
  await browser.close();
  process.exit(1);
});
let n = 0;
const shot = async (name) => shots && page.screenshot({ path: `${shots}/${String(++n).padStart(2, '0')}-${name}.png` });
const text = (selector) => page.locator(selector).first().innerText();
const times = {};
/** Click, and wait until the page says something else at `where`: milliseconds from the hand to the new picture. */
async function timed(name, button, where) {
  const was = await text(where);
  const ms = await page.evaluate(
    ([b, w, before]) =>
      new Promise((done) => {
        const el = [...document.querySelectorAll('button, a')].find((x) => x.textContent.trim() === b && !x.disabled);
        if (!el) return done(-1);
        const since = performance.now();
        const look = () => (document.querySelector(w)?.innerText === before && performance.now() - since < 60000 ? requestAnimationFrame(look) : requestAnimationFrame(() => done(performance.now() - since)));
        el.click();
        look();
      }),
    [button, where, was],
  );
  if (ms < 0) throw new Error(`There is no "${button}"`);
  (times[name] ??= []).push(ms);
}

const since = Date.now();
await page.goto(`${url}#/`);
await page.locator('.seed input').fill(seed);
await shot('title');
await page.getByText('Begin an expedition').first().click();
await page.waitForSelector('.morning', { timeout: 300000 });
console.log(`the first morning after ${((Date.now() - since) / 1000).toFixed(1)} s`);
await page.waitForTimeout(400);
await shot('morning');
await page.locator('.morning .step').click();
await page.waitForSelector('.mounds');
await page.waitForTimeout(2500);
await shot('country');

/** The mound with the most height, then the next ones. */
const heights = [];
const list = await page.locator('.mounds li').count();
for (let i = 0; i < list; i++) {
  await page.locator('.mounds li a').nth(i).click();
  await page.waitForSelector('.card h1');
  heights.push([i, Number(/([\d.]+) m high/.exec(await text('.card'))?.[1] ?? 0)]);
}
heights.sort((a, b) => b[1] - a[1]);

const summer = async (year) => {
  const at = heights[(year - 1) % 3][0];
  await page.locator('.line nav a', { hasText: 'The country' }).click();
  await page.locator('.mounds li a').nth(at).click();
  await page.waitForTimeout(500);
  if (year === 1) await shot('card');
  await page.getByText('To the mound').click();
  await page.waitForSelector('.section canvas');
  await page.locator('.plan').focus();
  for (const [key, how] of [['', 'a sounding'], ['ArrowRight', 'the whole square'], ['ArrowRight', 'the whole square']]) {
    if (key) await page.keyboard.press(key);
    await page.locator('.order').getByText(how, { exact: true }).click();
    const go = page.locator('.order .go').first();
    if (await go.count()) await go.click();
    await page.waitForTimeout(150);
  }
  for (;;) {
    const season = await text('.line .when');
    if (!/summer/.test(season)) break;
    if (!(await page.locator('.line .step', { hasText: 'Let a week pass' }).count())) break;
    await timed('a week', 'Let a week pass', '.line .when');
    // Whoever has nothing to do digs on beside the others.
    if (await page.locator('.between').count()) break;
    await page.waitForTimeout(150);
    const idle = page.locator('.order .go');
    if ((await idle.count()) && /1[02]|[4-8]/.test(season)) {
      await page.locator('.plan').focus();
      await page.keyboard.press('ArrowDown');
      if (await idle.count()) await idle.first().click();
      await page.waitForTimeout(100);
    }
    if (year === 1 && /week [1259] /.test(season)) {
      await page.waitForTimeout(1500);
      await shot(`week-${/week (\d+)/.exec(season)[1]}`);
    }
  }
  if (!(await page.locator('.between').count())) await timed('packing up', 'Pack up for the autumn', '.dig');
  await page.waitForSelector('.between');
  await page.waitForTimeout(400);
  await shot(`autumn-${year}`);
};

const refusals = [];
const refused = async () => {
  for (const x of await page.locator('.refused').allInnerTexts()) if (x) refusals.push(x);
};

for (let year = 1; year <= years; year++) {
  await summer(year);
  await page.locator('.between button').click();
  await page.waitForSelector('.plain', { timeout: 60000 });
  const wait = Date.now();
  await page.waitForFunction(() => !/being sorted/.test(document.querySelector('.plain')?.textContent ?? ''), undefined, { timeout: 120000 });
  (times['the desk laid'] ??= []).push(Date.now() - wait);
  for (const what of ['count the signs', 'try to read it']) {
    const b = page.getByText(what, { exact: true });
    if (!(await b.count())) continue;
    const before = await page.locator('.reports > li').count();
    const t = Date.now();
    await b.click();
    await page.waitForFunction((x) => document.querySelectorAll('.reports > li').length > x || document.querySelector('.plain .refused'), before, { timeout: 180000 }).catch(() => undefined);
    (times[what] ??= []).push(Date.now() - t);
  }
  const jot = page.getByText('Put it into the notebook in pencil');
  if (await jot.count()) await jot.first().click();
  await page.waitForTimeout(300);
  await refused();
  await shot(`desk-${year}`);
  await page.locator('.dig .step').click();
  await page.waitForSelector('.between');
  await page.locator('.between button').click();
  await page.waitForSelector('.house');
  for (const what of ['Ask', 'the mounds', 'Ask for the story', 'Read', 'sit there and ask for nothing']) {
    const b = page.locator('.asking').getByText(what, { exact: true });
    if (!(await b.count())) continue;
    const had = await page.locator('.scene').count();
    const t = Date.now();
    await b.first().click();
    await page.waitForFunction((x) => document.querySelectorAll('.scene').length > x || document.querySelector('.plain .refused'), had, { timeout: 60000 }).catch(() => undefined);
    (times['an evening'] ??= []).push(Date.now() - t);
  }
  await refused();
  await shot(`house-${year}`);
  await page.locator('.dig .step').click();
  await page.waitForSelector('.between');
  await page.locator('.between button').click();
  await page.waitForSelector('.plain .asking');
  await page.waitForTimeout(500);
  for (const b of await page.locator('.asking').getByText('Print it').all()) await b.click();
  await page.waitForTimeout(500);
  await refused();
  await shot(`letters-${year}`);
  if (year < years || years < 3) {
    await page.locator('.dig .step').click();
    await page.waitForSelector('.between', { timeout: 60000 });
    await page.waitForTimeout(300);
    await shot(`summer-${year + 1}`);
    await page.locator('.between button').click();
  } else {
    await page.getByText('Write that it is over').click();
    await page.waitForSelector('.between');
    await page.locator('.between button').click();
    await page.waitForSelector('.chance');
    await page.locator('.chance input').first().fill('70');
    const take = page.getByText('Take this one');
    if (await take.count()) await take.click();
    await page.waitForTimeout(300);
    await shot('answers');
    await page.getByText('Hand in the answers').click();
    await page.waitForSelector('.between');
    await page.locator('.between button').click();
    await page.waitForFunction(() => document.querySelector('.plain h1')?.textContent === 'What was', undefined, { timeout: 180000 });
    await shot('end');
  }
}

for (const [name, list] of Object.entries(times)) console.log(`${name.padEnd(18)} ${list.map((x) => Math.round(x)).join(' ')} ms`);
if (refusals.length) console.log(`refused: ${[...new Set(refusals)].join(' | ')}`);
console.log(wrong.length ? `complaints of the page:\n${[...new Set(wrong)].slice(0, 12).join('\n')}` : 'no complaints of the page');
await browser.close();
process.exit(wrong.length ? 1 : 0);
