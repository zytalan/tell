/**
 * Where the Institute gets leave to dig: the country around the home of the last people that makes the best summer's work.
 * Every circle that could be asked for is measured, and the best is taken as it is. When none is good it says so.
 *
 * With it goes the choice of notebooks. In the library lie the words of every language that fell silent since visitors came.
 * What goes into the luggage are those of the peoples whose forebears wrote in that country, as far as that is known; and a
 * country of which no language was ever written down is a bad place to dig.
 */
import { clamp01 } from '../kernel/index.ts';
import type { SettlementId } from '../history/types.ts';
import type { CellId } from '../planet/index.ts';
import { kindIn } from '../script/draft.ts';
import { goodsIn } from '../script/goods.ts';
import type { ScriptId, ScriptKind } from '../script/types.ts';
import { countKeys } from '../text/keys.ts';
import type { Genre } from '../text/types.ts';
import type { LectId } from '../tongue/types.ts';
import type { Assay, Paper } from './assay.ts';
import { footholds, Song, type Footholds, type HoldKind, type Rhyme, type Sung } from './footholds.ts';
import { notebookOf, oneNotebook, writtenDown, type Silent } from './notebooks.ts';
import type { Concession, FieldNotebook, Site } from './types.ts';

/** Below this the game asks for another seed. */
export const GOOD_ENOUGH = 0.55;

const LEAST = 8;
const MOST = 14;
const RADII = [300, 420, 540, 640];
/** Nobody rides further than this from the house of the last speaker. */
const REACH = 640;

/** Where goods are counted. Clerks who draw what they count do it in most of these. */
const ACCOUNTS: ReadonlySet<Genre> = new Set<Genre>(['receipt', 'ration-list', 'inventory', 'contract', 'letter-merchant', 'label']);
/** Two or three dozen signs that say sounds and nothing else. */
const LETTERS: ReadonlySet<ScriptKind> = new Set<ScriptKind>(['alphabet', 'abjad', 'abugida']);
/** So many texts are written out to see what stands in them. It takes some seconds. */
const SAMPLE = 60;
/** So many texts in the script that is met most a player has after five or six summers. */
const DUG = 80;
/** So much of what pupils wrote comes to light where one follows the benches of a school or two. */
const TAUGHT = 40;

/** What a town brings to a concession, boiled down so that thousands of sets can be weighed. */
interface Share {
  town: SettlementId;
  papers: number;
  /** Documents by script, with the signs that have to be learnt to read them, and what they are worth to one who has to learn them. */
  archive: Map<ScriptId, { texts: number; signs: number; worth: number }>;
  /** Per document how near its language is to each of those that lie in the library, and last to that of the last speaker. */
  leads: Lead[];
  /** Documents in a language that leads to one that somebody still speaks, or spoke to a visitor whose notebook is here; by script. A daughter counts whole, a niece less. */
  akin: Map<ScriptId, number>;
  /** The same, in the line of the last speaker alone. */
  line: number;
  /** Accounts in such a language, by clerks who draw what they count: there the word stands beside a picture of the thing. */
  drawn: Paper[];
  /** Documents in a script of letters, and in one with signs for syllables or words. */
  letters: Paper[];
  syllables: Paper[];
  bilinguals: number;
  /** What pupils wrote: the row of signs, numbers, wares, words by subject. */
  lessons: number;
  /** Of these the ones with the row that the last speaker still says and does not know for what it is. */
  sung: Paper[];
  peoples: number[];
  from: number;
  to: number;
  fates: string[];
  named: boolean;
  km: number;
}

interface Lead {
  scripts: readonly ScriptId[];
  near: Float32Array;
  /** How much each of them helps with reading it, 0 to 1: a daughter more than a niece, and of two daughters the one that was heard earlier. */
  help: Float32Array;
  /** An account by a clerk who draws what is counted. */
  drawn: Paper | undefined;
}

/** What only the texts themselves can tell. Thousands of sets are weighed without it, and the chosen one with it. */
interface Proof {
  /** Of the accounts by clerks who draw, the share in which some word does stand beside its picture. */
  beside: number;
  /** Different things that were met so. */
  things: number;
  /** Different names that stand in letters here and in syllables there. */
  names: number;
  /** Of as many texts of one script as a player digs up in some years: words that give themselves away and still live. */
  holds: Footholds | undefined;
  /** Signs in the rows from these mounds that still have a sound in a rhyme. */
  sung: Sung | undefined;
}

