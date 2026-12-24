/** All the forms of a word, laid out as a table, and how far they are from what one would expect. */
import type { Speech } from '../speech.ts';
import type { CaseId, Features, Form, LexemeId } from '../types.ts';
import { expected, inflectAs, type Inflected, type Kind } from './inflect.ts';
import { unstressed } from './join.ts';
import { caseTitle, featureTitle } from './labels.ts';
import { habitsOf } from './lookup.ts';

export interface Paradigm {
  lexeme: LexemeId;
  kind: Kind;
  columns: { label: string; features: Features }[];
  rows: { label: string; features: Features; cells: Inflected[] }[];
}

const CASE_ORDER: readonly CaseId[] = ['nom', 'abs', 'acc', 'erg', 'gen', 'dat', 'loc', 'all', 'abl', 'ins', 'com', 'voc'];
const PERSONS = ['1sg', '2sg', '3sg', '1pl', '2pl', '3pl'] as const;

type Axis = { label: string; features: Features }[];

function axes(speech: Speech, kind: Kind): { rows: Axis; columns: Axis } {
  const { marks, grammar } = habitsOf(speech);
  const has = (key: string): boolean => marks.has(`${kind}.${key}`);
  if (kind === 'v') {
    const columns: Axis = [];
    const add = (features: Features): void => void columns.push({ label: featureTitle(features), features });
    if (has('tense')) add({ tense: 'pres' });
    else columns.push({ label: 'at any time', features: {} });
    const now: Features = has('tense') ? { tense: 'pres' } : {};
    for (const t of ['past', 'fut'] as const) if (has(`tense=${t}`)) add({ tense: t });
    for (const a of ['done', 'ongoing', 'habitual'] as const) if (has(`aspect=${a}`)) columns.push({ label: featureTitle({ aspect: a }), features: { ...now, aspect: a } });
    if (has('mood=opt')) add({ mood: 'opt' });
    for (const e of ['seen', 'heard', 'guessed'] as const) if (has(`evid=${e}`)) columns.push({ label: featureTitle({ evid: e }), features: { ...now, evid: e } });
    for (const v of ['pass', 'caus'] as const) if (has(`voice=${v}`)) columns.push({ label: featureTitle({ voice: v }), features: { ...now, voice: v } });
    if (has('neg')) columns.push({ label: featureTitle({ neg: 'neg' }), features: { ...now, neg: 'neg' } });
    const rows: Axis = has('subj') ? PERSONS.map((p) => ({ label: featureTitle({ subj: p }), features: { subj: p } })) : [{ label: 'anybody', features: {} }];
    return { rows, columns };
  }
  const columns: Axis = has('num') || (kind === 'adj' && grammar.typ.agree === 'yes' && marks.has('n.num')) ? [{ label: 'one', features: { num: 'sg' } }, { label: 'several', features: { num: 'pl' } }] : [{ label: '', features: {} }];
  if (kind === 'n' && has('def=def')) columns.push(...columns.map((c) => ({ label: `the ${c.label}`.trim(), features: { ...c.features, def: 'def' as const } })));
  const cases = CASE_ORDER.filter((c) => marks.has(`n.case=${c}`));
  const plain: CaseId = grammar.typ.align === 'erg-abs' ? 'abs' : 'nom';
  let rows: Axis = cases.length === 0 || (kind === 'adj' && grammar.typ.agree !== 'yes') ? [{ label: '', features: {} }] : [...new Set([plain, ...cases])].map((c) => ({ label: caseTitle(c), features: { case: c } }));
  if (kind === 'adj' && has('cls')) rows = rows.flatMap((r) => Array.from({ length: Number(grammar.typ.classes) }, (_, i) => ({ label: `${r.label ? `${r.label}, ` : ''}class ${i + 1}`, features: { ...r.features, cls: i + 1 } })));
  return { rows, columns };
}

export function paradigm(speech: Speech, lexeme: LexemeId, kind: Kind, more: Features = {}): Paradigm {
  const { rows, columns } = axes(speech, kind);
  return { lexeme, kind, columns, rows: rows.map((r) => ({ ...r, cells: columns.map((c) => inflectAs(speech, lexeme, kind, { ...more, ...r.features, ...c.features })) })) };
}

/** "My house, your house": the forms for each owner. */
export function owners(speech: Speech, lexeme: LexemeId, more: Features = {}): Paradigm | undefined {
  if (!habitsOf(speech).marks.has('n.poss')) return undefined;
  const { columns } = axes(speech, 'n');
  const cols = columns.filter((c) => c.features.def === undefined);
  return {
    lexeme,
    kind: 'n',
    columns: cols,
    rows: PERSONS.map((p) => ({ label: featureTitle({ poss: p }), features: { poss: p }, cells: cols.map((c) => inflectAs(speech, lexeme, 'n', { ...more, ...c.features, poss: p })) })),
  };
}

/** Forms of the verb that say nothing about who does it. */
export function unfinished(speech: Speech, lexeme: LexemeId): { label: string; features: Features; form: Inflected }[] {
  const { marks } = habitsOf(speech);
  const all: Features[] = [{ mood: 'imp' }, { nf: 'inf' }, { nf: 'ptcp' }, { nf: 'conv' }];
  return all.filter((f) => marks.has(`v.${Object.entries(f)[0]!.join('=')}`)).map((features) => ({ label: featureTitle(features), features, form: inflectAs(speech, lexeme, 'v', features) }));
}

export interface Surprise {
  lexeme: LexemeId;
  label: string;
  /** As it is. */
  form: Inflected;
  /** As it would be if the word followed the others. */
  expected: Form;
}

/** Forms that a learner would get wrong. */
export function surprises(speech: Speech, lexeme: LexemeId, kind: Kind, more: Features = {}): Surprise[] {
  const out: Surprise[] = [];
  const p = paradigm(speech, lexeme, kind, more);
  for (const r of p.rows) {
    p.columns.forEach((c, i) => {
      const form = r.cells[i]!;
      const usual = expected(speech, lexeme, kind, { ...more, ...r.features, ...c.features });
      // Where only the accent falls differently, a learner is understood all the same.
      if (unstressed(form.form) !== unstressed(usual)) out.push({ lexeme, label: [r.label, c.label].filter(Boolean).join(', '), form, expected: usual });
    });
  }
  return out;
}
