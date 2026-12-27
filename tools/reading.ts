/**
 * What the student reads of the desk of a sensible player, beside the truth: the tables of docs/notes/desk.md. The one thing
 * that the automatic player does not do is laying the rhyme under the row of signs, so here it is laid in one of these ways:
 *
 *  - `none`: nobody has laid it;
 *  - `right`: every beat under the sign of which it once was the name;
 *  - `form`: as the lines of the rhyme and of the row would have it, without a thought for sounds;
 *  - `wrong`: somewhere else.
 */
import { labelOf, plainly } from '../src/desk/company.ts';
import { emptyNotebook, Student, type Notebook, type Reading } from '../src/desk/index.ts';
import { called } from '../src/desk/plain.ts';
import { rowHeard } from '../src/desk/rhyme.ts';
import { OWN, openings, placesOf, verseOf, Walks } from '../src/desk/song.ts';
import type { TypeId } from '../src/desk/types.ts';
import { Rng } from '../src/kernel/index.ts';
import { relicsOf } from '../src/speaker/index.ts';
import { bare, scholar } from '../src/tongue/phon/index.ts';
import type { Form } from '../src/tongue/types.ts';
import { World } from '../src/world.ts';
import { mainScripts } from './clues.ts';
import { labelOfToken } from './company.ts';
import { loadDesk } from './desk.ts';
import { playerDesk, tokenOf, type Kept } from './evidence.ts';
import { loadScripts } from './scripts.ts';
import { columns } from './tongues.ts';

export type Way = 'none' | 'right' | 'form' | 'wrong';

export const mean = (x: readonly number[]): number => x.reduce((a, b) => a + b, 0) / Math.max(1, x.length);

/** The rhyme beside the row of a script, and where each beat belongs. */
interface Lesson {
  beats: Form[];
  walks: Walks;
  signs: Int32Array;
  /** Per beat the sign whose name it once was, -1 if it is not on the desk. */
  truly: number[];
}

/** What a word of the desk really is. */
interface Real {
  lexeme: number;
  mound: number;
  form: string;
  means: string;
  /** What kind of word it is, or what it means, as the company of words tells it. */
  label: string;
}

function lessonOf(k: Kept, seed: string, st: Student): Lesson | undefined {
  const whole = st.whole(), s = k.truth.open(), heard = rowHeard(k.evidence);
  const rows = whole.rows.filter((r) => r.signs.length >= 4);
  if (!heard || rows.length === 0) return undefined;
  const verse = verseOf(heard.lines, k.evidence.words.filter((w) => w.source === heard.source).map((w) => w.form)), places = placesOf(rows);
  const signs = Int32Array.from(places.row, (r, p) => (r < 0 ? -1 : rows[r]!.signs[places.at[p]!]!));
  // Which sign of the script each type is, by most of its drawings.
  const signOf = (t: TypeId): number => {
    const m = new Map<number, number>();
    for (const y of whole.types.get(t) ?? [t]) for (const id of k.signs.types[y]!.members) m.set(s.sign[id]!, (m.get(s.sign[id]!) ?? 0) + 1);
    return [...m].sort((a, b) => b[1] - a[1])[0]?.[0] ?? -1;
  };
  const legacy = relicsOf(World.of(loadScripts(seed))).find((l) => l.which === 'row');
  // Not every line has been said yet, and the player hears them in the order in which they come.
  const lineOf = new Map((legacy?.lines ?? []).map((l) => [l.map((b) => bare(b.now as Form)).join(' '), l] as const));
  const at = new Map([...new Set(signs)].filter((t) => t >= 0).map((t) => [signOf(t), t] as const));
  const truly = heard.lines.flatMap((l) => {
    const mine = lineOf.get(l.map(bare).join(' '));
    return l.map((_, i) => { const x = mine?.[i]; return x === undefined || x.of.length === 0 ? -1 : (at.get(legacy!.whole[x.of[0]!]!.sign ?? -2) ?? -1); });
  });
  return { beats: heard.lines.flat().map(bare), walks: new Walks(verse, places, openings(rows), OWN), signs, truly };
}

/** The notebook of somebody who has laid the rhyme in this way. */
function laidBy(l: Lesson, way: Exclude<Way, 'none'>, seed: string): Notebook {
  const n = emptyNotebook();
  let at: Int32Array;
  if (way === 'right') at = Int32Array.from(l.truly, (t) => (t < 0 ? -1 : l.signs.indexOf(t)));
  else {
    l.walks.run();
    at = way === 'form' ? l.walks.best() : l.walks.draw(Rng.of('wrong', seed));
  }
  at.forEach((p, beat) => { const t = p < 0 ? -1 : l.signs[p]!; if (t >= 0) n.values.set(t, { value: { t: 'sound', form: l.beats[beat]! }, hand: 'ink' }); });
  return n;
}