interface Mark {
  what: string;
  weight: number;
  /** Without it there is no game, however good the rest. */
  must: boolean;
  /** Only the texts can tell. It has no part in the choice, but says how good the choice is. */
  late?: boolean;
  of(set: readonly Share[], proof?: Proof): number;
  note(set: readonly Share[], proof: Proof): string;
}

/** 0.7 when there is enough of it, 1 when there is plenty. */
const grade = (x: number, enough: number, plenty: number): number => (x < enough ? (ENOUGH * x) / enough : ENOUGH + (1 - ENOUGH) * clamp01((x - enough) / (plenty - enough)));
const ENOUGH = 0.7;

const sum = (set: readonly Share[], f: (s: Share) => number): number => set.reduce((a, s) => a + f(s), 0);
const union = <T>(set: readonly Share[], f: (s: Share) => Iterable<T>): Set<T> => new Set(set.flatMap((s) => [...f(s)]));
/** Up to a hundred signs can be learnt in a summer. Of twice as many each is met half as often, and there are twice as many that it could be. */
const ease = (signs: number): number => (signs <= 100 ? 1 : (100 / signs) * (100 / signs));
const richest = (set: readonly Share[]): { worth: number; note: string } =>
  set.reduce((best, s) => {
    for (const [script, x] of s.archive) if (x.worth > best.worth) best = { worth: x.worth, note: `${x.texts} texts in script ${script}, of ${x.signs} signs, at site ${s.town}` };
    return best;
  }, { worth: 0, note: 'none' });

/** The script of most documents, and what share of them leads to a language that is known. */
const greatest = (set: readonly Share[]): { script: ScriptId; texts: number; akin: number } => {
  const n = new Map<ScriptId, { script: ScriptId; texts: number; akin: number }>();
  for (const s of set) for (const [script, { texts }] of s.archive) { const x = n.get(script) ?? { script, texts: 0, akin: 0 }; n.set(script, { script, texts: x.texts + texts, akin: x.akin + (s.akin.get(script) ?? 0) }); }
  return [...n.values()].reduce((a, b) => (b.texts > a.texts ? b : a), { script: -1, texts: 0, akin: 0 });
};
const akin = (set: readonly Share[]): number => sum(set, (s) => [...s.akin.values()].reduce((a, x) => a + x, 0));

const drawn = (set: readonly Share[], proof?: Proof): number => Math.round(sum(set, (s) => s.drawn.length) * (proof?.beside ?? 1));
/** The rarer of the two is what counts. */
const both = (set: readonly Share[]): number => Math.min(sum(set, (s) => s.letters.length), sum(set, (s) => s.syllables.length));

/** One sherd of a pupil may have been carried anywhere, a handful is a school. */
const CLASS = 4;
/** After so many of one school the next has more to teach than the rest of it. */
const ENOUGH_OF_ONE = 30;
const schooled = (set: readonly Share[]): Share[] => set.filter((s) => s.lessons >= CLASS);

const NAMED: Record<HoldKind, readonly [string, string]> = {
  town: ['name of a mound', 'names of mounds'], number: ['number beside its figure', 'numbers beside their figures'], ware: ['ware beside its picture', 'wares beside their pictures'],
  measure: ['measure', 'measures'], date: ['word of the date', 'words of the date'], title: ['title beside a name', 'titles beside names'],
};

