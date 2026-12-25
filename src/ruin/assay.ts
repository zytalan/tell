/**
 * What is left in the ground of a country, looked up for whoever has to choose where to dig or what to ask. Nothing is
 * decided here and nothing made: it only reads histories, finds and texts, and says who can still read what.
 */
import { Lru } from '../kernel/index.ts';
import { Chronicle } from '../history/index.ts';
import type { CellId } from '../planet/index.ts';
import type { History, NameRef, SettlementId } from '../history/types.ts';
import type { Planet } from '../planet/index.ts';
import { isGoods } from '../script/goods.ts';
import type { Script, ScriptId, Scripts } from '../script/types.ts';
import type { Corpus, Doc, DocId, DocPlan } from '../text/types.ts';
import type { Form, LectId, Tongues } from '../tongue/types.ts';
import type { Tells } from './index.ts';
import type { Find, Site } from './types.ts';

/** A document of which something is left. */
export interface Paper {
  plan: DocPlan;
  finds: Find[];
  lects: LectId[];
  scripts: ScriptId[];
}

export interface Holding {
  town: SettlementId;
  site: Site;
  /** Those first that are whole and hardly worn. */
  papers: Paper[];
  pieces: number;
}

const same = (a: NameRef, b: NameRef): boolean => a.t === b.t && a.id === b.id && (a.t !== 'month' || a.comm === (b as typeof a).comm);

export class Assay {
  readonly ch: Chronicle;
  readonly now: number;
  readonly end: number;
  /** Where the last people live, and their language. */
  readonly home: CellId;
  readonly mine: LectId;
  private readonly holdings = new Map<SettlementId, Holding>();
  private readonly native = new Map<SettlementId, Holding>();
  private readonly readable = new Lru<string, number>(4000);
  private readonly named = new Map<SettlementId, { find: Find; paper: Paper } | undefined>();
  /** Documents of which the text stage cannot say what they say. They are left out here, and should not exist. */
  readonly mute = new Set<DocId>();

  constructor(
    readonly planet: Planet,
    readonly history: History,
    readonly tongues: Tongues,
    readonly scripts: Scripts,
    readonly corpus: Corpus,
    readonly ruins: Tells,
  ) {
    this.ch = ruins.country.ch;
    this.now = history.options.presentYear;
    this.end = history.options.endYear;
    this.mine = tongues.lectOf(history.last, this.now);
    const { comm, pop } = history.snapshots.at(-1)!;
    let best = -1;
    let most = 0;
    comm.forEach((c, i) => {
      if (c === history.last && pop[i]! > most) [best, most] = [i, pop[i]!];
    });
    this.home = best < 0 ? history.communities[history.last]!.origin : history.landCells[best]!;
  }

  km(town: SettlementId, from: CellId = this.home): number {
    return this.ch.km(this.history.settlements[town]!.cell, from);
  }

  /** What a town has kept. */
  of(town: SettlementId): Holding {
    let out = this.holdings.get(town);
    if (!out) this.holdings.set(town, (out = this.hold(town, this.ruins.finds(town))));
    return out;
  }

  /** The same without what armies brought home from elsewhere, for which one has to look at every town they took. */
  own(town: SettlementId): Holding {
    let out = this.holdings.get(town) ?? this.native.get(town);
    if (!out) this.native.set(town, (out = this.hold(town, [...this.ruins.papers.ends(town).values()].flatMap((e) => e.finds.filter((f) => f.site === town)))));
    return out;
  }

  private hold(town: SettlementId, all: readonly Find[]): Holding {
    const { writers } = this.corpus;
    const by = new Map<DocId, Find[]>();
    for (const f of all) by.set(f.doc, [...(by.get(f.doc) ?? []), f]);
    const papers: Paper[] = [];
    let pieces = 0;
    for (const [id, finds] of by) {
      const plan = writers.plan(id);
      const lects = plan.versions.map((v) => this.tongues.lectOf(v.comm, v.asOf ?? plan.year));
      const scripts = plan.versions.flatMap((v) => this.scripts.current(v.tradition, plan.year)?.id ?? []);
      if (scripts.length === 0 || !this.speaks(plan)) continue;
      papers.push({ plan, finds, lects, scripts });
      pieces += finds.length;
    }
    papers.sort((p, q) => pains(p) - pains(q) || p.plan.id - q.plan.id);
    return { town, site: this.ruins.country.mound(town).site, papers, pieces };
  }

  private speaks(plan: DocPlan): boolean {
    try {
      this.corpus.writers.compose(plan);
      return true;
    } catch {
      this.mute.add(plan.id);
      return false;
    }
  }

  /** How long ago two languages were one: the year in which the later of the two lines left the other, or -1 for strangers. */
  parted(a: LectId, b: LectId): number {
    const { lects } = this.tongues;
    const line = (l: LectId): LectId[] => {
      const out: LectId[] = [];
      for (let x = l; x >= 0; x = lects[x]!.parent) out.push(x);
      return out;
    };
    const p = line(a);
    const q = line(b);
    const common = p.find((x) => q.includes(x));
    if (common === undefined) return -1;
    const born = (l: LectId[]): number => {
      const i = l.indexOf(common);
      return i === 0 ? Infinity : lects[l[i - 1]!]!.born;
    };
    return Math.min(born(p), born(q));
  }

