/**
 * School texts and a rhyme, made up for the experiments of the desk as long as the world does not have them, or where one
 * wants to know what they would be worth: the row of signs in the real order of the script and in real drawings, numbers in
 * words beside figures, wares beside their pictures, and the row carried to the last speaker through the real sound laws.
 * Everything here is truth side. Figures that rest on it are marked as made up wherever they are written down.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { deserialize, serialize } from 'node:v8';
import { sortSigns, type Evidence, type SignList } from '../src/desk/index.ts';
import { excavate, Truth, type Secret } from '../src/desk/truth.ts';
import type { Rhyme } from '../src/speaker/types.ts';
import { quantile, Rng } from '../src/kernel/index.ts';
import { aliveIn, readingsIn } from '../src/script/draft.ts';
import type { Cadmus, Script, SignId, SignToken } from '../src/script/index.ts';
import { toolFor } from '../src/text/corpus.ts';
import { countedIn } from '../src/text/counted.ts';
import { some } from '../src/text/say.ts';
import type { Corpus, Genre } from '../src/text/types.ts';
import { CONCEPTS } from '../src/tongue/concepts/index.ts';
import { distance, similarity, has, SEG_MASK, syllables } from '../src/tongue/phon/index.ts';
import type { Babel } from '../src/tongue/index.ts';
import type { Utterance } from '../src/tongue/meaning.ts';
import type { Form, WordToken } from '../src/tongue/types.ts';
import { mainScripts } from './clues.ts';
import { playerDesk, type Kept } from './evidence.ts';
import { loadScripts } from './scripts.ts';
import { loadTongues } from './tongues.ts';

export interface Lessons {
  /** Pieces with the row of signs, with numbers, with wares. */
  row: number;
  numbers: number;
  wares: number;
  /** The speaker still says the row. */
  rhyme: boolean;
  /** The teachers had put the signs in rows that can be sung: one consonant, the vowels always in the same order. */
  sung: boolean;
}

export const NO_LESSONS: Lessons = { row: 0, numbers: 0, wares: 0, rhyme: false, sung: false };

/** The order of the school in a year: sound signs that are alive, as `docs/spec/school.md` wants it. */
export function schoolRow(scripts: Cadmus, script: Script, year: number, sung: boolean): { sign: SignId; form: Form }[] {
  const alive = new Set(aliveIn(script, year).map((s) => s.id));
  const row = script.order.flatMap((id) => {
    if (!alive.has(id)) return [];
    const best = readingsIn(scripts.sign(id), year).filter((r) => r.reading.t === 'sound' && r.reading.form !== '').sort((a, b) => b.weight - a.weight)[0];
    return best && best.reading.t === 'sound' && best.weight >= 0.3 ? [{ sign: id, form: best.reading.form }] : [];
  });
  if (!sung) return row;
  const vowel = (f: Form, i: number): number => (i < f.length && has(f.charCodeAt(i) & SEG_MASK, 'syllabic') ? f.charCodeAt(i) & SEG_MASK : 0);
  const vowels: number[] = [], heads: number[] = [];
  for (const { form } of row) {
    const v = vowel(form, 0) || vowel(form, 1);
    if (v && !vowels.includes(v)) vowels.push(v);
    if (form.length === 2 && !vowel(form, 0) && vowel(form, 1) && !heads.includes(form.charCodeAt(0))) heads.push(form.charCodeAt(0));
  }
  const open = heads.flatMap((c) => vowels.flatMap((v) => row.filter((x) => x.form.length === 2 && x.form.charCodeAt(0) === c && vowel(x.form, 1) === v)));
  const seen = new Set(open);
  return [...vowels.flatMap((v) => row.filter((x) => x.form.length === 1 && vowel(x.form, 0) === v)), ...open, ...row.filter((x) => x.form.length > 1 && !seen.has(x))];
}

interface Piece { genre: Genre; lines: SignToken[][]; words: WordToken[]; care: number; training: number }