const MARKS: readonly Mark[] = [
  { what: 'an archive in a script with few signs', weight: 3, must: true, of: (x) => grade(richest(x).worth, 25, 90), note: (x) => richest(x).note },
  { what: 'texts in a language that leads to a known one', weight: 3, must: true, of: (x) => grade(akin(x), 30, 200), note: (x) => `${Math.round(akin(x))} texts, ${sum(x, (s) => s.line)} of them in the line of the last speaker` },
  { what: 'most of the greatest archive in such a language', weight: 4, must: true, of: (x) => { const { texts, akin } = greatest(x); return grade(akin / Math.max(1, texts), 0.35, 0.85); }, note: (x) => { const { script, texts, akin } = greatest(x); return `${Math.round((100 * akin) / Math.max(1, texts))} % of ${texts} texts in script ${script}`; } },
  { what: 'accounts with the word beside a picture of the thing, in such a language', weight: 3, must: true, of: (x, p) => grade(drawn(x, p), 25, 200), note: (x, p) => `${drawn(x, p)} texts, ${p.things} different things in the ${Math.min(SAMPLE, drawn(x))} that were looked at` },
  { what: 'words that give themselves away and still live', weight: 3, must: true, late: true, of: (_, p) => grade(p?.holds?.all ?? 0, 10, 30), note: (_, p) => `${p.holds?.all ?? 0} different ones in ${p.holds?.texts ?? 0} texts in script ${p.holds?.script ?? '-'}: ${[...(p.holds?.by ?? [])].map(([k, n]) => `${n} ${NAMED[k][n === 1 ? 0 : 1]}`).join(', ') || 'none'}` },
  { what: 'names on the map that stand in the texts of their own town', weight: 2, must: true, of: (x) => grade(sum(x, (s) => (s.named ? 1 : 0)), 3, 7), note: (x) => x.filter((s) => s.named).map((s) => s.town).join(', ') || 'none' },
  { what: 'the row of signs, as pupils learnt it', weight: 1.5, must: false, late: true, of: (_, p) => grade(p?.holds?.row ?? 0, 0.5, 0.9), note: (_, p) => `${Math.round(100 * (p.holds?.row ?? 0))} % of the signs of script ${p.holds?.script ?? '-'}` },
  { what: 'numbers and wares in the lists of pupils', weight: 1, must: false, late: true, of: (_, p) => grade((p?.holds?.numbers ?? 0) + (p?.holds?.wares ?? 0), 12, 40), note: (_, p) => `${p.holds?.numbers ?? 0} numbers, ${p.holds?.wares ?? 0} wares` },
  { what: 'a row of signs that the last speaker still says', weight: 1.5, must: false, of: (x, p) => (p ? (p.sung?.script === greatest(x).script ? 1 : 0.4) * grade(p.sung?.signs ?? 0, 6, 20) : grade(sum(x, (s) => s.sung.length), 3, 12)), note: (x, p) => (p.sung ? `${sum(x, (s) => s.sung.length)} texts, ${p.sung.signs} signs of script ${p.sung.script} still have a sound` : 'none') },
  { what: 'what pupils wrote, on two mounds at least', weight: 1.5, must: false, of: (x) => (schooled(x).length > 1 ? 1 : 0.6) * grade(sum(schooled(x), (s) => Math.min(ENOUGH_OF_ONE, s.lessons)), 20, 60), note: (x) => schooled(x).map((s) => `${s.lessons} at ${s.town}`).join(', ') || 'none' },
  { what: 'enough mounds', weight: 1, must: true, of: (x) => grade(x.length, LEAST, MOST - 2), note: (x) => `${x.length}` },
  { what: 'enough writing', weight: 1.5, must: true, of: (x) => grade(sum(x, (s) => s.papers), 100, 450), note: (x) => `${sum(x, (s) => s.papers)} texts at ${x.filter((s) => s.papers > 0).length} sites` },
  { what: 'a script of letters beside one of syllables', weight: 1, must: false, of: (x, p) => (p?.names === 0 ? 0 : grade(both(x), 5, 40)), note: (x, p) => `${sum(x, (s) => s.letters.length)} texts in letters, ${sum(x, (s) => s.syllables.length)} in syllables or words, ${p.names} names in both` },
  { what: 'bilinguals', weight: 1, must: false, of: (x) => grade(sum(x, (s) => s.bilinguals), 2, 25), note: (x) => `${sum(x, (s) => s.bilinguals)}` },
  { what: 'different peoples', weight: 1, must: false, of: (x) => grade(union(x, (s) => s.peoples).size, 4, 12), note: (x) => `${union(x, (s) => s.peoples).size}` },
  { what: 'different times', weight: 1, must: false, of: (x) => grade(Math.max(...x.map((s) => s.to)) - Math.min(...x.map((s) => s.from)), 1200, 3200), note: (x) => `${Math.min(...x.map((s) => s.from))} to ${Math.max(...x.map((s) => s.to))}` },
  { what: 'different ends', weight: 1, must: false, of: (x) => grade(union(x, (s) => s.fates).size, 3, 7), note: (x) => [...union(x, (s) => s.fates)].sort().join(', ') },
  { what: 'not too far to ride', weight: 0.5, must: false, of: (x) => clamp01(1.35 - sum(x, (s) => s.km) / Math.max(1, x.length) / 600), note: (x) => `${Math.round(sum(x, (s) => s.km) / Math.max(1, x.length))} km from the house of the last speaker on average` },
];

