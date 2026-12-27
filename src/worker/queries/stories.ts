/**
 * Where to begin: a handful of things that are worth following, found by putting the same questions to every world. What did
 * the greatest fire keep, who wrote the last text, which word went through most hands. A world in which one of them has no
 * answer has one story less. Nothing is told that does not stand on the sheet to which the title leads.
 */
import type { HEvent } from '../../history/types.ts';
import { relicsOf } from '../../speaker/rhymes.ts';
import { USES } from '../../speaker/way.ts';
import { glossOf, type LexemeId } from '../../tongue/index.ts';
import { scholar } from '../../tongue/phon/index.ts';
import { LOAN } from '../../tongue/store.ts';
import { FREQ, SIZE } from '../../tongue/tables.ts';
import type { DocPlan } from '../../text/index.ts';
import type { World } from '../../world.ts';
import { clause, effectsOf, sentence } from './events.ts';
import { libraryOf, quote } from './library.ts';
import { an, dated, inWords, times, upper } from './prose.ts';
import type { Steps } from './query.ts';
import { moving, struckBy, type Struck } from './remains.ts';
import { glue, listed, rich, type ListRow, type Part, type Rich } from './rich.ts';
import { paperRef, THING } from './sheets/document.ts';
import { faithsIn } from './sheets/god.ts';
import { told } from './sheets/language.ts';
import { lawRef, through, turnsOf, type Turn } from './sheets/law.ts';
import { Teller } from './teller.ts';

type Of<T extends HEvent['t']> = Extract<HEvent, { t: T }>;

/** So many of the greatest burned towns are sifted: a town takes up to a second. */
const FIRES = 6;

export function* stories(w: World): Steps<Part[]> {
  const rows: ListRow[] = [];
  const part = (): Part[] => (rows.length === 0 ? [] : [{ t: 'list', head: 'Where to begin', as: 'stories', show: 12, note: ['Every title leads to where the thing is told in full.'], rows: [...rows] }]);
  const all: [doing: string, tell: (w: World) => ListRow | undefined][] = [
    ['The last speaker is being asked.', sung],
    ['The words of the last language are being followed back.', travelled],
    ['The laws of sound are being counted.', wore],
    ['The gods are being asked for their names.', prayedTo],
    ['The chronicles are being read.', oneDay],
    ['The monuments are being looked over.', cutOut],
  ];
  // What has to be read town by town comes last: by then there is something to read.
  const late = [...all];
  const first = late.shift()!;
  yield { value: [], doing: first[0] };
  const a = first[1](w);
  if (a) rows.push(a);
  for (const [doing, tell] of late) {
    yield { value: part(), doing };
    const row = tell(w);
    if (row) rows.push(row);
  }
  yield { value: part(), doing: 'The last text is being looked for.' };
  const end = yield* lastText(w);
  if (end) rows.push(end);
  yield { value: part(), doing: 'The ashes of the burned towns are being sifted.' };
  const fire = yield* kept(w);
  if (fire) rows.push(fire);
  return part();
}

/** The one language that is left. */
const lastOf = (w: World): number => w.tongues.archive.infos.find((l) => l.died < 0)!.id;

/** What children say today and nobody understands. */
function sung(w: World): ListRow | undefined {
  const present = w.history.options.presentYear;
  const r = relicsOf(w).find((x) => x.which === 'row') ?? relicsOf(w)[0];
  if (!r) return undefined;
  const now = new Teller(w, present);
  const left = r.lines.flat();
  const words = left.slice(0, 5).map((b) => scholar(b.now)).join(' ');
  const last = lastOf(w);
  const t = new Teller(w, r.year);
  const begin = r.way[0]!;
  const lost = begin.t === 'shift' || begin.t === 'joined' ? begin.from : r.lect;
  const from: Rich =
    r.which === 'row' ? rich`In ${r.year} it was the row of signs that children learnt with at the school of ${t.town(r.town as number)}` : r.which === 'door' ? rich`In ${r.year} letters from ${t.town(r.town as number)} began with it: \u201c${r.en ?? ''}\u201d` : rich`They are the numbers of ${t.language(lost)}, which was given up in ${r.year}`;
  return {
    left: String(present), title: { to: 'language', id: last, text: `\u201c${words} \u2026\u201d` },
    text: rich`The last speaker of ${now.language(last)} still says it and does not know what it is. ${from}. ${USES[r.use]}`,
  };
}

