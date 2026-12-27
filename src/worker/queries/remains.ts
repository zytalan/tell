/**
 * What is left. Of every document it is known what became of it, and of every town what its mound looks like today: the ruins
 * are those in which an expedition digs (`src/ruin`), and nothing is said here that they do not say. To know the fate of one
 * tablet all those of its town have to be followed, which takes up to a second for the greatest towns, once.
 */
import type { EventId, HEvent, SettlementId } from '../../history/types.ts';
import { makeRuins, type Tells } from '../../ruin/index.ts';
import type { Fate, Find, Site, Stratum } from '../../ruin/types.ts';
import type { DocPlan, Genre, Support } from '../../text/index.ts';
import { nameCase } from '../../tongue/phon/index.ts';
import type { World } from '../../world.ts';
import { libraryOf } from './library.ts';
import { about, count, grouped, inWords, upper } from './prose.ts';
import type { Steps } from './query.ts';
import { glue, listed, rich, type ListRow, type Part, type Rich, type Soil } from './rich.ts';
import { paperRef, THING } from './sheets/document.ts';
import { Teller } from './teller.ts';

const ruins = new WeakMap<World, Tells>();
export function ruinsOf(w: World): Tells {
  let out = ruins.get(w);
  if (!out) ruins.set(w, (out = makeRuins(w.planet, w.history, libraryOf(w).corpus, w.scripts)));
  return out;
}

type Sack = Extract<HEvent, { t: 'sack' }>;

/** What one would like to hold in the hand first. */
const TELLING: readonly Genre[] = ['last-word', 'letter-private', 'lament', 'school', 'curse', 'letter-royal', 'ration-list', 'letter-merchant', 'omen', 'prayer', 'recipe', 'treaty', 'hymn', 'myth', 'contract', 'proverb', 'law', 'king-list', 'annals', 'inventory', 'dedication', 'royal-inscription', 'epitaph', 'boundary', 'graffito', 'receipt', 'label'];

const CLAY: ReadonlySet<Support> = new Set<Support>(['tablet', 'cylinder']);

/** Everything that was in a town when it was struck, with what became of it that day. */
export interface Struck {
  /** Baked by the fire and still in the ground. */
  baked: DocPlan[];
  /** Written when the enemy was at the gate already, and still there, whatever it stands on. */
  last: DocPlan[];
  /** Everything else that still lies where it fell. */
  lying: number;
  /** Skins, leaves and boards that burned. */
  burnt: number;
  /** Gone off with the army. */
  taken: number;
  all: number;
}

export function struckBy(w: World, e: Sack): Struck {
  const r = ruinsOf(w);
  const ends = r.papers.ends(e.settlement);
  const out: Struck = { baked: [], last: [], lying: 0, burnt: 0, taken: 0, all: 0 };
  for (const p of libraryOf(w).plansOf(e.settlement)) {
    if (p.year > e.year) break;
    const { fate, finds } = ends.get(p.id)!;
    if (fate.taken === e.id || (fate.event === e.id && fate.end === 'carried off')) out.taken++;
    else if (fate.event !== e.id) continue;
    else if (fate.end === 'burnt') out.burnt++;
    else if (fate.end === 'found' && CLAY.has(p.support) && finds.some((f) => f.burnt)) out.baked.push(p);
    else if (fate.end === 'found') out.lying++;
    if (fate.end === 'found' && p.genre === 'last-word' && p.events.includes(e.id)) out.last.push(p);
    out.all++;
  }
  return out;
}

/** The most telling of what was written shortly before, no two of one kind, in the order of time. */
export function lastOfTown(w: World, baked: readonly DocPlan[], year: number, most: number): DocPlan[] {
  const title = libraryOf(w).title;
  const near = (p: DocPlan): number => (year - p.year <= 1 ? 0 : year - p.year <= 25 ? 1 : 2);
  const sorted = [...baked].sort((a, b) => near(a) - near(b) || TELLING.indexOf(a.genre) - TELLING.indexOf(b.genre) || b.year - a.year || b.day - a.day || a.id - b.id);
  const out: DocPlan[] = [];
  const kinds = new Map<Genre, number>();
  const titles = new Set<string>();
  for (const least of [1, 2, 9])
    for (const p of sorted) {
      if (out.length >= most) break;
      if (out.includes(p) || (kinds.get(p.genre) ?? 0) >= least || titles.has(title(p))) continue;
      kinds.set(p.genre, (kinds.get(p.genre) ?? 0) + 1);
      titles.add(title(p));
      out.push(p);
    }
  return out.sort((a, b) => a.year - b.year || a.day - b.day || a.id - b.id);
}

