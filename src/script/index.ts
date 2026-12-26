/**
 * Writing systems: `makeScripts(planet, history, tongues, options, report) -> Scripts`.
 *
 * What the signs of a tradition look like and what they stand for follows from the languages of those who made them and of
 * those who took them over. Nothing is drawn here before somebody asks to see it.
 */
import { hash01, Rng, silent, type Report } from '../kernel/index.ts';
import type { ConceptId, History } from '../history/types.ts';
import { Chronicle } from '../history/query.ts';
import type { Planet } from '../planet/types.ts';
import type { Form, LectId, Tongues, WordToken } from '../tongue/types.ts';
import { c, item } from '../tongue/meaning.ts';
import { Draft, isAlive, kindIn, Register, soundsIn } from './draft.ts';
import { hand } from './hand.ts';
import { stapleAt } from './goods.ts';
import { goodsOf, Life } from './life.ts';
import { mediaOf, soundsFrom, type Media } from './medium.ts';
import { kindsOf, linesOf, recite, spoken, type Beside } from './row.ts';
import { Shapes } from './shapes.ts';
import { hear, needsOf, plainForm } from './sounds.ts';
import type { Glyph, Recital, Recited, RowSign, Scribe, Script, ScriptId, Scripts, Sign, SignId, SignToken, SpellingStandard, Tool, WordSign, WriteOptions } from './types.ts';
import { usersOf } from './users.ts';
import { listed, Values, type Value } from './values.ts';
import { Writing } from './write.ts';

export type * from './types.ts';
export { soundsFrom } from './medium.ts';

export interface ScriptOptions {
  /** What a tradition writes on, instead of what its country gives. */
  media?: (tradition: number) => Media;
}

/** All scripts of a world, each with its whole life, as plain data. */
export function draftScripts(planet: Planet, history: History, tongues: Tongues, options: ScriptOptions = {}, report: Report = silent): Script[] {
  const rng = Rng.of(planet.seed, 'script');
  const register = new Register();
  const values = new Values(tongues);
  const users = usersOf(history, tongues);
  const chronicle = new Chronicle(planet, history);
  const media = options.media ?? ((t: number) => mediaOf(planet, history, t));
  const scripts: Script[] = [];
  const { traditions } = history;
  for (const t of [...traditions].sort((a, b) => a.year - b.year || a.id - b.id)) {
    const lect = tongues.lectOf(t.comm, t.year);
    const end = t.ended < 0 ? history.options.endYear : t.ended;
    const goods: ConceptId[] = [];
    for (const r of history.routes) if ((r.a === t.at || r.b === t.at) && r.from < t.year + 150 && (r.to < 0 || r.to > t.year - 50)) goods.push(...r.goods.map((g) => g.good));
    const decrees = history.events.flatMap((e) =>
      e.t === 'reform' && e.what === 'writing' && chronicle.writingOf(e.polity, e.year) === t.id ? [{ year: e.year, lect: tongues.lectOf(chronicle.rulingPeopleOf(e.polity, e.year), e.year) }] : [],
    );
    const draft = new Draft(register, rng.fork('tradition', t.id), { id: t.id, parent: t.parent, lect, comm: t.comm, born: t.year, tool: 'point-clay' });
    const cell = history.settlements[t.at]!.cell;
    const setting = {
      tradition: t, end, staple: stapleAt(planet.temp[cell]!, planet.rain[cell]!), sounds: soundsFrom(planet, history, t.id), media: media(t.id), base: history.communities[t.comm]!.customs.numeralBase, goods: goodsOf(tongues.speech(lect, t.year), goods), users: users[t.id]!, decrees,
      ...(t.parent >= 0 ? { parent: scripts[t.parent]!, parentUsers: users[t.parent]! } : {}),
    };
    scripts[t.id] = new Life(draft, setting, tongues, values).run();
    report({ stage: 'scripts', frac: scripts.filter(Boolean).length / traditions.length, note: `script ${t.id}` });
  }
  return scripts;
}

/** The scripts of a world at work. */
export class Cadmus implements Scripts {
  readonly scripts: Script[];
  private readonly signs: Sign[] = [];
  private readonly tongues: Tongues;
  private readonly rng: Rng;
  private readonly values: Values;
  private readonly writing: Writing;
  private readonly shapes: Shapes;

