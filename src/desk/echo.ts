/**
 * What a beat of the rhyme and a word of today have in common: both have come through the same two thousand years, the one
 * alone, the other in a word. What the sign said in between nobody has to know. Where a word begins they agree nearly always,
 * within it three times in four, and what differs differs in ways that were counted over other languages (`echo-table.ts`).
 *
 * `odds` lays a word of the texts beside a word of today: how much more often it would sound so if the signs of the word say
 * what their beats say, than any word of the language does.
 */
import { dexp } from '../kernel/index.ts';
import { distance, has, SEG_MASK } from '../tongue/phon/index.ts';
import type { Form } from '../tongue/types.ts';
import type { DriftRow } from './drift-table.ts';
import { FIRST, LAST, LATER, MORE, WITHIN } from './echo-table.ts';

/** Sounds by quality: vowels without length and nasality. */
export const quality = (c: number): number => { const id = c & SEG_MASK; return has(id, 'syllabic') ? id & ~3 : id; };

/** What a sign says today: the consonant before the vowel and the vowel, by number in this language; 0 for none. Undefined where nothing is known of it. */
export type Said = readonly [on: number, vowel: number];

/** So many lines of descent the shape of the sounds is worth beside what was counted. */
const SHAPE = 3;
/** The rhyme and the words did not come the same way in everything: another school, a neighbour's tongue, a drawing taken for another one. */
const ASTRAY = 0.12;
/** Signs before and behind the known part of a word: beginnings and endings. */
const HEAD = [0.85, 0.13, 0.02] as const;
const TAIL = [0.62, 0.22, 0.11, 0.05] as const;

export class Echo {
  /** Sounds from 1: consonants and vowels in one count. */
  private readonly at = new Map<number, number>();
  private readonly vowel: boolean[] = [false];
  private readonly n: number;
  /** Per kind of slot (first beginning, other beginnings, vowel within, last vowel): chance of a sound of the word, over how common it is there. */
  private readonly tables: Float64Array[];
  /** How the language goes on after each sound, 0 for the edge of a word; and how common each is among the consonants, or the vowels. */
  private readonly step: Float64Array;
  private readonly common: Float64Array;
  private readonly alone = new Float64Array(64);
  private readonly lines: [Float64Array, Float64Array] = [new Float64Array(64), new Float64Array(64)];

  constructor(voice: readonly Form[], beats: readonly Form[]) {
    for (const f of [...voice, ...beats]) for (let i = 0; i < f.length; i++) {
      const id = quality(f.charCodeAt(i));
      if (!this.at.has(id)) [this.at.set(id, this.at.size + 1), this.vowel.push(has(id, 'syllabic'))];
    }
    const n = (this.n = this.at.size + 1);
    this.step = new Float64Array(n * n);
    const share = new Float64Array(n), sum = [0, 0];
    for (const f of voice) {
      const w = this.word(f);
      let was = 0;
      for (const x of [...w, 0]) [this.step[was * n + x]!++, (was = x)];
      for (const x of w) [share[x]!++, sum[Number(this.vowel[x])]!++];
    }
    // What follows a consonant or a vowel in general, where a pair was hardly met.
    for (let a = 0; a < n; a++) {
      const row = this.step.subarray(a * n, a * n + n);
      const all = row.reduce((x, y) => x + y, 0);
      for (let b = 0; b < n; b++) {
        const kin = b === 0 ? (this.vowel[a] ? 0.3 : 0.1) : (this.vowel[b] ? (a > 0 && this.vowel[a] ? 0.05 : 0.7) : a > 0 && !this.vowel[a] ? 0.15 : 0.65) * ((share[b]! + 0.2) / (sum[Number(this.vowel[b])]! + 1));
        row[b] = (row[b]! + 6 * Math.max(kin, 1e-5)) / (all + 6);
      }
    }
    this.common = share.map((x, b) => (x + 0.2) / (sum[Number(this.vowel[b])]! + 1));
    const ids = [0, ...this.at.keys()];
    this.tables = [FIRST, LATER, WITHIN, LAST].map((t, kind) => this.table(ids, t, kind));
  }

