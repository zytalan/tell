/**
 * An automatic player who knows what a player knows: everything here is decided from `view` and `desk`. It is no good at
 * languages, but it is patient and it has dug before, and it shows what the rules of the game reward. Its summers are in
 * `digger.ts`.
 */
import { orders } from './digger.ts';
import { Expedition } from './expedition.ts';
import { seriate } from './seriation.ts';
import type { Table } from './table.ts';
import type { Action, AskedFor, News, Publication, View } from './types.ts';

export interface AutoOptions {
  years?: number;
  /** Without the long searches of the student. */
  quick?: boolean;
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
  while (g.view.season !== 'answers') {
    const { year } = g.view;
    while (g.view.season === 'summer') {
      orders(g, act);
      if (g.view.spending === 0 || !act({ t: 'week' })) act({ t: 'next' });
    }
    say(ledger(g.view, year));
    autumn(g, act, o.quick === true, say);
    act({ t: 'next' });
    winter(g, act, say);
    if (g.view.season === 'winter') act({ t: 'next' });
    spring(g, act, o.quick === true, say);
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
  return `${x.pieces} pieces, ${x.signs} signs; words read: ${x.languages.slice(0, 3).map((l) => `${pc(l.share)} of ${l.words}`).join(', ') || 'none'}; witnesses in hand ${q.map((y) => `${y.held}/${y.of}${y.reading ? 'r' : ''}`).join(' ')}`;
}

// ---------------------------------------------------------------------------------------------------------------
// The desk
// ---------------------------------------------------------------------------------------------------------------

function autumn(g: Expedition, act: Act, quick: boolean, say: (line: string) => void): void {
  if (g.view.pieces.length === 0) return;
  const scripts = g.desk.scripts.map((s) => ({ s, words: s.texts.reduce((n, x) => n + x.words.length, 0) })).sort((a, b) => b.words - a.words);
  const main = scripts[0];
  if (!main) return;
  say(`   desk: ${scripts.map(({ s, words }) => `script ${s.name} ${s.texts.length} texts, ${words} words`).slice(0, 5).join('; ')}`);
  if (act({ t: 'student', task: 'edges', script: main.s.script })) for (const j of g.view.student.done.at(-1)!.joins ?? []) act({ t: 'join', a: j.a, b: j.b });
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
  if (report.sure >= 0.15) act({ t: 'jot', report: report.id });
}

const TOPICS_FIRST = ['kings', 'gods', 'counting', 'flock', 'field', 'kin', 'market', 'house', 'war', 'year', 'kitchen', 'writing', 'words', 'river', 'death', 'craft', 'road', 'village', 'body', 'sky', 'fire', 'heart', 'colours', 'night', 'beasts', 'mountain', 'garden', 'birth', 'pain', 'marriage', 'birds', 'sea'];

function winter(g: Expedition, act: Act, say: (line: string) => void): void {
  const heard: string[] = [];
  while (g.view.season === 'winter' && g.view.may.evening === true) {
    const asked = evening(g);
    if (!act({ t: 'evening', asked }) && !act({ t: 'evening', asked: { t: 'sit' } })) break;
    heard.push(asked.t === 'words' ? asked.topic : asked.t);
  }
  const words = g.view.sources.filter((s) => s.kind === 'speaker').reduce((n, s) => n + s.words.length, 0);
  say(`   winter: ${heard.join(', ') || 'nobody to visit'}; ${words} words from the speaker`);
}

/** Three evenings for words, one for names or for the desk, one for the story, and one for whatever there is. */
function evening(g: Expedition): AskedFor {
  const v = g.view;
  const { evenings } = v.speaker;
  const had = (t: AskedFor['t']): number => evenings.filter((e) => e.asked.t === t).length;
  const topics = new Set(evenings.flatMap((e) => (e.asked.t === 'words' ? [e.asked.topic] : [])));
  const words = TOPICS_FIRST.find((x) => !topics.has(x));
  const ask: AskedFor = words ? { t: 'words', topic: words } : { t: 'sit' };
  switch (v.evening) {
    case 2: {
      const names = (['mounds', 'gods', 'people', 'land', 'months'] as const).find((of) => !evenings.some((e) => e.asked.t === 'names' && e.asked.of === of));
      return names ? { t: 'names', of: names } : ask;
    }
    case 4:
      return { t: 'story' };
    case 5: {
      // Before the snow melts the notebook goes there, so that it comes back full.
      if (had('book') === 0) return { t: 'book' };
      const script = readable(g);
      if (script === undefined) return { t: 'sit' };
      if (had('write') === 0) return { t: 'write', script };
      const text = g.desk.scripts[script]!.texts.slice().sort((a, b) => b.words.length - a.words.length)[had('reading') % 5];
      return text ? { t: 'reading', piece: text.piece, block: text.block } : { t: 'sit' };
    }
    default:
      return ask;
  }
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

function spring(g: Expedition, act: Act, quick: boolean, say: (line: string) => void): void {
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
  const script = readable(g);
  if (script !== undefined) {
    const d = g.desk;
    const n = d.values.filter((x) => x.value.t === 'sound' && d.signs.types[x.type]!.script === script).length;
    const text = d.scripts[script]!.texts.slice().sort((a, b) => b.words.length - a.words.length)[0];
    if (text) print({ t: 'signs', script, piece: text.piece, block: text.block, sure: 0.6 }, `${n} signs`);
    if (!quick) for (const e of g.view.errands) act({ t: 'post', found: g.errand(e) });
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

/** It says of nothing more than it knows: every answer is as good as the next, except where the desk speaks for one. */
function end(g: Expedition, act: Act): void {
  for (const q of g.view.questions) act({ t: 'answer', question: q.no, chances: q.options.map(() => 1) });
  const script = readable(g) ?? 0;
  const text = g.desk.scripts[script]?.texts.slice().sort((a, b) => b.words.length - a.words.length)[0];
  if (text) act({ t: 'aloud', piece: text.piece, block: text.block });
  act({ t: 'close' });
}
