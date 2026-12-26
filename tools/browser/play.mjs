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
  console.log(String(e.message ?? e).split('\n')[0], /play\.mjs:\d+/.exec(String(e.stack))?.[0] ?? '');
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
  // While something is still being done the way on is closed.
  await page.waitForFunction((b) => [...document.querySelectorAll('button, a')].some((x) => x.textContent.trim() === b && !x.disabled), button, { timeout: 60000 }).catch(() => undefined);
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
    if (key) {
      await page.locator('.plan').focus();
      await page.keyboard.press(key);
      await page.waitForTimeout(100);
    }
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

const button = (name) => page.getByRole('button', { name, exact: true });

/** What is asked in a winter: how the sentence goes on, and what is chosen then. A part of it in every winter, so that all come. */
const ASK = [
  [/^about …$/, '.choosing .many button:not(.had)'],
  [/^for a story$/],
  [/^ask for nothing, and sit$/],
  [/^what this is …$/, '.choosing .pictures .lesson button'],
  [/ again$/],
  [/^leave h.. a notebook and a pencil$/],
  [/^how one says …$/, '.choosing .sentences button:not(.had)'],
  [/^the (hills|rivers|stars|months|gods)/],
  [/^how the story goes on$/],
  [/^read to h.. from …$/, '.choosing .to-read button:not(.photo)'],
  [/^show h.. the signs$/],
  [/^people$/],
];
/** Kinds of evenings that have been. */
const asked = new Map();

/** Six evenings, or as many as somebody opens. What is said comes at once: how long it takes otherwise is for a reader. */
const winter = async (year) => {
  for (let k = 0; k < 6; k++) {
    if (await page.locator('.nobody').count()) break;
    await page.waitForSelector('.choosing .end');
    // The desk may still be being laid out: what is read and shown comes from there.
    await page.waitForFunction(() => !document.querySelector('.choosing .laying'), undefined, { timeout: 120000 }).catch(() => wrong.push(`winter ${year}: the tablets were never laid out`));
    // What has been asked for least, and what stands at the top of it.
    const ends = await page.locator('.choosing .end').allInnerTexts();
    const [how, then] = ASK.map((x, i) => [x, asked.get(i) ?? 0, i]).filter(([[a]]) => ends.some((e) => a.test(e))).sort((a, b) => a[1] - b[1] || a[2] - b[2])[0][0];
    const no = ASK.findIndex(([a]) => a === how);
    const name = ends.filter((e) => how.test(e))[(asked.get(no) ?? 0) % ends.filter((e) => how.test(e)).length];
    asked.set(no, (asked.get(no) ?? 0) + 1);
    await page.locator('.choosing .end').getByText(name, { exact: true }).click();
    if (then) for (let i = 0; i < (/what this is/.test(name) ? 4 : 1); i++) await page.locator(then).nth(Math.min(i, (await page.locator(then).count()) - 1)).click();
    if ((asked.get(no) ?? 0) === 1) await shot(`asked-${String(how).replace(/[^a-z]+/gi, '-').replace(/^-|-$/g, '')}`);
    const t = Date.now();
    await button('Go in').click();
    await page.waitForSelector('.telling .breath', { timeout: 60000 });
    (times['an evening'] ??= []).push(Date.now() - t);
    // A rhyme is said slowly: it is looked at while it is being said.
    const rhyme = await page.locator('.telling .rhyme').count();
    if (k < 2 || rhyme) await page.waitForTimeout(rhyme ? 9000 : 3500);
    if (k === 1 || rhyme) await shot(`house-${year}${rhyme ? '-rhyme' : ''}`);
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !document.querySelector('.house.talking'), undefined, { timeout: 60000 });
    if (!(await button('Another evening').count())) break;
    await button('Another evening').click();
    await page.waitForTimeout(700);
  }
  // Somebody else has opened.
  if (!(await page.locator('.nobody').count())) return;
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.querySelector('.house.talking'), undefined, { timeout: 60000 });
  await page.waitForTimeout(1200);
  await shot(`nobody-${year}`);
};

/** One paper of each kind there is, each with another word for how sure one is. */
const spring = async () => {
  for (const [k, what] of ['sound', 'languages', 'order', 'question'].entries()) {
    await page.waitForSelector('.printing .end');
    const b = page.locator('.printing .end', { hasText: what });
    if (!(await b.count())) continue;
    await b.first().click();
    if (what === 'question') await page.locator('.printing .numbered button').nth(k).click();
    await page.locator('.how-sure button').nth(k + 1).click();
    await button('Print it').click();
    await page.waitForFunction(() => document.querySelector('.printing .begun, .printing .refused'), undefined, { timeout: 60000 });
    await refused();
    if (await button('Something else').count()) await button('Something else').click();
  }
};

