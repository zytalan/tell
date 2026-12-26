/**
 * The one who still speaks it: a person, the evenings with them, and what they leave. See docs/spec/speaker.md and
 * docs/notes/speaker.md.
 */
import { Rng } from '../kernel/index.ts';
import type { ConceptId, SettlementId } from '../history/types.ts';
import type { Form } from '../tongue/types.ts';
import type { World } from '../world.ts';
import { passing, leavings } from './after.ts';
import { makeLife, type Life } from './life.ts';
import { look, type Land } from './land.ts';
import { Numbers } from './numbers.ts';
import { Own, type Said } from './own.ts';
import { portrait } from './portrait.ts';
import { perform } from './perform.ts';
import { Story } from './story.ts';
import { index, Memory, Telling, X } from './talk.ts';
import type { Asked, Evening, Leavings, Portrait, Scene, Speaker, When } from './types.ts';

export * from './types.ts';
export { relicsOf, type Legacy } from './rhymes.ts';
export { SAYS } from './lines/rhymes.ts';
export { wayOf } from './way.ts';

/** What the table of the expedition knows and the world alone does not say. Without it the nearest mounds are taken. */
export interface Surroundings {
  /** The mounds of the concession. */
  sites?: readonly SettlementId[];
  /** Years in which visitors wrote down words, from the notebooks. */
  visits?: readonly number[];
}

/** The evenings there have been, worked through once and kept. */
interface Step {
  key: string;
  after: Memory;
  scene: Scene;
}

export class Person implements Speaker {
  readonly who: Portrait;
  readonly own: Own;
  readonly land: Land;
  readonly life: Life;
  readonly numbers: Numbers;
  readonly story: Story;
  private steps: Step[] = [];

  constructor(
    readonly world: World,
    readonly key: string,
    around: Surroundings,
  ) {
    const { history: h, tongues, chronicle, planet } = world;
    this.own = new Own(tongues, h.last, h.options.presentYear);
    this.land = look(planet, h, chronicle, this.own, around.sites);
    this.numbers = new Numbers(planet.seed, h);
    this.life = makeLife(key, this.own, this.land, this.numbers, h.communities[h.last]!.pantheon.at(-1)?.gods ?? [], around.visits ?? []);
    this.story = new Story(world, this.own);
    this.who = portrait(this.x({ year: 1, evening: 0 }, new Memory()));
  }

  get years(): Speaker['years'] {
    // From a generation before them on, year by year: there every step is a person.
    return { born: this.life.born, now: this.numbers.now, spoke: this.numbers.curve(this.life.born - 30) };
  }

  x(when: When, past: Memory): X {
    return new X(this.life, this.own, this.land, this.numbers, when, past, Rng.of('speaker', this.world.planet.seed, this.key, 'evening', index(when)), this.story, this.world);
  }

  alive(when: When): boolean {
    return index(when) <= index(this.life.end);
  }

  /** What was said on the evenings there were. */
  private after(past: readonly Evening[]): Memory {
    let known = 0;
    while (known < past.length && known < this.steps.length && this.steps[known]!.key === keyOf(past[known]!)) known++;
    this.steps.length = known;
    for (let i = known; i < past.length; i++) {
      const { asked, when } = past[i]!;
      const before = this.steps[i - 1]?.after ?? new Memory();
      this.steps.push({ key: keyOf(past[i]!), ...this.play(before, asked, when) });
    }
    return this.steps.at(-1)?.after ?? new Memory();
  }

  private play(before: Memory, asked: Asked, when: When): { after: Memory; scene: Scene } {
    const mem = before.copy();
    const t = new Telling(this.x(when, before), mem);
    perform(t, asked);
    mem.evenings.push({ when, asked });
    const scene = t.scene();
    mem.phrases += scene.told.sentences.length + (scene.told.story?.lines.length ?? 0);
    const within = this.within(scene);
    if (within.length > 0) scene.told.within = within;
    return { after: mem, scene };
  }

  /** The words of the sentences that were taken down, each once. Whoever can take a sentence apart has its small words as well. */
  private within({ told }: Scene): { concept: ConceptId; form: Form }[] {
    const had = new Set(told.words.map((w) => w.concept));
    const said: Said[] = [...told.sentences, ...(told.story?.lines ?? [])].map((s) => s.words);
    return [...new Set(said.flat().flatMap((w) => w.is ?? []))].filter((c) => !had.has(c)).map((c) => ({ concept: c, form: this.own.form(c) }));
  }

  evening(past: readonly Evening[], asked: Asked, when: When): Scene {
    const before = this.after(past);
    const { scene, after } = this.play(before, asked, when);
    this.steps.push({ key: keyOf({ asked, when }), after, scene });
    return scene;
  }

  /** The evening on which one comes and somebody else opens: the one after the last, if nobody says which. */
  private late(past: readonly Evening[], when?: When): When {
    if (when) return when;
    const { year, evening } = past.at(-1)?.when ?? this.life.end;
    return evening < 5 ? { year, evening: evening + 1 } : { year: year + 1, evening: 0 };
  }

  passing(past: readonly Evening[], when?: When): Scene {
    const mem = this.after(past).copy();
    const at = this.late(past, when);
    const t = new Telling(this.x(at, mem), mem);
    passing(t, at);
    return t.scene();
  }

  leavings(past: readonly Evening[], when?: When): Leavings {
    const mem = this.after(past).copy();
    const at = this.late(past, when);
    return leavings(this.x(at, mem), mem, at);
  }
}

const keyOf = (e: Evening): string => JSON.stringify([e.when.year, e.when.evening, e.asked]);

export const makeSpeaker = (world: World, seed: string, around: Surroundings = {}): Person => new Person(world, seed, around);