/** The one among them that one would read to somebody else: of the last years before the fire, if there is any. */
export function moving(baked: readonly DocPlan[], year: number): DocPlan {
  const near = baked.filter((p) => p.year >= year - 25 && p.copyOf === undefined);
  return [...(near.length > 0 ? near : baked)].sort((a, b) => TELLING.indexOf(a.genre) - TELLING.indexOf(b.genre) || b.year - a.year || b.day - a.day || a.id - b.id)[0]!;
}

/** What a fire did to the writing of a town: hard on skins, kind to clay. */
export function* afterFire(w: World, e: Sack): Steps<Part[]> {
  const t = new Teller(w, e.year);
  const head = 'What the fire kept';
  yield { value: [], doing: `The ashes of ${t.town(e.settlement).text} are being sifted.` };
  const { baked, lying, burnt, taken, all } = struckBy(w, e);
  if (all === 0) return [];
  const present = w.history.options.presentYear;
  const lost: string[] = [];
  if (burnt > 0) lost.push(`${inWords(burnt)} on skin, leaf or wood burned`);
  if (taken > 0) lost.push(`${inWords(taken)} ${taken === 1 ? 'was' : 'were'} carried off`);
  const first = `${upper(count(all, 'text'))} ${all === 1 ? 'was' : 'were'} in the town that day${lost.length > 0 ? `; ${listed(lost).join('')}` : ''}.`;
  if (baked.length === 0) return [{ t: 'prose', head, text: [[first], [lying > 0 ? `Nothing of clay was baked hard enough to last; ${inWords(lying)} ${lying === 1 ? 'thing lies' : 'things lie'} there still in ${present}.` : 'Nothing of it is left.']] }];
  const rows = lastOfTown(w, baked, e.year, 7).map((p) => ({ left: String(p.year), text: glue(paperRef(w, p), p.support === 'tablet' ? '' : `, ${THING[p.support]}`) }));
  const kept = `But clay that has been through a fire no longer turns to mud: ${baked.length === 1 ? 'one tablet was baked, and it lies' : `${inWords(baked.length)} tablets were baked, and they lie`} there still in ${present}.${baked.length > rows.length ? ' Among them are these.' : ''}`;
  return [{ t: 'list', head, show: 7, note: [`${first} ${kept}`], rows }];
}

type Erasure = Extract<HEvent, { t: 'erasure' }>;

/** The same done to whoever ordered it, once the other side was up again. */
export const paidBack = (w: World, e: Erasure): Erasure | undefined => w.history.events.find((x): x is Erasure => x.t === 'erasure' && x.of === e.by && x.year > e.year);

export function repaid(t: Teller, e: Erasure): Rich {
  const again = paidBack(t.world, e);
  if (!again) return [];
  return again.by === e.of ? rich`In ${again.year} ${t.person(e.of)} had the same done to ${t.person(e.by)}.` : rich`In ${again.year} the same was done to ${t.person(e.by)}, by order of ${t.person(again.by)}.`;
}

/** Whether the place where a name stood is on this piece, and not on one that is gone. */
function holdsNameOf(w: World, f: Find, person: number): boolean {
  const doc = libraryOf(w).doc(f.doc);
  return ruinsOf(w)
    .signs(f)
    .some(({ version, token }) => {
      const name = token.word < 0 ? undefined : doc.versions[version]!.words[token.word]?.name;
      return name?.t === 'person' && name.id === person;
    });
}

/** The stones on which one can still see that a name has been cut out. */
export function* gaps(w: World, e: Erasure): Steps<Part[]> {
  const head = 'Where the gap can still be seen';
  const present = w.history.options.presentYear;
  const rows: ListRow[] = [];
  const t = new Teller(w, e.year);
  for (const town of w.chronicle.townsOf(e.polity, e.year)) {
    yield { value: [], doing: `The stones of ${t.town(town).text} are being looked over.` };
    const library = libraryOf(w);
    const ends = ruinsOf(w).papers.ends(town);
    for (const p of library.plansOf(town)) if (ends.get(p.id)!.finds.some((f) => f.erased.some((x) => x.person === e.of && x.year === e.year) && holdsNameOf(w, f, e.of))) rows.push({ left: String(p.year), text: glue(paperRef(w, p), `, ${THING[p.support]}`) });
  }
  if (rows.length === 0) return [{ t: 'prose', head, text: [[`No inscription is left in ${present} on which it could be seen.`]] }];
  return [{ t: 'list', head, show: 6, note: [`${upper(count(rows.length, 'inscription'))} from before ${rows.length === 1 ? 'is' : 'are'} still there in ${present}, with an empty place where the name stood.`], rows }];
}

