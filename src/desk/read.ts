/**
 * Reading a script from the evidence of the desk, in the order in which it can be done: first the names, of the mounds and,
 * if the speaker told them, of months and gods, which open a number of signs (`names.ts`). Every step says how sure it is,
 * and what nothing speaks for is not claimed.
 */
import { scholar } from '../tongue/phon/index.ts';
import type { Form } from '../tongue/types.ts';
import { clans, classSigns, type Clan, type Pool } from './clues.ts';
import { godWords, monthWords, readNames, townWords, type NameReading, type Told } from './names.ts';
import type { ScriptGuess } from './solve.ts';
import type { MoundId, TypeId } from './types.ts';

export interface Equation {
  word: string;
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

/** Reads what can be read from names. `name` calls a sign as the desk calls it. Undefined where no class signs mark the towns. */
export function readScript(p: Pool, names: readonly Told[], kind: ScriptGuess, o: { seed: string; name: (t: TypeId) => string; starts?: number; sweeps?: number; stop?: () => boolean }): Reading | undefined {
  const all = clans(p.entries);
  const classes = classSigns(p.entries);
  const mounds = townWords(all, classes);
  if (mounds.length === 0) return undefined;
  const best = names.length === 0 ? undefined : readNames({ names, groups: { mounds, months: monthWords(all, classes, p), gods: godWords(all, classes) } }, kind, o);
  if (!best || best.evidence <= 0) return { evidence: 0, values: new Map(), equations: [] };
  const equations: Equation[] = [];
  for (const f of best.found) for (const c of f.forms) for (const m of c.members)
    equations.push({
      word: m.key, ...(f.name.mound !== undefined ? { mound: f.name.mound } : { name: { of: f.name.of, is: f.name.is ?? '', form: f.name.form } }),
      sure: f.sure * (c === f.clan ? 1 : 0.9), why: why(best, f, c, o.name),
    });
  return { evidence: best.evidence, values: best.values, equations: equations.sort((a, b) => b.sure - a.sure || (a.word < b.word ? -1 : 1)) };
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