/** The notebook of a player who has laid every beat where it belongs. */
export function rightlyLaid(k: Kept, seed: string, st: Student): Notebook | undefined {
  const l = lessonOf(k, seed, st);
  return l && laidBy(l, 'right', seed);
}

/** What each word of the desk really is, in the signs of its own hand. */
function realWords(k: Kept, st: Student): Map<string, Real> {
  const { mounds } = k.truth.open(), votes = new Map<string, Map<string, { n: number; x: Real }>>();
  for (const script of st.whole().scripts) for (const t of (script === st.script ? st : new Student(k.evidence, k.signs, script)).texts) for (const w of t.words) {
    if (w.figure || w.picture || w.types.includes(-1)) continue;
    const x = tokenOf(k, w);
    if (!x || x.share < 0.5) continue;
    const { token } = x, mound = token.name?.t === 'settlement' ? mounds.indexOf(token.name.id) : -1;
    const own = votes.get(w.types.join('-')) ?? votes.set(w.types.join('-'), new Map()).get(w.types.join('-'))!, key = `${token.lexeme}/${mound}`;
    (own.get(key) ?? own.set(key, { n: 0, x: { lexeme: token.lexeme, mound, form: token.form, means: token.concept ?? (token.func !== undefined ? `f:${token.func}` : token.name ? 'name' : ''), label: plainly(labelOf(labelOfToken(token))) } }).get(key)!).n++;
  }
  return new Map([...votes].map(([key, own]) => [key, [...own.values()].sort((a, b) => b.n - a.n)[0]!.x]));
}

const STEPS = [0.7, 0.5, 0.3, 0.1];

export interface Read {
  desk: string;
  way: Way;
  beats: string;
  reading: Reading;
  /** Per step of certainty: words that are right, and words that were said. */
  words: [right: number, said: number][];
  /** Of all running words the share that is read rightly, and wrongly, from 0.5 on. */
  share: [right: number, wrong: number];
  /** The same for what words mean, by the surest that is said of each, and for the kinds of the texts. */
  meanings: [right: number, said: number][];
  understood: [right: number, wrong: number];
  kinds: [right: number, said: number][];
  ms: number;
}

