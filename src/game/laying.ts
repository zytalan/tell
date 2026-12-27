/**
 * A verse under the row of signs, as somebody lays it who pays attention: pupils wrote their signs in one order, line by line; an old
 * person still says something that means nothing and goes in lines as well; and the lines of the one end where the lines of the
 * other end. Two things hold it in place. The lines themselves, and the names of the mounds: people still say them, they stand in
 * the texts that were found there, and a sign with which such a name begins ought to come under a beat that sounds like its
 * beginning. Whether it is right shows when the texts are read with it, and not before.
 */
import { gather } from '../desk/clues.ts';
import { emptyNotebook, Student, type Whole } from '../desk/index.ts';
import { rowHeard } from '../desk/rhyme.ts';
import { OWN, openings, placesOf, verseOf, Walks, type Places, type Say } from '../desk/song.ts';
import type { Evidence, Notebook, SignList, TypeId } from '../desk/types.ts';
import { dexp, Rng } from '../kernel/index.ts';
import { bare, distance, has, SEG_MASK } from '../tongue/phon/index.ts';
import type { Form } from '../tongue/types.ts';

/** With fewer signs than these a line proves nothing. */
export const LEAST_ROW = 5;

export interface Lesson {
  /** What is said, beat by beat. */
  beats: Form[];
  /** The places of the row, and the sign that stands in each, -1 where nobody has seen it. */
  places: Places;
  signs: Int32Array;
  walks: Walks;
}

/** The row of a script beside what is said by heart, if there are both. */
export function lessonOf(e: Evidence, whole: Pick<Whole, 'rows'>): Lesson | undefined {
  const heard = rowHeard(e);
  const rows = whole.rows.filter((r) => r.signs.filter((t) => t >= 0).length >= LEAST_ROW);
  if (!heard || rows.length === 0) return undefined;
  const verse = verseOf(heard.lines, e.words.filter((w) => w.source === heard.source).map((w) => w.form));
  const places = placesOf(rows);
  return {
    beats: heard.lines.flat().map(bare),
    places,
    signs: Int32Array.from(places.row, (r, p) => (r < 0 ? -1 : rows[r]!.signs[places.at[p]!]!)),
    walks: new Walks(verse, places, openings(rows), OWN),
  };
}

/** How sharply a sound is told from another one, and how far a sign may stand from where its sound stands in the name. */
const EAR = 5;
const NEAR = 0.2;
/** A name says no more than this for one beat, nor less than that against it: names wear down, and a sign may stand for more than a sound. */
const MOST = 6;
const LEAST = 0.35;

/** The sounds of a name in the pieces in which signs may write them: a consonant with what follows it, or the vowel with which it begins. */
function pieces(form: Form): { c: number; v: number; at: number }[] {
  const s = [...bare(form)].map((x) => x.charCodeAt(0) & SEG_MASK), vowel = (x: number | undefined): boolean => x !== undefined && has(x, 'syllabic');
  const out = s.flatMap((x, i) => (vowel(x) ? (i === 0 || vowel(s[i - 1]) ? [{ c: 0, v: x }] : []) : [{ c: x, v: vowel(s[i + 1]) ? s[i + 1]! : 0 }]));
  return out.map((x, i) => ({ ...x, at: out.length < 2 ? 0 : i / (out.length - 1) }));
}

/** How alike a beat is to a piece of a name, from 0 to 1. */
function alike(b: { c: number; v: number }, n: { c: number; v: number }): number {
  const c = b.c === n.c ? 1 : b.c === 0 || n.c === 0 ? 0.03 : dexp(-EAR * distance(b.c, n.c));
  const v = b.v === n.v ? 1 : b.v === 0 || n.v === 0 ? 0.6 : 0.25 + 0.5 * dexp(-2 * distance(b.v, n.v));
  return c * v;
}

/** A language has kept so many of its words over all that time; the names of places oftener. */
const KEPT = 0.45;
const KEPT_NAME = 0.85;

