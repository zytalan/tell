/**
 * Reading a script from the evidence of the desk, in the order in which it can be done: first the names, of the mounds and,
 * if the speaker told them, of months and gods, which open a number of signs (`names.ts`). Every step says how sure it is,
 * and what nothing speaks for is not claimed.
 */
import { scholar } from '../tongue/phon/index.ts';
import type { Form } from '../tongue/types.ts';
import { gather, type Clan, type Pool } from './clues.ts';
import { grow } from './grow.ts';
import { godWords, monthWords, readNames, townWords, type Beside, type NameReading, type Told } from './names.ts';
import type { ScriptGuess } from './solve.ts';
import type { KnownId, KnownWord, MoundId, TypeId } from './types.ts';

export interface Equation {
  word: string;
  known?: KnownId;
  mound?: MoundId;
  /** A name that is on no list of words: what bears it. */
  name?: { of: Told['of']; is: string; form: Form };
  sure: number;
  why: string[];
}

export interface Reading {
  /** ln of the odds against "none of this is so". */
  evidence: number;
  values: Map<TypeId, { form: Form; sure: number; second: Form }>;
  equations: Equation[];
}

export interface Reader {
  seed: string;
  /** What the desk calls a sign. */
  name: (t: TypeId) => string;
  /** The row of signs, the rhyme, and how the language of today sounds. */
  beside?: Beside;
  /** Lists of words of today; the first is that of the speaker. */
  lists?: readonly (readonly KnownWord[])[];
  starts?: number;
  sweeps?: number;
  stop?: () => boolean;
}

/** Reads a script. Undefined where there is nothing to begin with: no class signs that mark the towns, and nothing beside pictures, figures or in rhymes. */
export function readScript(p: Pool, names: readonly Told[], kind: ScriptGuess, o: Reader): Reading | undefined {
  const { clues, clans: all, classes } = gather(p);
  const mounds = townWords(all, classes);
  const beside = o.beside ?? {};
  const sure = clues.some((c) => [...c.means.values()].some((x) => x > 0.4));
  if (mounds.length === 0 && !beside.row && !sure) return undefined;
  const best = names.length === 0 || mounds.length === 0 ? undefined : readNames({ names, groups: { mounds, months: monthWords(all, classes, p), gods: godWords(all, classes) }, beside }, kind, o);
  const held = best && best.evidence > 0 ? best : undefined;
  if (!o.lists) {
    if (!held) return { evidence: 0, values: new Map(), equations: [] };
    return { evidence: held.evidence, values: held.values, equations: sorted(nameEquations(held, o.name)) };
  }
  const grown = grow({ clans: all, classes, clues, ...(held ? { names: held } : {}), beside, lists: o.lists, kind }, o);
  const equations: Equation[] = [];
  const said = held ? nameEquations(held, o.name) : [];
  for (const w of grown.words) for (const m of w.clan.members) {
    if (w.known !== undefined) equations.push({ word: m.key, known: w.known, sure: w.sure, why: [] });
    else if (w.name) {
      const old = said.find((q) => q.word === m.key && (w.name!.mound !== undefined ? q.mound === w.name!.mound : q.name?.form === w.name!.form));
      equations.push({ word: m.key, ...(w.name.mound !== undefined ? { mound: w.name.mound } : { name: { of: w.name.of, is: w.name.is ?? '', form: w.name.form } }), sure: w.sure, why: old?.why ?? [] });
    }
  }
  return { evidence: held?.evidence ?? 0, values: grown.values, equations: sorted(equations) };
}

const sorted = (q: Equation[]): Equation[] => q.sort((a, b) => b.sure - a.sure || (a.word < b.word ? -1 : 1));

function nameEquations(best: NameReading, name: (t: TypeId) => string): Equation[] {
  return best.found.flatMap((f) => f.forms.flatMap((c) => c.members.map((m) => ({
    word: m.key, ...(f.name.mound !== undefined ? { mound: f.name.mound } : { name: { of: f.name.of, is: f.name.is ?? '', form: f.name.form } }),
    sure: f.sure * (c === f.clan ? 1 : 0.9), why: why(best, f, c, name),
  }))));
}

/** What speaks for a name, in the order in which it would be told. */
function why(r: NameReading, f: NameReading['found'][number], c: Clan, name: (t: TypeId) => string): string[] {
  const { group } = f;
  const said = scholar(f.name.form);
  const mark = group.mark.signs.map(name).join(' ');
  const n = group.words.length;
  const out: string[] = [];
  if (f.name.of === 'mounds') out.push(`${mark} stands before ${n} long words that a text hardly repeats, as names of towns would`);
  else if (f.name.of === 'gods') out.push(`${mark} stands before ${n} words that are named often, as gods would be`);
  else out.push(`${n} words ${group.mark.t === 'class' ? `behind ${mark}` : `that ${group.mark.t === 'head' ? 'begin' : 'end'} with ${mark}`} stand near figures, as months would`);
  if (f.name.mound !== undefined) {
    const { mound } = f.name;
    const here = c.mounds.get(mound) ?? 0;
    const most = group.words.every((x) => (x.mounds.get(mound) ?? 0) <= here);
    if (here > 0) out.push(`${most ? 'the commonest of them' : `${here} of its ${c.count} uses are`} on mound ${mound + 1}, which is called ${said}`);
    else out.push(`mound ${mound + 1} is called ${said}`);
  } else out.push(`${f.name.of === 'gods' ? `the god ${f.name.is ?? ''}` : f.name.is ?? 'it'} is called ${said}`);
  if (c !== f.clan) out.push('another form of the same name');
  const own = f.clan.types.slice(f.from);
  const laid = own.flatMap((t, i) => { const q = f.cut[i]; return q ? [`${name(t)} ${q[1] > q[0] ? scholar(f.name.form.slice(q[0], q[1])) : 'nothing'}`] : []; });
  out.push(`sign by sign: ${laid.join(', ')}`);
  const shared = r.found.filter((x) => x !== f && x.sure > 0.3 && x.clan.types.slice(x.from).some((t) => own.includes(t)));
  if (shared.length > 0) {
    const signs = [...new Set(shared.flatMap((x) => x.clan.types.slice(x.from).filter((t) => own.includes(t))))];
    out.push(`${signs.slice(0, 4).map(name).join(', ')} ${signs.length === 1 ? 'says' : 'say'} the same in ${shared.slice(0, 4).map((x) => scholar(x.name.form)).join(' and ')}`);
  }
  return out;
}