/** The greatest fires, by how many people had lived there: where most people lived most was written. */
function* kept(w: World): Generator<undefined, ListRow | undefined> {
  const c = w.chronicle;
  const written = (e: Of<'sack'>): boolean => {
    const state = c.stateOf(e.settlement, e.year - 1);
    return state >= 0 && w.history.polities[state]!.writing.some((x) => x.from < e.year && (x.to < 0 || x.to >= e.year));
  };
  const burned = w.history.events.filter((e): e is Of<'sack'> => e.t === 'sack' && e.burned && written(e));
  const greatest = burned.map((e) => ({ e, n: c.populationOf(e.settlement, e.year - 1) })).sort((a, b) => b.n - a.n || a.e.id - b.e.id).slice(0, FIRES);
  let best: { e: Of<'sack'>; s: Struck } | undefined;
  for (const { e } of greatest) {
    yield;
    const s = struckBy(w, e);
    if (s.baked.length > (best?.s.baked.length ?? 0)) best = { e, s };
  }
  if (!best) return undefined;
  const { e, s } = best;
  yield;
  const t = new Teller(w, e.year);
  // What was written while the enemy was at the gate says more than anything else, if it is there.
  const one = s.last[0] ?? moving(s.baked, e.year);
  const says = rich` ${s.last[0] ? 'Shortly before, ' : `In ${one.year} `}${{ ...paperRef(w, one), text: 'somebody had written' }}: ${quote(libraryOf(w).doc(one.id), new Set(), 5)}`;
  return {
    left: String(e.year), title: { to: 'event', id: e.id, text: `The fire that kept ${s.baked.length === 1 ? 'a tablet' : `${inWords(s.baked.length)} tablets`}`, year: e.year },
    text: rich`${sentence(t, e)} ${s.burnt > 0 ? 'What was written on skin and leaves was gone in an hour' : 'The houses fell in'}; the clay was baked, and is there still.${says}`,
  };
}

/** The word of the last language that came to it through most others. */
function travelled(w: World): ListRow | undefined {
  const { archive, annals, presentYear, lexicon } = w.tongues;
  const { words, infos } = archive;
  const last = lastOf(w);
  let best: { lexeme: LexemeId; concept: number; way: LexemeId[] } | undefined;
  const seen = new Set<LexemeId>();
  for (let c = 0; c < SIZE; c++) {
    const lexeme = annals.wordAt(last, c, presentYear);
    if (lexeme < 0 || seen.has(lexeme)) continue;
    seen.add(lexeme);
    const way: LexemeId[] = [];
    for (let x = words.root[lexeme]!; words.kind[x] === LOAN; x = words.root[words.a[x]!]!) way.unshift(x);
    if (way.length > (best?.way.length ?? 1) || (best && way.length === best.way.length && FREQ[c]! > FREQ[best.concept]!)) best = { lexeme, concept: lexicon.meaning(lexeme, last, presentYear), way };
  }
  if (!best) return undefined;
  const { lexeme, concept, way } = best;
  const t = new Teller(w, w.history.options.presentYear);
  const first = way[0]!;
  const lender = words.b[first]!;
  const old = words.a[first]!;
  const hop = (x: LexemeId): Rich => rich`the ${t.people(infos[words.lect[x]!]!.comm, words.year[x]!)} in ${dated(words.year[x]!)}`;
  const between = way.length - 4;
  const steps = way.length <= 5 ? way.map(hop) : [...way.slice(0, 3).map(hop), [`${inWords(between)} more, one from the other`], hop(way.at(-1)!)];
  const now = t.word(lexeme, last, presentYear, false, concept);
  return {
    left: String(presentYear), title: { ...now, text: `A word for \u201c${glossOf(concept)}\u201d that was borrowed ${times(way.length)}` },
    text: rich`The ${t.people(infos[lender]!.comm, words.year[first]!)} said ${t.word(old, lender, words.year[first]!, false)}. From them it came to ${listed(steps, 'and')}. The last language still has it: ${now}.`,
  };
}