  private table(ids: readonly number[], counted: readonly DriftRow[], kind: number): Float64Array {
    const { common } = this;
    const n = ids.length, vowels = kind > 1;
    const out = new Float64Array(n * n);
    const rows = new Map(counted.map((r) => [r[0], r]));
    const col = new Map(ids.map((id, i) => [id, i]));
    const same = kind === 0 ? 0.95 : kind === 3 ? 0.85 : 0.74, gone = kind === 0 ? 0.01 : 0.08;
    for (let a = 0; a < n; a++) {
      if (a > 0 && this.vowel[a] !== vowels) continue;
      const row = out.subarray(a * n, a * n + n);
      const seen = rows.get(ids[a]!), lines = seen?.[1] ?? 0;
      // By the shape of the sounds: what is like it is what it differs into.
      let near = 0;
      for (let b = 1; b < n; b++) if (b !== a && this.vowel[b] === vowels) near += row[b] = a === 0 ? common[b]! : dexp(-distance(ids[a]!, ids[b]!) / 0.08) + 0.003;
      const stays = a === 0 ? 0.96 : same, lost = a === 0 ? stays : gone, others = a === 0 ? 0.04 : 1 - stays - gone;
      for (let b = 1; b < n; b++) if (near > 0) row[b]! *= others / near;
      row[0] = lost;
      if (a > 0) row[a] = stays;
      for (let b = 0; b < n; b++) row[b]! *= SHAPE / (SHAPE + lines);
      if (seen) for (let k = 0; k < seen[2].length; k += 2) {
        const b = seen[2][k] === 0 ? 0 : col.get(seen[2][k]!);
        if (b !== undefined) row[b]! += ((seen[2][k + 1]! / 1000) * lines) / (SHAPE + lines);
      }
      let all = 0;
      for (let b = 0; b < n; b++) all += row[b]!;
      for (let b = 0; b < n; b++) if (b === 0 || this.vowel[b] === vowels) row[b] = ((1 - ASTRAY) * row[b]!) / all + ASTRAY * (b === 0 ? 0.12 : 0.88 * common[b]!);
    }
    return out;
  }

  /** A word of today in the numbers of this language. */
  word(f: Form): number[] {
    return Array.from({ length: f.length }, (_, i) => this.at.get(quality(f.charCodeAt(i))) ?? 0).filter((x) => x > 0);
  }

  /** What a beat says of its sign: the first consonant and the first vowel. */
  said(beat: Form): Said {
    let on = 0;
    for (const x of this.word(beat)) {
      if (this.vowel[x]) return [on, x];
      on ||= x;
    }
    return [on, 0];
  }

  /**
   * How much more often a word of the texts, whose signs say this, sounds like this word today than any word of the language
   * does. `begins`: the known word begins with the first sign, as names behind a class sign do.
   */
  odds(signs: readonly (Said | undefined)[], word: readonly number[], begins = false): number {
    const { n, tables, step, vowel, common } = this;
    const S = signs.length, m = word.length;
    if (m > 3 * S + 2 || m + 4 < S) return 0;
    // Chance of each sound after the one before it, whatever the word.
    const { alone } = this;
    for (let j = 0; j <= m; j++) alone[j] = 1 / step[(j === 0 ? 0 : word[j - 1]!) * n + (j < m ? word[j]! : 0)]!;
    let sum = 0;
    for (let head = 0; head < (begins ? 1 : HEAD.length) && head < S; head++) {
      let [was, now] = this.lines;
      was.fill(0, 0, m + 1);
      was[0] = 1;
      for (let i = head; i < S; i++) {
        const said = signs[i];
        for (let part = 0; part < 2; part++) {
          const v = part === 1;
          const t = v ? tables[i === S - 1 ? 3 : 2]! : tables[i === head ? 0 : 1]!;
          const a = said ? said[part]! * n : -1;
          const none = a < 0 ? 0.15 : t[a]!;
          now[0] = was[0]! * none;
          for (let j = 1; j <= m; j++) {
            const w = word[j - 1]!, one = alone[j - 1]!;
            let x = was[j]! * none + now[j - 1]! * MORE * 0.5 * common[w]! * one;
            if (vowel[w] === v) x += was[j - 1]! * (a < 0 ? 0.85 * common[w]! : t[a + w]!) * one;
            now[j] = x;
          }
          [was, now] = [now, was];
        }
        const tail = S - 1 - i;
        if (tail < TAIL.length) sum += (begins ? 1 : HEAD[head]!) * TAIL[tail]! * was[m]!;
      }
    }
    return sum * alone[m]!;
  }
}