/** Adds the leavings of a school, and what children still say, to a desk. */
export function withLessons(seed: string, k: Kept, l: Lessons): Kept {
  const { scripts, tongues, history: h } = loadScripts(seed);
  const secret = k.truth.open();
  const main = k.signs.scripts[mainScripts(k.evidence, k)[0]!]!;
  const votes = (f: (b: Secret['blocks'][number][number], piece: number) => number): number => {
    const n = new Map<number, number>();
    for (const { piece, block } of main.blocks) { const x = f(secret.blocks[piece]![block]!, piece); n.set(x, (n.get(x) ?? 0) + 1); }
    return [...n].sort((a, b) => b[1] - a[1])[0]![0];
  };
  const script = scripts.scripts[votes((b) => b.script)]!;
  const lect = votes((b) => b.lect);
  const mound = votes((_, p) => k.evidence.pieces[p]!.mound);
  const year = Math.round(quantile(main.blocks.map((b) => secret.blocks[b.piece]![b.block]!).filter((b) => b.script === script.id && b.lect === lect).map((b) => b.year), 0.5));
  const rng = Rng.of('lessons', seed);
  const row = schoolRow(scripts, script, year, l.sung);
  const pieces: Piece[] = [];
  for (let i = 0; i < l.row; i++) pieces.push(rowPiece(row, rng.fork('row', i), i));
  for (let i = 0; i < l.numbers; i++) pieces.push(entries(scripts, tongues, script, lect, year, rng.fork('numbers', i), 'numbers', i));
  for (let i = 0; i < l.wares; i++) pieces.push(entries(scripts, tongues, script, lect, year, rng.fork('wares', i), 'wares', i));

  let out: { evidence: Evidence; signs: SignList; secret: Secret; genres: Genre[][] } = { evidence: k.evidence, signs: k.signs, secret, genres: k.genres };
  if (pieces.length > 0) {
    const site = secret.mounds[mound]!;
    const docs = pieces.map((p, id) => ({
      plan: { at: site, year, support: 'tablet' as const, scribe: { training: p.training, care: p.care, hand: `pupil ${id % 5}` } },
      versions: [{ script: script.id, lect, words: p.words, lines: p.lines, tool: toolFor('tablet', script, year) }],
    }));
    const corpus = { doc: (id: number) => docs[id]! } as unknown as Corpus;
    const { evidence: e, truth } = excavate({ tongues, scripts, corpus }, { key: `${seed}/lessons`, docs: docs.map((_, i) => i), mounds: secret.mounds, loss: 0.12, speaker: { lect: secret.sources[0]!.lect, year: secret.sources[0]!.year }, told: [] });
    out = joined(out, { evidence: e, secret: truth.open(), genres: e.pieces.map((p) => p.blocks.map(() => 'school' as Genre)) });
    out.signs = sortSigns(out.evidence, { before: k.signs });
  }
  if (l.rhyme) {
    const now = h.options.presentYear;
    const rhyme = sung(row, l.sung, tongues.speech(tongues.lectOf(h.last, now), now), year, now, rng.fork('rhyme'));
    out.evidence = { ...out.evidence, rhymes: [rhyme] };
  }
  return { evidence: out.evidence, signs: out.signs, truth: new Truth(out.secret), genres: out.genres };
}

/** The row as a child writes it down: a stretch of it, from the beginning more often than not, with slips. */
function rowPiece(row: readonly { sign: SignId; form: Form }[], rng: Rng, i: number): Piece {
  const n = row.length;
  const whole = i === 0 || rng.chance(0.25);
  const from = whole || rng.chance(0.65) ? 0 : rng.int(Math.floor(n * 0.7));
  const size = whole ? n : 8 + rng.int(Math.floor(n * 0.6));
  const s = row.slice(from, from + size);
  for (let k = rng.int(3); k > 0; k--) {
    const at = 1 + rng.int(Math.max(1, s.length - 3));
    const what = rng.int(3);
    if (what === 0) s.splice(at, 1);
    else if (what === 1 && s[at + 1]) [s[at], s[at + 1]] = [s[at + 1]!, s[at]!];
    else s.splice(at, 0, s[at]!);
  }
  const wide = 7 + rng.int(6);
  const lines: SignToken[][] = [];
  for (let k = 0; k < s.length; k += wide) lines.push(s.slice(k, k + wide).map((x, j) => ({ sign: x.sign, reading: { t: 'sound', form: x.form }, word: k + j })));
  if (s.length <= wide + 2) lines.push(...lines, ...lines.slice(0, 1));
  return { genre: 'school', lines, words: s.map((x) => ({ form: x.form, morphs: [], lexeme: -1, utt: 0 })), training: 0.5, care: 0.3 + 0.3 * rng.float() };
}

