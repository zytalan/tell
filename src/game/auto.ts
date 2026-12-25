/**
 * An automatic player who knows what a player knows: everything here is decided from `view` and `desk`. It is no good at
 * languages, but it is patient, and it shows what the rules of the game reward.
 */
import { Expedition } from './expedition.ts';
import { seriate } from './seriation.ts';
import type { Table } from './table.ts';
import { SHOWS, type Action, type AskedFor, type MoundView, type News, type Side, type Target, type View } from './types.ts';

export interface AutoOptions {
  years?: number;
  /** Without the long searches of the student. */
  quick?: boolean;
  /** Puts the truth beside each year. */
  truth?: boolean;
  say?: (line: string) => void;
  /** Everything that happens, as it happens. */
  week?: (news: readonly News[], v: View) => void;
}

type Act = (a: Action) => boolean;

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
    const v = g.view;
    const pits = v.mounds.flatMap((m) => m.pits);
    say(`Year ${year}: ${v.pieces.filter((p) => p.year === year).length} pieces (${v.pieces.length} in all) from ${v.mounds.filter((m) => m.pits.length > 0).length} mounds; ${pits.filter((p) => p.whole > 0).length} squares and ${pits.filter((p) => p.whole === 0).length} soundings so far; ${v.layers.length} layers; ${v.money} team-weeks left`);
    autumn(g, act, o.quick === true, say);
    act({ t: 'next' });
    winter(g, act, say);
    if (g.view.season === 'winter') act({ t: 'next' });
    spring(g, act, o.quick === true, say);
    if (o.truth) say(`   truth: ${truth(g)}`);
    if (year >= years && act({ t: 'finish' })) break;
    act({ t: 'next' });
  }
  return g;
}

const pc = (x: number): string => `${Math.round(100 * x)}%`;

/** How the game stands against the truth, in one line. */
function truth(g: Expedition): string {
  const x = g.tally();
  const q = x.questions;
  return `${x.pieces} pieces, ${x.signs} signs; words read: ${x.languages.slice(0, 3).map((l) => `${pc(l.share)} of ${l.words}`).join(', ') || 'none'}; witnesses in hand ${q.map((y) => `${y.held}/${y.of}${y.reading ? 'r' : ''}`).join(' ')}`;
}

// ---------------------------------------------------------------------------------------------------------------
// Summer
// ---------------------------------------------------------------------------------------------------------------

type Order = { mound: number; how: 'walk' | 'sounding' | 'square'; square?: number; to?: Target };

/** Orders for every team that waits. */
function orders(g: Expedition, act: Act): void {
  for (const { team, state, mound } of g.view.teams) {
    if (state !== 'waiting' || g.view.spending >= g.view.money) continue;
    const next = choose(g.view, mound);
    if (next) act({ ...next, team, t: 'send' });
  }
}

/** Mounds which the questions name count twice. */
function wanted(v: View): Map<number, number> {
  const by = new Map(v.mounds.map((m) => [m.name, m.id]));
  const out = new Map<number, number>();
  for (const q of v.questions) for (const f of q.text.said ?? []) if (by.has(f)) out.set(by.get(f)!, (out.get(by.get(f)!) ?? 0) + 1);
  return out;
}

const STEP: Record<Side, (m: MoundView, q: number) => number> = { north: (m, q) => q - m.w, east: (_, q) => q + 1, south: (m, q) => q + m.w, west: (_, q) => q - 1 };

/** Before anything has been dug: what one expects of a square that shows this. */
const guess = (looks: string): number => (looks === 'great walls' ? 1.6 : looks === 'gap in the wall' ? 1 : looks === 'heap of rubbish' ? 0.7 : looks === 'clay on the grass' ? 3 : looks === 'signs on the grass' ? 1.2 : looks === 'open ground' ? 0.25 : looks === 'nothing' ? 0.05 : 0.15);

