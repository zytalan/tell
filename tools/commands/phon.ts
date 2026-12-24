import { Rng } from '../../src/kernel/index.ts';
import {
  SEGMENTS,
  advance,
  branch,
  coin,
  correspondences,
  format,
  foundPhonology,
  ipa,
  ipaOf,
  judge,
  proposeLaw,
  similarity,
  startState,
  type PhonState,
  type Phonology,
} from '../../src/tongue/phon/index.ts';
import type { Form, SoundLaw } from '../../src/tongue/types.ts';
import { num, str, type Command } from '../args.ts';

interface Dated {
  year: number;
  law: SoundLaw;
  touched: number;
}

function found(rng: Rng, size: number, flavour?: string): { phonology: Phonology; state: PhonState } {
  const phonology = foundPhonology(rng.fork('sounds'), flavour ? { flavour } : {});
  const taken = new Set<Form>();
  const words = rng.fork('words');
  while (taken.size < size) taken.add(coin(words, phonology, { taken }));
  return { phonology, state: startState(rng.fork('state'), [...taken], phonology.stress) };
}

/** Let a language run on, with a chance of a new law about every 70 years. */
function evolve(rng: Rng, start: PhonState, to: number, seen?: (state: PhonState) => void): { state: PhonState; laws: Dated[] } {
  let state = start;
  const laws: Dated[] = [];
  for (let year = start.year; ; ) {
    year += rng.fork('gap', year).between(40, 100);
    if (year >= to) break;
    seen?.({ ...state, year });
    const law = proposeLaw(rng.fork('law', year), state, { year });
    if (!law) continue;
    laws.push({ year, law, touched: judge(state, law).touched });
    state = advance(state, law, year);
  }
  return { state: { ...state, year: to }, laws };
}

function inventory(state: PhonState): string {
  const by = new Map<string, string[]>();
  const put = (row: string, x: string): void => void by.set(row, [...(by.get(row) ?? []), x]);
  for (const id of state.inventory) {
    const s = SEGMENTS[id]!;
    if (s.kind === 'V') put(s.nasal ? 'nasal vowels' : s.long ? 'long vowels' : 'vowels', ipaOf(id));
    else put(s.manner === 'stop' ? 'stops' : s.manner === 'affricate' ? 'affricates' : s.manner === 'fricative' ? 'fricatives' : s.manner === 'nasal' ? 'nasals' : 'others', ipaOf(id));
  }
  const order = ['stops', 'affricates', 'fricatives', 'nasals', 'others', 'vowels', 'long vowels', 'nasal vowels'];
  const rows = order.filter((k) => by.has(k)).map((k) => `  ${k.padEnd(13)}${by.get(k)!.join(' ')}`);
  const length = state.forms.reduce((n, f) => n + f.length, 0) / state.forms.length;
  const many = new Map<Form, number>();
  for (const f of state.forms) many.set(f, (many.get(f) ?? 0) + 1);
  const alike = state.forms.filter((f) => many.get(f)! > 1).length / state.forms.length;
  rows.push(`  ${state.inventory.length} sounds, ${length.toFixed(1)} to a word, stress ${state.stress.t}, ${(100 * alike).toFixed(1)} % of the words sound like another`);
  return rows.join('\n');
}

function table(rows: string[][]): string {
  const width = rows[0]!.map((_, c) => Math.max(...rows.map((r) => shown(r[c]!))));
  return rows.map((r) => `  ${r.map((x, c) => x + ' '.repeat(width[c]! - shown(x))).join('   ')}`.trimEnd()).join('\n');
}
/** Width on the screen: accents take no room of their own. */
const shown = (s: string): number => [...s].filter((c) => !/[\u0300-\u036f]/.test(c)).length;

function lawList(laws: Dated[], gloss: boolean): string {
  return laws
    .map(({ year, law, touched }) => {
      const line = `  ${String(year).padStart(5)}  ${String(Math.round(100 * touched)).padStart(2)} %  ${law.name}: ${law.rules.map((r) => format(r)).join(';  ')}`;
      return gloss ? `${line}\n                ${law.gloss}` : line;
    })
    .join('\n');
}