  /** Whether the first language is the mother, or the mother's mother, of the second. */
  ancestor(a: LectId, of: LectId): boolean {
    for (let x = of; x >= 0; x = this.tongues.lects[x]!.parent) if (x === a) return true;
    return false;
  }

  /** How many signs one has to learn to read a script as it was. A picture of a cow beside the figure two is not one of them. */
  signsOf(script: Script, year: number): number {
    return script.signs.reduce((n, s) => n + (s.born <= year && (s.died < 0 || s.died > year) && !isGoods(s) ? 1 : 0), 0);
  }

  present(ref: NameRef): Form {
    return this.tongues.name(ref, this.mine, this.now).form;
  }

  doc(id: DocId): Doc {
    return this.corpus.doc(id);
  }

  /** The share of a name (or of any word that answers `is`) which can still be read on a piece, at its best place. */
  reads(find: Find, ref: NameRef): number {
    return this.readable.getOrCompute(`${find.id} ${ref.t} ${ref.id}`, () => {
      const doc = this.doc(find.doc);
      const places = doc.versions.map((v) => new Set(v.words.flatMap((w, i) => (w.name && same(w.name, ref) ? [i] : []))));
      if (places.every((p) => p.size === 0)) return 0;
      const whole = new Map<string, number>();
      doc.versions.forEach((v, k) => {
        for (const l of v.lines) for (const t of l) if (places[k]!.has(t.word)) whole.set(`${k}/${t.word}`, (whole.get(`${k}/${t.word}`) ?? 0) + 1);
      });
      const seen = new Map<string, number>();
      for (const s of this.ruins.signs(find)) {
        const key = `${s.version}/${s.token.word}`;
        if (whole.has(key)) seen.set(key, (seen.get(key) ?? 0) + s.legible);
      }
      let best = 0;
      for (const [key, n] of whole) best = Math.max(best, (seen.get(key) ?? 0) / n);
      return best;
    });
  }

  /** Share of all signs of the document that can be read on the piece. */
  clear(find: Find): number {
    return this.readable.getOrCompute(`${find.id}`, () => {
      const all = this.doc(find.doc).versions.reduce((n, v) => n + v.lines.reduce((m, l) => m + l.length, 0), 0);
      return this.ruins.signs(find).reduce((a, s) => a + s.legible, 0) / Math.max(1, all);
    });
  }

  /** The best piece of a document. */
  best(p: Paper): Find {
    return p.finds.reduce((a, b) => (this.clear(b) > this.clear(a) ? b : a));
  }

  /** Whether a text of a town that is whole and hardly worn speaks of the town by name. Quick, since it reads the meaning and not the signs. */
  saysOwnName(town: SettlementId): boolean {
    const ref: NameRef = { t: 'settlement', id: town };
    return this.own(town).papers.some((p) => pains(p) < 0.6 && mentions(this.corpus.writers.compose(p.plan).utterances, ref));
  }

  /** A text found in a town in which the town's own name can be read, so that the name on the map can be laid beside it. */
  ownName(town: SettlementId): { find: Find; paper: Paper } | undefined {
    if (!this.named.has(town)) this.named.set(town, this.naming([town], { t: 'settlement', id: town }, undefined, 1)[0]);
    return this.named.get(town);
  }

  /**
   * Surviving texts in the towns in which a certain name can be read, the easiest first. To put a text into words and signs
   * is much dearer than to know what it means, so only those are written out that speak of the name.
   */
  naming(towns: readonly SettlementId[], ref: NameRef, want: (p: DocPlan) => boolean = () => true, most = 3): { find: Find; paper: Paper }[] {
    const out: { find: Find; paper: Paper }[] = [];
    const list = towns.flatMap((t) => (towns.length === 1 ? this.own(t) : this.of(t)).papers.filter((p) => want(p.plan)));
    if (towns.length > 1) list.sort((p, q) => pains(p) - pains(q) || p.plan.id - q.plan.id);
    let tries = most + 9;
    for (const paper of list) {
      if (out.length >= most || tries === 0) break;
      if (!mentions(this.corpus.writers.compose(paper.plan).utterances, ref)) continue;
      tries--;
      const find = paper.finds.find((f) => this.reads(f, ref) > 0.7);
      if (find) out.push({ find, paper });
    }
    return out;
  }
}

/** How hard the best piece of a document is to read: worn, or one of many. */
const pains = (p: Paper): number => Math.min(...p.finds.map((f) => f.wear + 0.25 * (f.parts - 1)));

/** Whether a text speaks of somebody by name, anywhere in its sentences. */
export function mentions(x: unknown, ref: NameRef): boolean {
  if (typeof x !== 'object' || x === null) return false;
  if (Array.isArray(x)) return x.some((y) => mentions(y, ref));
  const o = x as Record<string, unknown>;
  if (o['t'] === ref.t && o['id'] === ref.id) return true;
  for (const k in o) if (typeof o[k] === 'object' && mentions(o[k], ref)) return true;
  return false;
}