const NUMBERS = [['one', 1], ['two', 2], ['three', 3], ['four', 4], ['five', 5], ['six', 6], ['seven', 7], ['eight', 8], ['nine', 9], ['ten', 10], ['twenty', 20], ['hundred', 100]] as const;
const WARES = ['sheep', 'cow', 'ox', 'goat', 'pig', 'donkey', 'wheat', 'barley', 'rice', 'wool', 'cloth', 'oil', 'beer', 'wine', 'silver', 'gold', 'copper', 'bread', 'fish', 'jar', 'basket', 'honey', 'salt', 'timber', 'cup', 'garment', 'sandal', 'slave'];

/** Line by line a word and a figure, with the picture between them where things are counted. */
function entries(scripts: Cadmus, tongues: Babel, script: Script, lect: number, year: number, rng: Rng, what: 'numbers' | 'wares', i: number): Piece {
  const speech = tongues.speech(lect, year);
  const list = what === 'numbers' ? NUMBERS.slice(0, i % 2 === 0 ? 12 : 10) : rng.shuffle(WARES.filter((c) => speech.word(c) >= 0)).slice(0, 9 + rng.int(6)).map((c) => [c, 1 + rng.int(9)] as const);
  const lines: SignToken[][] = [], words: WordToken[] = [];
  const scribe = { training: 0.75, care: 0.4, hand: `pupil ${i % 5}` };
  for (const [c, n] of list) {
    if (speech.word(c) < 0) continue;
    const u: Utterance[] = [{ t: 'item', np: some(what === 'numbers' ? undefined : n, c) }];
    const mine = tongues.realise(u, lect, year, { salt: `${c}${i}`, register: 0.1 });
    const said = what === 'numbers' ? mine.filter((w) => w.concept === c) : mine;
    const at = words.length;
    const signs = scripts.write(said, script.id, lect, year, scribe, { terse: 0.1, ...(what === 'wares' ? { counted: countedIn(u, said), office: { town: 0, place: 'school' } } : {}) });
    const line: SignToken[] = signs.map((t) => ({ ...t, word: t.word < 0 ? -1 : t.word + at }));
    words.push(...said);
    if (what === 'numbers') {
      const token: WordToken = { form: '', morphs: [], lexeme: -1, num: n, utt: 0 };
      line.push(...scripts.write([token], script.id, lect, year, scribe, {}).map((t) => ({ ...t, word: t.word < 0 ? -1 : words.length })));
      words.push(token);
    }
    lines.push(line);
  }
  return { genre: 'school', lines, words, training: 0.75, care: 0.4 };
}