/** The change of sound that left most traces in what is still said. */
function wore(w: World): ListRow | undefined {
  const { presentYear, replay, archive } = w.tongues;
  const last = lastOf(w);
  const line = replay.line(last);
  let best: { x: Turn; went: ReturnType<typeof through>['went'] } | undefined;
  // The oldest laws have seen the fewest of the words that are there today.
  for (let i = 0; i < line.years.length; i++) {
    const x = turnsOf(w, line.lects[i]!).find((y) => y.year === line.years[i] && y.law === line.laws[i])!;
    const { went } = through(w, x, last, presentYear);
    if (went.length > (best?.went.length ?? 0)) best = { x, went };
  }
  if (!best || best.went.length < 3) return undefined;
  const { x, went } = best;
  const t = new Teller(w, w.history.options.presentYear);
  const shown = went.slice(0, 3).map((a) => rich`${{ cite: scholar(a.before) }} became ${{ cite: scholar(a.after) }}, \u201c${glossOf(a.concept)}\u201d`);
  return {
    left: dated(x.year), title: lawRef(w, x, `${archive.laws[x.law]!.name}, in ${inWords(went.length)} words`),
    text: rich`${told(archive.laws[x.law]!.gloss)} In the mouths of the ${t.people(archive.infos[x.lect]!.comm, Math.max(0, x.year))} ${listed(shown)}. ${upper(inWords(went.length))} words of the last language still bear the mark of it.`,
  };
}

/** The god to whom most peoples prayed, each by another name. */
function prayedTo(w: World): ListRow | undefined {
  const t = new Teller(w, w.history.options.endYear - 1);
  const { deities } = w.history;
  let best: { id: number; names: string[]; peoples: number } | undefined;
  for (const d of deities) {
    const faiths = faithsIn(w, d.id);
    if (faiths.length <= (best?.peoples ?? 1)) continue;
    best = { id: d.id, peoples: faiths.length, names: [...new Set(faiths.map((f) => t.god(d.id, f.comm).text))] };
  }
  if (!best || best.names.length < 3) return undefined;
  const { id, names, peoples } = best;
  const d = deities[id]!;
  const them = d.sex === 'f' ? 'her' : 'him';
  const some = names.length <= 6 ? names : [0, 1, 2, 3, 4, 5].map((i) => names[Math.round((i * (names.length - 1)) / 5)]!);
  return {
    left: dated(Math.min(...faithsIn(w, id).map((f) => f.from))), title: { to: 'god', id, text: `${d.sex === 'f' ? 'A goddess' : 'A god'} with ${inWords(names.length)} names` },
    text: rich`The ${t.people(d.origin, 0)} called ${them} ${t.god(id)}. ${upper(inWords(peoples))} peoples prayed to ${them} in the end, and the name went through the sound laws of every one of them: ${listed(some)}.`,
  };
}

/** Years in which one thing may be said to have led to another. */
const REACH = 120;

