/** The student at work on the writings of some towns, measured against the truth. */
import { emptyNotebook, inWords, jot, literal, read, sortSigns, Student, weighAll, type SignList } from '../../src/desk/index.ts';
import { scoreReading, scoreSorting, soundsOfTypes } from '../../src/desk/score.ts';
import { excavate, type Dig, type Truth } from '../../src/desk/truth.ts';
import type { Evidence } from '../../src/desk/index.ts';
import { nameCase, scholar } from '../../src/tongue/phon/index.ts';
import { num, str, type Args, type Command } from '../args.ts';
import { digOf, evenings, loadDesk, textsAt, townsNear, wordList, type DeskWorld, type TextInfo } from '../desk.ts';
import { clueTable } from '../clues.ts';
import { learnEchoes } from '../echoes.ts';
import { readingTable, type Way } from '../reading.ts';

/** "38:8100,191:8150": languages and the years in which their words were taken down. */
const notebooks = (s: string, n: number): Dig['told'] =>
  s.split(',').filter(Boolean).map((x) => {
    const [lect, year] = x.split(':').map(Number) as [number, number];
    return { kind: 'notebook', title: `Notebook ${lect}`, lect, year, concepts: wordList(`nb${lect}`, n) };
  });

/** A sign list as an all-seeing eye would make it: to tell how much the sorting costs. */
function trueList(e: Evidence, truth: Truth): SignList {
  const { sign } = truth.open();
  const ids = [...new Set(sign)];
  const at = new Map(ids.map((x, i) => [x, i]));
  const typeOf = Int32Array.from(sign, (x, i) => (e.specimens[i]!.legibility < 0.4 ? -1 : at.get(x)!));
  const members: number[][] = ids.map(() => []);
  typeOf.forEach((t, i) => t >= 0 && members[t]!.push(i));
  return {
    types: ids.map((_, id) => ({ id, name: `A ${id + 1}`, script: 0, members: members[id]!, best: members[id]![0] ?? 0 })), typeOf,
    scripts: [{ id: 0, name: 'A', blocks: e.pieces.flatMap((p) => p.blocks.map((_, block) => ({ piece: p.id, block }))) }],
  };
}

function choose(w: DeskWorld, args: Args): TextInfo[] {
  const towns = str(args, 'towns', '');
  const lect = num(args, 'lect', -1), script = num(args, 'script', -1);
  const all = textsAt(w, towns ? towns.split(',').map(Number) : townsNear(w, num(args, 'km', 600)).map((x) => x.town));
  return all.filter((t) => (lect < 0 || t.lect === lect) && (script < 0 || t.script === script)).slice(0, num(args, 'n', 60));
}

const pc = (x: number): string => `${Math.round(100 * x)}%`;

function one(w: DeskWorld, args: Args): void {
  const texts = choose(w, args);
  const mounds = [...new Set(texts.map((t) => t.town))];
  const told: Dig['told'] = [
    { kind: 'speaker', title: 'The speaker', lect: w.speaker, year: w.present, concepts: evenings(w.seed, num(args, 'evenings', 24)) },
    ...notebooks(str(args, 'notebooks', ''), num(args, 'words', 200)),
  ];
  const { evidence: e, truth } = excavate(w, digOf(w, str(args, 'key', 'student'), texts.map((t) => t.doc), mounds, told, num(args, 'loss', 0.1)));
  console.log(`${e.pieces.length} pieces with ${e.specimens.length} signs from ${mounds.length} mounds; ${e.words.length} words told\n`);
  const sorted = sortSigns(e);
  const q = scoreSorting(truth, sorted);
  console.log(`Sorting: ${q.types} types for ${q.signs} signs; ${pc(q.pure)} of the drawings are the main sign of their type, ${pc(q.whole)} stand in the main type of their sign`);
  console.log(`Scripts by shape: ${sorted.scripts.map((s) => `${s.name} ${s.blocks.length} texts`).join(', ')}\n`);
  const list = args.true === 'true' ? trueList(e, truth) : sorted;
  const s = new Student(e, list, 0, { seed: w.seed });
  console.log(`Runs ${s.layout.dir}, words parted ${s.layout.clear > 0.6 ? 'clearly' : 'hardly'} at ${s.layout.space.toFixed(2)}`);
  for (const x of [s.kind(), s.numbers(), s.endings(), s.grid(), s.names(), s.whereNext()]) console.log(`- ${x.what} [${x.sure.toFixed(2)}]\n    ${x.why.join('; ')}`);
  const truly = soundsOfTypes(truth, list);
  const t = s.tryThis({ chains: num(args, 'chains', 4) });
  console.log(`\nTry this: ${t.what} [${t.sure.toFixed(2)}]\n    ${t.why.join('\n    ')}`);
  console.log([...t.data.values].map(([x, v]) => { const r = truly.get(x); return `${list.types[x]!.name} ${scholar(v.form)}${r ? ` (${r.word ? 'word' : scholar(r.form)})` : ''}`; }).join(', '));
  const m = scoreReading(e, truth, list, s.texts, t.data);
  console.log(`Signs right: consonant ${pc(m.consonants)}, vowel ${pc(m.vowels)}, both ${pc(m.signs)}, by use ${pc(m.bySigns)}. Words claimed ${m.claimed}, right ${m.right}, could be known ${m.could} of ${s.entries.length}; by use ${m.rightUse} of ${m.claimedUse}, could be ${m.couldUse} of ${m.allUse}`);
  const n = jot({ ...emptyNotebook(), values: new Map([...s.numbers().data.values].map(([x, v]) => [x, { value: { t: 'num', n: v }, hand: 'pencil' }])), endings: new Map(s.endings().data.map((d) => [d.ending, ''])) }, t.data);
  console.log(`\n${weighAll(e, s.texts, n).map(inWords).join('\n')}`);
  const longest = s.texts.slice().sort((a, b) => b.words.length - a.words.length)[num(args, 'show', 0)];
  if (longest) console.log(`\n${read(longest, n, e).slice(0, 14).map((l) => literal(l, (f) => nameCase(f))).join('\n')}`);
}

export default {
  name: 'student',
  summary: 'the student at work: --seed a --lect 275 --script 3 --n 60 [--towns 220,159] [--notebooks 38:8100] [--evenings 24] [--loss 0.1] [--true]; on the desk of a sensible player [--seeds a,b,c] [--years 1,2,3,5,8]: --clues [--scripts 1] [--all], or --reading [--ways none,right,form,wrong: how the rhyme is laid] [--chains 4] [--dealt 2] [--words 20]; --echoes [--write]: counts what beats of a rhyme answer to',
  run(args) {
    if (args.echoes === 'true') return learnEchoes(str(args, 'seeds', 'd,e,f,g,i,k,l,m,n,o,p,q,r,s').split(','), args.write === 'true', num(args, 'most', 14));
    if (args.clues === 'true') return console.log(clueTable(str(args, 'seeds', 'a,b,c').split(','), str(args, 'years', '1,2,3,5,8').split(',').map(Number), num(args, 'scripts', 1), args.all === 'true'));
    if (args.reading === 'true') return readingTable(str(args, 'seeds', 'a,b,c').split(','), str(args, 'years', '1,2,3,5,8').split(',').map(Number), str(args, 'ways', 'none,right').split(',') as Way[], { chains: num(args, 'chains', 4), dealt: num(args, 'dealt', 2), verbose: num(args, 'words', 0) });
    one(loadDesk(str(args, 'seed', 'a')), args);
  },
} satisfies Command;
