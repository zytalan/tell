import type { NameRef } from '../../src/history/index.ts';
import { glossOf, type Babel, type LectId } from '../../src/tongue/index.ts';
import { ipa, nameCase, scholar, listSounds } from '../../src/tongue/phon/index.ts';
import { segment } from '../../src/tongue/phon/segments.ts';
import { indexOf } from '../../src/tongue/tables.ts';
import type { StressRule, Typology } from '../../src/tongue/types.ts';
import { num, str, type Args, type Command } from '../args.ts';
import { columns, fate, lectName, loadTongues } from '../tongues.ts';

const PLACES: [string, string[]][] = [
  ['lips', ['bilabial', 'labiodental', 'labiovelar']],
  ['teeth', ['dental', 'alveolar', 'retroflex']],
  ['palate', ['postalveolar', 'palatal', 'alveolopalatal']],
  ['velum', ['velar']],
  ['throat', ['uvular', 'pharyngeal', 'glottal', 'epiglottal']],
];
const MANNERS: [string, string[]][] = [
  ['stops', ['stop']],
  ['affricates', ['affricate']],
  ['fricatives', ['fricative']],
  ['nasals', ['nasal']],
  ['others', []],
];

function sounds(t: Babel, lect: LectId, year: number): string {
  const { consonants, vowels, tones } = t.state(lect, year).inventory;
  const named = new Set(MANNERS.flatMap(([, m]) => m));
  const rows = MANNERS.map(([name, manners]) => [
    name,
    ...PLACES.map(([, places]) =>
      consonants
        .filter((id) => {
          const s = segment(id);
          return s.kind === 'C' && places.includes(s.place) && (manners.length > 0 ? manners.includes(s.manner) : !named.has(s.manner));
        })
        .map((id) => segment(id).ipa)
        .join(' '),
    ),
  ]).filter((r) => r.slice(1).some((x) => x !== ''));
  const height = (id: number): number => {
    const s = segment(id);
    return s.kind === 'V' ? 10 * s.height + s.back : 0;
  };
  const vowelText = listSounds([...vowels].sort((a, b) => height(b) - height(a)));
  return `${columns([['', ...PLACES.map(([p]) => p)], ...rows])}\nvowels: ${vowelText}${tones.length > 0 ? `; ${tones.length} tones` : ''}`;
}

const STRESS: Record<StressRule['t'], string> = {
  none: 'no stress',
  initial: 'stress on the first syllable',
  final: 'stress on the last syllable',
  penult: 'stress on the last syllable but one',
  antepenult: 'stress on the last syllable but two',
  weight: 'stress on a heavy syllable near the end',
  free: 'stress free, to be learnt with each word',
};

function order(typ: Typology): string {
  const say = (first: boolean, a: string, b: string): string => (first ? `${a} before ${b}` : `${a} after ${b}`);
  return [
    typ.order,
    say(typ.gen === 'GN', 'owner', 'thing owned'),
    say(typ.adj === 'AN', 'adjective', 'noun'),
    typ.adp === 'pre' ? 'prepositions' : 'postpositions',
    typ.align === 'neutral' ? 'subject and object unmarked' : typ.align,
    typ.classes === '0' ? 'no genders' : `${typ.classes} genders`,
    `counts by ${typ.base}`,
  ].join(', ');
}

function endings(t: Babel, lect: LectId, year: number): string[][] {
  const { grammar } = t.state(lect, year);
  return grammar.slots.map((s) => [
    `  ${s.pos}. ${s.id.split('.').pop()!}`,
    s.exponents
      .map((e) => {
        const what = Object.values(e.when).join('.');
        if (e.morph < 0) return `${what} -`;
        const form = scholar(t.evolve(t.lexemes.get(e.morph).form, lect, t.lexemes.get(e.morph).year, year));
        return `${what} ${s.side === 'suffix' ? '-' : ''}${form}${s.side === 'prefix' ? '-' : ''}`;
      })
      .join(', '),
  ]);
}

export function showTongue(t: Babel, args: Args): void {
  const year = num(args, 'year', 5000);
  const lect = num(args, 'lect', t.lexicon.spoken(year)[0]!);
  const l = t.lects[lect];
  if (!l) {
    console.log(`There is no language ${lect}; there are ${t.lects.length}.`);
    return;
  }
  const mother = l.parent < 0 ? 'the first of its family' : `a daughter of ${lectName(t, l.parent)} since ${l.born}, family of ${lectName(t, l.family)}`;
  console.log(`${lectName(t, lect)} in ${year}: ${mother}; ${fate(t, lect)}.`);

  const kin = t.lexicon
    .spoken(year)
    .filter((o) => o !== lect && t.lects[o]!.family === l.family)
    .map((o) => ({ o, d: t.distance(lect, o, year) }))
    .sort((a, b) => a.d - b.d);
  if (kin.length > 0) console.log(`Relatives by shared basic words: ${kin.slice(0, 8).map(({ o, d }) => `${lectName(t, o)} ${Math.round(100 * (1 - d))}%`).join(', ')}${kin.length > 8 ? ` and ${kin.length - 8} more` : ''}.`);

  const state = t.state(lect, year);
  console.log(`\n${sounds(t, lect, year)}\n${STRESS[state.stress.t]}`);
  console.log(`\n${order(state.grammar.typ)}`);
  console.log(columns(endings(t, lect, year)));

  console.log('\nLast sound laws');
  console.log(columns(t.laws(lect, year - 1200, year).slice(-8).map(({ year: y, law }) => ['  ' + y, law.name, law.gloss])));

  const shelf = t.lexicon.byField(lect, year);
  const total = shelf.reduce((s, f) => s + f.words.length, 0);
  console.log(`\n${total} meanings have a word. Some of them`);
  const wanted = args.field === undefined ? null : str(args, 'field', '');
  const most = num(args, 'words', 110);
  for (const { field, words } of shelf) {
    if (words.length === 0 || (wanted !== null && wanted !== field)) continue;
    const n = wanted === null ? Math.max(1, Math.round((most * words.length) / total)) : words.length;
    const step = words.length / n;
    console.log(`\n${field}`);
    console.log(columns(Array.from({ length: n }, (_, i) => words[Math.floor(i * step)]!).map((w) => ['  ' + ipa(w.form), glossOf(indexOf(w.concept)), t.lexicon.origin(w.lexeme, lect, year, indexOf(w.concept))])));
  }

  const name = (ref: NameRef): string => nameCase(t.name(ref, lect, year).form);
  const { settlements, polities, persons } = t.history;
  const last = <T extends { from: number }>(list: readonly T[]): T | undefined => list.filter((x) => x.from <= year).at(-1);
  const towns = settlements.filter((s) => s.founded <= year && (s.abandoned < 0 || s.abandoned > year) && last(s.people)?.comm === l.comm);
  if (towns.length > 0) console.log(`\nTowns: ${towns.slice(0, 16).map((s) => name({ t: 'settlement', id: s.id })).join(', ')}`);
  const kings = polities.filter((p) => last(p.people)?.comm === l.comm).flatMap((p) => p.reigns.filter((r) => r.from <= year && r.from > year - 200)).slice(-12);
  if (kings.length > 0) console.log(`Rulers: ${kings.map((r) => `${name({ t: 'person', id: r.person })} ${r.from}${persons[r.person]!.sex === 'f' ? ' (she)' : ''}`).join(', ')}`);
}

export default {
  name: 'tongue',
  summary: 'a language in a year: --lect n --year y [--seed x] [--field name] [--words n]',
  run: (args) => showTongue(loadTongues(str(args, 'seed', 'a')).tongues, args),
} satisfies Command;
