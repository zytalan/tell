/** The desk: the notebook, and the student's work. Nothing here says whether anything is right. */
import { emptyNotebook, fitInWords, Student, type Reading } from '../desk/index.ts';
import type { Evidence, Notebook, SignList, Suggestion, Value } from '../desk/types.ts';
import type { Drawer, Drawings } from './evidence.ts';
import { FREE_WORK } from './rules.ts';
import type { ReportState, State } from './state.ts';
import type { Table } from './table.ts';
import type { Action, Found, StudentTask } from './types.ts';

export interface Desk {
  evidence: Evidence;
  signs: SignList;
  drawings: Drawings;
  joins: [number, number][];
}

/** The notebook as the desk's own tools want it. */
export function notebookOf(s: State, joins: Notebook['joins'] = []): Notebook {
  return {
    ...emptyNotebook(),
    values: s.values,
    meanings: new Map([...s.meanings].map(([k, means]) => [k, { means, hand: 'ink' as const }])),
    endings: s.endings,
    equations: s.equations,
    laws: s.laws,
    pairs: s.pairs,
    joins,
    facts: s.facts,
  };
}

// -- One sign in two scripts ---------------------------------------------------------------------------------------------

/** The sign itself and all that it has been put beside, in however many scripts. */
function fellows(s: State, type: number): number[] {
  const out = [type];
  for (const x of out) for (const [a, b] of s.pairs) for (const y of a === x ? [b] : b === x ? [a] : []) if (!out.includes(y)) out.push(y);
  return out;
}

/** A value holds for a sign and its fellows. */
function setValue(s: State, type: number, value: { value: Value; hand: 'pencil' | 'ink' } | undefined): void {
  for (const x of fellows(s, type)) {
    if (value === undefined) s.values.delete(x);
    else s.values.set(x, value);
  }
}

/** Puts signs beside each other. Of two values the one in ink holds, and of two in the same hand that of the first sign. */
function pair(s: State, d: Desk, pairs: readonly (readonly [number, number])[]): string | undefined {
  const script = (type: number): number | undefined => (isType(d, type) ? d.signs.types[type]!.script : undefined);
  if (pairs.length === 0) return 'Nothing has been laid beside anything.';
  for (const [a, b] of pairs) {
    if (script(a) === undefined || script(b) === undefined) return 'There is no such sign in the list.';
    if (script(a) === script(b)) return 'Two signs of one script are put together, not beside each other.';
  }
  // What is laid beside a sign now takes the place of what lay there from the same script.
  const anew = new Set(pairs.flatMap(([a, b]) => [`${a} ${script(b)}`, `${b} ${script(a)}`]));
  s.pairs = s.pairs.filter(([x, y]) => !anew.has(`${x} ${script(y)}`) && !anew.has(`${y} ${script(x)}`));
  for (const [a, b] of pairs) {
    const [p, q] = [s.values.get(a), s.values.get(b)];
    s.pairs = [...s.pairs, [a, b]];
    const value = p && (p.hand === 'ink' || q?.hand !== 'ink') ? p : q;
    if (value) setValue(s, a, value);
  }
  return undefined;
}

/** Scripts of which most signs in use have a fellow in this one: they are one script in another hand. The first of them stands for all. */
export function sameSheet(s: State, d: Desk, script: number): number {
  const seen = [script];
  for (const x of seen) {
    const by = new Map<number, number>();
    for (const [a, b] of s.pairs) {
      const [p, q] = [d.signs.types[a]!.script, d.signs.types[b]!.script];
      if (p === x || q === x) by.set(p === x ? q : p, (by.get(p === x ? q : p) ?? 0) + 1);
    }
    for (const [y, n] of by) if (n >= 5 && !seen.includes(y)) seen.push(y);
  }
  return Math.min(...seen);
}

