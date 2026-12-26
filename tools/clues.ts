/** What there is to hold on to: the clues in a player's evidence, how many are right, and how many of their words still live in somebody's mouth. Opens the truth. */
import { Student, type Evidence } from '../src/desk/index.ts';
import { gather, type Clue, type ClueKind } from '../src/desk/clues.ts';
import type { LexemeId } from '../src/tongue/types.ts';
import { similarity } from '../src/tongue/phon/index.ts';
import { evenings } from './desk.ts';
import { playerDesk, tokenOf, type Kept } from './evidence.ts';
import { columns, loadTongues } from './tongues.ts';
import type { Babel } from '../src/tongue/index.ts';

const COUNTING = ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'twenty', 'hundred', 'thousand'];

/** What a word of the texts really is: the mound it names, or its word and meaning. */
export interface Real {
  mound?: number;
  lexeme: LexemeId;
  means: string;
  /** The number it says, if it is one. */
  number?: number;
  form: string;
  lect: number;
}

export function realOf(k: Kept, texts: Student['texts'], keys: readonly string[]): Real | undefined {
  const want = new Set(keys);
  const votes = new Map<string, { real: Real; n: number }>();
  const mounds = k.truth.open().mounds;
  for (const t of texts)
    for (const w of t.words) {
      if (w.figure || w.picture || !want.has(w.types.join('-'))) continue;
      const x = tokenOf(k, w);
      if (!x || x.share < 0.5) continue;
      const { token } = x;
      const mound = token.name?.t === 'settlement' ? mounds.indexOf(token.name.id) : -1;
      const means = token.concept ?? (token.func !== undefined ? `f:${token.func}` : token.num !== undefined ? COUNTING[token.num - 1] ?? (token.num === 20 ? 'twenty' : `#${token.num}`) : token.name ? `name of a ${token.name.t}` : '?');
      const key = `${mound}/${token.lexeme}/${means}`;
      const v = votes.get(key) ?? votes.set(key, { real: { ...(mound >= 0 ? { mound } : {}), lexeme: token.lexeme, means, ...(token.num === undefined ? {} : { number: token.num }), form: token.form, lect: x.lect }, n: 0 }).get(key)!;
      v.n++;
    }
  return [...votes.values()].sort((a, b) => b.n - a.n)[0]?.real;
}

/** The words of the speaker after many good evenings: the numbers, what the pictures show, and what comes up by itself, `most` in all. */
export function longList(T: Babel, k: Kept, seed: string, shown: Iterable<string>, now: number, most = 300): { means: string; lexeme: LexemeId }[] {
  const secret = k.truth.open();
  const speaker = k.evidence.sources.findIndex((s) => s.kind === 'speaker');
  const speech = T.speech(secret.sources[speaker]!.lect, now);
  const told = k.evidence.words.filter((w) => w.source === speaker).map((w) => w.means);
  const out: { means: string; lexeme: LexemeId }[] = [];
  const seen = new Set<string>();
  for (const means of [...told, ...COUNTING, ...shown, ...evenings(seed, 32)]) {
    if (out.length >= most) break;
    const lexeme = speech.word(means);
    if (lexeme < 0 || seen.has(means)) continue;
    seen.add(means);
    out.push({ means, lexeme });
  }
  return out;
}

/** The script a player would work on: the one with the most signs on the desk. */
export function mainScripts(e: Evidence, k: Kept): number[] {
  return k.signs.scripts
    .map((x) => ({ id: k.signs.scripts.indexOf(x), n: x.blocks.reduce((n, b) => n + e.pieces[b.piece]!.blocks[b.block]!.lines.flat().length, 0) }))
    .sort((a, b) => b.n - a.n)
    .map((x) => x.id);
}

const KINDS: readonly ClueKind[] = ['mound', 'number', 'ware', 'picture', 'company'];

export function clueTable(seeds: readonly string[], years: readonly number[], scripts = 1, verbose = false): string {
  const rows: string[][] = [['seed', 'year', 'script', 'texts', 'words', 'different', ...KINDS.map((x) => (x === 'mound' ? 'towns' : `${x}s`.replace('companys', 'company'))), 'on own lists', 'on 300 of the speaker', 'signs', 'twice or more']];
  const lines: string[] = [];
  for (const seed of seeds) {
    const { tongues: T, history } = loadTongues(seed);
    const now = history.options.presentYear;
    for (const year of years) {
      const k = playerDesk(seed, year);
      const e = k.evidence;
      const secret = k.truth.open();
      for (const script of mainScripts(e, k).slice(0, scripts)) {
        const st = new Student(e, k.signs, script);
        const { clues, clans } = gather(st.pool());
        const list = new Map(longList(T, k, seed, [...st.shown.values()].flatMap((s) => [...s.means.keys()]), now).map((x) => [x.lexeme, x.means]));
        const onLists = new Set(secret.known);
        const count = new Map<ClueKind, [all: number, right: number]>(KINDS.map((x) => [x, [0, 0]]));
        let own = 0, long = 0;
        const uses = new Map<number, number>();
        for (const c of clues) {
          const real = realOf(k, st.texts, c.clan.members.map((x) => x.key));
          const [kind, right, chance] = judge(c, real);
          if (chance < 0.12) continue;
          const n = count.get(kind) ?? count.get('company')!;
          n[0]++;
          if (right) n[1]++;
          // A name lives on when the mound is still called so.
          const lives = real !== undefined && (real.mound !== undefined ? similarity(real.form, e.mounds[real.mound]!.name ?? '') > 0.5 : list.has(real.lexeme));
          const here = real !== undefined && (real.mound !== undefined ? lives : onLists.has(real.lexeme));
          if (right && here) own++;
          if (right && lives) {
            long++;
            for (const t of new Set(c.clan.types)) uses.set(t, (uses.get(t) ?? 0) + 1);
          }
          if (verbose) lines.push(`${seed}${year} ${c.kinds.join('+')} ${chance.toFixed(2)} ${right ? 'right' : 'WRONG'}${lives ? ' lives' : ''} x${c.clan.count}: ${best(c)} | is ${real?.means ?? '?'}${real?.mound !== undefined ? ` mound ${real.mound}` : ''} | ${c.why[0]}`);
        }
        rows.push([seed, String(year), k.signs.scripts[script]!.name, String(st.texts.length), String(st.texts.reduce((n, t) => n + t.words.length, 0)), String(clans.length),
          ...KINDS.map((x) => `${count.get(x)![1]}/${count.get(x)![0]}`), String(own), String(long), String(uses.size), String([...uses.values()].filter((n) => n > 1).length)]);
      }
    }
  }
  return `${lines.join('\n')}${lines.length ? '\n\n' : ''}${columns(rows)}`;
}

const top = (m: ReadonlyMap<string | number, number>): [string | number, number] => [...m].sort((a, b) => b[1] - a[1])[0] ?? ['', 0];
const best = (c: Clue): string => { const [m, p] = top(c.means), [n, q] = top(c.names); return q >= p ? `mound ${n} ${q.toFixed(2)}` : `${m} ${p.toFixed(2)}`; };

function judge(c: Clue, real: Real | undefined): [ClueKind, boolean, number] {
  const [m, p] = top(c.means), [n, q] = top(c.names);
  return q >= p ? ['mound', real?.mound === n, q] : [c.kinds.find((k) => k !== 'mound') ?? 'company', real?.means === m, p];
}
