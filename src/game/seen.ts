/**
 * What the player may know. Every view is made here and nowhere else: a fact that is not copied in this file does not leave the
 * engine. Things keep the numbers the player's side gave them; numbers of the simulation, names nobody has told, years and
 * kinds that only the maker of the world knows stay behind. `test/game.test.ts` looks through every view for them.
 */
import { concept, hasConcept } from '../tongue/concepts/index.ts';
import type { Form } from '../tongue/types.ts';
import type { ObjectSpec } from '../view/tablet/types.ts';
import { USUAL } from '../view/tablet/body.ts';
import type { Find, Site, Ware } from '../ruin/types.ts';
import type { Scene } from '../speaker/types.ts';
import { dugOf, goesOn, looksLike, sketchOf, spending } from './dig.ts';
import { countedIn, basket, labelOf, layerAt } from './layers.ts';
import { ashIn, EARLIEST_END, EVENINGS, FREE_WORK, WEEKS } from './rules.ts';
import type { ContextState, LetterState, ReportState, State } from './state.ts';
import type { Mound, Table } from './table.ts';
import type { ContextView, LetterView, LayerView, MoundView, PieceView, PitView, QuestionView, ReportView, Said, SourceView, SpeakerView, TeamView, ThingView, View, WareView } from './types.ts';

// ---------------------------------------------------------------------------------------------------------------
// Words
// ---------------------------------------------------------------------------------------------------------------

/** A meaning in plain English: the small words of grammar by their names. */
export function english(means: string): string {
  if (!hasConcept(means)) return means;
  return concept(means).en.s;
}

/**
 * A text of the Institute with its places, persons and gods: `{site:170}` becomes `{0}` and the name as it is said today. The number
 * behind the colon is a number of the simulation and is dropped.
 */
export function said(t: Table, text: string): Said {
  const forms: Form[] = [];
  const out = text.replace(/\{(site|person|god):(\d+)\}/g, (_, kind: string, id: string) => {
    const ref = kind === 'site' ? ({ t: 'settlement', id: Number(id) } as const) : kind === 'person' ? ({ t: 'person', id: Number(id) } as const) : ({ t: 'deity', id: Number(id) } as const);
    const form = t.assay.present(ref);
    const at = forms.indexOf(form);
    if (at >= 0) return `{${at}}`;
    forms.push(form);
    return `{${forms.length - 1}}`;
  });
  return forms.length > 0 ? { text: out, said: forms } : { text: out };
}

export function questionsOf(t: Table, s: State): QuestionView[] {
  return t.chosen.questions.map((q, no) => {
    const out: QuestionView = { no, text: said(t, q.text), options: q.options.map((o) => said(t, o)) };
    const chances = s.chances[no];
    if (chances) out.chances = chances;
    return out;
  });
}

// ---------------------------------------------------------------------------------------------------------------
// Ground
// ---------------------------------------------------------------------------------------------------------------

const LIES: Partial<Record<Site['state'], MoundView['lies']>> = { 'under-silt': 'silt', 'under-sand': 'sand', 'under-town': 'fields', 'in-forest': 'forest', ruins: 'open', mound: 'open', eroded: 'broken', 'under-sea': 'broken' };

/** White painted jugs with bands. */
export function potsOf(w: Ware): string {
  return `${w.colour} ${w.finish === 'plain' ? '' : `${w.finish} `}${w.shape}${/(sh|ch|s)$/.test(w.shape) ? 'es' : 's'}${w.motif ? ` with ${w.motif}` : ''}`;
}

export function wareView(t: Table, s: State, id: number): WareView {
  const w = t.ruins.ware(s.wares[id]!);
  return { id, title: potsOf(w), shape: w.shape, colour: w.colour, finish: w.finish, ...(w.motif ? { motif: w.motif } : {}), fine: w.fine };
}

const numbered = (s: State, list: readonly { ware: number; count: number }[]): { ware: number; count: number }[] => list.map((x) => ({ ware: s.wares.indexOf(x.ware), count: x.count })).filter((x) => x.ware >= 0);

