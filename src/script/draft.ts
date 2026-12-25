/**
 * A script in the making. Everybody who changes a script, its inventors, the scribes who first wrote sounds with it, the
 * schools that tidied it up, does so through this, in the order of time.
 */
import { dlog2, type Rng } from '../kernel/index.ts';
import type { CommId, ConceptId } from '../history/types.ts';
import type { Speech } from '../tongue/speech.ts';
import type { Form, LectId } from '../tongue/types.ts';
import { isVowel } from './sounds.ts';
import type { NumeralSystem, Reading, ReadingCause, Script, ScriptKind, Sign, SignId, SignOrigin, SignReading, SpellingHabits, Tool } from './types.ts';

/** Gives out the numbers of signs, which are unique in the world. */
export class Register {
  readonly signs: Sign[] = [];

  add(s: Omit<Sign, 'id'>): Sign {
    const sign: Sign = { id: this.signs.length, ...s };
    this.signs.push(sign);
    return sign;
  }
}

const NO_NUMERALS: NumeralSystem = { base: 10, kind: 'additive', units: [], order: 'big-first' };
export const PLAIN_HABITS: SpellingHabits = { coda: 'left-out', dummy: 'before', vowels: 'all', length: 'unmarked', doubled: 'unmarked', classes: null };

export class Draft {
  readonly script: Script;
  readonly rng: Rng;
  private readonly register: Register;

  constructor(register: Register, rng: Rng, s: { id: number; parent: number; lect: LectId; comm: CommId; born: number; tool: Tool }) {
    this.register = register;
    this.rng = rng;
    this.script = {
      id: s.id, tradition: s.id, parent: s.parent, lect: s.lect, comm: s.comm, born: s.born, died: -1,
      kind: [], signs: [], direction: [], divider: [], tool: [{ from: s.born, tool: s.tool }], numerals: NO_NUMERALS, standards: [], keepers: [], habits: PLAIN_HABITS, order: [],
    };
  }

  // -- Signs ----------------------------------------------------------------------------------------------------------

  sign(year: number, origin: SignOrigin, more: Pick<Sign, 'name' | 'mark'> = {}): Sign {
    const s = this.register.add({ script: this.script.id, born: year, died: -1, origin, readings: [], use: 0, ...more });
    this.script.signs.push(s);
    this.script.order.push(s.id);
    return s;
  }

  read(s: Sign, year: number, reading: Reading, weight: number, why?: ReadingCause): SignReading {
    const r: SignReading = { reading, from: year, to: Infinity, weight, ...(why ? { why } : {}) };
    s.readings.push(r);
    return r;
  }

  retire(s: Sign, year: number): void {
    s.died = year;
    for (const r of s.readings) if (r.to > year) r.to = year;
  }

  get(id: SignId): Sign {
    return this.register.signs[id]!;
  }

  setKind(year: number, kind: ScriptKind): void {
    const { kind: list } = this.script;
    if (list[list.length - 1]?.kind !== kind) list.push({ from: year, kind });
  }

  /** The end: whatever is still open is closed, and readings that never were are dropped. */
  close(year: number): Script {
    this.script.died = year;
    // What was thought better of in the same year was never written.
    for (const s of this.script.signs) s.readings = s.readings.filter((r) => r.to > r.from);
    return this.script;
  }

  /** Signs in use in a year. */
  alive(year: number): Sign[] {
    return aliveIn(this.script, year);
  }

  /** The sign that stands for a thing, by its first meaning. */
  picture(id: ConceptId, year: number): Sign | undefined {
    const s = this.wordSign(id, year);
    return s && wordOf(s, year) === id ? s : undefined;
  }

  /** The sign that is read as this word, among other things perhaps. */
  wordSign(id: ConceptId, year: number): Sign | undefined {
    let best: { s: Sign; w: number } | undefined;
    for (const s of this.script.signs)
      if (isAlive(s, year)) for (const r of readingsIn(s, year)) if (r.reading.t === 'word' && r.reading.concept === id && r.weight > (best?.w ?? 0)) best = { s, w: r.weight };
    return best?.s;
  }

  /** Turns the weights of what each sign is used for into shares. New signs also learn how much they will be written. */
  settle(year: number): void {
    for (const s of this.alive(year)) {
      const now = readingsIn(s, year);
      const sum = now.reduce((n, r) => n + r.weight, 0);
      if (s.use === 0) {
        const figure = now.find((r) => r.reading.t === 'num');
        // Nothing is written as often as the stroke for one.
        s.use = Math.round(100 * Math.min(1, figure?.reading.t === 'num' ? 1 / (1 + 0.1 * dlog2(Math.max(1, figure.reading.n))) : 0.06 + sum / 13)) / 100;
      }
      if (sum > 0) for (const r of now) r.weight = Math.round((1000 * r.weight) / sum) / 1000;
    }
  }
}

export const isAlive = (s: Sign, year: number): boolean => s.born <= year && (s.died < 0 || year < s.died);

export const aliveIn = (script: Script, year: number): Sign[] => script.signs.filter((s) => isAlive(s, year));

export const readingsIn = (s: Sign, year: number): SignReading[] => s.readings.filter((r) => r.from <= year && year < r.to);

/** What a sign shows, for people who read it as a word: its first meaning. */
export function wordOf(s: Sign, year: number): ConceptId | undefined {
  let best: SignReading | undefined;
  for (const r of readingsIn(s, year)) if (r.reading.t === 'word' && r.weight > (best?.weight ?? 0)) best = r;
  return best?.reading.t === 'word' ? best.reading.concept : undefined;
}

export function soundsIn(s: Sign, year: number): { form: Form; r: SignReading }[] {
  const out: { form: Form; r: SignReading }[] = [];
  for (const r of readingsIn(s, year)) if (r.reading.t === 'sound') out.push({ form: r.reading.form, r });
  return out.sort((a, b) => b.r.weight - a.r.weight);
}

/** The state in force in a year. */
export function inForce<T extends { from: number }>(list: readonly T[], year: number): T | undefined {
  let out: T | undefined;
  for (const x of list) if (x.from <= year) out = x;
  return out ?? list[0];
}

export const kindIn = (s: Script, year: number): ScriptKind => inForce(s.kind, year)?.kind ?? 'proto';

/** Whether a sign can only be read as a vowel. */
export const isVowelSign = (s: Sign, year: number): boolean => {
  const sounds = soundsIn(s, year);
  return sounds.length > 0 && sounds.every(({ form }) => form.length === 1 && isVowel(form.charCodeAt(0)));
};

/** Everything a maker of scripts has to know about the people for whom it is made. */
export interface Maker {
  comm: CommId;
  lect: LectId;
  year: number;
  speech: Speech;
}
