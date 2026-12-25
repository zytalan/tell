/**
 * One winter somebody else opens. How one learns of it, what is in the box, and what stands on the sheet, if they were taught to
 * write. All of it takes up what was there on the evenings; nothing says what it means.
 */
import { translate } from '../text/index.ts';
import { concept } from '../tongue/concepts/index.ts';
import { item } from '../tongue/meaning.ts';
import type { Utterance } from '../tongue/meaning.ts';
import { nameCase } from '../tongue/phon/index.ts';
import { jot, lastPages } from './book.ts';
import { ARRIVE, BOX, END, GRAVE, KITCHEN, LIST, SAID, SHEET, THINGS, WHEN, type After, type Late } from './lines/after.ts';
import { Pen } from './spell.ts';
import { keyOf } from './telling.ts';
import type { Memory, Shelf, Telling, X } from './talk.ts';
import type { Leavings, Line, When } from './types.ts';

/** What is left of the evenings, for whoever stands before the door. */
function after(x: X, mem: Memory, when: When, lines: readonly Line[] = []): After {
  const heard = [...mem.lines];
  const parts = new Set([...mem.parts.keys()].map((n) => keyOf(x.story.part(n).title)));
  const missing = mem.missing.at(-1)?.concept;
  return {
    within: when.year === x.me.end.year,
    words: mem.words.size,
    sentences: mem.phrases,
    ...(mem.signs.length > 0 ? { name: new Pen(x.me.key, mem.signs, mem.lessons).spell(x.me.name).length } : {}),
    book: mem.book !== undefined,
    ...(missing ? { missing } : {}),
    heard: (piece) => heard.some((l) => l.includes(piece)),
    part: (key) => parts.has(key),
    steps: (id) => mem.threads.get(id)?.step ?? 0,
    said: (piece) => lines.some((l) => l.text.includes(piece)),
  };
}

export function passing(t: Telling, when: When): void {
  const { x, mem } = t;
  const m = after(x, mem, when, t.lines);
  const draw = (id: string, shelf: Shelf<Late>): boolean => t.choose(id, shelf, (r) => r(x, m), (say) => t.put(say)) !== undefined;
  draw('late/arrive', ARRIVE);
  draw('late/said', SAID);
  draw('late/when', WHEN);
  // What goes back to an evening comes before what one would see in any house: that is there once, or fills up.
  let asked = false;
  const probe: After = { ...m, heard: (q) => note(m.heard(q)), part: (q) => note(m.part(q)), steps: (q) => (note(m.steps(q) > 0) ? m.steps(q) : 0) };
  function note(yes: boolean): boolean {
    asked ||= yes;
    return yes;
  }
  const own: Late[] = [];
  const any: Late[] = [];
  for (const r of KITCHEN) {
    asked = false;
    if (r(x, probe)) (asked ? own : any).push(r);
  }
  const n = 3 + Number(x.rng.fork('late').chance(0.4));
  let k = 0;
  while (k < n - 1 && draw('late/kitchen', own)) k++;
  while (k < n && draw('late/house', any)) k++;
  draw('late/grave', GRAVE);
  draw('late/box', BOX);
  draw('late/end', END);
}

export function leavings(x: X, mem: Memory, when: When): Leavings {
  const m = after(x, mem, when);
  const rng = x.rng.fork('box');
  const things = THINGS.flatMap((r, i) => {
    const text = r(x, m);
    // What one was told about lies on top.
    return text ? [{ text, at: rng.fork(i).float() + (r.length > 1 ? 1 : 0) }] : [];
  })
    .sort((a, b) => b.at - a.at)
    .slice(0, 4)
    .map((q) => q.text);
  const book = lastPages(x, mem);
  const list = book.length > 0 ? book : jot(x, mem, 'box', rng.fork('size').between(14, 26));
  return {
    things: [book.length > 0 ? LIST.book : LIST.own(x), ...things],
    words: list.map(({ concept: c, form, written }) => ({ concept: c, form, written })),
    ...(book.length > 0 ? { book } : {}),
    ...(mem.signs.length >= 5 ? { letter: letter(x, mem, m) } : {}),
  };
}

/** The sheet: five to ten lines, each a thing by itself, in the order in which they came to mind. */
function letter(x: X, mem: Memory, m: After): NonNullable<Leavings['letter']> {
  const rng = x.rng.fork('sheet');
  const fits = SHEET.flatMap((l, i) => {
    const said = l.say(x, m);
    if (!said || !x.own.knows(said)) return [];
    const u: Utterance = said.t === 'clause' ? { t: 's', cs: [said] } : said;
    // What anybody could write comes a little less often than what only this one can.
    return [{ u, stage: l.at, at: l.sure ? 1 + rng.fork(i).float() : rng.fork(i).float() * (l.say.length > 0 ? 1 : 0.65), i }];
  });
  const take = (stage: number, n: number): { u: Utterance; i: number }[] =>
    fits
      .filter((l) => l.stage === stage)
      .sort((a, b) => b.at - a.at || a.i - b.i)
      .slice(0, n)
      .sort((a, b) => a.i - b.i);
  const middle = take(1, 4).map((l) => l.u);
  // The word that would not come on the evenings stands there by itself, wherever it came.
  const word = mem.missing.map((q) => q.concept).filter((c) => x.own.has(c) && concept(c).pos === 'n').at(-1);
  if (word) middle.splice(rng.fork('word').int(middle.length + 1), 0, item({ t: 'np', head: { t: 'c', id: word }, num: 'sg' }));
  const us = [...take(0, 2).map((l) => l.u), ...middle, ...take(2, 2).map((l) => l.u), ...take(3, 1).map((l) => l.u)];
  const words = x.own.say(us, `${x.me.key}/sheet`);
  const pen = new Pen(x.me.key, mem.signs, mem.lessons + 1);
  return {
    lines: words.map((w, i) => pen.write(w.map((q) => q.form), i)),
    words,
    en: translate(us, (ref) => nameCase(x.own.name(ref)), true),
  };
}
