/**
 * The tongue stage: `makeTongues(planet, history) -> Tongues`. See docs/spec/tongues.md for what it has to do and
 * docs/notes/tongues.md for how it does it.
 *
 *   drive.ts     runs all lects side by side through the years and writes down what changes
 *   words.ts     makes words; contact.ts lets words and sound laws pass from one lect to another
 *   store.ts     the archive: words, laws, innovations
 *   living.ts    a lect at one moment; the one function that carries out an innovation
 *   replay.ts    any lect in any year, from the archive
 */
import { silent, type Report } from '../kernel/index.ts';
import type { History } from '../history/types.ts';
import type { Planet } from '../planet/types.ts';
import { Babel } from './babel.ts';
import { drive } from './drive.ts';
import { lectsOf } from './lects.ts';
import { Archive, type Dawn, type LectInfo } from './store.ts';
import type { GrammarChange, SoundLaw, StressRule, Tongues } from './types.ts';

export type * from './types.ts';
export type { Speech } from './speech.ts';
export { Babel } from './babel.ts';
export { Lexicon, glossOf, type Said } from './lexicon.ts';
export type { NameStep } from './names.ts';

export interface TongueOptions {
  /** Year up to which the last language is followed; by default the present of the history. */
  presentYear?: number;
}

export function makeTongues(planet: Planet, history: History, options: TongueOptions = {}, report: Report = silent): Babel {
  const presentYear = options.presentYear ?? history.options.presentYear;
  const { archive, spoken } = drive(planet, history, presentYear, report);
  return new Babel(planet, history, archive, spoken, presentYear);
}

/** The archive as plain data. Columns of numbers travel as typed arrays, all forms as one text. */
interface Dry {
  presentYear: number;
  infos: LectInfo[];
  logs: Int32Array[];
  laws: SoundLaw[];
  stresses: StressRule[];
  changes: GrammarChange[];
  dawns: [number, Dawn][];
  forms: string;
  columns: Int32Array[];
  more: [Int32Array, unknown[]];
}

const COLUMNS = ['lect', 'year', 'concept', 'pos', 'kind', 'a', 'b', 'root'] as const;

/** Everything needed to have the languages elsewhere, as data that can be cloned, posted to a worker or stored. */
export function dehydrateTongues(t: Tongues): unknown {
  if (!(t instanceof Babel)) throw new Error('These languages were not made by makeTongues or hydrateTongues');
  const { archive: a, presentYear } = t;
  const w = a.words;
  return {
    presentYear,
    infos: a.infos,
    logs: a.logs.map((l) => (l instanceof Int32Array ? l : Int32Array.from(l))),
    laws: a.laws,
    stresses: a.stresses,
    changes: a.changes,
    dawns: [...a.dawns],
    forms: w.form.join('\0'),
    columns: COLUMNS.map((c) => Int32Array.from(w[c])),
    more: [Int32Array.from(w.more.keys()), [...w.more.values()]],
  } satisfies Dry;
}

/** The inverse of `dehydrateTongues`. The planet and the history must be those the languages were made from. */
export function hydrateTongues(x: unknown, planet: Planet, history: History): Babel {
  const dry = x as Dry;
  const a = new Archive();
  a.infos.push(...dry.infos);
  a.logs.push(...dry.logs);
  for (const l of dry.laws) a.laws.push(l);
  a.stresses.push(...dry.stresses);
  for (const c of dry.changes) a.changes.push(c);
  for (const [lect, dawn] of dry.dawns) a.dawns.set(lect, dawn);
  const forms = dry.forms.split('\0');
  const [lect, year, concept, pos, kind, p, q, root] = dry.columns as [Int32Array, Int32Array, Int32Array, Int32Array, Int32Array, Int32Array, Int32Array, Int32Array];
  for (let i = 0; i < forms.length; i++) a.words.push(forms[i]!, lect[i]!, year[i]!, concept[i]!, pos[i]!, kind[i]!, p[i]!, q[i]!, root[i]!);
  const [ids, values] = dry.more;
  ids.forEach((id, i) => a.words.more.set(id, values[i] as string));
  return new Babel(planet, history, a, lectsOf(history, dry.presentYear).spoken, dry.presentYear);
}