/** What began with one mountain, one river or one year without rain. */
function oneDay(w: World): ListRow | undefined {
  const { events } = w.history;
  let best: { e: HEvent; after: HEvent[]; sum: number } | undefined;
  for (const e of events) {
    if (e.t !== 'eruption' && e.t !== 'quake' && e.t !== 'flood') continue;
    const after = new Map<number, HEvent>();
    let edge: HEvent[] = [e];
    for (let k = 0; k < 6 && edge.length > 0; k++) {
      const next: HEvent[] = [];
      for (const x of edge) for (const y of effectsOf(w, x.id)) if (!after.has(y.id) && y.year <= e.year + REACH) {
        after.set(y.id, y);
        next.push(y);
      }
      edge = next;
    }
    const sum = [...after.values()].reduce((n, x) => n + x.weight, 0);
    if (sum > (best?.sum ?? 0)) best = { e, after: [...after.values()], sum };
  }
  if (!best || best.after.length < 4) return undefined;
  const { e, after } = best;
  const t = new Teller(w, e.year);
  // One of each kind, the weightiest, in the order of time.
  const kinds = new Map<HEvent['t'], HEvent>();
  for (const x of [...after].sort((a, b) => b.weight - a.weight || a.id - b.id)) if (!kinds.has(x.t)) kinds.set(x.t, x);
  const shown = [...kinds.values()].slice(0, 3).sort((a, b) => a.year - b.year || a.id - b.id);
  const what = e.t === 'eruption' ? 'mountain' : e.t === 'quake' ? 'earthquake' : 'flood';
  const then = (x: HEvent): Rich => {
    const said = clause(t.in(x.year), x);
    return rich`in ${x.year}${typeof said[0] === 'string' && /^\d/.test(said[0]) ? ',' : ''} ${said}`;
  };
  return {
    left: String(e.year), title: { to: 'event', id: e.id, text: `What one ${what} did`, year: e.year },
    text: rich`${sentence(t, e)} ${upper(inWords(after.length))} things that the chronicles know of go back to it within ${inWords(REACH)} years: ${glue(...shown.flatMap((x, i) => [i > 0 ? '; ' : '', then(x)]))}.`,
  };
}

/** A name that was struck from the stones; best if the same happened afterwards to whoever ordered it. */
function cutOut(w: World): ListRow | undefined {
  const found = w.history.events.filter((e): e is Of<'erasure'> => e.t === 'erasure');
  if (found.length === 0) return undefined;
  const paid = (e: Of<'erasure'>): Of<'erasure'> | undefined => found.find((x) => x.of === e.by && x.year > e.year);
  const e = [...found].sort((a, b) => Number(paid(b) !== undefined) - Number(paid(a) !== undefined) || b.weight - a.weight || a.id - b.id)[0]!;
  const t = new Teller(w, e.year);
  const again = paid(e);
  return {
    left: String(e.year), title: { to: 'event', id: e.id, text: 'A name cut out of the stone', year: e.year },
    text: rich`${sentence(t, e)}${again ? again.by === e.of ? rich` In ${again.year} ${t.person(e.of)} had the same done to ${t.person(e.by)}.` : rich` In ${again.year} the same was done to ${t.person(e.by)}, by order of ${t.person(again.by)}.` : ''}`,
  };
}

/** The end of all writing: of everything that was written in the towns that were still there, the last. */
function* lastText(w: World): Generator<undefined, ListRow | undefined> {
  const e = w.history.events.findLast((x): x is Of<'silence'> => x.t === 'silence');
  if (!e) return undefined;
  const library = libraryOf(w);
  let last: DocPlan | undefined;
  const later = (p: DocPlan | undefined): void => {
    if (p && (!last || p.year > last.year || (p.year === last.year && p.day > last.day))) last = p;
  };
  later(library.plansOf(e.settlement).at(-1));
  const since = last?.year ?? e.year - 100;
  for (const s of w.history.settlements) {
    if (s.id === e.settlement || (s.abandoned >= 0 && s.abandoned <= since) || !writes(w, s.id, since, e.year)) continue;
    yield;
    later(library.plansOf(s.id).at(-1));
  }
  if (!last) return undefined;
  yield;
  const t = new Teller(w, last.year);
  return {
    left: String(last.year), title: { ...paperRef(w, last), text: 'The last text' },
    text: rich`${upper(an(THING[last.support]))} from ${t.town(last.at)}. Nothing was written after it that would be known, here or anywhere: ${quote(library.doc(last.id), new Set(), 4)}`,
  };
}

/** Whether a town belonged at some time between two years to a state that kept clerks. */
function writes(w: World, id: number, from: number, to: number): boolean {
  const { rule } = w.chronicle.town(id);
  return rule.some((r, i) => r.polity >= 0 && r.from <= to && (rule[i + 1]?.from ?? to) >= from && w.history.polities[r.polity]!.writing.some((x) => x.from <= to && (x.to < 0 || x.to >= from)));
}