function choose(v: View, at: number | undefined): Order | undefined {
  const busy = v.teams.filter((x) => x.state !== 'waiting');
  const asked = wanted(v);
  const draw = (id: number): number => (asked.get(id) ?? 0) + (v.mounds[id]!.surface.scratched ? 1.5 : 0) + Math.min(1, v.mounds[id]!.area / 40);
  const unseen = v.mounds.filter((m) => m.walked === 0 && !busy.some((b) => b.mound === m.id)).sort((a, b) => draw(b.id) - draw(a.id));
  if (v.week < 2 && unseen[0] && (v.year === 1 || busy.length === 2)) return { mound: unseen[0].id, how: 'walk' };
  // Nobody sees everything the first time.
  const again = v.mounds.filter((m) => m.walked > 0 && m.walked < 3 && m.pits.length > 0 && !busy.some((b) => b.how === 'walk')).sort((a, b) => a.walked - b.walked || draw(b.id) - draw(a.id))[0];
  if (v.week < 1 && v.year > 1 && again) return { mound: again.id, how: 'walk' };
  // What a square of each look has brought so far, on this mound and anywhere: few squares say little, so both lean on a guess.
  const brought = new Map<string, number>();
  for (const p of v.pieces) if (p.context !== undefined) brought.set(`${p.mound}/${p.square}`, (brought.get(`${p.mound}/${p.square}`) ?? 0) + 1);
  // How deep the deepest writing of each mound lies, once a few squares have shown what is under it.
  const low = new Map(v.mounds.flatMap((m) => {
    const deep = v.pieces.filter((p) => p.mound === m.id && p.context !== undefined).map((p) => p.depth);
    return m.pits.filter((p) => p.whole > 0).length >= 3 && deep.length > 0 ? [[m.id, Math.max(...deep) + 0.5] as const] : [];
  }));
  const looks = new Map<string, Set<string>>();
  const seen = (m: number, q: number): Set<string> => looks.get(`${m}/${q}`) ?? looks.set(`${m}/${q}`, new Set()).get(`${m}/${q}`)!;
  for (const m of v.mounds) m.sketch.forEach((x, q) => void (x >= 0 && seen(m.id, q).add(SHOWS[x]!)));
  for (const c of v.contexts) if (c.shows) {
    if (c.top <= (low.get(c.mound) ?? 99)) seen(c.mound, c.square).add(c.shows);
    // What stands in the edge of the trench will be found on the other side of it.
    // Deeper than all writing it is worth nothing.
    if (c.top <= (low.get(c.mound) ?? 99)) for (const side of c.goes) seen(c.mound, STEP[side](v.mounds[c.mound]!, c.square)).add(c.shows);
  }
  // A sherd with signs on the grass has come up from somewhere, and seldom from far.
  for (const p of v.pieces) if (p.context === undefined && p.support !== 'rock') seen(p.mound, p.square).add(p.support === 'tablet' ? 'clay on the grass' : 'signs on the grass');
  const tried = new Map<string, { squares: number; pieces: number }>();
  for (const m of v.mounds) for (const p of m.pits) {
    if (p.whole === 0) continue;
    for (const x of seen(m.id, p.square)) for (const key of [x, `${m.id}/${x}`]) {
      const y = tried.get(key) ?? tried.set(key, { squares: 0, pieces: 0 }).get(key)!;
      y.squares++;
      y.pieces += brought.get(`${m.id}/${p.square}`) ?? 0;
    }
  }
  const mean = (key: string, before: number, weight: number): number => {
    const x = tried.get(key);
    return x ? (x.pieces + before * weight) / (x.squares + weight) : before;
  };
  let best: { o: Order; worth: number } | undefined;
  for (const m of v.mounds) {
    if (m.walked === 0) continue;
    const pits = new Map(m.pits.map((p) => [p.square, p]));
    const metres = low.get(m.id) ?? 9;
    for (let q = 0; q < m.sketch.length; q++) {
      const pit = pits.get(q);
      if (busy.some((b) => b.mound === m.id && b.square === q) || (pit && (pit.ground || pit.whole > 0))) continue;
      const all = [...seen(m.id, q)].map((x) => mean(`${m.id}/${x}`, mean(x, guess(x), 3), 4)).sort((a, b) => b - a);
      let worth = all.length === 0 ? guess('nothing') : all[0]! + 0.3 * all.slice(1).reduce((a, b) => a + b, 0);
      // An archive goes on under the next square; a dry one next door is a warning.
      for (const [dx, dy, near] of AROUND) {
        const x = (q % m.w) + dx, y = Math.floor(q / m.w) + dy;
        const n = pits.get(y * m.w + x);
        if (x < 0 || x >= m.w || y < 0 || y >= m.h || !n || n.whole === 0) continue;
        worth += near * (Math.min(4, brought.get(`${m.id}/${y * m.w + x}`) ?? 0) - 1.2);
      }
      // A deep mound takes longer; and staying costs no road.
      worth /= 1.2 + Math.min(m.height, metres, 9) * 0.35 + (m.id === at ? 0 : 0.8);
      // Where the questions lead and hardly anybody has dug, a square answers more than how much writing it holds.
      worth *= 1 + (m.pits.length < 4 ? 0.5 : 0.1) * (asked.get(m.id) ?? 0);
      if (!best || worth > best.worth) best = { o: { mound: m.id, how: 'square', square: q, ...(metres < 9 ? { to: { t: 'metres', metres } } : {}) }, worth };
    }
  }
  return best?.o;
}

