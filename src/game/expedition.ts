/**
 * A game: a table and a list of actions. `do` refuses with a plain reason or changes the state and says what happened. The same
 * actions on the same table give the same game, whenever and wherever they are played.
 */
import { emptyNotebook, Student } from '../desk/index.ts';
import type { ObjectSpec } from '../view/tablet/types.ts';
import { aloud, askFor, unpack, writeDown } from './winter.ts';
import { allNight, jotDown, nightwork, notebookOf, search, study, write, type Desk, type Nightwork } from './autumn.ts';
import { Cabinet } from './cabinet.ts';
import { OUTSIDE, refusal, send, spending, week } from './dig.ts';
import { deskView } from './deskview.ts';
import { relink } from './layers.ts';
import { reveal, tally, type Tally } from './end.ts';
import { EARLIEST_END, EVENINGS, FOURTH_TEAM, MOST_ON_ORDER, TEAMS, WEEKS, YEARS } from './rules.ts';
import { photograph, sceneView, viewOf } from './seen.ts';
import { letters, rivalLetter } from './letters.ts';
import { publish } from './spring.ts';
import { fresh, idle, type State } from './state.ts';
import type { Table } from './table.ts';
import { VERSION, type Action, type DeskView, type Errand, type Found, type News, type Outcome, type Reveal, type Saved, type View } from './types.ts';

/** After so many actions the state is put aside, so that going back does not mean playing everything again. */
const EVERY = 25;

export class Expedition {
  private state: State;
  private readonly actions: Action[] = [];
  private readonly snapshots: { at: number; state: State }[] = [];
  private readonly cabinet: Cabinet;
  private seen: View | undefined;
  private laid: DeskView | undefined;
  private told: Reveal | undefined;

  /** Plays what is in the list. An action that is refused (a save of an older version, a world that has changed) is left out and counted. */
  constructor(
    readonly table: Table,
    actions: readonly Action[] = [],
  ) {
    this.cabinet = new Cabinet(table);
    this.state = begin(table);
    for (const a of actions) if (!this.do(a).ok) this.lost++;
  }

  /** Actions of the save that could not be played. */
  lost = 0;

  do(a: Action): Outcome {
    if (this.actions.length % EVERY === 0 && this.snapshots.at(-1)?.at !== this.actions.length) this.snapshots.push({ at: this.actions.length, state: this.state });
    // Operations at the desk are told apart by identity, so that the cabinet knows which it has done: they are not copied.
    const next: State = { ...structuredClone({ ...this.state, desk: [] }), desk: this.state.desk.slice() };
    const news: News[] = [];
    const why = this.apply(next, a, news);
    if (why !== undefined) return { ok: false, why };
    this.state = next;
    this.actions.push(a);
    this.seen = undefined;
    this.laid = undefined;
    return { ok: true, news };
  }

  /** Takes the last action back. Only at the desk: what is dug is dug, and what is said is said. */
  undo(): Outcome {
    const last = this.actions.at(-1);
    if (!last || !AT_THE_DESK.has(last.t)) return { ok: false, why: 'That cannot be taken back.' };
    const at = this.actions.length - 1;
    while (this.snapshots.at(-1)!.at > at) this.snapshots.pop();
    const from = this.snapshots.at(-1)!;
    const again = this.actions.slice(from.at, at);
    this.state = from.state;
    this.actions.length = from.at;
    for (const a of again) this.do(a);
    this.seen = undefined;
    this.laid = undefined;
    return { ok: true, news: [] };
  }

  get view(): View {
    return (this.seen ??= viewOf(this.table, this.state));
  }

  get desk(): DeskView {
    return (this.laid ??= deskView(this.state, this.cabinet.at(this.state)));
  }

  /**
   * Work that can be done before anybody asks: draws one piece that nobody has drawn yet, and says whether there was one. The first
   * pieces in a script take up to two seconds each, so whoever runs the engine should call this when nothing else is to do.
   */
  prepare(): boolean {
    return this.cabinet.drawer.ahead(this.state.pieces.map((p) => p.find));
  }

  photograph(piece: number): ObjectSpec | undefined {
    return this.state.pieces[piece] ? photograph(this.table, this.state, piece) : undefined;
  }

  save(): Saved {
    return { version: VERSION, seed: this.table.seed, actions: this.actions.slice() };
  }

  /** Only after the last action. */
  reveal(): Reveal {
    if (this.state.season !== 'over') throw new Error('The game is not over');
    return (this.told ??= reveal(this.table, this.state, this.cabinet.at(this.state)));
  }

  /** How the game stands against the truth. For measuring the balance (`play --truth`) and for tests, never for a player. */
  tally(): Tally {
    return tally(this.table, this.state, this.cabinet.at(this.state));
  }

  /** The student's night of work on a script: up to a minute, and changes nothing. The answer goes into `{ t: 'student', task: 'try', found }`. */
  study(script: number): Found {
    return allNight(this.night({ script }));
  }