/** Things of a layer that have come to light: a narrow hole meets few of them. */
function thingsIn(t: Table, s: State, c: ContextState): ThingView[] {
  const l = layerAt(t, c);
  const pit = s.pits.find((p) => p.mound === c.mound && p.square === c.square)!;
  const { whole, hole } = dugOf(pit, l);
  const r = t.rng.fork('things', t.mound(c.mound).site, c.square, c.k);
  return l.things.flatMap((x, i) => {
    const at = r.fork(i).float();
    if (whole < at && (hole < at || r.fork(i, 'in the hole').float() > 0.25)) return [];
    const count = whole >= at ? x.count : Math.max(1, Math.round(x.count * 0.15));
    return [{ thing: x.thing, count, state: x.state, ...(x.note ? { note: x.note } : {}) }];
  });
}

export function contextView(t: Table, s: State, c: ContextState): ContextView {
  const l = layerAt(t, c);
  const pit = s.pits.find((p) => p.mound === c.mound && p.square === c.square)!;
  const { hole, share } = dugOf(pit, l);
  const reached = Math.min(l.bottom, Math.max(pit.whole, pit.sounding));
  const shows = l.quarter < 0 || l.soil === 'virgin soil' ? undefined : looksLike(t.mound(c.mound).at.plan.quarters[l.quarter]!.kind);
  return {
    id: c.id,
    mound: c.mound,
    square: c.square,
    layer: c.layer,
    top: l.top,
    bottom: reached,
    through: hole >= 1,
    dug: share,
    soil: l.soil,
    ash: ashIn(l.ash),
    floors: Math.round(l.floors * hole),
    ...(shows ? { shows } : {}),
    goes: pit.whole >= l.bottom - 1e-6 ? goesOn(t, c.mound, c.square, l) : [],
    things: thingsIn(t, s, c),
    sherds: numbered(s, countedIn(t, s, c)),
    pieces: s.pieces.flatMap((p, i) => (p.context === c.id ? [i] : [])),
    link: { by: c.by, why: c.why, sure: c.sure, ...(c.other === undefined ? {} : { other: c.other }) },
  };
}

export function layerView(t: Table, s: State, id: number): LayerView {
  const l = s.layers[id]!;
  return {
    id,
    mound: l.mound,
    label: labelOf(s, id),
    ...(l.name ? { name: l.name } : {}),
    contexts: s.contexts.flatMap((c) => (c.layer === id ? [c.id] : [])),
    sherds: numbered(s, [...basket(t, s, id)].map(([ware, count]) => ({ ware, count }))).sort((a, b) => b.count - a.count || a.ware - b.ware),
  };
}

/** Height of the mound over the ground around it, square by square, as a level and a staff give it. */
function relief(m: Mound): number[] {
  const { plan, thickness, strata, ground } = m.at;
  const n = plan.w * plan.h;
  let least = Infinity;
  for (let q = 0; q < n; q++) if (!plan.water[q]) least = Math.min(least, ground[q]!);
  return Array.from({ length: n }, (_, q) => {
    let sum = ground[q]! - (Number.isFinite(least) ? least : 0);
    for (let s = 0; s < strata.length; s++) sum += thickness[s * n + q]!;
    return Math.round(Math.max(0, sum) * 10) / 10;
  });
}

function moundView(t: Table, s: State, m: Mound): MoundView {
  const pits: PitView[] = s.pits.filter((p) => p.mound === m.id).map((p) => ({ square: p.square, sounding: Math.max(p.sounding, p.whole), whole: p.whole, contexts: p.contexts, ground: p.ground }));
  return {
    id: m.id,
    no: m.id + 1,
    name: m.name,
    x: Math.round(m.x),
    y: Math.round(m.y),
    km: Math.round(m.km),
    height: Math.round(m.at.height * 10) / 10,
    area: Math.round(m.at.area),
    lies: LIES[m.at.state] ?? 'open',
    built: m.at.fabric,
    surface: { wares: m.at.surface.wares.slice(0, s.walked[m.id]! > 0 ? 12 : 4).map((w) => ({ ware: s.wares.indexOf(w.ware), sherds: w.sherds })), scratched: m.at.surface.glyphs },
    w: m.at.plan.w,
    h: m.at.plan.h,
    relief: t.keep(`relief ${m.id}`, () => relief(m)),
    walked: s.walked[m.id]!,
    sketch: s.walked[m.id]! > 0 ? t.keep(`sketch ${m.id} ${s.walked[m.id]}`, () => sketchOf(t, m.id, s.walked[m.id]!)) : [],
    pits,
    layers: s.order[m.id]!,
  };
}