const AROUND: readonly (readonly [number, number, number])[] = [[1, 0, 0.12], [-1, 0, 0.12], [0, 1, 0.12], [0, -1, 0.12], [1, 1, 0.05], [-1, 1, 0.05], [1, -1, 0.05], [-1, -1, 0.05]];

// ---------------------------------------------------------------------------------------------------------------
// The desk
// ---------------------------------------------------------------------------------------------------------------

function autumn(g: Expedition, act: Act, quick: boolean, say: (line: string) => void): void {
  if (g.view.pieces.length === 0) return;
  const scripts = g.desk.scripts.map((s) => ({ s, words: s.texts.reduce((n, x) => n + x.words.length, 0) })).sort((a, b) => b.words - a.words);
  const main = scripts[0]!;
  say(`   desk: ${scripts.map(({ s, words }) => `script ${s.name} ${s.texts.length} texts, ${words} words`).slice(0, 5).join('; ')}`);
  if (act({ t: 'student', task: 'edges', script: main.s.script })) for (const j of g.view.student.done.at(-1)!.joins ?? []) act({ t: 'join', a: j.a, b: j.b });
  if (act({ t: 'student', task: 'numbers', script: main.s.script })) act({ t: 'jot', report: g.view.student.done.length - 1 });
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
    const { evenings } = g.view.speaker;
    const topics = new Set(evenings.flatMap((e) => (e.asked.t === 'words' ? [e.asked.topic] : [])));
    const next = TOPICS_FIRST.find((x) => !topics.has(x));
    const names = (['mounds', 'gods', 'people'] as const).find((of) => !evenings.some((e) => e.asked.t === 'names' && e.asked.of === of));
    const asked: AskedFor = g.view.evening === 5 ? { t: 'story' } : g.view.evening === 4 && names ? { t: 'names', of: names } : next ? { t: 'words', topic: next } : { t: 'sit' };
    if (!act({ t: 'evening', asked })) break;
    heard.push(asked.t === 'words' ? asked.topic : asked.t);
  }
  const words = g.view.sources.filter((s) => s.kind === 'speaker').reduce((n, s) => n + s.words.length, 0);
  say(`   winter: ${heard.join(', ') || 'nobody to visit'}; ${words} words from the speaker`);
}

function spring(g: Expedition, act: Act, quick: boolean, say: (line: string) => void): void {
  const v = g.view;
  const printed: string[] = [];
  const rich = v.layers.filter((l) => l.sherds.reduce((n, x) => n + x.count, 0) >= 40);
  if (rich.length >= 8 && !v.published.some((p) => p.what.t === 'order')) {
    const o = seriate(rich, v.mounds.map((m) => m.layers));
    if (act({ t: 'publish', what: { t: 'order', layers: o.rows.map((r) => r.layer), sure: 0.7 } })) printed.push(`a sequence of ${o.rows.length} layers`);
  }
  const d = g.desk;
  const valued = new Map<number, number>();
  for (const x of d.values) if (x.value.t === 'sound') { const s = d.signs.types[x.type]!.script; valued.set(s, (valued.get(s) ?? 0) + 1); }
  const [script, n] = [...valued].sort((a, b) => b[1] - a[1])[0] ?? [0, 0];
  const text = d.scripts[script]?.texts.slice().sort((a, b) => b.words.length - a.words.length)[0];
  if (n >= 8 && text && act({ t: 'publish', what: { t: 'signs', script, piece: text.piece, block: text.block, sure: 0.6 } })) {
    printed.push(`${n} signs`);
    if (!quick) for (const e of g.view.errands) act({ t: 'post', found: g.errand(e) });
  }
  if (printed.length > 0) say(`   printed: ${printed.join(', ')}`);
}