  /** What somebody else has to work out, as long: the answer goes into `{ t: 'post', found }`. */
  errand(errand: Errand): Found {
    return allNight(this.night({ errand }));
  }

  /** The same in parts, for whoever can make several runs at once. It is about the desk as it lies now, whatever is done in the meantime. */
  night(on: { script: number } | { errand: Errand }): Nightwork {
    const d = this.cabinet.at(this.state);
    if ('script' in on) return search(this.state, d, on.script, `${this.table.seed} ${this.state.year}`);
    // The rival has what was printed: the values, as something to start from, and part of the texts. And more courage.
    const { values, pairs = [] } = notebookOf(this.state), n = { ...emptyNotebook(), values, pairs };
    return nightwork(new Student(d.evidence, d.signs, on.errand.script, { seed: `${this.table.seed} rival ${this.state.year}`, share: 0.7, courage: 0.15 }), n);
  }

  private apply(s: State, a: Action, news: News[]): string | undefined {
    const t = this.table;
    const desk = (): Desk => this.cabinet.at(s);
    if (s.season === 'over') return 'It is over.';
    if (s.season === 'answers' && a.t !== 'answer' && a.t !== 'aloud' && a.t !== 'close') return 'The digging is done. What is left are the answers.';
    switch (a.t) {
      case 'send': {
        if (s.season !== 'summer') return 'One digs in summer.';
        const square = a.square ?? -1;
        const to = a.to ?? { t: 'ground' as const };
        const why = refusal(t, s, a.team, a.mound, a.how, a.square, to);
        if (why) return why;
        const then = a.then ?? [];
        if (then.length > MOST_ON_ORDER) return `More than ${MOST_ON_ORDER} squares nobody keeps in his head.`;
        if (then.some((q) => !(q >= 0) || refusal(t, s, a.team, a.mound, a.how, q, { t: 'ground' }) === OUTSIDE)) return OUTSIDE;
        send(t, s, a.team, a.mound, a.how, square, to, then);
        return undefined;
      }
      case 'down': {
        const team = s.teams[a.team];
        if (s.season !== 'summer' || !team || team.square < 0) return 'That team is not digging.';
        const why = refusal(t, s, a.team, team.mound, team.how, team.square, a.to);
        if (why) return why;
        Object.assign(team, { to: a.to, busy: true, then: [] });
        return undefined;
      }
      case 'stop': {
        const team = s.teams[a.team];
        if (s.season !== 'summer' || !team?.busy) return 'That team is not at work.';
        Object.assign(team, { busy: false, then: [], left: 0 });
        return undefined;
      }
      case 'week':
        if (s.season !== 'summer') return 'One digs in summer.';
        if (spending(s) > s.money) return `There is money for ${s.money} team-weeks. Send somebody home.`;
        news.push(...week(t, s));
        if (s.week >= WEEKS) this.on(s, news, desk);
        return undefined;
      case 'relink':
        return relink(s, a.context, a.layer);
      case 'call': {
        const l = s.layers[a.layer];
        if (!l) return 'There is no such layer.';
        if (a.name.trim() === '') delete l.name;
        else l.name = a.name.trim().slice(0, 60);
        return undefined;
      }
      case 'student': {
        if (s.season === 'summer') return 'In summer the student is at the dig.';
        const why = study(t, s, desk(), this.cabinet.drawer, a.task, a.script, a.found);
        if (!why) news.push({ t: 'student', report: s.reports.length - 1 });
        return why;
      }
      case 'jot':
        return jotDown(s, desk(), a.report);
      case 'evening': {
        if (s.season !== 'winter') return 'One visits in winter.';
        if (s.gone) return 'There is nobody to visit.';
        if (s.evening >= EVENINGS) return 'The winter is over.';
        const asked = askFor(t, s, desk, a.asked);
        if (typeof asked === 'string') return asked;
        const when = { year: s.year, evening: s.evening };
        const scene = t.speaker.evening(s.evenings.map((e) => e.evening), asked, when);
        s.evenings.push({ evening: { when, asked }, asked: a.asked, scene });
        writeDown(t, s, scene.told.words, a.asked.t === 'words' ? a.asked.topic : undefined);
        writeDown(t, s, (scene.told.within ?? []).map((w) => ({ ...w, note: scene.told.story ? 'out of the story' : 'out of a sentence' })));
        news.push({ t: 'scene', scene: sceneView(scene), when });
        s.evening++;
        this.look(s, news);
        return undefined;
      }
      case 'publish':
        if (s.season !== 'spring') return 'One publishes in spring.';
        return publish(t, s, desk, a.what);
      case 'post': {
        if (!s.rival) return 'Nobody owes us a letter.';
        s.letters.push(rivalLetter(s, desk(), a.found));
        s.rival = undefined;
        news.push({ t: 'letter', letter: s.letters.length - 1 });
        return undefined;
      }
      case 'next':
        if (s.season === 'answers') return 'There is no other season.';
        this.on(s, news, desk);
        return undefined;
      case 'finish':
        if (s.season !== 'spring') return 'One can only end it in spring, when the letters are written.';
        if (s.year < EARLIEST_END) return `The Institute has paid for ${EARLIEST_END} years.`;
        this.post(s, news, desk, true);
        s.season = 'answers';
        news.push({ t: 'season', year: s.year, season: 'answers' });
        return undefined;
      case 'answer': {
        const q = t.chosen.questions[a.question];
        if (s.season !== 'answers') return 'The answers are given at the end.';
        if (!q || a.chances.length !== q.options.length || a.chances.some((x) => !(x >= 0))) return 'Every answer needs its chance.';
        const sum = a.chances.reduce((x, y) => x + y, 0);
        if (!(sum > 0)) return 'One of them it must have been.';
        s.chances[a.question] = a.chances.map((x) => x / sum);
        return undefined;
      }
      case 'aloud':
        if (s.season !== 'answers') return 'The last text is read at the end.';
        if (!aloud(s, desk(), a.piece, a.block)) return 'That text is not on the desk.';
        s.aloud = { piece: a.piece, block: a.block };
        return undefined;
      case 'close':
        if (s.season !== 'answers') return 'It is not the end yet.';
        s.season = 'over';
        news.push({ t: 'season', year: s.year, season: 'over' });
        return undefined;
      default:
        return write(t, s, desk, this.cabinet.drawer, a);
    }
  }