// ---------------------------------------------------------------------------------------------------------------
// One document
// ---------------------------------------------------------------------------------------------------------------

/** Metres of earth that lie over a piece today. */
export function deep(site: Site, f: Find): number {
  const n = site.plan.w * site.plan.h;
  let depth = 0;
  for (let s = 0; s < f.stratum; s++) depth += site.thickness[s * n + f.square]!;
  return depth;
}

const metres = (m: number): string => (m < 0.3 ? 'just under the grass' : m < 1 ? `${Math.round(m * 10) * 10} centimetres down` : `${m.toFixed(1).replace(/\.0$/, '')} metres down`);

/** Who did it, for things that ended with their town. */
function blow(t: Teller, e: HEvent | undefined, at: SettlementId): Rich | undefined {
  switch (e?.t) {
    case 'sack':
      return rich`when ${e.by >= 0 ? t.state(e.by) : 'a people on the move'} ${e.burned ? 'burned' : 'sacked'} ${{ ...t.event(e.id, t.town(at).text), year: e.year }}`;
    case 'quake':
      return rich`when ${{ ...t.event(e.id, 'the earth shook'), year: e.year }}`;
    case 'flood':
      return rich`when ${{ ...t.event(e.id, 'the river came over the town'), year: e.year }}`;
    case 'eruption':
      return rich`when ${{ ...t.event(e.id, 'the mountain burst'), year: e.year }}`;
    case 'abandonment':
      return rich`when ${{ ...t.event(e.id, 'people left the town'), year: e.year }}`;
    default:
      return undefined;
  }
}

/** "What became of it", in two or three sentences. */
export function* fateOf(w: World, id: number): Steps<Part[]> {
  yield { value: [], doing: 'What became of it is being looked up.' };
  const plan = libraryOf(w).doc(id).plan;
  const r = ruinsOf(w);
  const { fate, finds } = r.papers.ends(plan.at).get(id)!;
  return [{ t: 'prose', head: 'What became of it', text: [told(w, plan, fate, finds)] }];
}