// ---------------------------------------------------------------------------------------------------------------
// Pieces
// ---------------------------------------------------------------------------------------------------------------

export function pieceView(t: Table, s: State, id: number, onDesk: number): PieceView {
  const p = s.pieces[id]!;
  const f = t.ruins.find(p.find)!;
  return {
    id,
    mound: p.mound,
    square: p.square,
    ...(p.context >= 0 ? { context: p.context } : {}),
    support: f.support,
    x: Math.round(f.x * 10) / 10,
    y: Math.round(f.y * 10) / 10,
    depth: Math.round(p.depth * 100) / 100,
    year: p.year,
    week: p.week,
    size: Math.max(1, Math.round((reach(f) * Math.max(USUAL[f.support].width, USUAL[f.support].height)) / 10)),
    broken: f.parts > 1,
    burnt: f.burnt,
    worn: Math.round(f.wear * 100) / 100,
    hacked: f.erased.length > 0,
    onDesk: id < onDesk,
  };
}

/** Longest side of the outline, in shares of the whole object. */
function reach(f: Find): number {
  let [x0, y0, x1, y1] = [1, 1, 0, 0];
  for (let i = 0; i < f.outline.length; i += 2) {
    x0 = Math.min(x0, f.outline[i]!);
    x1 = Math.max(x1, f.outline[i]!);
    y0 = Math.min(y0, f.outline[i + 1]!);
    y1 = Math.max(y1, f.outline[i + 1]!);
  }
  return Math.max(x1 - x0, y1 - y0);
}

/**
 * The piece for the camera. The ruins hand out the whole object, of which this is a part; only strokes that reach this piece go
 * along, and the seed, which two halves must share for their grain to match, says nothing by itself.
 */
export function photograph(t: Table, s: State, id: number): ObjectSpec {
  const spec = t.ruins.objectSpec(t.ruins.find(s.pieces[id]!.find)!);
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
  for (let i = 0; i < spec.outline.length; i += 2) {
    x0 = Math.min(x0, spec.outline[i]! * spec.width);
    x1 = Math.max(x1, spec.outline[i]! * spec.width);
    y0 = Math.min(y0, spec.outline[i + 1]! * spec.height);
    y1 = Math.max(y1, spec.outline[i + 1]! * spec.height);
  }
  return { ...spec, marks: spec.marks.filter((m) => m.x < x1 && m.x + m.glyph.width * m.size > x0 && m.y < y1 && m.y + m.size > y0) };
}

// ---------------------------------------------------------------------------------------------------------------
// People
// ---------------------------------------------------------------------------------------------------------------

/** An evening without what only the maker of the world knows about it. */
export function sceneView(scene: Scene): Scene {
  const { lines, told } = scene;
  return { lines, told: { ...told, names: told.names.map(({ site: _, ...n }) => n), heard: told.heard.map(({ site: _, ...h }) => h) } };
}

function speakerView(t: Table, s: State): SpeakerView {
  const past = s.evenings.map((e) => e.evening);
  const signs = new Set(past.flatMap((e) => (e.asked.t === 'write' ? e.asked.signs.map((x) => x.name) : [])));
  const out: SpeakerView = {
    who: t.speaker.who,
    here: s.gone === undefined,
    evenings: s.evenings.map((e) => ({ when: e.evening.when, asked: e.asked, scene: sceneView(e.scene) })),
    story: past.filter((e) => e.asked.t === 'story').length,
    signs: [...signs],
  };
  if (s.gone) {
    out.passing = sceneView(t.speaker.passing(past, s.gone));
    if (s.year > s.gone.year || s.season !== 'winter') out.leavings = t.speaker.leavings(past, s.gone);
  }
  return out;
}

