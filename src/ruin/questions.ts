/**
 * Seven questions for the Institute. Each is asked only when the ground can answer it: every witness named here has been
 * looked up, lies in the concession, and can still be read. Where the past has left no answer, the question is not asked.
 */
import { Rng } from '../kernel/index.ts';
import type { CommId, EventId, HEvent, NameRef, PersonId, PolityId, SettlementId } from '../history/types.ts';
import { similarity } from '../tongue/phon/index.ts';
import { concept as conceptOf } from '../tongue/concepts/index.ts';
import type { LectId } from '../tongue/types.ts';
import type { ScriptId, SignId } from '../script/types.ts';
import type { DocPlan } from '../text/types.ts';
import { mentions, type Assay, type Paper } from './assay.ts';
import type { Concession, FieldNotebook, Find, Question, QuestionKind, Stratum, Ware, Witness } from './types.ts';

type Of<T extends HEvent['t']> = Extract<HEvent, { t: T }>;
type Way = Question['ways'][number];

/** In the order in which they are wanted: those first that tell most about this world. */
const READING: readonly QuestionKind[] = ['which-list', 'who-burned', 'mother-tongue', 'kin', 'same-god', 'when'];
const PLAIN: readonly QuestionKind[] = ['who-before', 'script-origin', 'the-end', 'related', 'where-from'];