/** The rhyme: the row line by line, each beat worn like a word; the end is lost, and now and then a line in the middle. */
function sung(row: readonly { form: Form }[], byLine: boolean, speech: ReturnType<Babel['speech']>, year: number, now: number, rng: Rng): Rhyme {
  const beats = speech.evolveAll(row.map((x) => x.form), year, now);
  let lines: Form[][] = [];
  if (byLine) {
    // A line for each consonant; what is left over at the beginning and the end by eights.
    let was = '';
    row.forEach((x, i) => {
      const c = x.form.length === 2 && !has(x.form.charCodeAt(0) & SEG_MASK, 'syllabic') ? x.form[0]! : '';
      if (i === 0 || c !== was || lines.at(-1)!.length >= 8) lines.push([]);
      lines.at(-1)!.push(beats[i]!);
      was = c;
    });
  } else for (let i = 0; i < beats.length; i += 8) lines.push(beats.slice(i, i + 8));
  const keep = Math.max(3, Math.round(lines.length * rng.range(0.6, 0.95)));
  lines = lines.slice(0, keep);
  if (rng.chance(0.5)) lines.splice(1 + rng.int(lines.length - 2), 1);
  if (rng.chance(0.4)) { const a = 1 + rng.int(lines.length - 2); [lines[a], lines[a + 1]] = [lines[a + 1]!, lines[a]!]; }
  // A beat that by chance sounds like a word becomes the word.
  const words = (['n', 'v', 'adj'] as const).flatMap((p) => speech.living(p).slice(0, 250)).map((id) => speech.form(id)).filter((f) => f.length <= 4);
  lines = lines.map((line, i) => line.map((b, j) => {
    if (!rng.fork('word', i, j).chance(0.08)) return b;
    return words.map((w) => ({ w, s: similarity(w, b) })).sort((x, y) => y.s - x.s)[0]!.w;
  }));
  return { which: 'row', lines, says: 'what children say when they count out' };
}

/** Two desks as one. The second one's pieces get the numbers after those of the first. */
function joined(a: { evidence: Evidence; signs: SignList; secret: Secret; genres: Genre[][] }, b: { evidence: Evidence; secret: Secret; genres: Genre[][] }): typeof a {
  const p = a.evidence.pieces.length, s = a.evidence.specimens.length;
  return {
    evidence: {
      ...a.evidence,
      pieces: [...a.evidence.pieces, ...b.evidence.pieces.map((x) => ({ ...x, id: x.id + p, blocks: x.blocks.map((y) => ({ ...y, lines: y.lines.map((z) => z.map((id) => id + s)) })) }))],
      specimens: [...a.evidence.specimens, ...b.evidence.specimens.map((x) => ({ ...x, id: x.id + s, piece: x.piece + p }))],
    },
    signs: a.signs,
    secret: { ...a.secret, sign: [...a.secret.sign, ...b.secret.sign], reading: [...a.secret.reading, ...b.secret.reading], word: [...a.secret.word, ...b.secret.word], blocks: [...a.secret.blocks, ...b.secret.blocks] },
    genres: [...a.genres, ...b.genres],
  };
}

/** `DESKS` names another set of them, so that desks of two states of the world can be kept side by side. */
const FOLDER = join(import.meta.dirname, '..', 'out', 'cache', process.env.DESKS ?? 'desks');

/** The desk of a sensible player with lessons added to it, kept on disk. */
export function schoolDesk(seed: string, year: number, l: Lessons, fresh = false): Kept {
  if (!l.row && !l.numbers && !l.wares && !l.rhyme) return playerDesk(seed, year);
  const file = join(FOLDER, `made-${seed}-${year}-${l.row}-${l.numbers}-${l.wares}-${l.rhyme ? 'r' : ''}${l.sung ? 's' : ''}.bin`);
  if (fresh || !existsSync(file)) {
    mkdirSync(FOLDER, { recursive: true });
    const k = withLessons(seed, playerDesk(seed, year), l);
    writeFileSync(file, serialize({ evidence: k.evidence, signs: k.signs, secret: k.truth.open(), genres: k.genres }));
  }
  const { evidence, signs, secret, genres } = deserialize(readFileSync(file)) as { evidence: Evidence; signs: SignList; secret: Secret; genres: Genre[][] };
  return { evidence, signs, truth: new Truth(secret), genres };
}

// ---------------------------------------------------------------------------------------------------------------
// What a beat of the rhyme answers to in the words
// ---------------------------------------------------------------------------------------------------------------

/** A word as signs would write it: per sign what the sound has become that was said by itself, and the word of today. By quality: vowels without length. */
interface Echo {
  beats: [on: number, vowel: number][];
  word: Int16Array;
}

const quality = (f: Form): Int16Array => Int16Array.from(f, (c) => { const id = c.charCodeAt(0) & SEG_MASK; return has(id, 'syllabic') ? id & ~3 : id; });