function weigh(set: readonly Share[], proof?: Proof): number {
  if (set.length === 0) return 0;
  let all = 0;
  let whole = 0;
  let least = 1;
  for (const m of MARKS) {
    if (m.late && !proof) continue;
    const x = m.of(set, proof);
    all += x * m.weight;
    whole += m.weight;
    if (m.must) least = Math.min(least, x / ENOUGH);
  }
  return (all / whole) * (0.4 + 0.6 * least);
}

const diggable = (s: Site): boolean => s.state !== 'under-sea' && s.state !== 'eroded' && s.height > 0.3 && s.strata.some((x) => x.kind === 'occupation');

/** Close enough that somebody who knows the one can find the way to the other: its daughter, or parted for no more than so many years when it was written. */
const KIN = 2000;
/** After so many years, counted down both branches, half of the help is gone. */
const HALF = 3500;

/** What the towns within reach would each bring. */
function shares(a: Assay, library: readonly Silent[], song: Song, reach: number): Share[] {
  const { history } = a;
  const known: LectId[] = [...library.map((n) => n.lect), a.mine];
  const lines = new Map<LectId, number[]>();
  /** The year in which each of the known languages left the line of this one: Infinity for its daughters. */
  const partings = (l: LectId): number[] => lines.get(l) ?? (lines.set(l, known.map((k) => (a.ancestor(l, k) ? Infinity : a.parted(l, k)))), lines.get(l)!);
  const near = (l: LectId, year: number): number[] => partings(l).map((p) => (p >= year ? 1 : p > year - KIN ? 1 - (0.8 * (year - p)) / KIN : 0));
  const heard = [...library.map((n) => n.lost), a.now];
  const help = (l: LectId, year: number): number[] => partings(l).map((p, i) => {
    if (p <= year - KIN) return 0;
    const apart = heard[i]! - year + 2 * Math.max(0, year - p);
    return 1 / (1 + (apart / HALF) * (apart / HALF));
  });
  const best = (rows: number[][]): Float32Array => rows.reduce((all, x) => all.map((y, i) => Math.max(y, x[i]!)), new Float32Array(known.length));
  const draws = (script: ScriptId, year: number): boolean => goodsIn(a.scripts.scripts[script]!, year).size > 0;
  const spells = (script: ScriptId, year: number): boolean => LETTERS.has(kindIn(a.scripts.scripts[script]!, year));
  const isRow = (p: Paper): boolean => p.scripts.some((x) => song.scripts.has(x)) && a.corpus.writers.compose(p.plan).utterances.some((u) => u.t === 'signs');
  const out: Share[] = [];
  for (const t of history.settlements) {
    const km = a.km(t.id);
    if (km > reach || !diggable(a.ruins.country.mound(t.id).site)) continue;
    const { site, papers } = a.own(t.id);
    const archive: Share['archive'] = new Map();
    for (const p of papers)
      for (const id of new Set(p.scripts)) {
        const signs = a.signsOf(a.scripts.scripts[id]!, p.plan.year);
        const had = archive.get(id);
        archive.set(id, { texts: (had?.texts ?? 0) + 1, signs: Math.max(had?.signs ?? 0, signs), worth: (had?.worth ?? 0) + ease(signs) });
      }
    const lived = site.strata.filter((s) => s.kind === 'occupation');
    const leads = papers.map((p): Lead => ({
      scripts: [...new Set(p.scripts)],
      near: best(p.lects.map((l) => near(l, p.plan.year))),
      help: best(p.lects.map((l) => help(l, p.plan.year))),
      drawn: ACCOUNTS.has(p.plan.genre) && p.scripts.some((x) => draws(x, p.plan.year)) ? p : undefined,
    }));
    const lessons = papers.filter(isLesson);
    out.push({
      town: t.id,
      papers: papers.length,
      archive,
      leads,
      akin: new Map(),
      line: papers.filter((p) => p.lects.some((l) => a.ancestor(l, a.mine))).length,
      drawn: [],
      letters: papers.filter((p) => p.scripts.some((x) => spells(x, p.plan.year))),
      syllables: papers.filter((p) => p.scripts.some((x) => !spells(x, p.plan.year))),
      bilinguals: papers.filter((p) => new Set(p.lects).size > 1).length,
      lessons: lessons.length,
      sung: lessons.filter(isRow),
      peoples: t.people.filter((p) => p.from < site.left).map((p) => p.comm),
      from: Math.min(...lived.map((s) => s.from)),
      to: site.left,
      fates: [...new Set(site.strata.flatMap((s) => (s.kind === 'destruction' || s.kind === 'flood' || s.kind === 'ashfall' ? [s.cause] : [])))],
      named: papers.length > 0 && a.saysOwnName(t.id),
      km,
    });
  }
  return out;
}

