/** An evening with the signs. They learn what the visitor believes, and put it to use at once. */
import type { ConceptId } from '../history/types.ts';
import type { Glyph } from '../script/types.ts';
import { bare, similarity } from '../tongue/phon/index.ts';
import type { Form } from '../tongue/types.ts';
import { ALIKE, AT_HOME, AT_SCHOOL, CHANGED_MIND, HARD, HAVE, LESSON_END, LESSON_FIRST, LESSON_MORE, NAME, NAME_NEAR, NAME_OWN, NAME_READ, PRACTICE, REBUS, SHAPES, type Name, type Shape } from './lines/writing.ts';
import { close, open } from './scenes.ts';
import { Pen } from './spell.ts';
import { mark, nameOf, type Telling } from './talk.ts';
import type { Asked, TaughtSign } from './types.ts';

/** What one can say about a sign at first sight. */
function shapeOf(g: Glyph, nth: number): Shape {
  const strokes = g.strokes.filter((s) => s.dot === undefined);
  // The same direction, whichever way the stroke is drawn: the double angle, without trigonometry.
  const way = strokes.map((s) => {
    const dx = s.pts.at(-2)! - s.pts[0]!;
    const dy = s.pts.at(-1)! - s.pts[1]!;
    const d = dx * dx + dy * dy || 1;
    return [(dx * dx - dy * dy) / d, (2 * dx * dy) / d] as const;
  });
  const [a] = way;
  const level = way.filter((w) => a !== undefined && w[0] * a[0] + w[1] * a[1] > 0.9).length;
  return { strokes: g.strokes.length, closed: strokes.some((s) => s.closed === true), dots: g.strokes.length - strokes.length, curved: strokes.some((s) => s.curve && s.pts.length > 4), comb: level >= 3 && level >= strokes.length - 1, nth };
}

/** How far apart two shapes are: from stroke to stroke, in the order in which they are drawn. */
function apart(a: Glyph, b: Glyph): number {
  if (a.strokes.length !== b.strokes.length) return 1;
  let sum = 0;
  for (let i = 0; i < a.strokes.length; i++) {
    const [p, q] = [a.strokes[i]!.pts, b.strokes[i]!.pts];
    const at = (pts: number[], w: number, end: boolean): [number, number] => [(end ? pts.at(-2)! : pts[0]!) / w, end ? pts.at(-1)! : pts[1]!];
    for (const end of [false, true]) {
      const [x0, y0] = at(p, a.width, end);
      const [x1, y1] = at(q, b.width, end);
      sum += Math.abs(x0 - x1) + Math.abs(y0 - y1);
    }
  }
  return sum / (a.strokes.length * 2);
}