function sourceView(s: State, id: number): SourceView {
  const { kind, title, about } = s.sources[id]!;
  return {
    id,
    kind,
    title,
    about,
    words: s.words.flatMap((w, k) => (w.source === id ? [{ id: k, form: w.form, means: w.means, en: english(w.means), ...(w.topic ? { topic: w.topic } : {}), ...(w.note ? { note: w.note } : {}) }] : [])),
  };
}

export const reportView = (r: ReportState, id: number): ReportView => ({
  id, year: r.year, task: r.task, script: r.scriptName, what: r.what, why: r.why, sure: r.sure,
  ...(r.found ? { found: r.found } : {}), ...(r.joins ? { joins: r.joins } : {}), ...(r.mounds ? { mounds: r.mounds } : {}),
});

const letterView = (l: LetterState, id: number): LetterView => ({ id, ...l });

// ---------------------------------------------------------------------------------------------------------------
// Everything
// ---------------------------------------------------------------------------------------------------------------

const teamView = (t: Table, s: State, x: State['teams'][number]): TeamView => {
  const out: TeamView = { team: x.team, name: `Team ${x.team + 1}`, state: !x.busy ? 'waiting' : x.road > 0 ? 'on the way' : x.how === 'walk' ? 'walking' : 'digging' };
  if (x.mound >= 0) out.mound = x.mound;
  if (x.square >= 0) out.square = x.square;
  if (x.busy) [out.how, out.to] = [x.how, x.to];
  if (x.road > 0) out.road = x.road;
  if (x.busy && x.then.length > 0) out.then = [...x.then];
  if (!x.busy && x.left > 0) out.left = Math.round(x.left * 100) / 100;
  const pit = s.pits.find((p) => p.mound === x.mound && p.square === x.square);
  if (pit) out.depth = x.how === 'square' ? pit.whole : Math.max(pit.whole, pit.sounding);
  return out;
};

export function viewOf(t: Table, s: State): View {
  const onDesk = s.desk.reduce((n, op) => (op.t === 'arrive' ? op.pieces : n), 0);
  return {
    seed: t.seed,
    year: s.year,
    season: s.season,
    week: s.week,
    weeks: WEEKS,
    evening: s.evening,
    evenings: EVENINGS,
    money: s.money,
    spending: spending(s),
    teams: s.teams.map((x) => teamView(t, s, x)),
    country: { reach: Math.round(Math.max(...t.mounds.map((m) => m.km))), roads: t.roads.map((r) => [...r]) },
    mounds: t.mounds.map((m) => moundView(t, s, m)),
    layers: s.layers.filter((l) => s.order[l.mound]!.includes(l.id)).map((l) => layerView(t, s, l.id)),
    contexts: s.contexts.map((c) => contextView(t, s, c)),
    wares: s.wares.map((_, i) => wareView(t, s, i)),
    pieces: s.pieces.map((_, i) => pieceView(t, s, i, onDesk)),
    sources: s.sources.map((_, i) => sourceView(s, i)),
    questions: questionsOf(t, s),
    speaker: speakerView(t, s),
    student: { free: Math.max(0, FREE_WORK - s.worked), done: s.reports.map(reportView) },
    letters: s.letters.map(letterView),
    published: s.published,
    may: {
      finish: s.season !== 'spring' ? 'One can only end it in spring, when the letters are written.' : s.year < EARLIEST_END ? `The Institute has paid for ${EARLIEST_END} years.` : true,
      next: s.season === 'answers' || s.season === 'over' ? 'There is no other season.' : true,
      evening: s.season !== 'winter' ? 'One visits in winter.' : s.gone ? 'There is nobody to visit.' : s.evening >= EVENINGS ? 'The winter is over.' : true,
      publish: s.season === 'spring' ? true : 'One publishes in spring.',
      student: s.season === 'summer' ? 'In summer the student is at the dig.' : s.season === 'answers' || s.season === 'over' ? 'The student has gone home.' : true,
    },
    errands: s.rival ? [{ t: 'rival', script: s.rival.script }] : [],
  };
}