/** So many notebooks go into the luggage: those that open something, and of neighbours if they are fewer. */
const FEWEST = 3;
const MOST_BOOKS = 5;
/** What a further notebook has to open, of all that is written. */
const WORTH = 0.02;

/**
 * The notebooks for a country, by how much each helps with its writing beyond what the others do. Numbers in the library. Two
 * daughters of one language are better than one: each has kept other words, and where both agree their mother said so too.
 */
function pack(a: Assay, library: readonly Silent[], towns: readonly Share[]): number[] {
  const leads = towns.flatMap((s) => s.leads), mine = library.length, dark = Float32Array.from(leads, (l) => 1 - l.help[mine]!), out: number[] = [];
  const free = (k: number): boolean => !out.some((o) => o === k || oneNotebook(a, library[o]!, library[k]!));
  while (out.length < MOST_BOOKS) {
    let next = -1, most = WORTH * leads.length;
    for (let k = 0; k < mine; k++) {
      let gain = 0;
      for (let i = 0; i < leads.length; i++) gain += dark[i]! * leads[i]!.help[k]!;
      if (gain > most && free(k)) [next, most] = [k, gain];
    }
    if (next < 0) break;
    out.push(next);
    leads.forEach((l, i) => (dark[i]! *= 1 - l.help[next]!));
  }
  for (let k = 0; k < mine && out.length < FEWEST; k++) if (free(k)) out.push(k);
  return out;
}

/** The same towns for somebody who has these notebooks. */
function read(towns: readonly Share[], books: readonly number[]): Share[] {
  return towns.map((s) => {
    const akin = new Map<ScriptId, number>(), drawn: Paper[] = [];
    for (const l of s.leads) {
      const near = Math.max(l.near.at(-1)!, ...books.map((k) => l.near[k]!));
      if (near === 0) continue;
      for (const x of l.scripts) akin.set(x, (akin.get(x) ?? 0) + near / l.scripts.length);
      if (l.drawn) drawn.push(l.drawn);
    }
    return { ...s, akin, drawn };
  });
}

/** The best eight to fourteen mounds within a circle, taken one after the other by what each adds. */
function choose(list: readonly Share[]): Share[] {
  const set: Share[] = [];
  let have = 0;
  const left = new Set(list);
  while (set.length < MOST && left.size > 0) {
    let best: Share | undefined;
    let most = -1;
    for (const s of left) {
      // A small village more is worth a little: somebody has to dig where nothing is written.
      const x = weigh([...set, s]) + 0.0004 * s.papers + (s.papers === 0 ? 0.001 : 0);
      if (x > most) [best, most] = [s, x];
    }
    const next = weigh([...set, best!]);
    if (set.length >= MOST - 2 && next < have + 0.002) break;
    set.push(best!);
    left.delete(best!);
    have = next;
  }
  return set;
}

/** Every so many of a list, over its whole length. */
const some = <T>(list: readonly T[], most: number): T[] => (list.length <= most ? [...list] : Array.from({ length: most }, (_, i) => list[Math.floor((i * list.length) / most)]!));

/** The names of towns, people, gods and states that stand in what a text says. */
function namesIn(x: unknown, into: Set<string>): Set<string> {
  if (typeof x !== 'object' || x === null) return into;
  const o = x as Record<string, unknown>;
  if (typeof o['id'] === 'number' && (o['t'] === 'settlement' || o['t'] === 'person' || o['t'] === 'deity' || o['t'] === 'people' || o['t'] === 'polity')) into.add(`${o['t']} ${o['id']}`);
  for (const k in o) if (typeof o[k] === 'object') namesIn(o[k], into);
  return into;
}

const isLesson = (p: Paper): boolean => p.plan.genre === 'school' && p.plan.place === 'school';