  constructor(planet: Planet, history: History, tongues: Tongues, scripts: Script[]) {
    this.scripts = scripts;
    this.tongues = tongues;
    this.rng = Rng.of(planet.seed, 'script', 'row');
    for (const s of scripts) for (const x of s.signs) this.signs[x.id] = x;
    this.values = new Values(tongues);
    this.shapes = new Shapes(Rng.of(planet.seed, 'script'), scripts, this.sign);
    this.writing = new Writing(planet, history, tongues, this.values, (s, id, year) => this.shapes.alike(s, id, year));
  }

  readonly sign = (id: SignId): Sign => this.signs[id]!;

  current(tradition: number, year: number): Script | undefined {
    const s = this.scripts[tradition];
    return s && s.born <= year && year <= s.died ? s : undefined;
  }

  write(words: readonly WordToken[], script: ScriptId, lect: LectId, year: number, scribe: Scribe, how: WriteOptions = {}): SignToken[] {
    return this.writing.write(words, this.scripts[script]!, lect, year, scribe, how);
  }

  glyph(sign: SignId, year: number, tool?: Tool, scribe?: Scribe): Glyph {
    const g = this.shapes.glyph(this.signs[sign]!, year, tool);
    return scribe ? hand(g, scribe) : g;
  }

  picture(sign: SignId, year: number, tool?: Tool, scribe?: Scribe): Glyph {
    const g = this.shapes.glyph(this.signs[sign]!, year, tool, true);
    return scribe ? hand(g, scribe) : g;
  }

  /** The standard by which a lect is spelled in a year, if it has one. */
  standard(script: ScriptId, lect: LectId, year: number): SpellingStandard | undefined {
    return this.values.standardFor(this.scripts[script]!, lect, year);
  }

  /** What each sign says to the scribes of a lect: as they learn it, or as it sounds in their mouths by now. */
  sounds(script: ScriptId, lect: LectId, year: number, as: 'learnt' | 'said'): readonly Value[] {
    const s = this.scripts[script]!;
    const std = this.values.standardFor(s, lect, year);
    if (!std) return listed(s, year);
    return as === 'learnt' ? this.values.standard(s, std) : this.values.now(s, std, lect, year);
  }

  /** What a letter is called by those who learn it: its name went with their words, or came to them with the script. */
  private called(s: Script, x: Sign, lect: LectId, year: number): Form | undefined {
    if (!x.name) return undefined;
    if (this.values.sameSpeech(lect, s.lect, x.born)) return this.tongues.evolve(x.name, lect, x.born, year);
    const came = Math.max(x.born, this.standard(s.id, lect, year)?.from ?? year);
    const { born, died } = this.tongues.lects[s.lect]!;
    const theirs = this.tongues.evolve(x.name, s.lect, Math.max(born, x.born), died < 0 ? came : Math.min(came, died));
    return this.tongues.evolve(hear(theirs, needsOf(this.tongues.speech(lect, came)).sounds), lect, came, year);
  }

  row(script: ScriptId, lect: LectId, year: number): RowSign[][] {
    const s = this.scripts[script]!;
    if (!spoken(s, year)) return [];
    const best = (as: 'learnt' | 'said'): Map<SignId, Value> => {
      const m = new Map<SignId, Value>();
      for (const v of this.sounds(script, lect, year, as)) if (v.weight > (m.get(v.sign)?.weight ?? -1) && (v.form !== '' || v.mark)) m.set(v.sign, v);
      return m;
    };
    const [learnt, said] = [best('learnt'), best('said')];
    // Children say so many in one breath as those did from whom the first of these signs came.
    let root = s;
    while (root.parent >= 0) root = this.scripts[root.parent]!;
    const lines = linesOf(s, year, 4 + Math.floor(3 * hash01(this.rng.key, 'breath', root.id)), (id) => learnt.has(id) && isAlive(this.signs[id]!, year));
    const row = lines.map((line) =>
      line.flatMap((id): RowSign[] => (learnt.get(id)!.mark ? [] : [{ sign: id, reads: learnt.get(id)!.form, says: this.called(s, this.signs[id]!, lect, year) ?? said.get(id)?.form ?? learnt.get(id)!.form }])),
    );
    // Marks cannot stand alone. The first letter wears them all, one after the other.
    const first = row.flat().find((x) => x.reads.length === 2);
    const marks = lines.flat().filter((id) => learnt.get(id)!.mark);
    if (first && marks.length > 0) row.push(marks.map((id) => ({ sign: id, on: first.sign, reads: learnt.get(id)!.form, says: (said.get(first.sign)?.form ?? first.reads)[0]! + learnt.get(id)!.form })));
    return row.filter((l) => l.length > 0);
  }