/** Words of languages in the last year in which they were spoken beside their syllables: both have come through the same years, the word as a word and each syllable alone, as in a rhyme. */
function echoesOf(seed: string, spans: readonly number[], most: number): Echo[][] {
  const { tongues: t, history } = loadTongues(seed);
  const lects = t.lects.filter((l) => (l.died < 0 ? history.options.presentYear : l.died) > 3000);
  const step = Math.max(1, Math.ceil((lects.length * spans.length) / most));
  const out: Echo[][] = [];
  let k = 0;
  for (const l of lects) for (const span of spans) {
    if (k++ % step !== 0) continue;
    const end = l.died < 0 ? history.options.presentYear : l.died;
    const speech = t.speech(l.id, end), alone = new Map<Form, [number, number] | undefined>();
    const beat = (f: Form): [number, number] | undefined => {
      if (!alone.has(f)) {
        const now = quality(t.evolve(f, l.id, end - span, end));
        const v = now.findIndex((x) => has(x, 'syllabic'));
        alone.set(f, v < 0 ? undefined : [v > 0 ? now[0]! : 0, now[v]!]);
      }
      return alone.get(f);
    };
    const words: Echo[] = [];
    for (const c of CONCEPTS) {
      const id = speech.word(c.id);
      if (id < 0 || speech.born(id) > end - span) continue;
      const old = speech.form(id, end - span);
      const beats: Echo['beats'] = [];
      let whole = true;
      for (const s of syllables(old)) {
        const b = beat(old.slice(Math.max(s.from, s.nucleus - 1), s.nucleus + 1));
        if (!b) whole = false;
        else beats.push(b);
        // What closes a syllable is written with a sign whose vowel nobody says.
        if (s.to > s.nucleus + 1) { const m = beat(old.slice(s.to - 1, s.to) + old[s.nucleus]!); if (m) beats.push([m[0], -1]); }
      }
      if (whole && beats.length > 1) words.push({ beats, word: quality(speech.form(id, end)) });
    }
    if (words.length >= 60) out.push(words);
  }
  return out;
}

type Counts = Map<number, Map<number, number>>;

/** Deals out each word to its beats by the tables there are and counts what answers to what: first and other beginnings, vowels within and at the end. */
function countEchoes(lines: readonly Echo[][], chance: (kind: number, a: number, b: number) => number, grow: number): { tables: Counts[]; lines: Map<string, number>; grown: number } {
  const tables: Counts[] = [new Map(), new Map(), new Map(), new Map()], votes = new Map<string, number>();
  let grown = 0, all = 0;
  for (const words of lines) {
    const mine: Counts[] = [new Map(), new Map(), new Map(), new Map()];
    for (const { beats, word } of words) {
      const slots = beats.flatMap(([on, v], i): [kind: number, a: number][] => (v < 0 ? [[1, on]] : [[i === 0 ? 0 : 1, on], [i === beats.length - 1 ? 3 : 2, v]]));
      const n = slots.length, m = word.length, W = m + 1;
      const g = new Float64Array((n + 1) * W).fill(-1e9), from = new Uint8Array((n + 1) * W);
      g[0] = 0;
      for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) {
        const x = i * W + j;
        if (i > 0) {
          const [kind, a] = slots[i - 1]!;
          const s = g[x - W]! + Math.log(chance(kind, a, 0));
          if (s > g[x]!) [g[x], from[x]] = [s, 1];
          if (j > 0 && has(word[j - 1]!, 'syllabic') === kind > 1) { const q = g[x - W - 1]! + Math.log(chance(kind, a, word[j - 1]!)); if (q > g[x]!) [g[x], from[x]] = [q, 3]; }
        }
        if (j > 0) { const s = g[x - 1]! + Math.log(grow); if (s > g[x]!) [g[x], from[x]] = [s, 2]; }
      }
      for (let i = n, j = m; i > 0 || j > 0;) {
        const w = from[i * W + j]!;
        if (w === 2) { grown++; j--; continue; }
        all++;
        const [kind, a] = slots[i - 1]!, b = w === 3 ? word[j - 1]! : 0;
        const row = mine[kind]!.get(a) ?? mine[kind]!.set(a, new Map()).get(a)!;
        row.set(b, (row.get(b) ?? 0) + 1);
        i--;
        if (w === 3) j--;
      }
    }
    // Every line has one voice, for its laws are regular.
    mine.forEach((t, k) => {
      for (const [a, row] of t) {
        const sum = [...row.values()].reduce((x, y) => x + y, 0);
        const w = Math.min(1, sum / 8);
        votes.set(`${k}:${a}`, (votes.get(`${k}:${a}`) ?? 0) + w);
        const to = tables[k]!.get(a) ?? tables[k]!.set(a, new Map()).get(a)!;
        for (const [b, x] of row) to.set(b, (to.get(b) ?? 0) + (w * x) / sum);
      }
    });
  }
  return { tables, lines: votes, grown: grown / all };
}