/** The best foothold that a script of these mounds offers, as far as so many of its texts show it. */
function hold(a: Assay, set: readonly Share[], notebooks: readonly FieldNotebook[]): Footholds | undefined {
  const mounds = new Set(set.map((s) => s.town));
  const papers = set.flatMap((s) => a.own(s.town).papers);
  const count = new Map<ScriptId, Paper[]>();
  for (const p of papers) for (const s of new Set(p.scripts)) count.set(s, [...(count.get(s) ?? []), p]);
  return [...count]
    .sort((x, y) => y[1].length - x[1].length || x[0] - y[0])
    .slice(0, 2)
    .flatMap(([script, of]) => {
      const look = (list: readonly Paper[]): Footholds | undefined => footholds(a, list.map((p) => a.doc(p.plan.id)), mounds, notebooks).find((h) => h.script === script);
      const all = look(some(of, DUG));
      if (!all) return [];
      const { row, numbers, wares } = look(some(of.filter(isLesson), TAUGHT)) ?? { row: 0, numbers: 0, wares: 0 };
      return [{ ...all, row, numbers, wares }];
    })
    .sort((x, y) => y.all - x.all)[0];
}

/** Looks into the texts of the chosen mounds, whether what was expected of them is there. */
function prove(a: Assay, set: readonly Share[], notebooks: readonly FieldNotebook[], song: Song): Proof {
  const accounts = some(set.flatMap((s) => s.drawn), SAMPLE).map((p) => a.doc(p.plan.id));
  const beside = accounts.filter((d) => countKeys([d], a.scripts, a.history).scripts.some((k) => k.entries.both > 0)).length;
  const said = (list: readonly Paper[]): Set<string> => some(list, 4 * SAMPLE).reduce((all, p) => namesIn(a.corpus.writers.compose(p.plan).utterances, all), new Set<string>());
  const [here, there] = [said(set.flatMap((s) => s.letters)), said(set.flatMap((s) => s.syllables))];
  return {
    beside: accounts.length === 0 ? 0 : beside / accounts.length,
    things: Math.max(0, ...countKeys(accounts, a.scripts, a.history).scripts.map((k) => k.shown)),
    names: [...here].filter((n) => there.has(n)).length,
    holds: hold(a, set, notebooks),
    sung: song.in(some(set.flatMap((s) => s.sung), TAUGHT).map((p) => a.doc(p.plan.id))),
  };
}

/** The country, and the notebooks that one takes there. `rhymes` is what the last speaker carries without knowing it. */
export function makeConcession(a: Assay, rhymes: readonly Rhyme[]): { concession: Concession; notebooks: FieldNotebook[] } {
  const { history } = a;
  // In an empty country one rides further.
  let reach = REACH;
  while (reach < 1000 && history.settlements.filter((t) => a.km(t.id) <= reach).length < MOST) reach += 120;
  const song = new Song(a, rhymes), library = writtenDown(a);
  const list = shares(a, library, song, reach);
  const cells: CellId[] = [a.home, ...list.filter((s) => s.papers >= 12).map((s) => history.settlements[s.town]!.cell)];
  let best: { centre: CellId; radius: number; set: Share[]; books: number[]; score: number } = { centre: a.home, radius: reach, set: [], books: pack(a, library, []), score: -1 };
  for (const centre of cells)
    for (const radius of new Set([...RADII, reach])) {
      if (a.ch.km(centre, a.home) > radius) continue;
      const inside = list.filter((s) => a.km(s.town, centre) <= radius);
      if (inside.length < Math.min(LEAST, list.length)) continue;
      // What to take along depends on where one digs, and where one digs on what one can take along.
      const chosen = choose(read(inside, pack(a, library, inside))), books = pack(a, library, chosen), set = read(chosen, books);
      // Of two that are as good, the smaller.
      const score = weigh(set) - radius / 100000;
      if (score > best.score) best = { centre, radius, set, books, score };
    }
  const { centre, radius, set } = best, notebooks = best.books.map((k) => notebookOf(a, library[k]!));
  // So far only the sense of the texts was looked at. Now whether the names can really be read on the pieces, and the pictures seen.
  for (const s of set) s.named &&= a.ownName(s.town) !== undefined;
  const proof = prove(a, set, notebooks, song);
  return {
    concession: {
      centre,
      radius,
      sites: set.map((s) => s.town).sort((p, q) => p - q),
      score: weigh(set, proof),
      reasons: set.length === 0 ? [] : MARKS.map((m) => ({ what: m.what, mark: m.of(set, proof), note: m.note(set, proof) })),
    },
    notebooks,
  };
}
