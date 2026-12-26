/** Digs for the experiments of the desk: texts of chosen towns and languages, words as visitors and the last speaker would have told them. */
import { Rng } from '../src/kernel/index.ts';
import { distanceKm, type Planet } from '../src/planet/index.ts';
import { makeCorpus } from '../src/text/corpus.ts';
import { makeWriters, type Corpus, type DocId, type Writers } from '../src/text/index.ts';
import { concept, hasConcept, TOPICS } from '../src/tongue/concepts/index.ts';
import { inForce } from '../src/script/draft.ts';
import type { History } from '../src/history/index.ts';
import type { Cadmus, ScriptKind } from '../src/script/index.ts';
import type { Babel } from '../src/tongue/index.ts';
import type { Dig, Hoard, Telling } from '../src/desk/truth.ts';
import { Assay } from '../src/ruin/assay.ts';
import { makeConcession } from '../src/ruin/concession.ts';
import { makeRuins, type Ruins } from '../src/ruin/index.ts';
import { makeNotebooks } from '../src/ruin/notebooks.ts';
import type { FieldNotebook } from '../src/ruin/types.ts';
import { relicsOf } from '../src/speaker/index.ts';
import { World } from '../src/world.ts';
import { loadScripts } from './scripts.ts';
import { cached } from './world.ts';

export interface DeskWorld {
  seed: string;
  planet: Planet;
  history: History;
  tongues: Babel;
  scripts: Cadmus;
  writers: Writers;
  corpus: Corpus;
  /** The language of the last speaker and the town in which its people lived last. */
  speaker: number;
  home: number;
  present: number;
}

export function loadDesk(seed: string): DeskWorld {
  const { planet, history, tongues, scripts } = loadScripts(seed);
  const writers = makeWriters(planet, history);
  const speaker = tongues.lects.find((l) => l.died < 0)!;
  const homes = history.settlements.filter((s) => s.people.some((p) => p.comm === history.last)).sort((a, b) => b.founded - a.founded || a.id - b.id);
  return { seed, planet, history, tongues, scripts, writers, corpus: makeCorpus(writers, tongues, scripts), speaker: speaker.id, home: homes[0]!.id, present: history.options.presentYear };
}

/** Towns by distance from the home of the last people, with the number of documents of each script and language. */
export function townsNear(w: DeskWorld, km: number): { town: number; km: number }[] {
  const at = w.history.settlements[w.home]!.cell;
  return w.history.settlements
    .map((s) => ({ town: s.id, km: distanceKm(w.planet.grid, at, s.cell) }))
    .filter((x) => x.km <= km)
    .sort((a, b) => a.km - b.km || a.town - b.town);
}

export interface TextInfo {
  doc: DocId;
  town: number;
  lect: number;
  script: number;
  kind: ScriptKind;
  year: number;
}

/** All documents of some towns that are written in one language, with what they are written in. */
export function textsAt(w: DeskWorld, towns: readonly number[]): TextInfo[] {
  return towns.flatMap((town) =>
    w.writers.plansOf(town).flatMap((p) => {
      if (p.versions.length !== 1) return [];
      const v = p.versions[0]!;
      const s = w.scripts.current(v.tradition, p.year);
      if (!s) return [];
      return [{ doc: p.id, town, lect: w.tongues.lectOf(v.comm, v.asOf ?? p.year), script: s.id, kind: inForce(s.kind, p.year)!.kind, year: p.year }];
    }),
  );
}

/** Words a visitor brings home: what one points at and what one hears all day, most of it common. */
export function wordList(key: string, n: number): string[] {
  const rng = Rng.of('words', key);
  const all = [...new Set([...TOPICS.flatMap((t) => t.concepts), ...SMALL])].filter(hasConcept);
  return all
    .map((c) => ({ c, mark: Math.sqrt(concept(c).freq) * rng.range(0.4, 1.6) }))
    .sort((a, b) => b.mark - a.mark || (a.c < b.c ? -1 : 1))
    .slice(0, n)
    .map((x) => x.c);
}

