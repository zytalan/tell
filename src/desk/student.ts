/**
 * The student: does the drudgery, one piece of work at a time, and says why and how sure. Everything here is worked out
 * from the evidence and a sign list; nothing in this file can see the truth.
 *
 * How sure the student is should mean something: of the things said with 0.7, seven out of ten ought to hold. Where a
 * number cannot be had honestly it is kept low.
 */
import { clamp01, dlog, quantile, Rng } from '../kernel/index.ts';
import { scholar } from '../tongue/phon/index.ts';
import type { Pool } from './clues.ts';
import { figureValues, type FigureValues } from './figures.ts';
import { askFor, whatFollows, type Following, type Ground, type Trial } from './follow.ts';
import { wholeOf, type Whole } from './hands.ts';
import { lessonsOf, numberWords } from './lessons.ts';
import { lexis, type Entry } from './lexis.ts';
import { sightOf, wordsShown, type Shown } from './pictures.ts';
import { readTexts, type Reading } from './reader.ts';
import { rowsOf, withoutRows } from './rows.ts';
import { layoutOf, textsOf, type Layout } from './texts.ts';
import type { Evidence, MoundId, Notebook, ScriptGuess, SignList, Suggestion, Text, TypeId } from './types.ts';

export interface SignCount {
  type: TypeId;
  count: number;
  first: number;
  last: number;
  alone: number;
}

/** What the student would bring to a problem beside the evidence. The rival has less of the texts and more courage. */
export interface Temper {
  seed: string;
  /** Share of the pieces that are looked at. */
  share?: number;
  /** Claims below this are not made. */
  courage?: number;
}

export class Student {
  readonly e: Evidence;
  readonly list: SignList;
  readonly script: number;
  readonly layout: Layout;
  readonly texts: Text[];
  readonly entries: Entry[];
  /** Words that stand beside pictures, and what the pictures seem to be. */
  readonly shown: Map<string, Shown>;
  private readonly temper: Temper;
  private readonly wholes = new Map<string, Whole>();

  constructor(e: Evidence, list: SignList, script: number, temper: Temper = { seed: 'student' }) {
    this.e = e;
    this.list = list;
    this.script = script;
    this.temper = temper;
    this.layout = layoutOf(e, list, script);
    this.texts = textsOf(e, list, script, this.layout).filter((t) => this.looksAt(t));
    // A row of signs is a text and has no words.
    const running = withoutRows(this.texts, rowsOf(e, this.texts, script));
    this.entries = lexis(running);
    this.shown = wordsShown(running, this.layout.pictures ?? new Map(), (t) => sightOf(e, list, t, 1, true));
  }

  private looksAt(t: Text): boolean {
    const { seed, share } = this.temper;
    return share === undefined || Rng.of('student', seed).fork(t.piece, t.block).float() < share;
  }

  private name(t: TypeId): string {
    return this.list.types[t]?.name ?? '?';
  }

  /** This script with all others that are hands of it, in its own signs, and the row of signs if there is one. Takes a second the first time. */
  whole(n?: Notebook): Whole {
    const said = n?.pairs ?? [];
    const key = said.join('/');
    return this.wholes.get(key) ?? this.wholes.set(key, wholeOf(this.e, this.list, this.script, { read: (t) => this.looksAt(t), said })).get(key)!;
  }

  /** How often each sign stands where. */
  counts(): SignCount[] {
    const by = new Map<TypeId, SignCount>();
    for (const x of this.entries)
      x.types.forEach((t, i) => {
        const c = by.get(t) ?? by.set(t, { type: t, count: 0, first: 0, last: 0, alone: 0 }).get(t)!;
        c.count += x.count;
        if (x.types.length === 1) c.alone += x.count;
        else if (i === 0) c.first += x.count;
        else if (i === x.types.length - 1) c.last += x.count;
      });
    return [...by.values()].sort((a, b) => b.count - a.count || a.type - b.type);
  }

