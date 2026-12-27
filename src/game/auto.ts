/**
 * An automatic player who knows what a player knows: everything here is decided from `view` and `desk`, and from what the student
 * says. It is no good at languages, but it is patient and it has dug before, and it shows what the rules of the game reward. Its
 * summers are in `digger.ts`, how it lays a verse under the row of signs in `laying.ts`, and its seven answers in `answering.ts`.
 */
import { askFor, emptyNotebook, lexis, rowsOf, wholeOf, wordsShown, type Ground, type PictureSign } from '../desk/index.ts';
import type { PieceId, TypeId } from '../desk/types.ts';
import { MOST_SHOWN } from '../speaker/types.ts';
import { answers } from './answering.ts';
import { orders, thrift } from './digger.ts';
import { Expedition } from './expedition.ts';
import { byTheVerse, LEAST_ROW, type Laying } from './laying.ts';
import { seriate } from './seriation.ts';
import type { Table } from './table.ts';
import type { Action, AskedFor, News, Publication, View } from './types.ts';

export interface AutoOptions {
  years?: number;
  /** Sends no more than so many teams: a small game, quickly played. */
  teams?: number;
  /** Without the long searches of the student. */
  quick?: boolean;
  /** The long searches only in these years. */
  nights?: readonly number[];
  /** False: only the summers, and in spring what can be printed without a desk. */
  desk?: boolean;
  /** Puts the truth beside each year. */
  truth?: boolean;
  /** Plays on to the last word: answers, reads aloud, closes. */
  end?: boolean;
  say?: (line: string) => void;
  /** Everything that happens, as it happens. */
  week?: (news: readonly News[], v: View) => void;
}

export type Act = (a: Action) => boolean;

export function play(t: Table, o: AutoOptions = {}): Expedition {
  const g = new Expedition(t);
  const say = o.say ?? (() => {});
  const act: Act = (a) => {
    const r = g.do(a);
    o.week?.(r.ok ? r.news : [{ t: 'note', text: { text: `refused: ${r.why} ${JSON.stringify(a).slice(0, 90)}` } }], g.view);
    return r.ok;
  };
  const years = o.years ?? 10;
  /** What pupils wrote, as far as the desk has seen it: where that lies there is more of it. */
  let lessons: ReadonlySet<PieceId> | undefined;
  const tries: Tries = { proved: false, vain: [] };
  while (g.view.season !== 'answers') {
    const { year } = g.view;
    while (g.view.season === 'summer') {
      orders(g, act, o.teams, lessons);
      thrift(g, act);
      if (g.view.spending === 0 || !act({ t: 'week' })) act({ t: 'next' });
    }
    say(ledger(g.view, year));
    if (o.desk !== false) {
      autumn(g, act, o.quick === true || o.nights?.includes(year) === false, tries, say);
      lessons = pupils(g);
    }
    act({ t: 'next' });
    if (o.desk !== false) winter(g, act, say);
    if (g.view.season === 'winter') act({ t: 'next' });
    spring(g, act, o, say);
    if (o.truth) say(`   truth: ${truth(g)}`);
    if (year >= years && act({ t: 'finish' })) break;
    act({ t: 'next' });
  }
  if (o.end) end(g, act);
  return g;
}

/** A summer in one line. */
function ledger(v: View, year: number): string {
  const pits = v.mounds.flatMap((m) => m.pits);
  const now = v.pieces.filter((p) => p.year === year);
  return `Year ${year}: ${now.length} pieces, ${now.filter((p) => p.context === undefined).length} of them off the grass (${v.pieces.length} in all) from ${new Set(v.pieces.map((p) => p.mound)).size} mounds; ${v.mounds.filter((m) => m.walked > 0).length} mounds walked, ${v.mounds.filter((m) => m.pits.length > 0).length} opened; ${pits.filter((p) => p.whole > 0).length} squares and ${pits.filter((p) => p.whole === 0).length} soundings so far; ${v.layers.length} layers; ${v.money} team-weeks left`;
}

const pc = (x: number): string => `${Math.round(100 * x)}%`;

/** How the game stands against the truth, in one line. */
function truth(g: Expedition): string {
  const x = g.tally();
  const q = x.questions;
  return `${x.pieces} pieces, ${x.signs} signs, sounds ${x.sounds[0]} right of ${x.sounds[1]}; words read: ${x.languages.slice(0, 3).map((l) => `${pc(l.share)} of ${l.words}`).join(', ') || 'none'}; witnesses in hand ${q.map((y) => `${y.held}/${y.of}${y.reading ? 'r' : ''}`).join(' ')}`;
}

