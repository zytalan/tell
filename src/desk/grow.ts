/**
 * Reading outward from what is sure. A few names, the rhyme beside the row of signs, a number beside its figure, a ware beside
 * its picture: these open the first signs. Then the lists of words are laid beside the texts, and a word is let in when the
 * signs that are known already make it nearly certain; it brings its other signs with it, and with every word one sees more
 * clearly what became of the old sounds, for the same sound in the same place has mostly gone the same way. So the next word
 * needs less.
 *
 * What is let in is not believed for ever: every equation is weighed again in each round against all others, and may go. The
 * whole is done several times over from different beginnings, and what is said in the end is what most of them agree on.
 */
import { dexp, dlog, Rng } from '../kernel/index.ts';
import type { Form } from '../tongue/types.ts';
import type { Clan, Clue } from './clues.ts';
import { commonness } from './common.ts';
import { type Board, type Item, Joint, type Old, type Song } from './joint.ts';
import type { Beside, NameReading, Told } from './names.ts';
import type { ScriptGuess } from './solve.ts';
import type { KnownId, KnownWord, TypeId } from './types.ts';

/** That the word of a list of today is the same word that was written then, and not another one of the same meaning. */
const LIVES = 0.5;
/** By how much a clue is overestimated: a picture may show something else, a line may be damaged. */
const CLUE = 0.9;
/** From this chance on a word is let in. */
const LET_IN = 0.6;
/** So many at most in one round, the surest first. */
const AT_ONCE = 12;
const ROUNDS = 12;
/** By how much the evidence overstates itself. */
const HEAT = 1.6;

export interface Grown {
  /** Per clan of words what it is, with its chance: a word of a list, or a name. */
  words: { clan: Clan; known?: KnownId; name?: Told; sure: number; clue: boolean; cut: ([number, number] | undefined)[]; from: number }[];
  values: Map<TypeId, { form: Form; sure: number; second: Form }>;
}

export interface Seedbed {
  clans: readonly Clan[];
  classes: ReadonlyMap<TypeId, number>;
  clues: readonly Clue[];
  names?: NameReading;
  beside: Beside;
  /** Words of today, list by list; the first is that of the speaker. */
  lists: readonly (readonly KnownWord[])[];
  kind: ScriptGuess;
}

interface Row { known?: KnownWord; name?: Told; clue: boolean }

/** Everything on one table. */
class Field {
  readonly joint: Joint;
  readonly board: Board;
  readonly rows: Row[] = [];
  readonly signOf = new Map<TypeId, number>();
  readonly from: number[];
  /** Items that take part from the beginning. */
  readonly first: number[] = [];

  constructor(readonly s: Seedbed) {
    const { clans, classes } = s;
    const sign = (t: TypeId): number => this.signOf.get(t) ?? (this.signOf.set(t, this.signOf.size), this.signOf.size - 1);
    // A sign that opens words of one kind is not read.
    this.from = clans.map((c) => (c.types.length > 1 && (classes.get(c.types[0]!) ?? 0) > 0.4 ? 1 : 0));
    const words: Old[] = clans.map((c, i) => ({ signs: c.types.slice(this.from[i]).map(sign), same: i }));
    const items: Item[] = [];
    const at = new Map(clans.map((c, i) => [c, i]));

    // Names keep the words among which they were looked for.
    if (s.names) {
      const { board, table } = s.names;
      board.items.forEach((it, k) => {
        const { name } = table.items[k]!;
        const options = it.options.flatMap(({ word, p }) => { const i = at.get(table.words[word]!.clan); return i === undefined ? [] : [{ word: i, p }]; });
        this.first.push(items.length);
        this.rows.push({ name, clue: true });
        items.push({ ...it, options });
      });
    }

    const running = clans.reduce((n, c) => n + c.count, 0);
    // How many words are used so often: a word met thirty times is one of few.
    const size = (n: number): number => Math.floor(2 * dlog(n + 1));
    const alike = new Map<number, number>();
    for (const c of clans) alike.set(size(c.count), (alike.get(size(c.count)) ?? 0) + 1);
    const clued = new Map<string, { word: number; p: number }[]>();
    const taken = new Float64Array(clans.length);
    for (const c of s.clues) {
      const word = at.get(c.clan);
      if (word === undefined) continue;
      for (const [m, p] of c.means) (clued.get(m) ?? clued.set(m, []).get(m)!).push({ word, p: CLUE * p });
      taken[word] = Math.min(0.95, [...c.means.values(), ...c.names.values()].reduce((a, b) => a + b, 0));
    }
    s.lists.forEach((list, l) => {
      for (const known of list) {
        const expected = running * commonness(known.means);
        // By what stands beside it.
        const own = clued.get(known.means) ?? [];
        const all = Math.max(1, own.reduce((a, x) => a + x.p, 0));
        const p = new Map(own.map((x) => [x.word, (LIVES * x.p) / all]));
        const left = 1 - Math.min(1, all === 1 ? own.reduce((a, x) => a + x.p, 0) : 1);
        // By how often it is written.
        const met = LIVES * left * (1 - dexp(-0.7 * expected));
        const m = known.form.length;
        const weight = clans.map((c, i) => {
          // A sign says one to three sounds, now and then none.
          const n = c.types.length - this.from[i]!;
          if (n < 1 || m > 3 * n + 1 || m + 2 < n) return 0;
          const d = dlog((c.count + 0.7) / (expected + 0.7)) / 1.3;
          return (dexp(-0.5 * d * d) * (1 - taken[i]!)) / alike.get(size(c.count))!;
        });
        const sum = weight.reduce((a, b) => a + b, 0);
        if (sum > 0) weight.forEach((x, i) => { const q = (met * x) / sum; if (q > 3e-5) p.set(i, (p.get(i) ?? 0) + q); });
        const clue = own.reduce((a, x) => a + x.p, 0) > 0.3;
        if (clue) this.first.push(items.length);
        this.rows.push({ known, clue });
        items.push({ list: l, form: known.form, means: this.meaning(known.means), options: [...p].map(([word, q]) => ({ word, p: q })).sort((a, b) => b.p - a.p) });
      }
    });
    const { row, voice } = s.beside;
    const songs: Song[] = row ? [{ ...row, list: 0, row: row.row.map((t) => (t < 0 ? -1 : sign(t))) }] : [];
    const lists = Math.max(1, s.lists.length);
    this.board = { signs: this.signOf.size, words, items, lists, kind: s.kind, songs, voice: Array.from({ length: lists }, (_, l) => (l === 0 && voice ? voice : (s.lists[l] ?? []).map((w) => w.form))) };
    this.joint = new Joint(this.board);
  }