/** The small words of a language, which come up by themselves in every sentence. */
const SMALL = ['f:neg', 'f:pro:1sg', 'f:pro:2sg', 'f:pro:3sg', 'f:pro:1pl', 'f:pro:2pl', 'f:pro:3pl', 'f:link:and', 'f:link:if', 'f:link:when', 'f:dem:this', 'f:dem:that', 'f:art:def', 'f:cop', 'f:have', 'f:adp:in', 'f:adp:from', 'f:adp:to', 'f:gen', 'f:fut', 'f:done', 'f:rel', 'f:ask:who', 'f:ask:what', 'f:quant:all', 'f:quant:many'];

/** What the speaker has told after some winters: evenings on subjects, and small words. */
export function evenings(key: string, n: number): string[] {
  const rng = Rng.of('evenings', key);
  return [...SMALL, ...rng.sample(TOPICS, n).flatMap((t) => rng.sample(t.concepts, 11))];
}

export function digOf(w: DeskWorld, key: string, docs: readonly DocId[], mounds: readonly number[], told: Dig['told'], loss: number): Dig {
  return { key: `${w.seed}/${key}`, docs, mounds, loss, speaker: { lect: w.speaker, year: w.present }, told };
}

// ---------------------------------------------------------------------------------------------------------------
// The concession: what a player would really have
// ---------------------------------------------------------------------------------------------------------------

export interface Ground extends DeskWorld {
  ruins: Ruins;
  sites: number[];
  notebooks: FieldNotebook[];
}

export function loadGround(seed: string): Ground {
  const w = loadDesk(seed);
  const ruins = makeRuins(w.planet, w.history, w.corpus, w.scripts);
  const { sites, notebooks } = cached(`ground-${seed}`, ['kernel', 'planet', 'history', 'tongue', 'script', 'text', 'ruin', 'speaker'], () => {
    const a = new Assay(w.planet, w.history, w.tongues, w.scripts, w.corpus, ruins);
    const found = makeNotebooks(a);
    return { sites: makeConcession(a, found, relicsOf(World.of(w))).sites, notebooks: found };
  });
  return { ...w, ruins, sites, notebooks };
}

/**
 * The inscribed pieces of the concession in the order in which somebody with some sense might come upon them: square after
 * square, each from the top down. Where much is written one is led by what lies on the surface, by walls and by luck.
 */
export function digging(g: Ground, key: string): { find: number; layer: number }[] {
  const rng = Rng.of('digging', g.seed, key);
  const squares = g.sites.flatMap((site) => {
    const by = new Map<number, { find: number; layer: number }[]>();
    for (const f of g.ruins.finds(site)) (by.get(f.square) ?? by.set(f.square, []).get(f.square)!).push({ find: f.id, layer: f.stratum });
    return [...by].map(([square, finds]) => ({ finds: finds.sort((a, b) => a.layer - b.layer || a.find - b.find), mark: finds.length ** 1.3 * rng.fork(site, square).range(0.25, 1) }));
  });
  return squares.sort((a, b) => b.mark - a.mark).flatMap((s) => s.finds);
}

/** What the speaker and the visitors told, as the game would have it after so many evenings of words. */
export function tellings(g: Ground, evening: number, books = true): Telling[] {
  const speech = g.tongues.speech(g.speaker, g.present);
  const seen = new Set<number>();
  const mine = evenings(g.seed, evening).flatMap((means) => {
    const lex = speech.word(means);
    if (lex < 0 || seen.has(lex)) return [];
    seen.add(lex);
    return [{ means, form: speech.form(lex) }];
  });
  return [
    { kind: 'speaker', title: 'The speaker', lect: g.speaker, year: g.present, words: mine },
    ...(books ? g.notebooks.map((n): Telling => ({ kind: 'notebook', title: `Notebook ${n.lect}`, lect: n.lect, year: n.year, words: n.words.map((x) => ({ means: x.concept, form: x.heard })) })) : []),
  ];
}

export function hoardOf(g: Ground, finds: Hoard['finds'], told: readonly Telling[], key = 'hoard'): Hoard {
  return { finds, mounds: g.sites, speaker: { lect: g.speaker, year: g.present }, told, key: `${g.seed}/${key}` };
}