// ---------------------------------------------------------------------------------------------------------------
// The desk
// ---------------------------------------------------------------------------------------------------------------

function autumn(g: Expedition, act: Act, quick: boolean, tries: Tries, say: (line: string) => void): void {
  if (g.view.pieces.length === 0) return;
  const scripts = g.desk.scripts.map((s) => ({ s, words: s.texts.reduce((n, x) => n + x.words.length, 0) })).sort((a, b) => b.words - a.words);
  const main = scripts[0];
  if (!main) return;
  say(`   desk: ${scripts.map(({ s, words }) => `script ${s.name} ${s.texts.length} texts, ${words} words`).slice(0, 5).join('; ')}`);
  if (act({ t: 'student', task: 'edges', script: main.s.script })) for (const j of g.view.student.done.at(-1)!.joins ?? []) act({ t: 'join', a: j.a, b: j.b });
  hands(g, act, main.s.script, say);
  verse(g, act, main.s.script, tries, say);
  // Numbers once for every script worth it; in the other years, where to dig.
  const counted = new Set(g.view.student.done.flatMap((r) => (r.task === 'numbers' ? [r.script] : [])));
  const next = scripts.find(({ s, words }) => words >= 40 && !counted.has(s.name));
  if (next && act({ t: 'student', task: 'numbers', script: next.s.script })) act({ t: 'jot', report: g.view.student.done.length - 1 });
  if (!next || quick) act({ t: 'student', task: 'where', script: main.s.script });
  if (quick || main.words < 60) return;
  const found = g.study(main.s.script);
  if (!act({ t: 'student', task: 'try', script: main.s.script, found })) return;
  const report = g.view.student.done.at(-1)!;
  say(`   student on script ${main.s.name}: ${report.what} [${report.sure}] ${report.why.slice(0, 3).join('; ')}`);
  judged(tries, report.why);
  if (report.sure >= 0.15) act({ t: 'jot', report: report.id });
}

/** So sure must it be that two scripts are one in two hands, and of a sign that it is that other one. */
const ONE_SCRIPT = 0.8;
const ONE_SIGN = 0.6;

/** Wedges in clay and ink on sherds: where the student finds that they are one script, the signs are laid beside each other. */
function hands(g: Expedition, act: Act, script: number, say: (line: string) => void): void {
  const d = g.desk;
  const said = d.pairs ?? [];
  const have = new Set(said.flatMap(([a, b]) => [`${a} ${b}`, `${b} ${a}`]));
  for (const p of wholeOf(d.evidence, d.signs, script, { said }).pairings) {
    if (p.one < ONE_SCRIPT) continue;
    const pairs = p.pairs.filter((x) => x.sure >= ONE_SIGN && !have.has(`${x.a} ${x.b}`) && d.signs.types[x.a]!.script !== d.signs.types[x.b]!.script).map((x): [number, number] => [x.a, x.b]);
    if (pairs.length > 0 && act({ t: 'pair', pairs })) say(`   pairs: ${pairs.length} signs of script ${d.signs.scripts[p.b]!.name} are signs of script ${d.signs.scripts[p.a]!.name}`);
  }
}

/** Pieces on which the signs stand in their order, one after the other, as nobody writes who has something to say. */
function pupils(g: Expedition): Set<PieceId> {
  const d = g.desk;
  return new Set(d.scripts.flatMap((s) => rowsOf(d.evidence, s.texts, s.script)).flatMap((r) => r.from.map((f) => f.piece)));
}

/** What the player remembers of the layings: the one that stands in the notebook, whether the texts went together with it, and those with which they did not. */
interface Tries {
  now?: Laying;
  proved: boolean;
  vain: Laying[];
}

/**
 * What is said by heart is laid under the row of signs, line by line, and its beats are written beside the signs, in ink, for the
 * player has done it and not the student. When more of the row or of the verse has come to light it is laid anew, and what was
 * written by the old laying is taken back. If the student has said that nothing goes together any better with it, the next one is tried.
 */