export function write(t: Telling, asked: Extract<Asked, { t: 'write' }>): void {
  const { x, mem } = t;
  const rng = x.rng.fork('write');
  const first = mem.signs.length === 0;
  const lesson = ++mem.lessons;
  open(t);
  if (!first) atHome(t);
  t.draw(first ? 'lesson-first' : 'lesson-more', first ? LESSON_FIRST : LESSON_MORE);

  const tonight = asked.signs.slice(0, 15);
  const said = (f: Form): string => mark('', bare(f));
  const known = new Map(mem.signs.map((s) => [s.name, s]));
  let row: TaughtSign[] = [];
  let talks = 0;
  const flush = (): void => {
    if (row.length === 0) return;
    const list = row.map((s) => said(s.sound));
    const many = `${list.slice(0, -1).join(', ')} and ${list.at(-1)}`;
    t.put(row.length === 1 ? `> And ${list[0]}.` : rng.fork('row', row[0]!.name).pick([`> ${list.join(', ')}.`, `> This is ${many}.`, `> Then ${many}.`]));
    row = [];
  };
  const sounds = [...x.own.sounds];
  const mean = new Map(x.own.all.map((e) => [bare(e.form), e.concept] as const));
  tonight.forEach((s, i) => {
    const f = bare(s.sound);
    const old = known.get(s.name);
    const room = talks < 4 && t.lines.length < 16;
    const say = <R>(id: string, use: () => R): boolean => {
      if (!room || !rng.fork(id, s.name).chance(id === 'shape' ? 0.42 : 0.85)) return false;
      flush();
      const n = t.lines.length;
      use();
      if (t.lines.length > n) talks++;
      return t.lines.length > n;
    };
    const twin = tonight.slice(0, i).find((o) => apart(o.glyph, s.glyph) < 0.09);
    const word: ConceptId | undefined = f.length > 1 ? mean.get(f) : undefined;
    const strange = [...f].some((c) => Math.max(...sounds.map((q) => similarity(c, q))) < 0.62);
    let done = false;
    if (old && bare(old.sound) !== f) done = say('changed', () => t.choose('changed-mind', CHANGED_MIND, (r) => r(x, said(s.sound), said(old.sound)), (l) => t.put(l)));
    else if (old) done = say('have', () => t.choose('have', HAVE, (r) => r(x, said(s.sound)), (l) => t.put(l)));
    else if (word) done = say('rebus', () => t.choose('rebus', REBUS, (r) => r(x, said(s.sound), nameOf(word)), (l) => t.put(l)));
    else if (strange) done = say('hard', () => t.choose('hard', HARD, (r) => r(x, said(s.sound)), (l) => t.put(l)));
    else if (twin) done = say('alike', () => t.choose('alike', ALIKE, (r) => r(x, said(twin.sound), said(s.sound)), (l) => t.put(l)));
    if (!done) done = say('shape', () => t.choose('shape', SHAPES, (r) => r(x, shapeOf(s.glyph, i + 1), said(s.sound)), (l) => t.put(l)));
    if (!done) row.push(s);
    if (row.length === 5) flush();
    if (i === 6) {
      flush();
      t.draw('practice', PRACTICE);
    }
    // A new value takes the place of the old one: they write what they were told last.
    if (old) mem.signs[mem.signs.indexOf(old)] = s;
    else mem.signs.push(s);
    known.set(s.name, s);
  });
  flush();
  if (tonight.length > 0 && tonight.length <= 6) t.draw('practice', PRACTICE);

  const pen = new Pen(x.me.key, mem.signs, lesson);
  if (first && tonight.length > 0) {
    const name = x.me.name;
    const steps = pen.spell(name);
    const away = steps.filter((s) => s.sign && s.sound !== bare(s.sign.sound)).sort((a, b) => similarity(a.sound, bare(a.sign!.sound)) - similarity(b.sound, bare(b.sign!.sound)))[0];
    const own = steps.find((s) => !s.sign);
    const says = pen.aloud(name);
    const n: Name = {
      signs: steps.length,
      ...(away ? { near: { piece: said(away.sound), sign: said(away.sign!.sound) } } : {}),
      ...(own ? { own: { piece: said(own.sound), thing: pen.thing(own.sound) } } : {}),
      ...(says !== bare(name) ? { says: said(says) } : {}),
    };
    t.choose('name', NAME, (r) => r(x, n), (l) => t.put(l));
    if (own) t.choose('name-own', NAME_OWN, (r) => r(x, n), (l) => t.put(l));
    else if (away) t.choose('name-near', NAME_NEAR, (r) => r(x, n), (l) => t.put(l));
    t.choose('name-read', NAME_READ, (r) => r(x, n), (l) => t.put(l));
  }
  const rows: Form[][] = [[x.me.name]];
  // Under the name everything they know, each sign for itself.
  for (let i = 0; i < tonight.length; i += 8) rows.push(tonight.slice(i, i + 8).map((s) => s.sound));
  t.told.written = rows.map((r, i) => pen.write(r, i));
  if (t.lines.length < 22) t.draw('lesson-end', LESSON_END);
  // With a shelf of its own, so that nothing else is drawn otherwise in a game that has been played already.
  if (lesson === 1) t.draw('letters-at-school', AT_SCHOOL);
  close(t);
}

/** What there is to see in the house of somebody who can write. */
export function atHome(t: Telling): boolean {
  const { x, mem } = t;
  if (mem.signs.length < 6) return false;
  const pen = new Pen(x.me.key, mem.signs, mem.lessons);
  const signs = (c: string): number => pen.spell(x.own.form(c)).length;
  return t.choose('at-home', AT_HOME, (r) => r(x, signs), (say) => t.put(say)) !== undefined;
}