/** What words that are known without reading them say for each beat on each place: how much likelier it belongs there than any other beat. */
export function byTheWords(student: Student, lesson: Lesson, notebook?: Notebook): Say {
  const { beats, signs } = lesson, { mounds, words, sources } = student.e, size = signs.length;
  const say = new Float64Array(beats.length * size).fill(1);
  const heard = beats.map((b) => pieces(b)[0] ?? { c: 0, v: 0, at: 0 });
  const { clues, classes } = gather(student.pool(notebook));
  const places = new Map<TypeId, number[]>();
  signs.forEach((t, p) => { if (t >= 0) (places.get(t) ?? places.set(t, []).get(t)!).push(p); });
  const speaker = sources.find((s) => s.kind === 'speaker')?.id, today = new Map<string, Set<Form>>();
  for (const w of words) if (w.source === speaker) (today.get(w.means) ?? today.set(w.means, new Set()).get(w.means)!).add(bare(w.form));
  for (const clue of clues) {
    const types = clue.clan.types.length > 1 && (classes.get(clue.clan.types[0]!) ?? 0) > 0.4 ? clue.clan.types.slice(1) : clue.clan.types;
    if (!types.some((t) => places.has(t))) continue;
    const sounds: { form: Form; sure: number }[] = [
      ...[...clue.names].flatMap(([m, sure]) => (mounds[m]?.name === undefined ? [] : [{ form: bare(mounds[m]!.name!), sure: KEPT_NAME * sure }])),
      ...[...clue.means].flatMap(([m, sure]) => [...(today.get(m) ?? [])].map((form, _, all) => ({ form, sure: (KEPT * sure) / all.length }))),
    ].filter((x) => x.sure >= 0.05 && x.form.length > 0);
    if (sounds.length === 0) continue;
    types.forEach((type, i) => {
      const own = places.get(type);
      if (!own) return;
      const at = types.length < 2 ? 0 : i / (types.length - 1), odds = new Float64Array(beats.length).fill(1);
      for (const { form, sure } of sounds) {
        const parts = pieces(form);
        const like = heard.map((b) => parts.reduce((a, n) => Math.max(a, alike(b, n) * dexp(-((n.at - at) * (n.at - at)) / (2 * NEAR * NEAR))), 0.02));
        const mean = like.reduce((a, b) => a + b, 0) / like.length;
        like.forEach((x, b) => { odds[b]! += sure * (Math.min(MOST, Math.max(LEAST, x / mean)) - 1); });
      }
      odds.forEach((x, b) => { for (const p of own) say[b * size + p]! *= Math.max(0.1, x); });
    });
  }
  return say;
}

/** Per beat the sign under which it comes to lie, -1 where there is none. */
export function laid({ walks, signs }: Lesson, say?: Say): TypeId[] {
  walks.run(say);
  return [...walks.best()].map((p) => (p < 0 ? -1 : signs[p]!));
}

/** What signs say, laid in one way. */
export type Laying = Map<TypeId, Form>;

/** So many times the same is laid as chance would have it, to see what comes up oftenest. */
const TIMES = 120;
/** Two layings with more than this in common are one. */
const SAME = 0.6;
/** How much a laying that has proved itself speaks for itself when more of the row has come to light. */
const HOLDS = 40;

const common = (a: Laying, b: Laying): number => [...a].filter(([t, f]) => b.get(t) === f).length / Math.max(1, Math.min(a.size, b.size));

/**
 * The sounds that signs of this script have by the verse, in the likeliest laying that has not been tried in vain. `held` is one with
 * which the texts went together: it is only carried on.
 */
export function byTheVerse(e: Evidence, list: SignList, script: number, o: { pairs?: Notebook['pairs']; held?: Laying; vain?: readonly Laying[] } = {}): Laying | undefined {
  const student = new Student(e, list, script), notebook = { ...emptyNotebook(), pairs: o.pairs ?? emptyNotebook().pairs };
  const lesson = lessonOf(e, student.whole(notebook));
  if (!lesson) return undefined;
  const { beats, signs, walks } = lesson, say = byTheWords(student, lesson, notebook);
  if (o.held) beats.forEach((b, i) => signs.forEach((t, p) => { if (t >= 0 && o.held!.get(t) === b) say[i * signs.length + p]! *= HOLDS; }));
  walks.run(say);
  const laying = (walk: Int32Array): Laying => {
    const out: Laying = new Map();
    walk.forEach((p, beat) => { const t = p < 0 ? -1 : signs[p]!; if (t >= 0 && !out.has(t)) out.set(t, beats[beat]!); });
    return out;
  };
  const fresh = (x: Laying): boolean => (o.vain ?? []).every((v) => common(x, v) < SAME), first = laying(walks.best());
  if (fresh(first)) return first;
  const rng = Rng.of('laying', script, o.vain?.length ?? 0), met: { x: Laying; n: number }[] = [];
  for (let i = 0; i < TIMES; i++) {
    const x = laying(walks.draw(rng.fork(i)));
    if (x.size < LEAST_ROW || !fresh(x)) continue;
    const had = met.find((y) => common(x, y.x) > 0.9);
    if (had) had.n++;
    else met.push({ x, n: 1 });
  }
  return met.sort((a, b) => b.n - a.n)[0]?.x;
}