function verse(g: Expedition, act: Act, script: number, tries: Tries, say: (line: string) => void): void {
  const d = g.desk;
  const now = byTheVerse(d.evidence, d.signs, script, { ...(d.pairs ? { pairs: d.pairs } : {}), ...(tries.proved && tries.now ? { held: tries.now } : {}), vain: tries.vain });
  if (!now || now.size < LEAST_ROW) return;
  const had = new Map(d.values.flatMap((v): [TypeId, string][] => (v.value.t === 'sound' && v.hand === 'ink' ? [[v.type, v.value.form]] : [])));
  const kept = [...now].filter(([type, form]) => had.get(type) === form).length;
  tries.now = now;
  if (kept === now.size && had.size > 0) return;
  for (const [type] of had) if (!now.has(type) && d.signs.types[type]!.script === script) act({ t: 'value', type });
  for (const [type, form] of now) if (had.get(type) !== form) act({ t: 'value', type, value: { t: 'sound', form }, hand: 'ink' });
  say(`   verse: laid under ${now.size} signs${had.size > 0 ? `, ${kept} of them as before` : ''}`);
}

/** What the student says of it after a night with the texts. */
function judged(tries: Tries, why: readonly string[]): void {
  const said = why.find((x) => x.includes('goes together'));
  if (!tries.now || !said) return;
  if (said.includes('much better')) tries.proved = true;
  else if (said.includes('no better') || said.includes('worse')) {
    tries.proved = false;
    tries.vain.push(tries.now);
  }
}

function winter(g: Expedition, act: Act, say: (line: string) => void): void {
  const heard: string[] = [];
  while (g.view.season === 'winter' && g.view.may.evening === true) {
    const asked = evening(g);
    if (!act({ t: 'evening', asked }) && !act({ t: 'evening', asked: { t: 'sit' } })) break;
    const told = g.view.speaker.evenings.at(-1)!.scene.told.rhymes ?? [];
    heard.push((asked.t === 'words' ? asked.topic : asked.t === 'show' ? `${asked.types.length} drawings` : asked.t) + told.map((r) => ` (${r.which})`).join(''));
  }
  const words = g.view.sources.filter((s) => s.kind === 'speaker').reduce((n, s) => n + s.words.length, 0);
  say(`   winter: ${heard.join(', ') || 'nobody to visit'}; ${words} words from the speaker`);
}

/** The evening of each winter on which nothing is asked for. */
const QUIET = 2;
/** So many new pictures are worth an evening. */
const ENOUGH_PICTURES = 4;

/**
 * What there is to ask on this evening. First the numbers, because they stand beside figures in every deed. Then the pictures, as soon
 * as there are some that they have not seen: the word is written beside them already. Then the subjects of which the archives speak
 * most. One evening of a winter belongs to names or to the desk, one to the story, and one to nothing: then things come up that nobody
 * can ask for, and what has come up once is asked for again. On the last evening of the first winter the school notebook stays
 * there, so that it comes back full.
 */
function evening(g: Expedition): AskedFor {
  const v = g.view;
  const { evenings } = v.speaker;
  const had = (t: AskedFor['t']): number => evenings.filter((e) => e.asked.t === t).length;
  const topics = new Set(evenings.flatMap((e) => (e.asked.t === 'words' ? [e.asked.topic] : [])));
  if (v.evening === v.evenings - 1 && had('book') === 0) return { t: 'book' };
  // What was said in passing must be written down in peace.
  const again = v.speaker.rhymes?.find((r) => !evenings.some((e) => e.asked.t === 'again' && e.asked.which === r.which));
  if (again) return { t: 'again', which: again.which };
  if (!topics.has('counting')) return { t: 'words', topic: 'counting' };
  if (v.evening === QUIET && !evenings.some((e) => e.asked.t === 'sit' && e.when.year === v.year)) return { t: 'sit' };
  const { ground, pictures } = overview(g);
  const shown = new Set(evenings.flatMap((e) => (e.asked.t === 'show' ? e.asked.types : [])));
  const fresh = pictures.filter((p) => !shown.has(p.type));
  if (fresh.length >= ENOUGH_PICTURES && !evenings.some((e) => e.asked.t === 'show' && e.when.year === v.year)) return { t: 'show', types: fresh.slice(0, MOST_SHOWN).map((p) => p.type) };
  const words = askFor(ground, emptyNotebook()).topics.find((x) => !topics.has(x.topic));
  const ask: AskedFor = words ? { t: 'words', topic: words.topic } : { t: 'sit' };
  switch (v.evening) {
    case 3: {
      const names = (['mounds', 'gods', 'people', 'land', 'months'] as const).find((of) => !evenings.some((e) => e.asked.t === 'names' && e.asked.of === of));
      return names ? { t: 'names', of: names } : ask;
    }
    case 4:
      return { t: 'story' };
    case 5: {
      const script = readable(g);
      if (script === undefined) return ask;
      if (had('write') === 0) return { t: 'write', script };
      const text = g.desk.scripts.find((s) => s.script === script)!.texts.slice().sort((a, b) => b.words.length - a.words.length)[had('reading') % 5];
      return text ? { t: 'reading', piece: text.piece, block: text.block } : ask;
    }
    default:
      return ask;
  }
}