  words(script: ScriptId, lect: LectId, year: number): WordSign[][] {
    const s = this.scripts[script]!;
    const kind = kindIn(s, year);
    if (kind !== 'proto' && kind !== 'logosyllabic') return [];
    const speech = this.tongues.speech(lect, year);
    return kindsOf(s, year, this.sign, (x) => isAlive(x, year) && (kind === 'proto' || soundsIn(x, year).length === 0))
      .map((l) => l.filter((x) => speech.word(x.concept) >= 0))
      .filter((l) => l.length > 0);
  }

  recite(script: ScriptId, lect: LectId, year: number, scribe: Scribe, what: Recital): Recited[] {
    const s = this.scripts[script]!;
    const row = this.row(script, lect, year);
    let beside: Beside | undefined;
    if (what.names && row.flat().some((x) => this.signs[x.sign]!.name)) {
      beside = {
        pairs: 1,
        of: (x) => {
          const name: WordToken = { form: x.says, morphs: [], lexeme: -1, utt: 0 };
          return { says: x.says, signs: this.write([name], script, lect, year, scribe, { terse: 0 }).map(({ word: _, ...t }) => t) };
        },
      };
    } else if (what.beside !== undefined && this.current(what.beside, year)) {
      const others = this.row(what.beside, lect, year).flat();
      beside = { pairs: Math.max(1, Math.floor(what.wide / 4)), of: (x) => fellow(x, others) };
    }
    const word = ({ sign, concept }: WordSign): Recited | undefined => {
      const said = this.tongues.realise([item(c(concept))], lect, year).find((x) => x.concept === concept);
      if (!said) return undefined;
      const signs = this.write([said], script, lect, year, scribe, { lesson: true }).map(({ word: _, ...t }) => t);
      // Of two signs for one word this is the one that is being learnt.
      const spelled = signs.filter((t) => t.reading.t !== 'word');
      return { says: said.form, signs: [{ sign, reading: { t: 'word', concept } }, ...spelled], word: said };
    };
    // Beside another script, or with its name, stands only what is said as it is written.
    const words = row.length > 0 && (beside || what.times) ? [] : this.words(script, lect, year);
    return recite(row, words, what, { scribe, alike: (id) => this.shapes.alike(s, id, year)[0], beside, word }, this.rng.fork('recital', scribe.hand, what.salt));
  }
}

/** The sign of another script that comes nearest to saying the same: the same syllable, or the first with the same consonant. */
function fellow(x: RowSign, others: readonly RowSign[]): Recited | undefined {
  const mine = plainForm(x.reads);
  let best: { y: RowSign; far: number } | undefined;
  for (const y of others) {
    if (y.on !== undefined) continue;
    const its = plainForm(y.reads);
    const far = its === mine ? 0 : its.startsWith(mine) || mine.startsWith(its) ? 1 : its[0] === mine[0] ? 2 : Infinity;
    if (far < (best?.far ?? Infinity)) best = { y, far };
  }
  return best && { says: best.y.says, signs: [{ sign: best.y.sign, reading: { t: 'sound', form: best.y.reads } }] };
}

export function makeScripts(planet: Planet, history: History, tongues: Tongues, options: ScriptOptions = {}, report: Report = silent): Cadmus {
  return new Cadmus(planet, history, tongues, draftScripts(planet, history, tongues, options, report));
}

/** Everything that cannot be worked out again in a moment, as plain data for a worker or a disk. */
export const dehydrateScripts = (s: Scripts): unknown => ({ scripts: s.scripts });

export function hydrateScripts(x: unknown, planet: Planet, history: History, tongues: Tongues): Cadmus {
  return new Cadmus(planet, history, tongues, (x as { scripts: Script[] }).scripts);
}