  /**
   * How many signs the script has and what kind that makes it. A sign list is never complete: the signs met only once tell
   * how many have not been met at all (Chao's estimate). Letters come in twenties and thirties, syllables from fifty to a
   * hundred and twenty, words by the hundred.
   */
  kind(): Suggestion<{ signs: number; seen: number; kind: ScriptGuess }> {
    const counts = this.counts();
    // What a hand did once or twice in a long text is as likely a slip of the sorting as a sign.
    const total = counts.reduce((n, c) => n + c.count, 0);
    const real = counts.filter((c) => c.count >= Math.max(2, total / 4000));
    const once = counts.filter((c) => c.count === 1).length, twice = Math.max(1, counts.filter((c) => c.count === 2).length);
    const signs = Math.round(real.length + Math.min(real.length * 0.4, (0.25 * once * once) / (2 * twice)));
    const length = this.entries.reduce((n, x) => n + x.types.length * x.count, 0) / Math.max(1, this.entries.reduce((n, x) => n + x.count, 0));
    let kind: ScriptGuess = signs < 34 ? (length < 3.9 ? 'consonants' : 'letters') : signs < 48 ? 'marked' : signs < 150 ? 'syllabary' : 'words-and-syllables';
    // Forty signs and long words: letters with marks. Forty and short ones: a small syllabary.
    if (kind === 'marked' && length < 3.6) kind = 'syllabary';
    const edges = [34, 48, 150].map((x) => Math.abs(dlog(signs / x)));
    return {
      what: `${real.length} signs met so far, about ${signs} in all: ${{ consonants: 'consonants', letters: 'letters', marked: 'letters with marks', syllabary: 'syllables', 'words-and-syllables': 'signs for words and syllables' }[kind]}`,
      why: [`${once} signs were met only once`, `a word has ${length.toFixed(1)} signs on average`],
      sure: clamp01(0.45 + 0.8 * Math.min(...edges)),
      data: { signs, seen: real.length, kind },
    };
  }

  /** What the signs of figures are worth, from the way they are heaped, from lists with a total, and from lists that count from one (`figures.ts`). */
  numbers(texts: readonly Text[] = this.texts): Suggestion<{ values: Map<TypeId, number>; sums: number; of: number }> {
    const f = this.worth(texts);
    const values = new Map([...f.values].filter(([t, n]) => n > 0 && f.sure.get(t)! >= 0.6).sort((a, b) => a[1] - b[1] || a[0] - b[0]));
    const none = [...f.values].filter(([t, n]) => n === 0 && f.sure.get(t)! >= 0.6).map(([t]) => this.name(t));
    const all = [...values.keys()].reduce((n, t) => n + f.uses.get(t)!, 0);
    return {
      what: `${[...values].map(([t, n]) => `${this.name(t)} is ${n}`).join(', ') || 'No figures understood'}${none.length > 0 ? `; ${none.join(' and ')} ${none.length > 1 ? 'are no numbers' : 'is no number'}` : ''}`,
      why: [...[...values].flatMap(([t]) => (f.most.get(t)! > 1 ? [`${this.name(t)} is met up to ${f.most.get(t)} times in a row, never oftener`] : [])).slice(0, 3), ...(f.of > 0 ? [`${f.sums} of ${f.of} lists add up`] : [])],
      sure: all === 0 ? 0 : [...values.keys()].reduce((n, t) => n + f.uses.get(t)! * f.sure.get(t)!, 0) / all,
      data: { values, sums: f.sums, of: f.of },
    };
  }

  /** The signs of figures; by how many strokes each is drawn says which is the plainest. */
  private worth(texts: readonly Text[]): FigureValues {
    return figureValues(texts, (t) => this.e.specimens[this.list.types[t]!.best]!.glyph.strokes.length);
  }

  /** Words that begin alike and end differently, and the endings that go with the same stems. */
  endings(): Suggestion<{ ending: string; stems: number; sisters: string[] }[]> {
    const stems = new Map<string, Set<string>>();
    for (const x of this.entries)
      for (let cut = Math.max(1, x.types.length - 2); cut <= x.types.length; cut++) {
        const stem = x.types.slice(0, cut).join('-');
        if (cut < 2) continue;
        (stems.get(stem) ?? stems.set(stem, new Set()).get(stem)!).add(x.types.slice(cut).join('-'));
      }
    const with_ = new Map<string, Set<string>>();
    for (const [stem, ends] of stems) if (ends.size >= 2) for (const x of ends) if (x !== '') (with_.get(x) ?? with_.set(x, new Set()).get(x)!).add(stem);
    const list = [...with_].filter(([, s]) => s.size >= 3).sort((a, b) => b[1].size - a[1].size || (a[0] < b[0] ? -1 : 1)).slice(0, 14);
    const data = list.map(([ending, s]) => ({ ending, stems: s.size, sisters: list.filter(([x, u]) => x !== ending && [...s].filter((k) => u.has(k)).length >= 2).map(([x]) => x) }));
    return {
      what: data.length === 0 ? 'No endings to be seen yet' : `Endings: ${data.slice(0, 6).map((d) => `${d.ending.split('-').map((t) => this.name(Number(t))).join(' ')} (${d.stems} stems)`).join(', ')}`,
      why: ['words that are the same up to the last one or two signs'],
      sure: data.length === 0 ? 0 : clamp01(data[0]!.stems / (data[0]!.stems + 6)),
      data,
    };
  }