/** Learns what a sound of a rhyme answers to in a word of today, over languages of worlds that nobody plays with; writes `src/desk/echo-table.ts`. */
export function learnEchoes(seeds: readonly string[], write: boolean, most = 14): void {
  const spans = [2000, 2600];
  const lines = seeds.flatMap((s) => echoesOf(s, spans, most));
  console.log(`${lines.length} lines of descent, ${lines.reduce((n, l) => n + l.length, 0)} words`);
  const far = (a: number, b: number): number => (b === a ? 0.6 : b === 0 ? 0.1 : a === 0 ? 0.003 : 0.12 * Math.exp(-distance(a, b) / 0.1) + 1e-4);
  let r = countEchoes(lines, (_, a, b) => far(a, b), 0.01);
  for (let k = 0; k < 4; k++) {
    const was = r;
    r = countEchoes(lines, (kind, a, b) => ((was.tables[kind]!.get(a)?.get(b) ?? 0) + 2 * far(a, b)) / ((was.lines.get(`${kind}:${a}`) ?? 0) + 2), Math.max(0.002, was.grown * 0.05));
  }
  const names = ['FIRST', 'LATER', 'WITHIN', 'LAST'], what = ['A sound that begins a word', 'Beginnings of the other signs', 'Vowels within a word', 'The vowel of the last sign'];
  const text = r.tables.map((t, k) => `/** ${what[k]}. */\nexport const ${names[k]}: readonly DriftRow[] = [\n` +
    [...t].map(([a, row]) => ({ a, n: r.lines.get(`${k}:${a}`) ?? 0, row })).filter((x) => x.n >= 2).sort((x, y) => x.a - y.a)
      .map(({ a, n, row }) => `  [${a}, ${Math.round(n)}, [${[...row].map(([b, x]) => [b, Math.round((1000 * x) / n)] as const).filter(([, x]) => x >= 4).sort((x, y) => y[1] - x[1]).slice(0, 14).map(([b, x]) => `${b}, ${x}`).join(', ')}]],`).join('\n') + '\n];\n').join('\n');
  r.tables.forEach((t, k) => {
    let stay = 0, gone = 0, n = 0;
    for (const [a, row] of t) { const v = r.lines.get(`${k}:${a}`) ?? 0; n += v; stay += row.get(a) ?? 0; gone += a === 0 ? 0 : row.get(0) ?? 0; }
    console.log(`${what[k]}: ${t.size} sounds, the same ${(stay / n).toFixed(2)}, not there ${(gone / n).toFixed(2)}`);
  });
  console.log(`grown ${r.grown.toFixed(3)} per sound`);
  if (write) writeFileSync('src/desk/echo-table.ts', `/**
 * What a sound of a beat that was said by itself for ${spans.join(' and ')} years answers to in the words of the same language, over ${lines.length} lines of descent
 * of worlds ${seeds.join(', ')}. Made by \`npm run cli -- student --echoes --write\`; do not edit. Each row: the sound in the beat (0: there is none), in how
 * many lines it was heard, then pairs of the sound in the word (0: none) and thousandths.
 */
import type { DriftRow } from './drift-table.ts';

${text}
/** Sounds in the word that no beat answers, per sound. */
export const MORE = ${r.grown.toFixed(4)};
`);
}