/** Every answer gets a line with the keys, then a text is read to its end. */
const answers = async () => {
  await page.waitForSelector('.question-sheet');
  for (let k = 0; k < 7; k++) {
    await page.locator('.drawn-out').nth(k % 3).focus();
    for (let i = 0; i <= k; i++) await page.keyboard.press('PageUp');
    const sum = (await page.locator('.question-sheet .nr').allInnerTexts()).reduce((a, x) => a + Number(x), 0);
    if (sum !== 100) wrong.push(`question ${k + 1}: the lines are ${sum} together`);
    if (k === 0) await shot('answers');
    await page.locator('.question-sheet .step').click();
  }
  await page.waitForFunction(() => document.querySelector('.last-text .to-read, .last-text .step'), undefined, { timeout: 300000 });
  await shot('last-text');
  const texts = page.locator('.last-text .to-read button:not(.photo)');
  if (await texts.count()) await texts.first().click();
  await page.locator('.last-aloud .over .step, .last-text .step').first().click({ timeout: 300000 });
  await page.waitForSelector('.between');
  await page.locator('.between button').click();
};

/** The book of the end, page by page. */
const last = async () => {
  await page.waitForSelector('.spread', { timeout: 180000 });
  for (let k = 1; ; k++) {
    await page.waitForTimeout(500);
    await shot(`end-${k}`);
    const on = page.locator('.foot .step');
    if (await on.isDisabled()) break;
    await on.click();
  }
};

const sheet = (name) => page.locator('.register nav button', { hasText: name }).click();

/** A piece of work for the student, on their sheet of the desk. */
const student = async (what) => {
  await sheet('Student');
  const b = page.locator('.tasks button', { hasText: what });
  if (!(await b.count()) || (await b.isDisabled())) return;
  const before = await page.locator('.found-reports > li').count();
  const t = Date.now();
  await b.click();
  await page.waitForFunction((x) => document.querySelectorAll('.found-reports > li').length > x || document.querySelector('.desk .refused'), before, { timeout: 180000 }).catch(() => undefined);
  (times[what.toLowerCase()] ??= []).push(Date.now() - t);
};

/** Before anybody has told a word one can only write what one thinks: a sound under the first sign of a word. */
const byHand = async (year) => {
  if (!(await page.locator('.text .w[data-w]').count())) return void console.log(`year ${year}: nothing to read`);
  await page.locator('.text .w[data-w]').first().click();
  await page.locator('.word-card .big input').first().fill('sha');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(400);
  if (!(await page.locator('.text .v.pencil', { hasText: 'ša' }).count())) wrong.push(`year ${year}: a sound was written, and the text does not show it`);
  await shot(`sound-${year}`);
  await page.locator('.register .back').click();
  await page.waitForTimeout(400);
  if (await page.locator('.text .v.pencil', { hasText: 'ša' }).count()) wrong.push(`year ${year}: a sound could not be taken back`);
  console.log(`year ${year}: nobody has told a word that could be laid under another`);
};

/**
 * One word, as a player finds it: a sign stands alone beside figures, the student says what it looks like, the word beside it is
 * taken in hand, a told word is laid under it and written in pencil. Without a picture the name of a place has to do.
 */