const isType = (d: Desk, type: number): boolean => (d.signs.types[type]?.members.length ?? 0) > 0;
const isWord = (d: Desk, word: string): boolean => word !== '' && word.split('-').every((x) => /^\d+$/.test(x) && Number(x) < d.signs.types.length);

/** What is written into the notebook or done with the cards. A sentence comes back when it cannot be done. */
export function write(t: Table, s: State, desk: () => Desk, drawer: Drawer, a: Action): string | undefined {
  switch (a.t) {
    case 'value':
      if (!isType(desk(), a.type)) return 'There is no such sign in the list.';
      setValue(s, a.type, a.value && { value: a.value, hand: a.hand ?? 'ink' });
      return undefined;
    case 'pair':
      return pair(s, desk(), a.pairs);
    case 'unpair':
      if (!s.pairs.some((p) => p.includes(a.type))) return 'It stands beside no other.';
      // What was written down stays with both: only from now on each goes its own way.
      s.pairs = s.pairs.filter((p) => !p.includes(a.type));
      return undefined;
    case 'meaning':
      if (!isWord(desk(), a.word)) return 'There is no such word.';
      if (a.means === undefined) s.meanings.delete(a.word);
      else s.meanings.set(a.word, a.means);
      return undefined;
    case 'ending':
      if (!isWord(desk(), a.ending)) return 'There is no such ending.';
      if (a.does === undefined) s.endings.delete(a.ending);
      else s.endings.set(a.ending, a.does);
      return undefined;
    case 'equate':
      if (!isWord(desk(), a.word)) return 'There is no such word.';
      if ((a.known === undefined) === (a.mound === undefined)) return 'One word stands for one thing.';
      if (a.known !== undefined && !s.words[a.known]) return 'Nobody has told us that word.';
      if (a.mound !== undefined && !t.mounds[a.mound]) return 'There is no such mound on the map.';
      s.equations = [...s.equations.filter((q) => q.word !== a.word), { word: a.word, ...(a.known === undefined ? {} : { known: a.known }), ...(a.mound === undefined ? {} : { mound: a.mound }), hand: a.hand ?? 'ink' }];
      return undefined;
    case 'unequate':
      s.equations = s.equations.filter((q) => q.word !== a.word);
      return undefined;
    case 'laws':
      s.laws = [...s.laws.filter((l) => l.from !== a.from || l.to !== a.to), ...a.rules.map((rule) => ({ from: a.from, to: a.to, rule }))];
      return undefined;
    case 'join': {
      const d = desk();
      const [p, q] = [groupOf(d, a.a), groupOf(d, a.b)];
      if (!p || !q) return 'That piece is not on the desk yet.';
      if (p === q) return 'They are together already.';
      if (!p.some((x) => q.some((y) => drawer.fits(s.pieces[x]!.find, s.pieces[y]!.find) >= 2))) return 'The edges do not fit.';
      s.desk.push({ t: 'join', a: a.a, b: a.b });
      return undefined;
    }
    case 'part':
      if (!desk().joins.some(([x, y]) => x === a.a || y === a.a)) return 'It is not joined to anything.';
      s.desk.push({ t: 'part', a: a.a });
      return undefined;
    case 'merge':
      if (a.into === a.type || !isType(desk(), a.into) || !isType(desk(), a.type)) return 'There are no two such signs in the list.';
      s.desk.push({ t: 'merge', into: a.into, type: a.type });
      s.pairs = s.pairs.map(([x, y]): [number, number] => [x === a.type ? a.into : x, y === a.type ? a.into : y]).filter((p, i, all) => all.findIndex((q) => q[0] === p[0] && q[1] === p[1]) === i);
      return undefined;
    case 'split': {
      const { typeOf, types } = desk().signs;
      const mine = a.specimens.filter((i) => typeOf[i] === a.type);
      if (mine.length === 0 || mine.length === types[a.type]?.members.length) return 'Some must go and some must stay.';
      s.desk.push({ t: 'split', type: a.type, specimens: mine });
      return undefined;
    }
    case 'fact':
      s.facts = [...s.facts, a.fact];
      return undefined;
    case 'unfact':
      if (!s.facts[a.index]) return 'There is no such line.';
      s.facts = s.facts.filter((_, i) => i !== a.index);
      return undefined;
    default:
      return undefined;
  }
}