function one(seed: string, years: number, size: number, flavour: string | undefined, gloss: boolean): void {
  const rng = Rng.of('phon', seed);
  const { phonology, state: start } = found(rng, size, flavour);
  console.log(`${phonology.flavour}\n\nyear 0\n${inventory(start)}`);
  const stops: PhonState[] = [];
  let due = 1500;
  let middle = start;
  const { state: end, laws } = evolve(rng.fork('time'), start, years, (s) => {
    if (s.year <= years / 2) middle = s;
    if (s.year >= due) {
      stops.push({ ...s, year: due });
      due += 1500;
    }
  });
  console.log(`\nlaws (share of the words that change)\n${lawList(laws, gloss)}`);
  for (const s of [...stops.filter((x) => x.year < years), end]) console.log(`\nyear ${s.year}\n${inventory(s)}`);
  const rows = [['year 0', `year ${Math.round(years / 2)}`, `year ${years}`]];
  for (let i = 0; i < Math.min(30, size); i++) rows.push([start, middle, end].map((s) => ipa(s.forms[i]!)));
  console.log(`\nwords\n${table(rows)}`);
}

function family(seed: string, years: number, size: number, flavour: string | undefined): void {
  const rng = Rng.of('phon', seed);
  const { phonology, state: start } = found(rng, size, flavour);
  const mother = evolve(rng.fork('time'), start, 1500);
  console.log(`${phonology.flavour}\n\nyear 0\n${inventory(start)}\n\nlaws up to the split in the year 1500\n${lawList(mother.laws, false)}`);
  const daughters = ['A', 'B', 'C'].map((name) => {
    const own = rng.fork('daughter', name);
    return { name, ...evolve(own.fork('time'), branch(own, mother.state), years) };
  });
  for (const d of daughters) console.log(`\n${d.name}\n${lawList(d.laws, false)}\n${inventory(d.state)}`);
  const rows = [['year 0', 'year 1500', ...daughters.map((d) => d.name)]];
  for (let i = 0; i < Math.min(40, size); i++) rows.push([start, mother.state, ...daughters.map((d) => d.state)].map((s) => ipa(s.forms[i]!)));
  console.log(`\ncognates\n${table(rows)}`);
  for (const [x, y] of [[0, 1], [0, 2], [1, 2]] as const) {
    const a = daughters[x]!;
    const b = daughters[y]!;
    const pairs = a.state.forms.map((f, i) => [f, b.state.forms[i]!] as const);
    const alike = pairs.reduce((n, p) => n + similarity(p[0], p[1]), 0) / pairs.length;
    const strangers = pairs.reduce((n, p, i) => n + similarity(p[0], pairs[(i + 7) % pairs.length]![1]), 0) / pairs.length;
    const name = (id: number): string => (id === 0 ? '0' : ipaOf(id));
    const list = correspondences(pairs).filter((c) => (c.a || c.b) < 128 && c.count >= Math.max(3, size / 60));
    console.log(`\n${a.name} and ${b.name}: likeness of cognates ${alike.toFixed(2)}, of other words ${strangers.toFixed(2)}`);
    console.log(table(list.slice(0, 24).map((c) => [`${name(c.a)} : ${name(c.b)}`, String(c.count), c.where.slice(0, 3).map((w) => `${w.at} ${w.count}`).join(', ')])));
  }
}

const command: Command = {
  name: 'phon',
  summary: 'found a language and let sound laws work on it: --seed x --years 6000 [--words 200] [--flavour ridge] [--gloss] [--family]',
  run(args) {
    const seed = str(args, 'seed', 'tell');
    const years = num(args, 'years', 6000);
    const size = num(args, 'words', 200);
    const flavour = str(args, 'flavour', '') || undefined;
    if (args.family) family(seed, years, size, flavour);
    else one(seed, years, size, flavour, args.gloss !== undefined);
  },
};

export default command;