const decipher = async (year) => {
  await sheet('Texts');
  const away = page.locator('.in-hand .what button');
  if (await away.count()) await away.click();
  const laid = page.locator('.word-card .laid:not(.ill) > button:first-child');
  const pictured = page.locator('.things .hold li:has(.sign-of):has(.word-of)');
  const signs = await pictured.evaluateAll((all) => all.map((li) => li.querySelector('.sign-of').dataset.s));
  for (const s of signs) {
    await page.locator(`.things .hold .sign-of[data-s="${s}"]`).first().click();
    await page.waitForSelector('.sign-card');
    const thing = page.locator('.sign-card .kinds button', { hasText: 'a word or a thing' });
    if (await thing.count()) await thing.click();
    const ask = page.locator('.sign-card button', { hasText: 'Ask the student' });
    if (await ask.count()) await ask.click();
    await page.waitForFunction(() => document.querySelector('.sign-card .eyes') || /sees nothing/.test(document.querySelector('.sign-card')?.textContent ?? ''), undefined, { timeout: 60000 });
    const seen = page.locator('.sign-card .eyes button').first();
    if (await seen.count()) {
      await seen.click();
      await page.waitForTimeout(200);
      await page.locator('.sign-card .with-count .word-of').first().click();
      await page.waitForSelector('.word-card');
      await page.waitForTimeout(300);
      if (await laid.count()) break;
    }
    await page.locator('.in-hand .what button').click();
    await page.waitForSelector('.things');
  }
  if (!(await laid.count())) {
    for (const w of await page.locator('.things .place .word-of').evaluateAll((all) => all.map((x) => x.dataset.w))) {
      await page.locator(`.things .place .word-of[data-w="${w}"]`).click();
      await page.waitForSelector('.word-card');
      const name = page.locator('.question button', { hasText: 'name of the place' });
      if (await name.count()) await name.click();
      await page.waitForTimeout(200);
      if (await laid.count()) break;
      await page.locator('.in-hand .what button').click();
      await page.waitForSelector('.things');
    }
  }
  if (!(await laid.count())) return byHand(year);
  await laid.first().click();
  await page.waitForSelector('.follows');
  await page.waitForTimeout(600);
  await shot(`word-tried-${year}`);
  const t = Date.now();
  await page.locator('.hands-on button', { hasText: 'Pencil it in' }).click();
  await page.waitForSelector('.word-card .matched');
  (times['a word written'] ??= []).push(Date.now() - t);
  await page.mouse.move(700, 80);
  await page.waitForTimeout(400);
  const [word, read] = await page.evaluate(() => [document.querySelector('.word-card .big').dataset.w, document.querySelector('.word-card .reads').innerText]);
  console.log(`year ${year}: ${word} is ${read.replace(/\s+/g, ' ')}`);
  if (!(await page.locator(`.text [data-w="${word}"] .v.pencil`).count())) wrong.push(`year ${year}: ${word} was written, and the text does not show it`);
  await shot(`word-${year}`);
  // What was written can be taken back, and stands there again when it is written again.
  await page.keyboard.press('u');
  await page.waitForFunction(() => !document.querySelector('.word-card .matched'), undefined, { timeout: 5000 }).catch(() => wrong.push(`year ${year}: ${word} could not be taken back`));
  await laid.first().click();
  await page.locator('.hands-on button', { hasText: 'Pencil it in' }).click();
  await page.waitForTimeout(500);
};

/** The sheets that nothing else has opened: every one of them has something on it, with a sign or a word in hand. */
const leaf = async (year) => {
  for (const name of ['Signs', 'Words', 'Told', 'Laws', 'Order', 'Texts']) {
    await sheet(name);
    await page.waitForTimeout(250);
    if (!(await page.locator('.leaf h1').count())) wrong.push(`year ${year}: ${name} is empty`);
    if (name === 'Signs') for (const how of await page.locator('.signs-sheet .kinds button').all()) await how.click();
    if (year === 1 || year % 4 === 0) await shot(`${name.toLowerCase()}-${year}`);
  }
};

for (let year = 1; year <= years; year++) {
  await summer(year);
  await page.locator('.between button').click();
  await page.waitForSelector('main.desk, .page', { timeout: 60000 });
  const wait = Date.now();
  await page.waitForFunction(() => document.querySelector('main.desk') && !/being sorted/.test(document.querySelector('main.desk')?.textContent ?? ''), undefined, { timeout: 180000 });
  (times['the desk laid'] ??= []).push(Date.now() - wait);
  await student('Count the signs');
  await student('Try to read it');
  const over = page.locator('.leaf button', { hasText: 'Take it all over' });
  if (await over.count()) await over.first().click();
  await page.waitForTimeout(300);
  await refused();
  await decipher(year);
  await refused();
  await leaf(year);
  await shot(`desk-${year}`);
  await page.locator('.dig .step').click();
  await page.waitForSelector('.between');
  await page.locator('.between button').click();
  await page.waitForSelector('.house');
  await winter(year);
  await refused();
  await page.locator('.dig .step').click();
  await page.waitForSelector('.between');
  await page.locator('.between button').click();
  await page.waitForSelector('.printing .end');
  await spring(year);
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
    await answers();
    await last();
  }
}

console.log(`evenings: ${[...asked].map(([i, x]) => `${String(ASK[i][0]).replace(/[\/^$]/g, '')} ${x}`).join(', ')}`);
for (const [name, list] of Object.entries(times)) console.log(`${name.padEnd(18)} ${list.map((x) => Math.round(x)).join(' ')} ms`);
if (refusals.length) console.log(`refused: ${[...new Set(refusals)].join(' | ')}`);
console.log(wrong.length ? `complaints of the page:\n${[...new Set(wrong)].slice(0, 12).join('\n')}` : 'no complaints of the page');
await browser.close();
process.exit(wrong.length ? 1 : 0);