const groupOf = (d: Desk, piece: number): number[] | undefined => d.drawings.groups.find((g) => g.includes(piece));

// ---------------------------------------------------------------------------------------------------------------
// The student
// ---------------------------------------------------------------------------------------------------------------

/** What an attempt comes down to: small enough to be kept, large enough to be written into a notebook. */
export function boiled(a: Suggestion<Reading>): Found {
  const { values, equations } = a.data;
  const two = (x: number): number => Math.round(100 * x) / 100;
  const because = fitInWords(a.data)?.[0];
  return {
    values: [...values].flatMap(([type, v]) => (v.form === '' ? [] : [[type, v.form, two(v.sure)] as [number, string, number]])),
    equations: equations.map(({ word, known, mound, sure, why }) => ({ word, ...(known === undefined ? {} : { known }), ...(mound === undefined ? {} : { mound }), sure: two(sure), why })),
    sure: two(a.sure),
    ...(because === undefined ? {} : { because }),
  };
}

/** The student's night of reading. Up to a minute: to be run beside the game, and handed in with the action. */
export function search(d: Desk, script: number, notebook: Notebook, seed: string): Found {
  return boiled(new Student(d.evidence, d.signs, script, { seed }).tryThis({ notebook }));
}

/** One piece of work. Costs one of the free ones, or a team-week of the next summer. */
export function study(t: Table, s: State, d: Desk, drawer: Drawer, task: StudentTask, script: number, found: Found | undefined): string | undefined {
  const sheet = d.signs.scripts.find((x) => x.id === script);
  if (d.drawings.pieces.length === 0) return 'There is nothing on the desk yet.';
  if (task !== 'edges' && (!sheet || sheet.blocks.length === 0)) return 'There is no such script.';
  if (task === 'try' && !found) return 'That takes the student a night. Ask for it first.';
  if (s.worked >= FREE_WORK && s.money < 1) return 'There is no money left to pay for more of the student\'s time.';
  const student = task === 'edges' ? undefined : new Student(d.evidence, d.signs, script, { seed: t.seed });
  const report: ReportState = { year: s.year, task, script, scriptName: sheet?.name ?? '', what: '', why: [], sure: 0 };
  const take = (x: Suggestion): void => void Object.assign(report, { what: x.what, why: x.why.slice(0, 6), sure: Math.round(100 * x.sure) / 100 });
  const nameOf = (type: number): string => d.signs.types[type]?.name ?? '?';
  const spell = (word: string): string => word.split('-').map((x) => nameOf(Number(x))).join(' ');
  switch (task) {
    case 'counts': {
      const c = student!.counts();
      report.what = `${c.length} signs in ${student!.texts.length} texts. The commonest: ${c.slice(0, 8).map((x) => `${nameOf(x.type)} (${x.count})`).join(', ')}`;
      const first = c.filter((x) => x.count >= 6 && x.first > 0.6 * x.count).slice(0, 5);
      const last = c.filter((x) => x.count >= 6 && x.last > 0.6 * x.count).slice(0, 5);
      if (first.length > 0) report.why.push(`mostly at the beginning of words: ${first.map((x) => nameOf(x.type)).join(', ')}`);
      if (last.length > 0) report.why.push(`mostly at the end: ${last.map((x) => nameOf(x.type)).join(', ')}`);
      report.sure = 0.95;
      break;
    }
    case 'kind':
      take(student!.kind());
      break;
    case 'numbers': {
      const n = student!.numbers();
      take(n);
      report.found = { values: [], equations: [], sure: report.sure };
      break;
    }
    case 'endings':
      take(student!.endings());
      break;
    case 'grid': {
      const g = student!.grid();
      take(g);
      report.why = g.data.slice(0, 8).map((p) => `${nameOf(p.a)} and ${nameOf(p.b)}, after ${p.stems} beginnings`);
      break;
    }
    case 'names': {
      const n = student!.names();
      take(n);
      const best = [...n.data].sort((a, b) => b.sure - a.sure).slice(0, 6);
      report.why = best.map((x) => `${spell(x.key)}: mound ${x.mound + 1}, ${x.count} times there`);
      report.found = { values: [], equations: best.map((x) => ({ word: x.key, mound: x.mound, sure: Math.round(100 * x.sure) / 100 })), sure: report.sure };
      break;
    }
    case 'edges': {
      report.joins = edges(t, s, d, drawer);
      report.what = report.joins.length === 0 ? 'No edges that fit' : `${report.joins.length} ${report.joins.length === 1 ? 'pair' : 'pairs'} of edges that fit`;
      report.why = report.joins.slice(0, 6).map((j) => `pieces ${j.a + 1} and ${j.b + 1}`);
      report.sure = report.joins.length === 0 ? 0.6 : 0.95;
      break;
    }
    case 'where': {
      const w = student!.whereNext();
      take(w);
      report.mounds = w.data.map((x) => x.mound);
      break;
    }
    case 'try': {
      report.found = found!;
      const words = new Set(found!.equations.map((q) => q.known ?? `mound ${q.mound}`)).size;
      report.what = words === 0 ? 'Nothing that would hold' : `${words} ${words === 1 ? 'word' : 'words'} that may be known, and sounds for ${found!.values.filter((v) => v[2] > 0.3).length} signs`;
      report.why = found!.because === undefined ? [] : [found!.because];
      report.sure = found!.sure;
      break;
    }
  }
  if (s.worked >= FREE_WORK) s.money--;
  s.worked++;
  s.reports.push(report);
  return undefined;
}

