/** The student at work on the writings of some towns, measured against the truth, and the experiment of docs/spec/desk.md. */
import { emptyNotebook, inWords, jot, literal, read, sortSigns, Student, weighAll, type SignList } from '../../src/desk/index.ts';
import { scoreAttempt, scoreSorting, soundsOfTypes } from '../../src/desk/score.ts';
import { excavate, type Dig, type Truth } from '../../src/desk/truth.ts';
import type { Evidence } from '../../src/desk/index.ts';
import { nameCase, scholar } from '../../src/tongue/phon/index.ts';
import { num, str, type Args, type Command } from '../args.ts';
import { digOf, evenings, loadDesk, textsAt, townsNear, wordList, type DeskWorld, type TextInfo } from '../desk.ts';
import { clueTable } from '../clues.ts';
import { readingTable } from '../reading.ts';
import { learnEchoes } from '../school.ts';
import { columns } from '../tongues.ts';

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
  const t = s.tryThis({ solve: { rounds: num(args, 'rounds', 60), starts: num(args, 'starts', 3) } });
  console.log(`\nTry this: ${t.what} [${t.sure.toFixed(2)}], gain ${t.data.solution.gain.toFixed(2)}`);
  console.log(t.data.laid.types.map((x, i) => { const v = t.data.solution.values[i]!; const r = truly.get(x); return `${list.types[x]!.name} ${scholar(v.form)}${r ? ` (${r.word ? 'word' : scholar(r.form)})` : ''}`; }).join(', '));
  const m = scoreAttempt(e, truth, list, s.texts, t.data);
  console.log(`Signs right: consonant ${pc(m.consonants)}, vowel ${pc(m.vowels)}, both ${pc(m.signs)}, by use ${pc(m.bySigns)}. Words claimed ${m.claimed}, right ${m.right}, could be known ${m.could} of ${t.data.laid.entries.length}; by use ${m.rightUse} of ${m.claimedUse}, could be ${m.couldUse} of ${m.allUse}`);
  const n = jot({ ...emptyNotebook(), values: new Map([...s.numbers().data.values].map(([x, v]) => [x, { value: { t: 'num', n: v }, hand: 'pencil' }])), endings: new Map(s.endings().data.map((d) => [d.ending, ''])) }, t.data);
  console.log(`\n${weighAll(e, s.texts, n).map(inWords).join('\n')}`);
  const longest = s.texts.slice().sort((a, b) => b.words.length - a.words.length)[num(args, 'show', 0)];
  if (longest) console.log(`\n${read(longest, n, e).slice(0, 14).map((l) => literal(l, (f) => nameCase(f))).join('\n')}`);
}

interface Row {
  what: string;
  seed: string;
  lect: number;
  script: number;
  told: Dig['told'];
  n: number;
  names?: number;
}

/** The table: texts of one language in one script, more and more of them, with the lists that a player could have. */
function experiment(args: Args): void {
  const plan: Row[] = str(args, 'plan', '').split(';').filter(Boolean).map((x) => {
    const [what, seed, lect, script, told, n] = x.split('/') as [string, string, string, string, string, string];
    return { what, seed, lect: Number(lect), script: Number(script), told: notebooks(told, num(args, 'words', 200)), n: Number(n) };
  });
  const worlds = new Map<string, DeskWorld>();
  const rows: string[][] = [['texts', 'words', 'signs', 'list', 'known', 'cons', 'vowel', 'both', 'by use', 'claimed', 'right', 'could', 'ms']];
  for (const r of plan) {
    const w = worlds.get(r.seed) ?? worlds.set(r.seed, loadDesk(r.seed)).get(r.seed)!;
    const all = textsAt(w, townsNear(w, num(args, 'km', 900)).map((x) => x.town)).filter((t) => t.lect === r.lect && t.script === r.script);
    const texts = all.slice(0, r.n);
    if (texts.length === 0) continue;
    const mounds = [...new Set(texts.map((t) => t.town))];
    const speaker = args.speaker === 'false' ? [] : [{ kind: 'speaker' as const, title: 'The speaker', lect: w.speaker, year: w.present, concepts: evenings(w.seed, num(args, 'evenings', 24)) }];
    const { evidence: e, truth } = excavate(w, digOf(w, `${r.what}${r.n}`, texts.map((t) => t.doc), mounds, [...speaker, ...r.told], num(args, 'loss', 0.1)));
    for (const list of args.sorted === 'true' ? [sortSigns(e)] : [trueList(e, truth)]) {
      const s = new Student(e, list, 0, { seed: w.seed });
      const at = performance.now();
      const t = s.tryThis({ ...(args.kind ? { kind: str(args, 'kind', 'syllabary') as never } : {}), solve: { rounds: num(args, 'rounds', 60), starts: num(args, 'starts', 3) } });
      const m = scoreAttempt(e, truth, list, s.texts, t.data);
      rows.push([`${r.what} ${texts.length}`, String(s.texts.reduce((n, x) => n + x.words.length, 0)), String(t.data.laid.types.length), args.sorted === 'true' ? 'sorted' : 'true', String(e.words.length), pc(m.consonants), pc(m.vowels), pc(m.signs), pc(m.bySigns), `${m.claimed}`, `${m.right} (${pc(m.right / Math.max(1, m.claimed))})`, `${m.could}/${t.data.laid.entries.length}`, String(Math.round(performance.now() - at))]);
      console.error(rows[rows.length - 1]!.join('  '));
    }
  }
  console.log(columns(rows));
}

export default {
  name: 'student',
  summary: 'the student at work: --seed a --lect 275 --script 3 --n 60 [--towns 220,159] [--notebooks 38:8100] [--evenings 24] [--loss 0.1] [--true]; --clues or --reading [--seeds a,b,c] [--years 1,2,3,5,8] [--scripts 1] [--all] [--months 12 --gods 10 --towns 40: as if these names had been asked for] [--row 6 --numbers 2 --wares 3 --rhyme --sung: with made-up lessons]: the desk of a sensible player; --experiment --plan "name/seed/lect/script/notebooks/n;..."',
  run(args) {
    if (args.echoes === 'true') return learnEchoes(str(args, 'seeds', 'd,e,f,g,i,k,l,m,n,o,p,q,r,s').split(','), args.write === 'true', num(args, 'most', 14));
    if (args.clues === 'true') return console.log(clueTable(str(args, 'seeds', 'a,b,c').split(','), str(args, 'years', '1,2,3,5,8').split(',').map(Number), num(args, 'scripts', 1), args.all === 'true'));
    if (args.reading === 'true') return readingTable(str(args, 'seeds', 'a,b,c').split(','), str(args, 'years', '1,2,3,5,8').split(',').map(Number), num(args, 'scripts', 1), args.all === 'true', { months: num(args, 'months', 0), gods: num(args, 'gods', 0), towns: num(args, 'towns', 0) },
      { row: num(args, 'row', 0), numbers: num(args, 'numbers', 0), wares: num(args, 'wares', 0), rhyme: args.rhyme === 'true', sung: args.sung === 'true' });
    if (args.experiment === 'true') return experiment(args);
    one(loadDesk(str(args, 'seed', 'a')), args);
  },
} satisfies Command;