function told(w: World, plan: DocPlan, fate: Fate, finds: readonly Find[]): Rich {
  const t = new Teller(w, Math.min(fate.year, w.history.options.endYear - 1));
  const e: HEvent | undefined = fate.event !== undefined ? w.history.events[fate.event] : undefined;
  const { year } = fate;
  const clay = CLAY.has(plan.support);
  const taken = fate.taken !== undefined ? w.history.events[fate.taken] : undefined;
  const away: Rich = taken?.t === 'sack' ? rich`In ${taken.year} ${taken.by >= 0 ? t.state(taken.by) : 'an army'} sacked ${{ ...t.event(taken.id, t.town(plan.at).text), year: taken.year }} and took it home to ${t.town(fate.at)}. ` : [];
  const by = blow(t, e, fate.at);
  const age = year - plan.year;
  const old = age <= 0 ? 'It was new' : age < 60 ? `It was ${inWords(age)} ${age === 1 ? 'year' : 'years'} old` : `It was ${about(age)} years old`;
  const present = w.history.options.presentYear;

  if (fate.end === 'found') {
    const site = siteOf(w, fate.at);
    const f = finds.reduce((a, b) => (deep(site, a) >= deep(site, b) ? a : b));
    const pieces = f.parts > 1 ? `in ${inWords(f.parts)} pieces${finds.length < f.parts ? `, of which ${inWords(finds.length)} ${finds.length === 1 ? 'is' : 'are'} left` : ''}` : 'in one piece';
    const there = `In ${present} it lies there still, ${pieces}, ${metres(deep(site, f))}.`;
    const how = ((): Rich => {
      if (by) {
        const fire = f.burnt ? (clay ? ' The fire baked the clay, or it would be mud today.' : ' The fire went over it.') : '';
        return rich`${old} ${by} in ${year}.${fire}`;
      }
      switch (f.displaced) {
        case 'dump':
          return [`In ${year} it went out with the rubbish.`];
        case 'fill':
          return [`In ${year} it went under a new floor, with the earth that was brought for it.`];
        case 'reused':
          return [`In ${year} it was built into a wall, as a stone like any other.`];
        case 'heirloom':
          return [`It was handed down until ${year}, and then lost or laid into a grave.`];
        case 'pit':
          return [`It was in the ground by ${year}, and a later pit turned it up again.`];
        case 'burrow':
          return [`It was in the ground by ${year}; foxes, roots and ploughs have brought it up since.`];
        case 'fallen':
          return [`It was in the ground by ${year}, and the rain has washed it down the slope since.`];
        default:
          return [year <= plan.year ? 'It was never moved.' : `It was in use until ${year}.`];
      }
    })();
    return glue(away, how, ' ', there);
  }
  const how = ((): Rich => {
    const then = by ? rich` ${by}` : [];
    switch (fate.end) {
      case 'remade':
        return [age <= 1 ? 'Before long the clay was wetted and used again.' : `In ${year}, when nobody needed it any more, the clay was wetted and used again.`];
      case 'thrown away':
        return rich`It was lost in ${year}${then}.`;
      case 'burnt':
        return rich`It burned in ${year}${then}.`;
      case 'melted':
        return rich`It was melted down in ${year}${then}.`;
      case 'lime':
        return [`In ${year} it went into a lime kiln.`];
      case 'broken up':
        return [`In ${year} it was cut to size for a wall.`];
      case 'taken along':
        return [`When people left the town in ${year} somebody took it along. Nobody has seen it since.`];
      case 'carried off':
        return e?.t === 'sack' ? rich`In ${year} ${e.by >= 0 ? t.state(e.by) : 'an army'} sacked ${{ ...t.event(e.id, t.town(plan.at).text), year }} and carried it off. Nobody has seen it since.` : [`It was carried off in ${year}.`];
      case 'dissolved':
        return rich`It came into the ground in ${year}${then}. No fire ever baked it, and the rain has made mud of it again.`;
      case 'rotted':
        return rich`It came into the ground in ${year}${then}, and there it rotted.`;
      case 'washed away':
        return rich`It came into the ground in ${year}${then}, and the rain has carried off the ground in which it lay.`;
      default:
        return ['It stood in the fields, and ploughs went over it until nothing was left.'];
    }
  })();
  return glue(away, how, ' Nobody will ever dig it up.');
}

const siteOf = (w: World, town: SettlementId): Site => ruinsOf(w).country.mound(town).site;

// ---------------------------------------------------------------------------------------------------------------
// The mound
// ---------------------------------------------------------------------------------------------------------------

const figure = (n: number): string => (n < 10 ? n.toFixed(1).replace(/\.0$/, '') : String(Math.round(n)));

/** What stands there today. Of what hardly shows no height is given. */
function stands({ state, height, area }: Site): string {
  const high = height < 0.5 ? undefined : `${figure(height)} ${figure(height) === '1' ? 'metre' : 'metres'}`;
  const covers = area < 0.95 ? 'covers less than a hectare' : `covers ${figure(area)} ${figure(area) === '1' ? 'hectare' : 'hectares'}`;
  switch (state) {
    case 'mound':
      return high ? `a mound ${high} high that ${covers}` : `hardly a rise in the ground, and ${covers}`;
    case 'ruins':
      return high ? `a field of ruins ${high} high that ${covers}` : `a few stones in the grass, and ${covers}`;
    case 'under-silt':
      return high ? `a mound ${high} high under the mud of the river, and ${covers}` : `under the mud of the river, and ${covers}`;
    case 'under-sea':
      return `under the sea, and ${covers}`;
    case 'under-sand':
      return high ? `a mound ${high} high under the sand, and ${covers}` : `under the sand, and ${covers}`;
    case 'under-town':
      return high ? `a mound ${high} high under the houses of a later village, and ${covers}` : `under the houses of a later village, and ${covers}`;
    case 'in-forest':
      return high ? `a hill in the forest, ${high} high, that ${covers}` : `hardly a rise under the trees, and ${covers}`;
    case 'eroded':
      return high ? `worn down to ${high}, and ${covers}` : `worn down until hardly anything shows, and ${covers}`;
  }
}