/** Edges either fit or they do not; what the student misses is a pair now and then, not one more than there is. */
function edges(t: Table, s: State, d: Desk, drawer: Drawer): { a: number; b: number; sure: number }[] {
  const out: { a: number; b: number; sure: number }[] = [];
  const at = new Map(d.drawings.groups.flatMap((g, i) => g.map((p) => [p, i] as const)));
  const n = d.drawings.pieces.length;
  for (let a = 0; a < n; a++)
    for (let b = a + 1; b < n; b++) {
      if (at.get(a) === at.get(b) || drawer.fits(s.pieces[a]!.find, s.pieces[b]!.find) < 2) continue;
      if (t.rng.fork('edges', s.pieces[a]!.find, s.pieces[b]!.find, s.year).chance(0.85)) out.push({ a, b, sure: 0.95 });
    }
  return out;
}

/** The student's attempt in pencil: ink is not touched. */
export function jotDown(s: State, d: Desk, report: number): string | undefined {
  const r = s.reports[report];
  if (!r) return 'There is no such report.';
  if (r.task === 'numbers') {
    const student = new Student(d.evidence, d.signs, r.script);
    for (const [type, n] of student.numbers().data.values) put(s, type, { t: 'num', n });
    return undefined;
  }
  if (!r.found) return 'There is nothing in it to write down.';
  for (const [type, form, sure] of r.found.values) if (sure > 0.3) put(s, type, { t: 'sound', form });
  const ink = new Set(s.equations.filter((q) => q.hand === 'ink').map((q) => q.word));
  s.equations = [...s.equations.filter((q) => q.hand === 'ink'), ...r.found.equations.filter((q) => !ink.has(q.word)).map(({ sure: _, why: __, ...q }) => ({ ...q, hand: 'pencil' as const }))];
  return undefined;
}

function put(s: State, type: number, value: Value): void {
  if (s.values.get(type)?.hand !== 'ink') setValue(s, type, { value, hand: 'pencil' });
}