  private readonly meanings = new Map<string, number>();
  private meaning(m: string): number {
    return this.meanings.get(m) ?? (this.meanings.set(m, this.meanings.size), this.meanings.size - 1);
  }
}

/** Reads on from names and clues into the lists of words. */
export function grow(s: Seedbed, o: { seed: string; starts?: number; stop?: () => boolean }): Grown {
  const f = new Field(s);
  const { joint, board, rows } = f;
  const starts = o.starts ?? 3;
  const share = board.items.map((x) => new Float64Array(x.options.length));
  const said = new Map<number, Map<string, number>>();
  const heads: Grown['words'] = [];
  const cuts = new Map<string, ([number, number] | undefined)[]>();
  let done = 0;
  for (let start = 0; start < starts; start++) {
    if (o.stop?.()) break;
    const rng = Rng.of('grow', o.seed, start);
    joint.clear();
    joint.sing(rng);
    const active = [...f.first];
    const dormant = new Set(board.items.keys());
    for (const t of active) dormant.delete(t);
    for (let k = 0; k < 16; k++) {
      joint.sweep(Math.max(1, 2.2 * (1 - k / 12)), rng, active, k < 12);
      if (k % 3 === 2) joint.learn();
    }
    for (let round = 0; round < ROUNDS; round++) {
      const next = [...dormant].map((t) => ({ t, p: joint.chances(t, HEAT).best })).filter((x) => x.p >= LET_IN).sort((a, b) => b.p - a.p || a.t - b.t).slice(0, AT_ONCE);
      if (next.length === 0 && round > 2) break;
      for (const { t } of next) [active.push(t), dormant.delete(t)];
      joint.sweep(HEAT, rng, active);
      joint.sweep(HEAT, rng, active);
      joint.learn();
    }
    // What the state is worth is asked by shaking it.
    const shakes = 16;
    for (let k = 0; k < shakes; k++) {
      joint.sweep(HEAT, rng, active);
      if (k % 4 === 3) joint.learn();
      for (const t of active) {
        const c = joint.choice[t]!;
        if (c < 0) continue;
        share[t]![c]! += 1 / shakes;
        if (k === shakes - 1) cuts.set(`${t}/${c}`, joint.match(t)!.cut);
      }
      for (const [type, sign] of f.signOf) {
        if (!joint.stands(sign)) continue;
        const { form, sure } = joint.value(sign);
        const m = said.get(type) ?? said.set(type, new Map()).get(type)!;
        m.set(form, (m.get(form) ?? 0) + sure / shakes);
      }
    }
    for (const t of dormant) { const { p } = joint.chances(t, HEAT); p.forEach((x, i) => i > 0 && x > 0.05 && (share[t]![i - 1]! += x)); }
    done++;
  }
  share.forEach((p, t) => p.forEach((x, i) => {
    const sure = x / Math.max(1, done);
    if (sure < 0.1) return;
    const { word } = board.items[t]!.options[i]!, r = rows[t]!;
    heads.push({ clan: s.clans[word]!, ...(r.known ? { known: r.known.id } : {}), ...(r.name ? { name: r.name } : {}), sure, clue: r.clue, cut: cuts.get(`${t}/${i}`) ?? [], from: f.from[word]! });
  }));
  const values: Grown['values'] = new Map();
  for (const [type, m] of said) {
    const [first, second] = [...m].filter(([x]) => x !== '').sort((x, y) => y[1] - x[1] || (x[0] < y[0] ? -1 : 1));
    if (first) values.set(type, { form: first[0], sure: Math.min(1, first[1] / Math.max(1, done)), second: second?.[0] ?? '' });
  }
  return { words: heads.sort((a, b) => b.sure - a.sure), values };
}