  /** The next season begins. */
  private on(s: State, news: News[], desk: () => Desk): void {
    switch (s.season) {
      case 'summer':
        s.season = 'autumn';
        s.teams = s.teams.slice(0, TEAMS).map((x) => idle(x.team));
        // The boxes are unpacked and drawn.
        if (s.pieces.length > s.desk.reduce((n, op) => (op.t === 'arrive' ? op.pieces : n), 0)) s.desk.push({ t: 'arrive', pieces: s.pieces.length });
        break;
      case 'autumn':
        s.season = 'winter';
        s.evening = 0;
        news.push({ t: 'season', year: s.year, season: 'winter' });
        this.look(s, news);
        return;
      case 'winter':
        s.season = 'spring';
        if (s.gone?.year === s.year) unpack(this.table, s);
        break;
      case 'spring': {
        this.post(s, news, desk, s.year >= YEARS);
        if (s.year >= YEARS) s.season = 'answers';
        else {
          s.season = 'summer';
          s.year++;
          s.week = 0;
          s.evening = 0;
          s.worked = 0;
          s.teams = Array.from({ length: s.money >= FOURTH_TEAM ? TEAMS + 1 : TEAMS }, (_, i) => idle(i));
        }
        break;
      }
      default:
        return;
    }
    news.push({ t: 'season', year: s.year, season: s.season });
  }

  /** The letters of a spring, the last ones when no summer follows. */
  private post(s: State, news: News[], desk: () => Desk, last: boolean): void {
    const had = s.letters.length;
    letters(this.table, s, desk, last);
    for (let i = had; i < s.letters.length; i++) news.push({ t: 'letter', letter: i });
  }

  /** Whether there is still somebody to visit. Nobody says so before one stands at the door. */
  private look(s: State, news: News[]): void {
    const when = { year: s.year, evening: s.evening };
    if (s.gone || s.evening >= EVENINGS || this.table.speaker.alive(when)) return;
    s.gone = when;
    news.push({ t: 'scene', scene: sceneView(this.table.speaker.passing(s.evenings.map((e) => e.evening), when)), when });
  }
}

const AT_THE_DESK: ReadonlySet<Action['t']> = new Set(['value', 'meaning', 'ending', 'equate', 'unequate', 'laws', 'join', 'part', 'merge', 'split', 'pair', 'unpair', 'fact', 'unfact', 'jot', 'relink', 'call', 'answer', 'aloud']);

/** The first morning: the map, the notebooks, the names. */
function begin(t: Table): State {
  const s = fresh(t);
  // Sherds of a day's walk lie on the table; the wares on them have their first numbers.
  for (const m of t.mounds) for (const w of m.at.surface.wares.slice(0, 4)) if (!s.wares.includes(w.ware)) s.wares.push(w.ware);
  const now = t.world.history.options.presentYear;
  t.chosen.notebooks.forEach((n, k) => {
    const km = Math.round(t.assay.ch.km(n.cell, t.assay.home));
    s.sources.push({ kind: 'notebook', title: `Notebook ${k + 1}`, about: `${n.words.length} words, taken down ${now - n.year} years ago ${km < 80 ? 'in this country' : `${Math.round(km / 10) * 10} km from here`}. The last who spoke it died ${now - n.lost} years ago.`, notebook: k });
    for (const w of n.words) s.words.push({ source: k, form: w.heard, means: w.concept, topic: w.topic });
  });
  return s;
}