const COUNT = ['none', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
const ORDINAL = ['', 'first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth'];
/** Basic words: what every language has and hardly any gives up. */
const BASIC = ['water', 'hand', 'eye', 'name', 'two', 'three', 'sun', 'stone', 'fire', 'mother', 'one', 'tooth', 'blood', 'star', 'night', 'fish', 'dog', 'die', 'drink', 'ear', 'tongue', 'house', 'sky', 'moon', 'road', 'mountain', 'tree', 'bone', 'heart', 'four', 'five', 'give', 'come', 'say', 'see', 'king', 'god', 'sheep', 'grain', 'year'];

export function makeQuestions(a: Assay, concession: Concession, notebooks: readonly FieldNotebook[]): Question[] {
  if (concession.sites.length === 0) return [];
  const asker = new Asker(a, concession, notebooks);
  const chosen: Question[] = [];
  const take = (kinds: readonly QuestionKind[], most: number): QuestionKind[] => {
    const rest: QuestionKind[] = [];
    let n = 0;
    for (const k of kinds) {
      if (n >= most) {
        rest.push(k);
        continue;
      }
      const q = asker.ask(k);
      if (!q) continue;
      chosen.push(q);
      n++;
    }
    return rest;
  };
  // Four that take reading and three that do not, as far as this world has them; then whatever else it can answer.
  const more = [...take(READING, 4), ...take(PLAIN, 3)];
  if (chosen.length < 7) take(more, 7 - chosen.length);
  return chosen.sort((p, q) => Number(p.reading) - Number(q.reading));
}

export class Asker {
  private readonly sites: readonly SettlementId[];
  private readonly rng: Rng;

  constructor(
    private readonly a: Assay,
    concession: Concession,
    private readonly notebooks: readonly FieldNotebook[],
  ) {
    this.sites = concession.sites;
    this.rng = Rng.of(a.planet.seed, 'ruin', 'questions');
  }

  ask(kind: QuestionKind): Question | undefined {
    switch (kind) {
      case 'who-burned':
        return this.whoBurned();
      case 'who-before':
        return this.whoBefore();
      case 'which-list':
        return this.whichAccount();
      case 'when':
        return this.when();
      case 'script-origin':
        return this.scriptOrigin();
      case 'mother-tongue':
        return this.motherTongue();
      case 'related':
        return this.related();
      case 'same-god':
        return this.sameGod();
      case 'where-from':
        return this.whereFrom();
      case 'kin':
        return this.kin();
      case 'the-end':
        return this.theEnd();
      case 'the-story':
        // The speaker's stories are made in the text stage; until they reach back to an event there is nothing to ask.
        return undefined;
    }
  }

  // -- Putting it together --------------------------------------------------------------------------------------------

  /** Shuffles the answers in, unless they have an order of their own, as years have, and drops what cannot be answered. */
  private put(kind: QuestionKind, text: string, truth: string, others: Iterable<string>, reading: boolean, ways: (Way | undefined)[], plain = false, inOrder?: readonly string[]): Question | undefined {
    const good = ways.filter((w): w is Way => w !== undefined && w.witnesses.length > 0 && w.witnesses.every((x) => this.stands(x)));
    if (good.length < (plain ? 1 : 2)) return undefined;
    const wrong = [...new Set(others)].filter((x) => x !== truth).slice(0, 5);
    if (wrong.length < 2) return undefined;
    const options = inOrder ? inOrder.filter((x) => x === truth || wrong.includes(x)) : this.rng.fork('order', kind).shuffle([truth, ...wrong]);
    return { kind, text, options, answer: options.indexOf(truth), reading, ways: good };
  }

  /** Whether a witness is really there. */
  private stands(w: Witness): boolean {
    switch (w.t) {
      case 'find':
        return this.sites.includes(w.site) && this.a.ruins.find(w.find)?.site === w.site;
      case 'layer': {
        const s = this.a.ruins.country.mound(w.site).site.strata[w.stratum];
        return this.sites.includes(w.site) && s !== undefined && s.squares > 0;
      }
      case 'name':
        return this.sites.includes(w.site) && this.a.present({ t: 'settlement', id: w.site }).length > 0;
      case 'word':
        return w.lect === this.a.mine || this.notebooks.some((n) => n.lect === w.lect);
    }
  }

  private strata(town: SettlementId): Stratum[] {
    return this.a.of(town).site.strata;
  }

  private occupation(town: SettlementId, year: number): Stratum | undefined {
    return this.strata(town).find((s) => s.kind === 'occupation' && s.from <= year && year <= s.to && s.squares >= 3);
  }

  private readonly find = (f: Find, says: string): Witness => ({ t: 'find', find: f.id, site: f.site, says });
  private readonly layer = (site: SettlementId, s: Stratum, says: string): Witness => ({ t: 'layer', site, stratum: s.index, says });
  private title(p: Paper): string {
    return `${aText(p.plan.genre)} on ${SUPPORT[p.plan.support] ?? `a ${p.plan.support}`}`;
  }

  /** Sites of the concession that were seats of kings in a year, with who sat there. */
  private seats(year: number): { town: SettlementId; polity: PolityId }[] {
    return this.sites.flatMap((town) => {
      const polity = this.a.ch.stateOf(town, year);
      return polity >= 0 && this.a.ch.capitalOf(polity, year) === town ? [{ town, polity }] : [];
    });
  }

  /** How many layers of a kind lie below this one, and how to say which is meant. */
  private which(town: SettlementId, s: Stratum): string {
    const alike = this.strata(town).filter((x) => x.kind === 'destruction' && x.ash > 0.05 && x.squares >= 8);
    const k = alike.length - alike.indexOf(s);
    if (alike.length === 1) return `There is a burnt layer in the mound at {site:${town}}.`;
    return `There are ${COUNT[alike.length] ?? alike.length} burnt layers in the mound at {site:${town}}. This is about the ${ORDINAL[k] ?? `${k}th`} from below.`;
  }

  // -- With reading ---------------------------------------------------------------------------------------------------

  private whoBurned(): Question | undefined {
    const { ch } = this.a;
    const rows: { town: SettlementId; s: Stratum; e: Of<'sack'>; seat: SettlementId; texts: number }[] = [];
    for (const town of this.sites)
      for (const s of this.strata(town)) {
        const e = s.event === undefined ? undefined : ch.event(s.event);
        if (s.kind !== 'destruction' || s.ash <= 0.05 || s.squares < 8 || e?.t !== 'sack' || e.by < 0) continue;
        const seat = ch.capitalOf(e.by, e.year);
        if (seat < 0 || seat === town || !this.sites.includes(seat)) continue;
        const texts = this.sites.reduce((n, t) => n + this.a.of(t).papers.filter((p) => p.plan.events.includes(e.id)).length, 0);
        if (texts > 0) rows.push({ town, s, e, seat, texts });
      }
    rows.sort((p, q) => q.texts - p.texts || p.e.id - q.e.id);
    for (const { town, s, e, seat } of rows.slice(0, 5)) {
      const about = (p: DocPlan): boolean => p.events.includes(e.id);
      const boast = this.a.naming(this.sites, { t: 'settlement', id: town }, (p) => about(p) && p.at !== town, 2);
      // Who writes in the last days of a town knows who is at the gate.
      const enemy: NameRef[] = [{ t: 'polity', id: e.by }, { t: 'settlement', id: seat }, { t: 'person', id: ch.reignAt(e.by, e.year)?.person ?? -1 }, { t: 'people', id: ch.peopleOf(seat, e.year) }];
      const lament = enemy.flatMap((x) => (x.id === -1 ? [] : this.a.naming([town], x, about, 1)))[0];
      const trophy = this.a.of(seat).papers.flatMap((p) => p.finds.filter((f) => this.a.ruins.fate(f.doc).taken === e.id).map((f) => ({ f, p })));
      const burnt = this.layer(town, s, `Burnt over ${s.squares} squares, with arrowheads and with people who were not buried.`);
      const q = this.put(
        'who-burned',
        `${this.which(town, s)} Who burned the town?`,
        `The king who sat at {site:${seat}}`,
        [...this.rivals(e.year, [town, seat]).map((t) => `The king who sat at {site:${t}}`), 'Its own people, who rose against their king', 'Nobody: a hearth and a dry wind', 'A people from outside, who had no towns'],
        true,
        [
          boast.length ? { how: 'The victor says so.', witnesses: [burnt, ...boast.map((x) => this.find(x.find, `${this.title(x.paper)}: ${this.sentence(x.paper, 'event', e.id)}`))] } : undefined,
          lament ? { how: 'Those in the town knew who stood at the gate.', witnesses: [burnt, this.find(lament.find, `${this.title(lament.paper)} from the last days names the enemy.`)] } : undefined,
          trophy.length ? { how: 'What was carried off stands in the house of the victor.', witnesses: [burnt, this.find(trophy[0]!.f, `${this.title(trophy[0]!.p)} made at {site:${town}} lies at {site:${seat}}.`)] } : undefined,
        ],
        boast.length > 0,
      );
      if (q) return q;
    }
    return undefined;
  }

  /** Seats of other kings of the time, for the wrong answers. */
  private rivals(year: number, not: readonly SettlementId[]): SettlementId[] {
    const near = this.seats(year).map((x) => x.town).filter((t) => !not.includes(t));
    const more = this.sites.filter((t) => !not.includes(t) && !near.includes(t) && this.occupation(t, year));
    return [...near, ...more].slice(0, 3);
  }

  /** Two accounts of one event, one of which turns it round. */
  private whichAccount(): Question | undefined {
    const { writers } = this.a.corpus;
    interface Told {
      paper: Paper;
      utt: number;
      truth?: string;
    }
    const told = new Map<EventId, { right: Told[]; wrong: Told[] }>();
    for (const t of this.sites)
      for (const paper of this.a.of(t).papers) {
        if (paper.plan.events.length === 0) continue;
        for (const c of writers.compose(paper.plan).claims) {
          if (c.event === undefined || c.about !== 'event') continue;
          const x = told.get(c.event) ?? { right: [], wrong: [] };
          told.set(c.event, x);
          if (c.honesty === 'true') x.right.push({ paper, utt: c.utt });
          else if (c.honesty === 'false') x.wrong.push({ paper, utt: c.utt, ...(c.truth !== undefined ? { truth: c.truth } : {}) });
        }
      }
    const rank = (e: HEvent): number => (e.t === 'battle' ? 3 : e.t === 'siege' || e.t === 'sack' ? 2 : 1);
    const both = [...told].filter(([k, x]) => ['battle', 'siege', 'sack', 'conquest', 'treaty'].includes(this.a.ch.event(k).t) && x.right.some((r) => x.wrong.some((w) => w.paper.plan.polity !== r.paper.plan.polity)));
    both.sort(([p], [q]) => rank(this.a.ch.event(q)) - rank(this.a.ch.event(p)) || p - q);
    for (const [id, { right, wrong }] of both.slice(0, 6)) {
      const liar = wrong.find((w) => this.shows(w.paper, w.utt));
      const other = right.find((r) => r.paper.plan.polity !== liar?.paper.plan.polity && r.paper.plan.id !== liar?.paper.plan.id && this.shows(r.paper, r.utt));
      if (!liar || !other) continue;
      const e = this.a.ch.event(id);
      const [f, g] = [this.shows(liar.paper, liar.utt)!, this.shows(other.paper, other.utt)!];
      const say = (p: Paper, x: Find): string => `The one from {site:${x.site}}, ${this.title(p)}`;
      const more = right.filter((r) => r.paper !== other.paper && r.paper.plan.polity !== liar.paper.plan.polity).flatMap((r) => this.shows(r.paper, r.utt) ?? []);
      const after = this.aftermath(e);
      const q = this.put(
        'which-list',
        `Two texts tell of the same ${WHAT[e.t] ?? 'thing'}, one found at {site:${f.site}} and one at {site:${g.site}}, and they do not agree. Which of them hides how it went?`,
        say(liar.paper, f),
        [say(other.paper, g), 'Neither: they tell of two different years', 'Both: the truth is in between'],
        true,
        [
          { how: 'The two laid side by side.', witnesses: [this.find(f, writers.compose(liar.paper.plan).english[liar.utt]!), this.find(g, writers.compose(other.paper.plan).english[other.utt]!)] },
          more.length ? { how: 'A third text agrees with the second.', witnesses: more.slice(0, 2).map((x) => this.find(x, 'It tells the same as the second.')) } : undefined,
          after,
        ],
        true,
      );
      if (q) return q;
    }
    return this.boast() ?? this.birdInACage() ?? this.noTempleBefore();
  }

  /** A victory on stone, and under the houses of the same town the ash of the year it was lost in. */
  private boast(): Question | undefined {
    const { writers } = this.a.corpus;
    for (const t of this.sites)
      for (const paper of this.a.of(t).papers) {
        // Only kings boast; a letter that hopes for the best is another matter.
        if (!ROYAL.has(paper.plan.genre)) continue;
        const x = writers.compose(paper.plan);
        for (const c of x.claims) {
          if (c.event === undefined || (c.honesty !== 'false' && c.honesty !== 'omits')) continue;
          const e = this.a.ch.event(c.event);
          if (e.t !== 'battle' && e.t !== 'siege' && e.t !== 'sack') continue;
          const own = paper.plan.at;
          const burnt = this.sites.includes(own)
            ? this.strata(own).find((s) => {
                const b = s.event === undefined ? undefined : this.a.ch.event(s.event);
                return b?.t === 'sack' && b.war === e.war && b.war >= 0 && b.by !== paper.plan.polity && b.year >= e.year && b.year < e.year + 6 && s.ash > 0.05 && s.squares >= 8;
              })
            : undefined;
          if (!burnt) continue;
          const f = this.shows(paper, c.utt);
          if (!f) continue;
          const others = this.a.of(own).papers.filter((p) => p !== paper && p.plan.at === own && p.finds.some((g) => g.stratum === burnt.index && g.site === own && g.burnt));
          const q = this.put(
            'which-list',
            `On ${SUPPORT[paper.plan.support]} found at {site:${f.site}} a king of {site:${own}} tells of a war in which all went well for him. What does he hide?`,
            'That his own town was taken and burned in that war',
            ['That he had begun the war himself, without cause', 'That another king won the war for him', 'That it was fought two hundred years before his time', 'Nothing: the town stood unharmed through his reign'],
            true,
            [
              { how: 'What he says.', witnesses: [this.find(f, x.english[c.utt]!)] },
              { how: 'The town itself.', witnesses: [this.layer(own, burnt, `Burnt over ${burnt.squares} squares in those very years.`), ...(others[0] ? [this.find(this.a.best(others[0]), `${this.title(others[0])}, burnt with the house in which it lay.`)] : [])] },
            ],
          );
          if (q) return q;
        }
      }
    return undefined;
  }

  /** A king who tells of a siege at length, and not that he went home from it: the town itself knows better. */
  private birdInACage(): Question | undefined {
    const { writers } = this.a.corpus;
    for (const t of this.sites)
      for (const paper of this.a.of(t).papers) {
        if (!ROYAL.has(paper.plan.genre)) continue;
        const x = writers.compose(paper.plan);
        const c = x.claims.find((y) => y.honesty === 'omits' && y.event !== undefined && this.a.ch.event(y.event).t === 'siege');
        if (!c) continue;
        const e = this.a.ch.event(c.event!) as Of<'siege'>;
        if (e.taken || !this.sites.includes(e.settlement) || paper.plan.at === e.settlement) continue;
        // The houses of that time go on over the year of the siege, and nothing in them is burnt.
        const s = this.occupation(e.settlement, e.year);
        if (!s || s.from > e.year - 3 || s.to < e.year + 3) continue;
        const f = this.shows(paper, c.utt);
        if (!f) continue;
        const name: NameRef = { t: 'settlement', id: e.settlement };
        const theirs = this.a.of(e.settlement).papers.find((p) => p.plan.at === e.settlement && p.plan.year > e.year && p.plan.year < e.year + 120 && this.a.clear(this.a.best(p)) > 0.4);
        const q = this.put(
          'which-list',
          `On ${SUPPORT[paper.plan.support]} found at {site:${f.site}} a king tells how he laid siege to {site:${e.settlement}}. What does he leave out?`,
          'That the town did not fall, and that he went home',
          ['That he burned the town with everybody in it', 'That the town had opened its gates to him', 'That it was his own town, which had risen against him', 'Nothing: it went as he says'],
          true,
          [
            { how: 'What he says, and what he does not say.', witnesses: [this.find(f, x.english[c.utt]!)] },
            { how: 'The town itself.', witnesses: [this.layer(e.settlement, s, 'The houses of those years, one floor over the other, and no fire.'), ...(theirs && this.a.reads(this.a.best(theirs), name) >= 0 ? [this.find(this.a.best(theirs), `${this.title(theirs)}, written there afterwards.`)] : [])] },
          ],
        );
        if (q) return q;
      }
    return undefined;
  }

  /** A builder who claims to have been the first, over the walls of those who were before him. */
  private noTempleBefore(): Question | undefined {
    const { writers } = this.a.corpus;
    for (const t of this.sites)
      for (const paper of this.a.of(t).papers) {
        if (paper.plan.at !== t || paper.plan.genre !== 'royal-inscription') continue;
        const x = writers.compose(paper.plan);
        const c = x.claims.find((y) => y.honesty === 'false' && y.event !== undefined && this.a.ch.event(y.event).t === 'building');
        if (!c || !this.shows(paper, c.utt)) continue;
        const e = this.a.ch.event(c.event!) as Of<'building'>;
        const m = this.a.ruins.country.mound(t);
        const now = m.stratumOf(e.year);
        const older = this.strata(t).filter((s) => s.kind === 'occupation' && s.to < e.year && m.squaresOf(s.index, 'temple').length > 0);
        if (older.length === 0) continue;
        const f = this.shows(paper, c.utt)!;
        return this.put(
          'which-list',
          `At {site:${t}} a king writes on ${SUPPORT[paper.plan.support]} that there was no temple before his. Is that so?`,
          'No: there was one long before him, on the same ground',
          ['Yes: under his walls is clean earth', 'Yes: before him houses stood there', 'No: he only finished what his father had begun'],
          true,
          [
            { how: 'The older walls.', witnesses: [this.find(f, x.english[c.utt]!), this.layer(t, older.at(-1)!, 'Walls of a temple, long before this king.'), ...(now >= 0 ? [this.layer(t, this.strata(t)[now]!, 'His own building.')] : [])] },
          ],
          true,
        );
      }
    return undefined;
  }

  /** What the ground says about who won: the loser's town burnt soon after. */
  private aftermath(e: HEvent): Way | undefined {
    if (e.t !== 'battle') return undefined;
    for (const t of this.sites)
      for (const s of this.strata(t)) {
        const x = s.event === undefined ? undefined : this.a.ch.event(s.event);
        if (x?.t === 'sack' && x.war === e.war && x.by === e.winner && x.year >= e.year) return { how: 'What came after.', witnesses: [this.layer(t, s, 'The town of the loser was burned in the same war.')] };
      }
    return undefined;
  }

  /** The piece on which a certain sentence can still be read, most of it. */
  private shows(p: Paper, utt: number): Find | undefined {
    const doc = this.a.doc(p.plan.id);
    const v = doc.versions[0];
    if (!v) return undefined;
    const words = new Set(v.words.flatMap((w, i) => (w.utt === utt ? [i] : [])));
    const all = v.lines.reduce((n, l) => n + l.filter((t) => words.has(t.word)).length, 0);
    if (all === 0) return undefined;
    return p.finds.find((f) => this.a.ruins.signs(f).reduce((n, s) => n + (s.version === 0 && words.has(s.token.word) ? s.legible : 0), 0) / all > 0.6);
  }

  private motherTongue(): Question | undefined {
    const { a } = this;
    const by = this.languages();
    const mothers = by.filter((x) => a.ancestor(x.lect, a.mine));
    const best = mothers[0];
    if (!best || best.papers.length < 3) return undefined;
    const others = by.filter((x) => !a.ancestor(x.lect, a.mine));
    const names = this.labels([best, ...others.slice(0, 5)]);
    const truth = names.get(best.lect);
    if (!truth) return undefined;
    const text = best.papers.find((p) => a.clear(a.best(p)) > 0.6);
    if (!text) return undefined;
    const f = a.best(text);
    const year = Math.floor(text.plan.year);
    const words = this.cognates(best.lect, year, a.mine, a.now).slice(0, 6);
    const town = this.sites.find((t) => {
      const own = a.ownName(t);
      return own && own.paper.lects.includes(best.lect);
    });
    return this.put(
      'mother-tongue',
      'Which of the languages in the ground is the mother of the one the last speaker speaks?',
      truth,
      [...[...names].filter(([l]) => l !== best.lect).map(([, n]) => n), 'None of them'],
      true,
      [
        words.length >= 3
          ? { how: 'Everyday words, worn down by the same laws.', witnesses: [this.find(f, `${this.title(text)} in that language, ${a.clear(f) > 0.95 ? 'all its signs' : 'most of its signs'} clear.`), { t: 'word', lect: a.mine, says: `The speaker still has the words for ${words.map((w) => w.concept).join(', ')}.` }] }
          : undefined,
        town !== undefined
          ? { how: 'The name of the town in its own texts and on the map.', witnesses: [this.find(a.ownName(town)!.find, `The name of {site:${town}} as it was written.`), { t: 'name', site: town, says: 'The same name as it is said today.' }] }
          : undefined,
      ],
    );
  }

  /** Languages of the texts in the concession, those with most texts first. */
  private languages(): { lect: LectId; papers: Paper[] }[] {
    const by = new Map<LectId, Paper[]>();
    for (const t of this.sites) for (const p of this.a.of(t).papers) for (const l of new Set(p.lects)) by.set(l, [...(by.get(l) ?? []), p]);
    return [...by].map(([lect, papers]) => ({ lect, papers })).filter((x) => x.papers.length >= 2).sort((p, q) => q.papers.length - p.papers.length || p.lect - q.lect);
  }

  /** A way to speak of languages without naming them: by the town where most of their texts lie. */
  private labels(list: readonly { lect: LectId; papers: Paper[] }[]): Map<LectId, string> {
    const out = new Map<LectId, string>();
    const taken = new Set<string>();
    for (const { lect, papers } of list) {
      const at = new Map<SettlementId, Paper[]>();
      for (const p of papers) at.set(p.finds[0]!.site, [...(at.get(p.finds[0]!.site) ?? []), p]);
      for (const [town, mine] of [...at].sort((p, q) => q[1].length - p[1].length || p[0] - q[0])) {
        const label = this.label(town, mine, (p) => p.lects.includes(lect), 'language');
        if (taken.has(label)) continue;
        taken.add(label);
        out.set(lect, label);
        break;
      }
    }
    return out;
  }

  private label(town: SettlementId, mine: readonly Paper[], is: (p: Paper) => boolean, what: string): string {
    const all = this.a.of(town).papers;
    const others = all.filter((p) => !is(p));
    if (mine.length >= all.length * 0.6) return `The ${what} of most texts at {site:${town}}`;
    const mean = (l: readonly Paper[]): number => l.reduce((n, p) => n + p.plan.year, 0) / Math.max(1, l.length);
    return `The ${what} of the ${mean(mine) < mean(others) ? 'older' : 'younger'} texts at {site:${town}}`;
  }

  /** Basic words that two languages have from the same root and that still look like it, the clearest first. */
  private cognates(p: LectId, year: number, q: LectId, then: number): { concept: string; like: number }[] {
    const [s, t] = [this.a.tongues.speech(p, year), this.a.tongues.speech(q, then)];
    const out: { concept: string; like: number }[] = [];
    for (const id of BASIC) {
      const k = conceptOf(id).id;
      const [x, y] = [s.word(k), t.word(k)];
      if (x < 0 || x !== y) continue;
      const like = similarity(s.form(x), t.form(y));
      if (like > 0.35) out.push({ concept: id, like });
    }
    return out.sort((x, y) => y.like - x.like);
  }

  private kin(): Question | undefined {
    const { history, ch } = this.a;
    const pairs: { a: PersonId; b: PersonId; town: SettlementId; year: number; score: number }[] = [];
    for (const town of this.sites) {
      const named = new Map<PersonId, number>();
      for (const p of this.a.of(town).papers) if (p.plan.voice?.t === 'person') named.set(p.plan.voice.id, (named.get(p.plan.voice.id) ?? 0) + 1);
      for (const polity of history.polities) {
        const { reigns } = polity;
        for (let i = 1; i < reigns.length; i++) {
          const [x, y] = [reigns[i - 1]!, reigns[i]!];
          if (ch.capitalOf(polity.id, y.from) !== town || x.person === y.person) continue;
          const n = Math.min(3, named.get(x.person) ?? 0) + Math.min(3, named.get(y.person) ?? 0);
          // Whoever took a throne has something to hide, and that makes the better question.
          if (named.has(y.person)) pairs.push({ a: x.person, b: y.person, town, year: y.from, score: n + (y.how === 'usurped' ? 1.5 : 0) + (named.has(x.person) ? 2 : 0) });
        }
      }
    }
    pairs.sort((p, q) => q.score - p.score || p.a - q.a);
    for (const { a: x, b: y, town } of pairs.slice(0, 12)) {
      const speaks = (who: PersonId) => (p: DocPlan): boolean => p.voice?.t === 'person' && p.voice.id === who;
      const parents = [history.persons[y]!.father, history.persons[y]!.mother].filter((p) => p >= 0);
      // "I am so and so, son of so and so": whoever says it of himself is believed, unless the first king's name is missing.
      const son = parents.flatMap((p) => this.a.naming(this.sites, { t: 'person', id: p }, speaks(y), 1))[0];
      const older = this.a.naming(this.sites, { t: 'person', id: x }, speaks(x), 1)[0];
      if (!older) continue;
      const claims = this.a.naming(this.sites, { t: 'person', id: x }, speaks(y), 1)[0];
      const erased = this.sites.flatMap((t) => this.a.of(t).papers.flatMap((p) => p.finds.filter((f) => f.erased.some((e) => e.person === x && e.by === y))));
      const truth = this.relation(x, y);
      const lies = claims && this.a.corpus.writers.compose(claims.paper.plan).claims.some((c) => c.about === 'kinship' && c.honesty === 'false');
      if (!son && !(lies && erased.length > 0)) continue;
      const q = this.put(
        'kin',
        `{person:${x}} and after ${history.persons[x]!.sex === 'f' ? 'her' : 'him'} {person:${y}} ruled at {site:${town}}. How were the two related?`,
        truth,
        ['Parent and child', 'Brothers or sisters', 'Not at all: the second took the throne', 'Grandparent and grandchild', 'Cousins, or uncle and nephew'],
        true,
        [
          son ? { how: 'What each says of his own family.', witnesses: [this.find(older.find, `${this.title(older.paper)} of the first.`), this.find(son.find, `${this.title(son.paper)}: ${this.sentence(son.paper, 'kinship')}`)] } : undefined,
          claims && lies ? { how: 'The second calls himself a son of the first, and nobody else does.', witnesses: [this.find(claims.find, this.sentence(claims.paper, 'kinship'))] } : undefined,
          erased.length ? { how: 'The name of the first was hacked out.', witnesses: erased.slice(0, 2).map((f) => this.find(f, 'The name of the first has been chiselled away by the second.')) } : undefined,
        ],
        son !== undefined,
      );
      if (q) return q;
    }
    return undefined;
  }

  /** What a text says about something, in English. */
  private sentence(p: Paper, about: string, event?: EventId): string {
    const x = this.a.corpus.writers.compose(p.plan);
    const c = x.claims.find((k) => k.about === about && (event === undefined || k.event === event));
    return c ? x.english[c.utt]! : `${x.english[0]} ...`;
  }

  private relation(x: PersonId, y: PersonId): string {
    const { persons } = this.a.history;
    const parents = (p: PersonId): PersonId[] => [persons[p]!.father, persons[p]!.mother].filter((q) => q >= 0);
    if (parents(y).includes(x) || parents(x).includes(y)) return 'Parent and child';
    if (parents(x).some((p) => parents(y).includes(p))) return 'Brothers or sisters';
    if (parents(y).some((p) => parents(p).includes(x)) || parents(x).some((p) => parents(p).includes(y))) return 'Grandparent and grandchild';
    const line = (p: PersonId, n: number): PersonId[] => (n === 0 ? [p] : [p, ...parents(p).flatMap((q) => line(q, n - 1))]);
    const far = line(y, 3);
    if (line(x, 3).some((p) => far.includes(p))) return 'Cousins, or uncle and nephew';
    return 'Not at all: the second took the throne';
  }

  private sameGod(): Question | undefined {
    const { deities } = this.a.history;
    const { writers } = this.a.corpus;
    const root = (d: number): number => (deities[d]!.sameAs >= 0 ? deities[d]!.sameAs : d);
    const count = new Map<number, Paper[]>();
    for (const t of this.sites)
      for (const p of this.a.of(t).papers) {
        if (!GODLY.has(p.plan.genre)) continue;
        const said = new Set(namesIn(writers.compose(p.plan).utterances, 'deity'));
        for (const d of said) count.set(d, [...(count.get(d) ?? []), p]);
      }
    const known = [...count].filter(([, p]) => p.length >= 1).sort((p, q) => q[1].length - p[1].length || p[0] - q[0]);
    for (const [d, mine] of known)
      for (const [e, theirs] of known) {
        if (e === d || root(e) !== root(d) || theirs.length > mine.length) continue;
        const both = this.a.naming(this.sites, { t: 'deity', id: e }, (p) => mentions(writers.compose(p).utterances, { t: 'deity', id: d }), 2);
        const one = this.a.naming(this.sites, { t: 'deity', id: d }, (p) => GODLY.has(p.genre), 1);
        const two = this.a.naming(this.sites, { t: 'deity', id: e }, (p) => GODLY.has(p.genre), 1);
        if (!one[0] || !two[0]) continue;
        const holy = theirs.find((p) => p.plan.place === 'temple' && mine.some((m) => m.plan.place === 'temple' && m.plan.at === p.plan.at));
        const inside = (id: number) => (holy ? this.a.naming([holy.plan.at], { t: 'deity', id }, (p) => p.place === 'temple' && p.at === holy.plan.at, 1)[0] : undefined);
        const [g, k] = [inside(d), inside(e)];
        const ground = g && k ? [g, k] : undefined;
        const wrong = known.filter(([x]) => root(x) !== root(d)).map(([x]) => `{god:${x}}`);
        const q = this.put(
          'same-god',
          `At {site:${two[0].find.site}} they gave gifts to {god:${e}}. Which of these did they hold to be the same god?`,
          `{god:${d}}`,
          wrong,
          true,
          [
            both.length ? { how: 'A text gives both names to one god.', witnesses: both.map((x) => this.find(x.find, `${this.title(x.paper)} calls the god by both names.`)) } : undefined,
            ground ? { how: 'The gifts to both lie in one holy place.', witnesses: ground.map((x) => this.find(x.find, `${this.title(x.paper)} from the temple at {site:${x.find.site}}.`)) } : undefined,
            deities[d]!.symbol === deities[e]!.symbol || deities[d]!.domains.some((x) => deities[e]!.domains.includes(x))
              ? { how: 'The same things are said of both.', witnesses: [this.find(one[0].find, `${this.title(one[0].paper)} for the one.`), this.find(two[0].find, `${this.title(two[0].paper)} for the other.`)] }
              : undefined,
          ],
          both.length > 0,
        );
        if (q) return q;
      }
    return undefined;
  }

  /** Years from what the sky did, or from kings who wrote to each other. */
  private when(): Question | undefined {
    const { ch, now } = this.a;
    for (const t of this.sites)
      for (const p of this.a.of(t).papers) {
        const id = p.plan.events.find((x) => ch.event(x).t === 'eclipse' && Math.abs(ch.event(x).year - p.plan.year) < 3);
        if (id === undefined || this.a.clear(this.a.best(p)) < 0.6) continue;
        const e = ch.event(id);
        const f = this.a.best(p);
        const s = this.strata(f.site)[f.stratum]!;
        const polity = ch.stateOf(p.plan.at, e.year);
        const king = polity >= 0 ? ch.reignAt(polity, e.year)?.person : undefined;
        const span = 150;
        const at = Math.floor((now - e.year) / span) * span;
        const say = (from: number): string => `${from} to ${from + span} years ago`;
        // Six spans one after the other, and the right one at any place among them.
        const earlier = [0, 1, 2, 3, 4, 5].filter((k) => at - k * span >= 1500);
        const first = at - this.rng.fork('place', 'when').int(Math.max(1, earlier.length)) * span;
        const spans = [0, 1, 2, 3, 4, 5].map((k) => say(first + k * span));
        const beside = king === undefined ? [] : this.a.naming(this.sites, { t: 'person', id: king }, (x) => x.id !== p.plan.id, 1);
        // Without a layer of its own a text is dated by its hand: signs of the same shapes, out of houses with pots in them.
        const housed = s.kind === 'occupation' || s.kind === 'destruction';
        const hand = this.sites.flatMap((x) => this.a.of(x).papers).find((x) => x !== p && x.scripts[0] === p.scripts[0] && Math.abs(x.plan.year - p.plan.year) < 60 && this.a.best(x).displaced === 'no' && ['occupation', 'destruction'].includes(this.strata(this.a.best(x).site)[this.a.best(x).stratum]!.kind) && this.a.clear(this.a.best(x)) > 0.6);
        const beneath = hand ? this.strata(this.a.best(hand).site)[this.a.best(hand).stratum]! : undefined;
        const q = this.put(
          'when',
          `The sun or the moon went dark over {site:${p.plan.at}}, and somebody wrote it down${king === undefined ? '' : ` when {person:${king}} was king`}. How long ago was that?`,
          say(at),
          spans,
          true,
          [
            { how: 'The darkness itself, which can be reckoned back.', witnesses: [this.find(f, this.sentence(p, 'date') || `${this.title(p)} tells of it.`)] },
            housed ? { how: 'The pottery of its layer.', witnesses: [this.layer(f.site, s, 'The layer in which it lay.')] } : undefined,
            hand && beneath ? { how: 'The shapes of its signs.', witnesses: [this.find(this.a.best(hand), `${this.title(hand)} in the same hand of the time.`), this.layer(this.a.best(hand).site, beneath, 'The layer in which that one lay, with its pots.')] } : undefined,
            beside[0] ? { how: 'The kings before and after.', witnesses: [this.find(beside[0].find, `${this.title(beside[0].paper)} names the same king.`)] } : undefined,
          ],
          false,
          spans,
        );
        if (q) return q;
      }
    return undefined;
  }

  // -- Without reading ------------------------------------------------------------------------------------------------

  /** Peoples whose own pots are found in a layer. */
  private potters(s: Stratum): Map<CommId, number> {
    const out = new Map<CommId, number>();
    for (const w of s.wares) {
      const { comm } = this.a.ruins.ware(w.ware);
      out.set(comm, (out.get(comm) ?? 0) + w.share);
    }
    return out;
  }

  private whoBefore(): Question | undefined {
    const rows: { town: SettlementId; low: Stratum; high: Stratum; there: SettlementId; same: Stratum; comm: CommId; score: number }[] = [];
    for (const town of this.sites) {
      const lived = this.strata(town).filter((s) => s.kind === 'occupation' && s.squares >= 6 && s.people >= 0);
      const high = lived[0];
      const low = lived.findLast((s) => s.people !== high?.people);
      if (!high || !low) continue;
      const mine = this.potters(low).get(low.people) ?? 0;
      if (mine < 0.4 || (this.potters(high).get(low.people) ?? 0) > 0.25) continue;
      for (const there of this.sites) {
        if (there === town) continue;
        for (const same of this.strata(there)) {
          if (same.kind !== 'occupation' || same.people !== low.people || same.squares < 6) continue;
          const shared = same.wares.reduce((n, w) => n + Math.min(w.share, low.wares.find((x) => x.ware === w.ware)?.share ?? 0), 0);
          if (shared > 0.25) rows.push({ town, low, high, there, same, comm: low.people, score: shared });
        }
      }
    }
    rows.sort((p, q) => q.score - p.score || p.town - q.town);
    for (const { town, low, there, same, comm } of rows) {
      const year = (low.from + low.to) / 2;
      const others = this.sites.filter((t) => {
        const s = t === town || t === there ? undefined : this.occupation(t, year);
        return s !== undefined && s.people !== comm && s.people >= 0;
      });
      const seed = this.a.history.settlements[town]!.name;
      const kin = this.sites.find((t) => t !== town && this.a.history.settlements[t]!.name.by === seed.by);
      const q = this.put(
        'who-before',
        `Another people lived at {site:${town}} before the one whose pots lie in its upper layers. Who were they?`,
        `The people who lived at {site:${there}} in those days`,
        [...others.slice(0, 3).map((t) => `The people who lived at {site:${t}} in those days`), 'The same people as later, before they changed their pots', 'A people of whom there is no trace anywhere else'],
        false,
        [
          { how: 'Their pots.', witnesses: [this.layer(town, low, `${this.pots(low, comm)} in the lower layers.`), this.layer(there, same, 'The same pots, in the same shares, at the same time.')] },
          seed.by === comm ? { how: 'The name they gave the town.', witnesses: [{ t: 'name', site: town, says: 'The name is older than the people of the upper layers, in whose language it means nothing.' }, ...(kin !== undefined ? [{ t: 'name' as const, site: kin, says: 'A name from the same language.' }] : [])] } : undefined,
        ],
        true,
      );
      if (q) return q;
    }
    return undefined;
  }

  /** The commonest pot of a people in a layer, in words. */
  private pots(s: Stratum, comm: CommId): string {
    const w = s.wares.map((x) => this.a.ruins.ware(x.ware)).find((x) => x.comm === comm)!;
    return upper(potsOf(w));
  }

  private scriptOrigin(): Question | undefined {
    const { a } = this;
    const by = new Map<ScriptId, Paper[]>();
    for (const t of this.sites) for (const p of a.of(t).papers) for (const s of new Set(p.scripts)) by.set(s, [...(by.get(s) ?? []), p]);
    const list = [...by].sort((p, q) => q[1].length - p[1].length || p[0] - q[0]);
    for (const [child, papers] of list) {
      const { parent } = a.scripts.scripts[child]!;
      const old = parent < 0 ? undefined : by.get(parent);
      if (!old) continue;
      const names = new Map<ScriptId, string>();
      const taken = new Set<string>();
      for (const [s, mine] of [[child, papers] as const, [parent as ScriptId, old] as const, ...list]) {
        if (names.has(s)) continue;
        const at = new Map<SettlementId, Paper[]>();
        for (const p of mine) at.set(p.finds[0]!.site, [...(at.get(p.finds[0]!.site) ?? []), p]);
        for (const [town, here] of [...at].sort((p, q) => q[1].length - p[1].length || p[0] - q[0])) {
          const label = this.label(town, here, (p) => p.scripts.includes(s), 'script');
          if (taken.has(label)) continue;
          taken.add(label);
          names.set(s, label);
          break;
        }
      }
      if (!names.has(child) || !names.has(parent as ScriptId)) continue;
      // Early texts in the daughter beside texts of the mother from the time she was copied.
      const born = a.scripts.scripts[child]!.born;
      const near = (l: readonly Paper[]): Paper[] => [...l].sort((p, q) => Math.abs(p.plan.year - born) - Math.abs(q.plan.year - born) || p.plan.id - q.plan.id).slice(0, 8);
      const first = this.richest(near(papers));
      const second = this.richest(near(old));
      if (!first || !second) continue;
      const shared = [...first.signs].filter((x) => second.signs.has(this.motherOf(x, parent as ScriptId)));
      if (shared.length < 4) continue;
      const oldest = [...old].sort((p, q) => p.plan.year - q.plan.year)[0]!;
      const f = a.best(oldest);
      return this.put(
        'script-origin',
        `${names.get(child)!.replace(/^The/, 'Where does the').replace(/ at /, ' at ')} come from?`,
        `From ${lower(names.get(parent as ScriptId)!)}`,
        [...[...names].filter(([s]) => s !== child && s !== parent).slice(0, 3).map(([, n]) => `From ${lower(n)}`), 'It was thought out there, by people who had seen no other', 'From a script of which nothing is left in this country'],
        false,
        [
          { how: 'The signs laid beside each other.', witnesses: [this.find(first.find, `${COUNT[shared.length] ?? shared.length} of the signs on it have their like on the other.`), this.find(second.find, 'The older shapes of the same signs.')] },
          oldest.plan.year < Math.min(...papers.map((p) => p.plan.year)) ? { how: 'Which of the two is older in the ground.', witnesses: [this.find(f, 'Older than any text in the other script.'), this.layer(f.site, this.strata(f.site)[f.stratum]!, 'The layer it comes from.')] } : undefined,
        ],
        true,
      );
    }
    return undefined;
  }

  /** The sign of the mother script that a sign was made from. */
  private motherOf(id: SignId, parent: ScriptId): SignId {
    let x = id;
    for (let k = 0; k < 6; k++) {
      const s = this.a.scripts.sign(x);
      if (s.script === parent) return x;
      if (s.origin.t !== 'borrowed' && s.origin.t !== 'modified') return -1;
      x = s.origin.of;
    }
    return -1;
  }

  /** Of some papers the piece that shows the greatest number of different signs. */
  private richest(papers: readonly Paper[]): { find: Find; signs: Set<SignId> } | undefined {
    let best: { find: Find; signs: Set<SignId> } | undefined;
    for (const p of papers) {
      const find = p.finds.reduce((x, y) => (y.wear + 0.2 * y.parts < x.wear + 0.2 * x.parts ? y : x));
      const signs = new Set(this.a.ruins.signs(find).filter((s) => s.legible > 0.6).map((s) => s.token.sign));
      if (!best || signs.size > best.signs.size) best = { find, signs };
    }
    return best;
  }

  private related(): Question | undefined {
    const { a } = this;
    const list = [{ lect: a.mine, year: a.now, lost: a.now }, ...this.notebooks];
    const rows: { p: (typeof list)[number]; q: (typeof list)[number]; ago: number; words: { concept: string; like: number }[]; score: number }[] = [];
    list.forEach((p, i) =>
      list.slice(i + 1).forEach((q) => {
        const parted = a.parted(p.lect, q.lect);
        const words = parted < 0 ? [] : this.cognates(p.lect, p.year, q.lect, q.year);
        const ago = parted < 0 ? -1 : a.now - parted;
        // Neither at a glance nor beyond hope.
        rows.push({ p, q, ago, words, score: parted < 0 ? 0.3 : words.length < 4 ? 0 : 1 - Math.abs(words.length - 14) / 40 });
      }),
    );
    rows.sort((x, y) => y.score - x.score || x.q.lect - y.q.lect);
    const best = rows[0];
    if (!best || best.score <= 0) return undefined;
    const { p, q, ago, words } = best;
    // By the numbers that they have on the desk.
    const book = (l: LectId): string => `notebook ${this.notebooks.findIndex((n) => n.lect === l) + 1}`;
    const name = (l: LectId): string => `the language of ${l === a.mine ? 'the last speaker' : book(l)}`;
    const from = (l: LectId): string => (l === a.mine ? 'as the last speaker says them' : `in ${book(l)}`);
    const spans = [1000, 2500, 4000, 6000];
    const near = spans.reduce((x, y) => (Math.abs(y - ago) < Math.abs(x - ago) ? y : x));
    const say = (y: number): string => `Yes, and they were one about ${y} years ago`;
    const answers = [...spans.map(say), 'No: what they share they have borrowed, or it is chance'];
    // Older stages of either in the ground stand closer to each other than what is left of them today.
    const older = this.languages().filter((x) => a.ancestor(x.lect, p.lect) || a.ancestor(x.lect, q.lect)).flatMap((x) => x.papers.slice(0, 6));
    const text = older.find((x) => a.clear(a.best(x)) > 0.6);
    return this.put(
      'related',
      `${upper(name(p.lect))} and ${name(q.lect)}: are they related, and since when have they gone their own ways?`,
      ago < 0 ? answers.at(-1)! : say(near),
      answers,
      false,
      [
        ago < 0
          ? { how: 'The common words, one beside the other: no sound of the one answers to a sound of the other.', witnesses: [p, q].map((x) => ({ t: 'word' as const, lect: x.lect, says: `The words for body, kin and numbers ${from(x.lect)}.` })) }
          : { how: 'The common words, one beside the other.', witnesses: [p, q].map((x) => ({ t: 'word' as const, lect: x.lect, says: `The words for ${words.slice(0, 7).map((w) => w.concept).join(', ')} ${from(x.lect)}.` })) },
        text ? { how: 'An older stage in the ground.', witnesses: [this.find(a.best(text), `${this.title(text)} in a language from which one of them comes.`)] } : undefined,
      ],
      true,
      answers,
    );
  }

  private whereFrom(): Question | undefined {
    const rows: { town: SettlementId; s: Stratum; there: SettlementId; same: Stratum; ware: number; score: number }[] = [];
    for (const town of this.sites)
      for (const s of this.strata(town)) {
        if (s.kind !== 'occupation' || s.squares < 8 || s.people < 0) continue;
        for (const w of s.wares) {
          const ware = this.a.ruins.ware(w.ware);
          if (ware.comm === s.people || !ware.fine || w.share < 0.03 || w.share > 0.2) continue;
          for (const there of this.sites) {
            if (there === town) continue;
            const same = this.strata(there).find((x) => x.kind === 'occupation' && x.people === ware.comm && x.from <= s.to && x.to >= s.from && (x.wares.find((y) => y.ware === w.ware)?.share ?? 0) > 0.12);
            if (same) rows.push({ town, s, there, same, ware: w.ware, score: w.share + (this.a.history.settlements[town]!.quarters.some((q) => q.home === there && q.from < s.to && q.to > s.from) ? 0.3 : 0) });
          }
        }
      }
    rows.sort((p, q) => q.score - p.score || p.town - q.town || p.s.index - q.s.index);
    for (const { town, s, there, same, ware } of rows.slice(0, 5)) {
      const w = this.a.ruins.ware(ware);
      const year = (Math.max(s.from, same.from) + Math.min(s.to, same.to)) / 2;
      const guests = this.a.history.settlements[town]!.quarters.some((q) => q.home === there && q.from < s.to && q.to > s.from);
      const others = this.sites.filter((t) => t !== town && t !== there && (this.occupation(t, year)?.wares.find((x) => x.ware === ware)?.share ?? 0) < 0.05 && this.occupation(t, year));
      const letters = this.a.of(town).papers.find((p) => p.plan.year >= s.from - 100 && p.plan.year <= s.to + 100 && (p.plan.genre === 'letter-merchant' || p.plan.genre === 'receipt') && mentions(this.a.corpus.writers.compose(p.plan).utterances, { t: 'settlement', id: there }));
      const what = potsOf(w);
      const q = this.put(
        'where-from',
        `At {site:${town}} some of the good pots are ${what}, which nobody made there. Where did they come from?`,
        `From {site:${there}}`,
        [...others.slice(0, 4).map((t) => `From {site:${t}}`), 'From beyond the country on the map'],
        false,
        [
          { how: 'Where such pots are common.', witnesses: [this.layer(town, s, `A few ${what} among many others.`), this.layer(there, same, 'The same pots, in every house.')] },
          guests ? { how: 'Who brought them.', witnesses: [this.layer(town, s, `A quarter of merchants whose kitchens are those of {site:${there}}.`)] } : undefined,
          letters ? { how: 'Letters and accounts.', witnesses: [this.find(this.a.best(letters), `${this.title(letters)} speaks of {site:${there}}.`)] } : undefined,
        ],
        true,
      );
      if (q) return q;
    }
    return undefined;
  }

  private theEnd(): Question | undefined {
    const { history, ch } = this.a;
    const { doom } = history;
    const witnesses: Witness[] = [];
    const last: Witness[] = [];
    const list = this.sites.map((t) => ({ t, site: this.a.of(t).site })).filter((x) => x.site.left > doom.from - 60).sort((p, q) => q.site.area - p.site.area || p.t - q.t);
    for (const { t, site } of list) {
      const top = site.strata.find((s) => s.kind === 'abandonment') ?? site.strata.find((s) => s.kind === 'occupation');
      if (!top || witnesses.length >= 4) continue;
      const e = ch.eventsOfTown(t).findLast((x): x is Of<'abandonment'> => x.t === 'abandonment');
      witnesses.push(this.layer(t, top, LEFT[e?.why ?? 'decline']));
      const papers = this.a.of(t).papers.filter((p) => p.plan.year > doom.from - 150).sort((p, q) => q.plan.year - p.plan.year);
      const p = papers.find((x) => this.a.best(x).displaced !== 'fallen') ?? papers[0];
      if (p && last.length < 2) last.push(this.find(this.a.best(p), `${this.title(p)}, among the last things written at {site:${t}}.`));
    }
    const words = DOOM[doom.kind];
    return this.put(
      'the-end',
      'Why were the towns given up in the end?',
      words,
      this.rng.fork('dooms').shuffle(Object.values(DOOM).filter((x) => x !== words)).slice(0, 4),
      false,
      [
        witnesses.length >= 3 ? { how: 'The last floors of several towns.', witnesses } : undefined,
        last.length > 0 ? { how: 'The last texts.', witnesses: last } : undefined,
      ],
      true,
    );
  }
}

const upper = (s: string): string => s[0]!.toUpperCase() + s.slice(1);
const lower = (s: string): string => s[0]!.toLowerCase() + s.slice(1);
const article = (s: string): string => `${/^[aeiou]/.test(s) ? 'an' : 'a'} ${s}`;
const ROYAL = new Set<DocPlan['genre']>(['royal-inscription', 'annals', 'king-list']);
/** White painted jugs with bands. */
const potsOf = (w: Ware): string => `${w.colour} ${w.finish === 'plain' ? '' : `${w.finish} `}${w.shape}${/(sh|ch|s)$/.test(w.shape) ? 'es' : 's'}${w.motif ? ` with ${w.motif}` : ''}`;
const GODLY = new Set<DocPlan['genre']>(['dedication', 'hymn', 'prayer', 'myth', 'curse', 'royal-inscription']);

/** Everybody of a kind who is named in a text. */
function namesIn(x: unknown, t: NameRef['t'], out: number[] = []): number[] {
  if (typeof x !== 'object' || x === null) return out;
  if (Array.isArray(x)) for (const y of x) namesIn(y, t, out);
  else {
    const o = x as Record<string, unknown>;
    if (o['t'] === t && typeof o['id'] === 'number') out.push(o['id']);
    for (const k in o) if (typeof o[k] === 'object') namesIn(o[k], t, out);
  }
  return out;
}

const KIND: Partial<Record<DocPlan['genre'], string>> = {
  'ration-list': 'list of rations', 'letter-royal': 'letter to a king', 'letter-private': 'private letter', 'letter-merchant': "merchant's letter", 'king-list': 'list of kings', 'royal-inscription': "king's inscription", law: 'text of laws', boundary: 'boundary text', school: 'school text', omen: 'text about omens', label: 'label', 'last-word': 'last message', annals: 'chronicle', recipe: 'recipe',
};
/** A kind of text with its article: "a list of kings". */
export const aText = (genre: DocPlan['genre']): string => article(KIND[genre] ?? genre);
const SUPPORT: Partial<Record<DocPlan['support'], string>> = {
  tablet: 'a clay tablet', cylinder: 'a clay cylinder', potsherd: 'a potsherd', vessel: 'a vessel', stela: 'a stela', wall: 'a building stone', rock: 'a rock', statue: 'a statue', seal: 'a seal', bronze: 'a bronze', lead: 'a strip of lead', bone: 'a bone', wood: 'a board', papyrus: 'papyrus', skin: 'a skin', leaf: 'a leaf', coin: 'a coin', ring: 'a ring',
};
const WHAT: Partial<Record<HEvent['t'], string>> = { battle: 'battle', siege: 'siege', sack: 'fall of a town', war: 'war', conquest: 'conquest', building: 'building', treaty: 'treaty' };

const DOOM: Record<Assay['history']['doom']['kind'], string> = {
  plague: 'A sickness went from town to town',
  drought: 'The rain stayed away for a lifetime',
  winter: 'The sun was dim and nothing ripened',
  empire: 'One king took them all, and nobody could hold what he had taken',
  'sea-peoples': 'Strangers came from the sea and burned them one after the other',
  silting: 'The fields turned to salt and the canals to mud',
  'slow-forgetting': 'Nothing befell them: from one generation to the next fewer stayed, and fewer could write',
};
const LEFT: Record<Of<'abandonment'>['why'], string> = {
  war: 'Burned, and nobody came back.',
  famine: 'Empty jars and swept bins; nobody came back.',
  plague: 'The dead lie in their beds, and the pots stand on the hearths.',
  silt: 'Salt in the last floors and mud in the canals.',
  flood: 'River mud over the last floors.',
  quake: 'The roofs came down on the last floors.',
  eruption: 'Ash over the last floors.',
  decline: 'Swept rooms, blocked doors, a worn quern left behind: people packed and went, a house at a time.',
};
