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
import { similarity, has, SEG_MASK } from '../src/tongue/phon/index.ts';
import type { Babel } from '../src/tongue/index.ts';
import type { Utterance } from '../src/tongue/meaning.ts';
import type { Form, WordToken } from '../src/tongue/types.ts';
import { mainScripts } from './clues.ts';
import { playerDesk, type Kept } from './evidence.ts';
import { loadScripts } from './scripts.ts';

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