  /**
   * The grid. Where a word is the same but for one sign in the middle or at the end, and the same two signs take each
   * other's place after several stems, they most likely begin with the same consonant (the stem's last) and differ in the
   * vowel (the ending's first), or the other way round. Chance is how often the two would meet at all, given how common both are.
   */
  grid(): Suggestion<{ a: TypeId; b: TypeId; stems: number; odds: number }[]> {
    const at = new Map<string, Map<TypeId, number>>();
    for (const x of this.entries)
      if (x.types.length >= 3)
        for (let i = 1; i < x.types.length; i++) {
          const frame = `${x.types.slice(0, i).join('-')}_`;
          const m = at.get(frame) ?? at.set(frame, new Map()).get(frame)!;
          m.set(x.types[i]!, (m.get(x.types[i]!) ?? 0) + 1);
        }
    const pairs = new Map<string, { a: TypeId; b: TypeId; stems: number }>();
    const uses = new Map<TypeId, number>();
    let frames = 0;
    for (const [frame, m] of at) {
      if (frame.split('-').length < 2 || m.size < 2) continue;
      frames++;
      const ts = [...m.keys()].sort((a, b) => a - b);
      for (const t of ts) uses.set(t, (uses.get(t) ?? 0) + 1);
      for (let i = 0; i < ts.length; i++) for (let j = i + 1; j < ts.length; j++) {
        const k = `${ts[i]}/${ts[j]}`;
        const p = pairs.get(k);
        if (p) p.stems++;
        else pairs.set(k, { a: ts[i]!, b: ts[j]!, stems: 1 });
      }
    }
    const data = [...pairs.values()]
      .filter((p) => p.stems >= 2)
      .map((p) => ({ ...p, odds: p.stems / Math.max(0.1, (uses.get(p.a)! * uses.get(p.b)!) / Math.max(1, frames)) }))
      .filter((p) => p.odds > 1.5)
      .sort((x, y) => y.stems * dlog(y.odds) - x.stems * dlog(x.odds) || x.a - y.a || x.b - y.b)
      .slice(0, 40);
    return { what: `${data.length} pairs of signs that share a sound`, why: ['they take each other\'s place after the same beginnings, oftener than chance would have it'], sure: data.length === 0 ? 0 : 0.5, data };
  }

  /** For each mound with a known name: words at home there that could be it. */
  names(): Suggestion<{ mound: MoundId; key: string; score: number; count: number; sure: number }[]> {
    const data = this.e.mounds.flatMap((m) => {
      if (!m.name) return [];
      const long = m.name.length / 2;
      const list = this.entries
        .filter((x) => x.types.length >= 2 && (x.mounds.get(m.id) ?? 0) >= 2)
        .map((x) => {
          const here = x.mounds.get(m.id)!;
          const share = here / x.count;
          const fit = 1 / (1 + Math.abs(x.types.length - long) / 1.5);
          // In many texts of the place, rather than many times in one.
          return { mound: m.id, key: x.key, count: here, score: Math.sqrt(here) * share * share * fit * (x.pieces.size >= 2 ? 1 : 0.4), sure: 0 };
        })
        .sort((a, b) => b.score - a.score || (a.key < b.key ? -1 : 1))
        .slice(0, 8);
      const all = list.reduce((n, x) => n + x.score * x.score, 0) + 1;
      return list.map((x) => ({ ...x, sure: (0.6 * x.score * x.score) / all }));
    });
    const best = quantile(data.map((d) => d.sure), 0.9);
    return { what: `Words that may be the names of ${new Set(data.map((d) => d.mound)).size} mounds`, why: ['found mostly on one mound, in several texts, about as long as its name today'], sure: data.length ? best : 0, data };
  }

  /** What clues are looked for in (`clues.ts`): the texts of this script, or of all its hands. */
  pool(n?: Notebook, all: Whole = this.whole(n)): Pool {
    const { values } = this.worth(all.texts);
    const lessons = lessonsOf(this.e, this.list, all.running, values);
    return {
      e: this.e, entries: all.entries, texts: all.running, shown: all.shown, figures: values, numbers: numberWords(lessons), wares: lessons.filter((l) => l.kind === 'wares'),
      named: new Set(this.e.mounds.flatMap((m) => (m.name === undefined ? [] : [m.id]))), ...(n ? { notebook: n } : {}),
    };
  }

