/**
 * The student: does the drudgery, one piece of work at a time, and says why and how sure. Everything here is worked out
 * from the evidence and a sign list; nothing in this file can see the truth.
 *
 * How sure the student is should mean something: of the things said with 0.7, seven out of ten ought to hold. Where a
 * number cannot be had honestly it is kept low.
 */
import { clamp01, dlog, quantile, Rng } from '../kernel/index.ts';
import { scholar } from '../tongue/phon/index.ts';
import type { Form } from '../tongue/types.ts';
import type { Pool } from './clues.ts';
import { figureValues } from './figures.ts';
import { askFor, whatFollows, type Following, type Ground, type Trial } from './follow.ts';
import { wholeOf, type Whole } from './hands.ts';
import { lessonsOf, numberWords } from './lessons.ts';
import { layOut, lexis, type Entry, type Laid, type PuzzleOptions } from './lexis.ts';
import { sightOf, wordsShown, type Shown } from './pictures.ts';
import type { Told } from './names.ts';
import { readScript } from './read.ts';
import { rowHeard } from './rhyme.ts';
import { rowsOf, withoutRows } from './rows.ts';
import { solve, type ScriptGuess, type Solution, type SolveOptions } from './solve.ts';
import { layoutOf, textsOf, type Layout } from './texts.ts';
import { addsUp } from './weigh.ts';
import type { Evidence, KnownId, KnownWord, MoundId, Notebook, SignList, Suggestion, Text, TypeId } from './types.ts';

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
  /** A priori share of words that are on some list. */
  hope?: number;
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

  /**
   * The figures, from lists with a total. All values that a counting people might use are tried on the figure signs, and
   * the set wins under which most lists add up, held against the best that shuffled lists can do.
   */
  numbers(texts: readonly Text[] = this.texts): Suggestion<{ values: Map<TypeId, number>; sums: number; of: number }> {
    const figures = new Map<TypeId, number>();
    const lists: TypeId[][][] = [];
    for (const t of texts) {
      const f = t.words.filter((w) => w.figure && !w.types.includes(-1)).map((w) => w.types);
      if (f.length < 3) continue;
      lists.push(f);
      for (const w of f) for (const x of w) figures.set(x, (figures.get(x) ?? 0) + 1);
    }
    const types = [...figures].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([t]) => t);
    const known = new Set(types);
    const good = lists.filter((l) => l.every((w) => w.every((t) => known.has(t))));
    const CHOICES = [1, 5, 10, 12, 20, 60, 100, 144, 400, 1000, 3600];
    const count = (ls: readonly TypeId[][][], v: Map<TypeId, number>): number => ls.filter((l) => addsUp(l, (t) => v.get(t) ?? 0)).length;
    // The commonest signs of a figure are the units and the tens; the rest is found one after the other, each with the others as they are.
    const search = (ls: readonly TypeId[][][]): { v: Map<TypeId, number>; n: number } => {
      let best = { v: new Map<TypeId, number>(), n: -1 };
      for (const unit of types.slice(0, 3)) {
        const v = new Map<TypeId, number>([[unit, 1]]);
        for (let round = 0; round < 2; round++)
          for (const t of types) {
            if (t === unit) continue;
            let top = -1;
            let mine = v.get(t) ?? 0;
            for (const x of CHOICES) {
              if (x === 1 || [...v].some(([u, y]) => u !== t && y === x)) continue;
              v.set(t, x);
              const n = count(ls, v);
              if (n > top) [top, mine] = [n, x];
            }
            v.set(t, mine);
          }
        const n = count(ls, v);
        if (n > best.n) best = { v, n };
      }
      return best;
    };
    const found = types.length > 0 ? search(good) : { v: new Map<TypeId, number>(), n: 0 };
    const chance = types.length > 0 ? Array.from({ length: 6 }, (_, k) => {
      const all = Rng.of('numbers', this.temper.seed, k).shuffle(good.flat());
      let at = 0;
      return search(good.map((l) => all.slice(at, (at += l.length)))).n;
    }) : [0];
    // A sign that no list needs is not known by its lists.
    const needed = new Map([...found.v].filter(([t, x]) => x === 1 || CHOICES.every((y) => y === x || count(good, new Map(found.v).set(t, y)) < found.n)));
    return {
      what: `${[...needed].sort((a, b) => a[1] - b[1]).map(([t, n]) => `${this.name(t)} is ${n}`).join(', ') || 'No figures understood'}`,
      why: [`${found.n} of ${good.length} lists add up; lists put together at random give at most ${Math.max(...chance)}`],
      sure: found.n === 0 ? 0 : clamp01((found.n - Math.max(...chance)) / (found.n + 2)),
      data: { values: needed, sums: found.n, of: good.length },
    };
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

  /** Lists of words that somebody has said or written down, that of the speaker first. */
  private lists(): KnownWord[][] {
    const { sources, words } = this.e;
    return [...sources].sort((a, b) => Number(b.kind === 'speaker') - Number(a.kind === 'speaker') || a.id - b.id).map((s) => words.filter((w) => w.source === s.id)).filter((l) => l.length > 0);
  }

  /** What clues are looked for in (`clues.ts`): the texts of this script, or of all its hands. */
  pool(n?: Notebook, all: Whole = this.whole(n)): Pool {
    const { values } = figureValues(all.texts, (t) => this.e.specimens[this.list.types[t]!.best]!.glyph.strokes.length);
    const lessons = lessonsOf(this.e, this.list, all.running, values);
    return {
      e: this.e, entries: all.entries, texts: all.running, shown: all.shown, figures: values, numbers: numberWords(lessons), wares: lessons.filter((l) => l.kind === 'wares'),
      named: new Set(this.e.mounds.flatMap((m) => (m.name === undefined ? [] : [m.id]))), ...(n ? { notebook: n } : {}),
    };
  }

  /** What words mean, as far as pictures, the player's view of these pictures, and meanings in the notebook tell. */
  private meant(n?: Notebook): Map<string, ReadonlyMap<string, number>> {
    const out = new Map<string, ReadonlyMap<string, number>>();
    for (const s of this.shown.values()) {
      const seen = s.beside.flatMap(({ type }) => {
        const v = n?.values.get(type);
        return v?.value.t === 'word' ? [{ means: v.value.means, sure: v.hand === 'ink' ? 0.95 : 0.7 }] : [];
      })[0];
      out.set(s.key, seen ? new Map([...[...s.means].map(([m, p]) => [m, p * (1 - seen.sure)] as const), [seen.means, seen.sure + (s.means.get(seen.means) ?? 0) * (1 - seen.sure)] as const]) : s.means);
    }
    for (const [key, m] of n?.meanings ?? []) if (m.hand === 'ink' || !out.has(key)) out.set(key, new Map([[m.means, m.hand === 'ink' ? 0.95 : 0.6]]));
    return out;
  }

  /** The puzzle of the values as it follows from the evidence and from what the notebook is sure of. */
  puzzle(o: Partial<PuzzleOptions> & { notebook?: Notebook } = {}): Laid {
    const anchors: PuzzleOptions['anchors'] = [...(o.anchors ?? [])];
    for (const q of o.notebook?.equations ?? []) if (q.hand === 'ink') anchors.push({ key: q.word, ...(q.known === undefined ? {} : { known: q.known }), ...(q.mound === undefined ? {} : { mound: q.mound }) });
    const fixed = new Map<TypeId, Form>(o.fixed ?? []);
    for (const [t, v] of o.notebook?.values ?? []) if (v.hand === 'ink' && v.value.t === 'sound') fixed.set(t, v.value.form);
    const means = o.means ?? this.meant(o.notebook);
    return layOut(this.e, this.entries, { kind: o.kind ?? this.kind().data.kind, anchors, fixed, ...(o.sources ? { sources: o.sources } : {}), ...(o.most ? { most: o.most } : {}), ...(means.size > 0 ? { means } : {}) });
  }

  /** A set of values with what would follow from it, found by search. Takes seconds. */
  tryThis(o: Partial<PuzzleOptions> & { notebook?: Notebook; solve?: Partial<SolveOptions> } = {}): Suggestion<Attempt> {
    const laid = this.puzzle(o);
    const names = this.readNames(laid, o.notebook);
    if (names) return names;
    const solution = solve(laid.puzzle, { seed: this.temper.seed, ...(this.temper.hope === undefined ? {} : { hope: this.temper.hope }), ...o.solve });
    const courage = this.temper.courage ?? 0.5;
    const claims = solution.matches.filter((m) => m.sure >= courage).sort((a, b) => b.sure - a.sure || laid.entries[b.word]!.count - laid.entries[a.word]!.count || a.word - b.word);
    const equations: Attempt['equations'] = claims.map((m) => ({ word: laid.entries[m.word]!.key, ...laid.known[m.known]!, sure: m.sure, why: this.reasons(laid, claims, m) }));
    const claimed = equations.length;
    return {
      what: `${laid.types.length} signs with a value, ${claimed} words that may be known`,
      why: equations.slice(0, 6).map((q) => `${this.spell(q.word)} = ${q.known !== undefined ? this.e.words[q.known]!.means.replace(/^f:/, '') : `the name of mound ${q.mound! + 1}`}: ${q.why.join('; ')}`),
      sure: claimed === 0 ? 0 : clamp01(equations.reduce((a, q) => a + q.sure, 0) / claimed),
      data: { laid, solution, equations },
    };
  }

  /** Scripts with class signs open by the names of the mounds. Without class signs nothing tells a name from other words, and whole lists have to speak. */
  private readNames(laid: Laid, n?: Notebook): Suggestion<Attempt> | undefined {
    // Signs for sounds and signs for classes together are never so few: what stands at the head of words there is a sound.
    if (this.kind().data.signs < 60) return undefined;
    const whole = this.whole(n);
    const names: Told[] = [
      ...this.e.mounds.flatMap((m) => (m.name === undefined ? [] : [{ of: 'mounds' as const, form: m.name, mound: m.id }])),
      ...(this.e.names ?? []).flatMap((x) => (x.of === 'months' || x.of === 'gods' || (x.of === 'mounds' && !this.e.mounds.some((m) => m.name === x.form)) ? [{ of: x.of, form: x.form, is: x.is }] : [])),
    ];
    const heard = rowHeard(this.e), row = whole.rows[0];
    const voice = this.e.words.filter((w) => w.source === (heard?.source ?? this.e.sources[0]?.id)).map((w) => w.form);
    const beside = { voice, ...(heard && row ? { row: { lines: heard.lines, row: row.signs, breaks: row.breaks, sure: heard.sure } } : {}) };
    const r = readScript(this.pool(n, whole), names, 'words-and-syllables', { seed: this.temper.seed, name: (t) => this.name(t), beside, lists: this.lists().slice(0, 1) });
    if (!r) return undefined;
    // What is found is told for each hand in its own signs.
    const values = new Map([...r.values].flatMap(([t, v]) => (whole.types.get(t) ?? [t]).map((x) => [x, v] as const)));
    const all = r.equations.flatMap((q) => (whole.keys.get(q.word) ?? [q.word]).map((word) => ({ ...q, word })));
    // A word is one thing: the surest.
    const met = new Set<string>();
    const equations = all.filter((q) => q.sure >= (this.temper.courage ?? 0.3) && !met.has(q.word) && met.add(q.word));
    const types = [...laid.types, ...[...values.keys()].filter((t) => !laid.types.includes(t))];
    const at = new Map(laid.entries.map((x, i) => [x.key, i]));
    const known = new Map(laid.known.flatMap((x, i) => ('mound' in x ? [[x.mound, i] as const] : [])));
    const matches = all.flatMap((q) => (q.mound !== undefined && at.has(q.word) && known.has(q.mound) ? [{ word: at.get(q.word)!, known: known.get(q.mound!)!, sure: q.sure }] : []));
    const said = new Set(equations.flatMap((q) => (q.known === undefined ? [q.mound ?? q.name!.form] : []))).size, words = new Set(equations.flatMap((q) => (q.known === undefined ? [] : [q.known]))).size;
    const calls = (q: (typeof equations)[number]): string =>
      q.known !== undefined ? this.e.words[q.known]!.means.replace(/^f:/, '') : `the name of ${q.mound !== undefined ? `mound ${q.mound + 1}` : q.name!.of === 'gods' ? `the god ${q.name!.is}` : q.name!.is}`;
    return {
      what: said + words === 0 ? 'Nothing that would hold' : `${r.values.size} signs with a value, ${said} ${said === 1 ? 'name' : 'names'} and ${words} ${words === 1 ? 'word' : 'words'} found in the texts`,
      why: equations.slice(0, 6).map((q) => `${this.spell(q.word)} = ${calls(q)}: ${q.why.join('; ')}`),
      sure: equations.length === 0 ? 0 : clamp01(equations.reduce((a, q) => a + q.sure, 0) / equations.length),
      data: { laid: { ...laid, types }, solution: { values: types.map((t) => values.get(t) ?? { form: '', sure: 0, second: '' }), matches, laws: [], gain: r.evidence }, equations },
    };
  }

  private spell(key: string): string {
    return key.split('-').map((t) => this.name(Number(t))).join(' ');
  }

  /** Why a word is thought to be that word: what stands beside it, who says it so today, and which other matches use its signs. */
  private reasons(laid: Laid, claims: readonly Solution['matches'][number][], m: Solution['matches'][number]): string[] {
    const x = laid.entries[m.word]!, k = laid.known[m.known]!;
    const why: string[] = [];
    const s = this.shown.get(x.key);
    const word = 'known' in k ? this.e.words[k.known]! : undefined;
    if (s && word) {
      const uses = s.beside.reduce((a, b) => a + b.n, 0);
      const p = s.means.get(word.means) ?? 0;
      const thing = word.means.replace(/-/g, ' ');
      why.push(p > 0.15 ? `stands before a picture that may be ${/^[aeiou]/.test(thing) ? 'an' : 'a'} ${thing} ${uses === 1 ? 'once' : `${uses} times`}` : `stands before a picture ${uses === 1 ? 'once' : `${uses} times`}`);
    }
    if (word) {
      const source = this.e.sources.find((q) => q.id === word.source)!;
      why.push(`${source.kind === 'speaker' ? 'the speaker says' : `${source.title} has`} ${scholar(word.form)}`);
    } else if ('mound' in k) {
      const at = x.mounds.get(k.mound) ?? 0;
      why.push(`${at} of its ${x.count} uses are from mound ${k.mound + 1}, which is called ${scholar(this.e.mounds.find((q) => q.id === k.mound)!.name!)}`);
    }
    // The signs it has in common with other matches: what makes one equation believable is that the others need the same sounds.
    const others = claims.filter((c) => c.word !== m.word && c.known !== m.known && laid.entries[c.word]!.types.some((t) => x.types.includes(t)));
    if (others.length > 0) {
      const shared = new Set(others.flatMap((c) => laid.entries[c.word]!.types.filter((t) => x.types.includes(t))));
      why.push(`${[...shared].slice(0, 4).map((t) => this.name(t)).join(', ')} ${shared.size === 1 ? 'says' : 'say'} the same in ${others.length} other ${others.length === 1 ? 'match' : 'matches'}`);
    }
    return why;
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

export interface Attempt {
  laid: Laid;
  solution: Solution;
  /** The surest first, each with its reasons in plain words. */
  equations: { word: string; known?: KnownId; mound?: MoundId; name?: { of: Told['of']; is: string; form: Form }; sure: number; why: string[] }[];
}

/** An attempt written into a notebook in pencil. */
export function jot(n: Notebook, a: Attempt): Notebook {
  const values = new Map(n.values);
  a.laid.types.forEach((t, i) => {
    const v = a.solution.values[i]!;
    if (values.get(t)?.hand !== 'ink' && v.sure > 0.3 && v.form !== '') values.set(t, { value: { t: 'sound', form: v.form }, hand: 'pencil' });
  });
  const inked = new Set(n.equations.filter((q) => q.hand === 'ink').map((q) => q.word));
  return { ...n, values, equations: [...n.equations.filter((q) => q.hand === 'ink'), ...a.equations.filter((q) => !inked.has(q.word)).map(({ sure: _, why: __, ...q }) => ({ ...q, hand: 'pencil' as const }))] };
}