/** All words and pictures on the desk, over all scripts, as the desk wants them to say what is worth asking. The pictures that stand beside figures most come first. */
function overview(g: Expedition): { ground: Ground; pictures: PictureSign[] } {
  const d = g.desk;
  return {
    ground: {
      e: d.evidence,
      entries: d.scripts.flatMap((s) => lexis(s.texts)),
      shown: new Map(d.scripts.flatMap((s) => [...wordsShown(s.texts, new Map(s.pictures.map((p) => [p.type, p])))])),
      name: (t) => d.signs.types[t]!.name,
      say: (f) => f,
    },
    pictures: d.scripts.flatMap((s) => s.pictures).sort((a, b) => b.beside * b.sure - a.beside * a.sure || a.type - b.type),
  };
}

/** The script with the most signs that have a sound, if there are enough of them to say a word with. */
function readable(g: Expedition): number | undefined {
  const d = g.desk;
  const n = new Map<number, number>();
  for (const x of d.values) if (x.value.t === 'sound') { const s = d.signs.types[x.type]!.script; n.set(s, (n.get(s) ?? 0) + 1); }
  const best = [...n].sort((a, b) => b[1] - a[1])[0];
  return best && best[1] >= 8 ? best[0] : undefined;
}

// ---------------------------------------------------------------------------------------------------------------
// Spring
// ---------------------------------------------------------------------------------------------------------------

function spring(g: Expedition, act: Act, o: AutoOptions, say: (line: string) => void): void {
  const v = g.view;
  const printed: string[] = [];
  const print = (what: Publication, name: string): void => void (act({ t: 'publish', what }) && printed.push(name));
  // The same twice is worth little: a sequence again only when it has grown by half.
  const rich = v.layers.filter((l) => l.sherds.reduce((n, x) => n + x.count, 0) >= 40);
  const last = v.published.filter((p) => p.what.t === 'order').at(-1)?.what;
  if (rich.length >= 8 && (last?.t !== 'order' || rich.length > 1.5 * last.layers.length)) {
    const o = seriate(rich, v.mounds.map((m) => m.layers));
    print({ t: 'order', layers: o.rows.map((r) => r.layer), sure: 0.7 }, `a sequence of ${o.rows.length} layers`);
  }
  const script = o.desk === false ? undefined : readable(g);
  if (script !== undefined) {
    const d = g.desk;
    const n = d.values.filter((x) => x.value.t === 'sound' && d.signs.types[x.type]!.script === script).length;
    const text = d.scripts.find((s) => s.script === script)!.texts.slice().sort((a, b) => b.words.length - a.words.length)[0];
    if (text) print({ t: 'signs', script, piece: text.piece, block: text.block, sure: 0.6 }, `${n} signs`);
    if (o.quick !== true) for (const e of g.view.errands) act({ t: 'post', found: g.errand(e) });
  }
  if (printed.length > 0) say(`   printed: ${printed.join(', ')}`);
}

// ---------------------------------------------------------------------------------------------------------------
// The end
// ---------------------------------------------------------------------------------------------------------------

/** Brings a game that was broken off to its last word. */
export function finish(g: Expedition): void {
  const act: Act = (a) => g.do(a).ok;
  while (g.view.season !== 'answers' && !act({ t: 'finish' })) act({ t: 'next' });
  end(g, act);
}

/** It answers, reads its longest text aloud, and closes the door. */
function end(g: Expedition, act: Act): void {
  answers(g.view).forEach((chances, question) => act({ t: 'answer', question, chances }));
  const script = readable(g) ?? 0;
  const text = g.desk.scripts.find((s) => s.script === script)?.texts.slice().sort((a, b) => b.words.length - a.words.length)[0];
  if (text) act({ t: 'aloud', piece: text.piece, block: text.block });
  act({ t: 'close' });
}