/** The last people have names for the places around their home: the old ones, worn by all the laws since (`src/speaker/own.ts`). */
const KNOWN_KM = 640;

function calledToday(w: World, id: SettlementId): Rich | undefined {
  const { options, last, landCells, snapshots, communities, settlements } = w.history;
  // Where most of the last people live: the house from which an expedition sets out.
  const { comm, pop } = snapshots.at(-1)!;
  const most = comm.reduce((best, c, i) => (c === last && pop[i]! > (best < 0 ? 0 : pop[best]!) ? i : best), -1);
  const km = w.chronicle.km(settlements[id]!.cell, most < 0 ? communities[last]!.origin : landCells[most]!);
  if (km > KNOWN_KM) return undefined;
  const now = new Teller(w, options.presentYear);
  return rich` The ${now.people(last)}, who live ${km < 15 ? 'beside it' : `${about(km)} km away`}, call it ${{ cite: nameCase(now.form({ t: 'settlement', id }, last, options.presentYear).form) }}.`;
}

/** What became of the others: of one, of several. */
const GONE: Record<Exclude<Fate['end'], 'found'>, readonly [one: string, many: string]> = {
  remade: ['was wetted and used again', 'were wetted and used again'], 'thrown away': ['was lost', 'were lost'], burnt: ['burned', 'burned'], melted: ['was melted down', 'were melted down'], lime: ['was burned for lime', 'were burned for lime'],
  'broken up': ['was cut up for a wall', 'were cut up for walls'], 'taken along': ['was taken along by the last who left', 'were taken along by the last who left'], 'carried off': ['was carried off by an army', 'were carried off by armies'],
  dissolved: ['turned back into mud', 'turned back into mud'], rotted: ['rotted', 'rotted'], 'washed away': ['was washed away', 'were washed away'], 'under the plough': ['went under the plough', 'went under the plough'],
};

/** What lies in a layer, seen from its edge. */
function layer(t: Teller, id: SettlementId, x: Stratum): Rich {
  const e: HEvent | undefined = x.event !== undefined ? t.world.history.events[x.event as EventId] : undefined;
  const link = (text: string): Rich => (e ? [{ ...t.event(e.id, text), year: e.year }] : [text]);
  switch (x.kind) {
    case 'topsoil':
      return ['grass and what the wind has brought'];
    case 'occupation':
      return rich`${x.people >= 0 ? rich`floor over floor of the ${t.people(x.people)}` : 'floor over floor'}`;
    case 'destruction':
      return e?.t === 'sack' ? rich`${x.ash > 0.2 ? 'ash and fallen walls' : 'fallen walls'}: ${e.by >= 0 ? rich`${t.in(e.year).state(e.by)} ${link(e.burned ? 'burned the town' : 'sacked the town')}` : link('a people on the move sacked the town')}` : x.cause === 'quake' ? rich`fallen walls: ${link('the earth shook')}` : [x.ash > 0.2 ? 'ash of a fire that nobody meant' : 'fallen walls'];
    case 'flood':
      return rich`mud: ${link('the river came')}`;
    case 'ashfall':
      return rich`ash from the sky: ${link('a mountain had burst')}`;
    case 'abandonment':
      return rich`walls that fell when ${link('nobody lived there any more')}`;
    case 'drift':
      return [x.cause === 'sea' ? 'sand of the sea' : x.cause === 'wind' ? 'blown sand' : 'earth washed down'];
    case 'natural':
      return ['the ground on which nobody had built'];
  }
}

/** The square in which most lies over the untouched ground. */
function highest({ plan, strata, thickness }: Site): number {
  const n = plan.w * plan.h;
  let [best, most] = [0, -1];
  for (let q = 0; q < n; q++) {
    let sum = 0;
    for (let s = 0; s < strata.length; s++) sum += thickness[s * n + q]!;
    if (sum > most) [best, most] = [q, sum];
  }
  return best;
}

