/**
 * Writing systems: `makeScripts(planet, history, tongues, options, report) -> Scripts`.
 *
 * What the signs of a tradition look like and what they stand for follows from the languages of those who made them and of
 * those who took them over. Nothing is drawn here before somebody asks to see it.
 */
import { Rng, silent, type Report } from '../kernel/index.ts';
import type { ConceptId, History } from '../history/types.ts';
import { Chronicle } from '../history/query.ts';
import type { Planet } from '../planet/types.ts';
import type { LectId, Tongues, WordToken } from '../tongue/types.ts';
import { Draft, Register } from './draft.ts';
import { hand } from './hand.ts';
import { stapleAt } from './goods.ts';
import { goodsOf, Life } from './life.ts';
import { mediaOf, soundsFrom, type Media } from './medium.ts';
import { Shapes } from './shapes.ts';
import type { Glyph, Scribe, Script, ScriptId, Scripts, Sign, SignId, SignToken, SpellingStandard, Tool, WriteOptions } from './types.ts';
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
  private readonly values: Values;
  private readonly writing: Writing;
  private readonly shapes: Shapes;

  constructor(planet: Planet, history: History, tongues: Tongues, scripts: Script[]) {
    this.scripts = scripts;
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
}

export function makeScripts(planet: Planet, history: History, tongues: Tongues, options: ScriptOptions = {}, report: Report = silent): Cadmus {
  return new Cadmus(planet, history, tongues, draftScripts(planet, history, tongues, options, report));
}

/** Everything that cannot be worked out again in a moment, as plain data for a worker or a disk. */
export const dehydrateScripts = (s: Scripts): unknown => ({ scripts: s.scripts });

export function hydrateScripts(x: unknown, planet: Planet, history: History, tongues: Tongues): Cadmus {
  return new Cadmus(planet, history, tongues, (x as { scripts: Script[] }).scripts);
}