  /** A night with all lists: what words may be, and what signs may say, if what stands in the notebook is so. Takes a minute where there is much to read. */
  tryThis(o: { notebook?: Notebook; chains?: number; dealt?: number } = {}): Suggestion<Reading> {
    const whole = this.whole(o.notebook), courage = this.temper.courage ?? 0.25;
    const r = readTexts(this.e, whole, this.pool(o.notebook, whole), { seed: this.temper.seed, name: (t) => this.name(t), ...o });
    if (!r) return { what: 'Nothing to begin with', why: ['there are no texts, or no list of words'], sure: 0, data: { values: new Map(), equations: [], given: 0, fit: 0, dealt: [] } };
    const equations = r.equations.filter((q) => q.sure >= courage);
    // A word that is written in several ways is one word.
    const words = [...new Map(equations.map((q) => [`${q.known}/${q.mound}/${q.sure}`, q])).values()];
    const calls = (q: (typeof words)[number]): string => (q.known !== undefined ? this.e.words[q.known]!.means.replace(/^f:/, '') : `the name of mound ${q.mound! + 1}`);
    return {
      what: words.length === 0 ? 'Nothing that would hold' : `${words.length} ${words.length === 1 ? 'word' : 'words'} that may be known`,
      why: [...(fitInWords(r) ?? []), ...words.slice(0, 6).map((q) => `${this.spell(q.word)} = ${calls(q)}: ${q.why.join('; ')}`)],
      sure: words.length === 0 ? 0 : clamp01(words.reduce((a, q) => a + q.sure, 0) / words.length),
      data: { ...r, equations },
    };
  }

  private spell(key: string): string {
    return key.split('-').map((t) => this.name(Number(t))).join(' ');
  }

  /** What `whatFollows` and `askFor` go by. */
  get ground(): Ground {
    return { e: this.e, entries: this.entries, shown: this.shown, name: (t) => this.name(t), say: scholar };
  }

  /** What an equation would bring, before it is written down. Answers at once. */
  follows(n: Notebook, q: Trial): Following {
    return whatFollows(this.ground, n, q);
  }

  /** What to ask the last speaker about in the winter. */
  askFor(n: Notebook): ReturnType<typeof askFor> {
    return askFor(this.ground, n);
  }

  /** Where texts would help most: where the signs least understood are written, and mounds of which too few words are known. */
  whereNext(): Suggestion<{ mound: MoundId; worth: number }[]> {
    const rare = new Map(this.counts().map((c) => [c.type, 1 / (1 + c.count)]));
    const worth = new Map<MoundId, { gain: number; signs: number }>();
    for (const t of this.texts) {
      const w = worth.get(t.mound) ?? worth.set(t.mound, { gain: 0, signs: 0 }).get(t.mound)!;
      for (const x of t.words) for (const s of x.types) if (s >= 0) {
        w.gain += rare.get(s) ?? 0;
        w.signs++;
      }
    }
    // Per sign of text: a mound whose texts are full of rare signs pays more than one that says the same again.
    const data = [...worth].map(([mound, w]) => ({ mound, worth: w.gain / Math.max(20, w.signs) })).sort((a, b) => b.worth - a.worth || a.mound - b.mound);
    return { what: data.length === 0 ? 'Any mound with writing' : `Mound ${data[0]!.mound + 1}`, why: ['its texts use most of the signs that are still too rare to be read'], sure: 0.4, data };
  }
}

/** What speaks for the sounds in the notebook: how well all goes together with them, and with the same sounds under other signs. */
export function fitInWords(r: Pick<Reading, 'given' | 'fit' | 'dealt'>): string[] | undefined {
  if (r.dealt.length === 0) return undefined;
  const by = r.fit - Math.max(...r.dealt), mean = r.dealt.reduce((a, b) => a + b, 0) / r.dealt.length;
  const how = by > CLEARLY ? 'much better' : by > CLEARLY / 2 ? 'a little better' : by > -CLEARLY / 2 ? 'no better' : 'worse';
  return [`with the sounds of ${r.given} signs from the notebook everything goes together ${how} than with the same sounds dealt out at random (${Math.round(r.fit)} against ${Math.round(mean)})`];
}
/** From one night to the next it comes out differently by so much, without anything having changed. */
const CLEARLY = 30;

/** An attempt written into a notebook in pencil. */
export function jot(n: Notebook, r: Pick<Reading, 'values' | 'equations'>): Notebook {
  const values = new Map(n.values);
  for (const [t, v] of r.values) if (values.get(t)?.hand !== 'ink' && v.sure > 0.3 && v.form !== '') values.set(t, { value: { t: 'sound', form: v.form }, hand: 'pencil' });
  const inked = new Set(n.equations.filter((q) => q.hand === 'ink').map((q) => q.word));
  return { ...n, values, equations: [...n.equations.filter((q) => q.hand === 'ink'), ...r.equations.filter((q) => !inked.has(q.word)).map(({ sure: _, why: __, ...q }) => ({ ...q, hand: 'pencil' as const }))] };
}