/** Every layer one goes through at the highest point, floors of one people that lie on each other in one row. */
function layers(t: Teller, id: SettlementId, site: Site): ListRow[] {
  const rows: (ListRow & { of: Stratum; from: number; to: number })[] = [];
  const n = site.plan.w * site.plan.h;
  const q = highest(site);
  for (const [s, x] of site.strata.entries()) {
    const ground = x.kind === 'natural';
    const thick = site.thickness[s * n + q]!;
    if (!ground && thick < 0.01) continue;
    const bed = { thick: ground ? 0 : thick, soil: soilOf(x) };
    const over = rows.at(-1);
    if (over && x.kind === 'occupation' && over.of.kind === 'occupation' && over.of.people === x.people) {
      over.beds!.push(bed);
      over.from = x.from;
    } else rows.push({ left: '', text: layer(t, id, x), beds: [bed], of: x, from: x.from, to: x.to });
  }
  const { events } = t.world.history;
  return rows.map(({ of: x, from, to, text, beds }, i) => {
    // Who came to live there, who struck it: that is told first. More floors of the same people come after.
    const older = rows.slice(i + 1).find((y) => y.of.kind === 'occupation');
    const arrived = x.kind === 'occupation' && older?.of.people !== x.people;
    const stir = x.event !== undefined ? events[x.event]!.weight : 0;
    const weight = x.kind === 'natural' || x.kind === 'topsoil' ? 1 : arrived ? 0.9 : x.kind === 'occupation' ? 0.1 : x.kind === 'ashfall' ? 0.85 : x.kind === 'destruction' ? 0.3 + 0.5 * stir : 0.25 + 0.3 * stir;
    return { left: x.kind === 'natural' || x.kind === 'topsoil' ? '' : from === to ? String(from) : `${from}\u2013${to}`, text, beds: beds!, weight };
  });
}

/** What stands there today, what lies in it from the top down, and what became of the writing. */
export function* mound(w: World, id: SettlementId): Steps<Part[]> {
  const present = w.history.options.presentYear;
  const t = new Teller(w, w.history.options.endYear - 1);
  const head = 'What is left of it';
  yield { value: [], doing: `The mound of ${t.town(id).text} is being walked over.` };
  const site = siteOf(w, id);
  const bare = !site.strata.some((x) => x.kind === 'occupation' || x.kind === 'destruction');
  const parts: Part[] = [{ t: 'list', head, show: 12, note: glue(`In ${present} it is ${stands(site)}.`, calledToday(w, id), `${bare ? ' Of the houses nothing is left.' : ''} Whoever dug down at the highest point would go through this:`), rows: layers(t, id, site), as: 'boring' }];
  yield { value: parts, doing: 'What lies in it is being counted.' };
  const plans = libraryOf(w).plansOf(id);
  if (plans.length === 0) return parts;
  yield;
  const ends = new Map<Fate['end'], number>();
  let found = 0;
  let baked = 0;
  for (const [, x] of ruinsOf(w).papers.ends(id)) {
    ends.set(x.fate.end, (ends.get(x.fate.end) ?? 0) + 1);
    if (x.fate.end !== 'found') continue;
    found++;
    if (x.finds.some((f) => f.burnt)) baked++;
  }
  const lost = [...ends]
    .flatMap(([k, n]) => (k === 'found' ? [] : [{ n, text: `${grouped(n)} ${GONE[k][n === 1 ? 0 : 1]}` }]))
    .sort((a, b) => b.n - a.n)
    .slice(0, 4)
    .map((x) => x.text);
  const sum = `Of the ${plans.length === 1 ? 'one text' : `${grouped(plans.length)} texts`} written here ${found === 0 ? 'nothing is left' : `${grouped(found)} ${found === 1 ? 'is' : 'are'} left in some piece`}${baked > 0 ? `, ${baked === found ? (found === 1 ? 'because it' : 'all of them because they') : `${grouped(baked)} of them because ${baked === 1 ? 'it' : 'they'}`} went through a fire` : ''}.`;
  return [...parts, { t: 'prose', text: [[sum + (lost.length > 0 ? ` Of the others ${listed(lost).join('')}${ends.size > lost.length + 1 ? ', and the rest went other ways' : ''}.` : '')]] }];
}

function soilOf(x: Stratum): Soil {
  switch (x.kind) {
    case 'topsoil':
      return 'grass';
    case 'destruction':
      return x.ash > 0.2 ? 'ash' : 'rubble';
    case 'ashfall':
      return 'ash';
    case 'flood':
      return 'mud';
    case 'abandonment':
      return 'rubble';
    case 'drift':
      return 'sand';
    case 'natural':
      return 'ground';
    default:
      return 'earth';
  }
}