export function readingOf(seed: string, year: number, way: Way, o: { script?: number; chains?: number; dealt?: number; verbose?: number; desk?: Kept; notebook?: Notebook } = {}): Read | undefined {
  const k = o.desk ?? playerDesk(seed, year), script = o.script ?? mainScripts(k.evidence, k)[0];
  if (script === undefined) return undefined;
  const st = new Student(k.evidence, k.signs, script, { seed, courage: 0.1 }), l = way === 'none' ? undefined : lessonOf(k, seed, st);
  if (way !== 'none' && !l) return undefined;
  const notebook = o.notebook ?? (l ? laidBy(l, way as Exclude<Way, 'none'>, seed) : emptyNotebook());
  const T = performance.now();
  const r = st.tryThis({ notebook, ...(o.chains === undefined ? {} : { chains: o.chains }), ...(o.dealt === undefined ? {} : { dealt: o.dealt }) }).data, ms = performance.now() - T;
  const real = realWords(k, st), { known } = k.truth.open();
  const words = STEPS.map((): [number, number] => [0, 0]), share: [number, number] = [0, 0];
  const uses = new Map(st.whole().entries.flatMap((x) => (st.whole().keys.get(x.key) ?? [x.key]).map((key, i) => [key, i === 0 ? x.count : 0] as const)));
  const all = st.whole().entries.reduce((n, x) => n + x.count, 0), met = new Set<string>();
  for (const q of r.equations) {
    // Who takes "seven" for seven has read it, also where people have another word for it today.
    const x = real.get(q.word), ok = x !== undefined && (q.known !== undefined ? (known[q.known] === x.lexeme && x.lexeme >= 0) || k.evidence.words[q.known]!.means === x.means : x.mound === q.mound);
    if (q.sure >= 0.5) share[ok ? 0 : 1] += (uses.get(q.word) ?? 0) / all;
    // The spellings of one word are one thing that is said.
    const id = `${q.known}/${q.mound}/${q.sure}`;
    if (met.has(id)) continue;
    met.add(id);
    const step = STEPS.findIndex((s) => q.sure >= s);
    if (step < 0) continue;
    words[step]![1]++;
    if (ok) words[step]![0]++;
    if (met.size <= (o.verbose ?? 0)) console.log(`   ${ok ? '+' : '-'} ${q.sure.toFixed(2)} ${x ? `${scholar(x.form as Form)} ${x.means}` : '?'} = ${q.known !== undefined ? k.evidence.words[q.known]!.means : `mound ${q.mound}`}: ${q.why.join('; ')}`);
  }
  // What is said of the meaning of each word, whether by way of an equation or not.
  const meanings = STEPS.map((): [number, number] => [0, 0]), understood: [number, number] = [0, 0], surest = new Map<string, { means: string; sure: number; why: string[] }>();
  for (const { word, sure, why, ...q } of [...r.equations.map((x) => ({ ...x, means: x.known !== undefined ? k.evidence.words[x.known]!.means : 'name:settlement' })), ...r.meanings]) if (sure > (surest.get(word)?.sure ?? 0)) surest.set(word, { means: q.means, sure, why });
  let shown = 0;
  const once = new Set<string>();
  for (const [word, m] of [...surest].sort((a, b) => b[1].sure - a[1].sure)) {
    const x = real.get(word), ok = x?.label === plainly(labelOf(m.means));
    if (m.sure >= 0.5) understood[ok ? 0 : 1] += (uses.get(word) ?? 0) / all;
    const id = `${m.means}/${m.sure}`, step = STEPS.findIndex((s) => m.sure >= s);
    if (once.has(id) || step < 0) continue;
    once.add(id);
    meanings[step]![1]++;
    if (ok) meanings[step]![0]++;
    if (shown++ < (o.verbose ?? 0)) console.log(`   ${ok ? '+' : '-'} ${m.sure.toFixed(2)} ${x ? `${scholar(x.form as Form)} ${called(x.label)}` : '?'} means ${called(m.means)}: ${m.why.join('; ')}`);
  }
  const kinds = STEPS.map((): [number, number] => [0, 0]), { corpus } = loadDesk(seed), { blocks } = k.truth.open();
  for (const t of r.texts) {
    const step = STEPS.findIndex((s) => t.sure >= s), of = blocks[t.piece]![t.block];
    if (step < 0 || !of) continue;
    kinds[step]![1]++;
    if (corpus.doc(of.doc).plan.genre === t.kind) kinds[step]![0]++;
  }
  const hit = l ? [...notebook.values].filter(([t, v]) => v.value.t === 'sound' && l.truly.some((x, beat) => x === t && l.beats[beat] === (v.value as { form: Form }).form)).length : 0;
  return { desk: `${seed}, ${year} y, ${st.whole().scripts.map((x) => k.signs.scripts[x]!.name).join('+')}`, way, beats: l ? `${hit} of ${notebook.values.size}` : '', reading: r, words, share, meanings, understood, kinds, ms };
}

export function readingTable(seeds: readonly string[], years: readonly number[], ways: readonly Way[], o: { chains?: number; dealt?: number; verbose?: number }): void {
  const rows = [['desk', 'rhyme laid', 'signs right', ...STEPS.map((s) => `from ${s}`), 'words read', 'wrongly', 'fit', 'dealt out', 'seconds']];
  const more = [['desk', 'rhyme laid', ...STEPS.map((s) => `meanings from ${s}`), 'understood', 'wrongly', ...STEPS.map((s) => `kinds of text from ${s}`)]];
  for (const seed of seeds) for (const year of years) for (const way of ways) {
    const r = readingOf(seed, year, way, o);
    if (!r) { rows.push([`${seed}, ${year} y`, way, 'no rhyme or no row']); continue; }
    rows.push([r.desk, way, r.beats, ...r.words.map(([a, b]) => `${a} of ${b}`), `${(100 * r.share[0]).toFixed(1)} %`, `${(100 * r.share[1]).toFixed(1)} %`, mean(r.reading.fits).toFixed(0), r.reading.dealt.map((x) => x.toFixed(0)).join(' '), (r.ms / 1000).toFixed(0)]);
    more.push([r.desk, way, ...r.meanings.map(([a, b]) => `${a} of ${b}`), `${(100 * r.understood[0]).toFixed(1)} %`, `${(100 * r.understood[1]).toFixed(1)} %`, ...r.kinds.map(([a, b]) => `${a} of ${b}`)]);
  }
  console.log(columns(rows));
  console.log(columns(more));
}

