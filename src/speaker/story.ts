/** The long story, as it is told in this kitchen. */
import { lastStory, translate, type LastStory } from '../text/index.ts';
import { Economy } from '../text/economy.ts';
import { Lore } from '../text/lore.ts';
import { sayings } from '../text/sayings.ts';
import { hasConcept } from '../tongue/concepts/index.ts';
import type { World } from '../world.ts';
import type { EventId } from '../history/types.ts';
import type { Utterance } from '../tongue/meaning.ts';
import { nameCase } from '../tongue/phon/index.ts';
import type { Own, Said } from './own.ts';

export interface Part {
  title: string;
  lines: { en: string; words: Said }[];
}

/** The parts of the story in the language and in translation. Names are as this people says them. */
export class Story {
  private readonly made = new Map<number, Part>();
  private whole?: LastStory;

  constructor(
    private readonly world: World,
    private readonly own: Own,
  ) {}

  private get all(): LastStory {
    return (this.whole ??= lastStory(this.world.planet, this.world.history, (ref) => nameCase(this.own.name(ref))));
  }

  /**
   * What everybody said, as far as every word in it is still a word here. It is the stock from which the schools of the towns
   * copied their proverbs.
   */
  get sayings(): { en: string; words: Said }[] {
    if (this.common) return this.common;
    const { planet, history: h } = this.world;
    const lore = new Lore(planet, h);
    const year = h.options.endYear;
    const town = h.settlements.filter((s) => lore.ch.peopleOf(s.id, year) === h.last).at(-1) ?? h.settlements[0]!;
    const known = (x: unknown): boolean => (typeof x === 'string' ? !hasConcept(x) || this.own.has(x) || x === 'be' : x === null || typeof x !== 'object' || Object.values(x).every(known));
    this.stock = sayings(lore, new Economy(lore, town.id), h.last, year)
      .map((s) => s.say().map((l) => (l.t === 'clause' ? { t: 's' as const, cs: [l] } : l)))
      .filter((us) => us.length <= 4 && us.every(known));
    this.common = this.stock
      .map((us, i) => ({ en: translate(us, (ref) => nameCase(this.own.name(ref)), true).join(' '), words: this.own.say(us, `saying/${i}`).flat() }));
    return this.common;
  }
  private common?: { en: string; words: Said }[];
  /** The same, before anybody says it. */
  stock: Utterance[][] = [];

  get length(): number {
    return this.all.parts.length;
  }

  part(i: number): Part {
    let p = this.made.get(i);
    if (!p) this.made.set(i, (p = this.tell(i, this.utterances(i))));
    return p;
  }

  /** What is said, before it is said: for whoever wants to say it a little differently. */
  utterances(i: number): readonly Utterance[] {
    return this.all.parts[i]!.utterances;
  }

  /** What was really the case, by sentence. */
  motifs(i: number): readonly { utt: number; event: EventId; changed: string }[] {
    return this.all.parts[i]!.motifs;
  }

  tell(i: number, us: readonly Utterance[]): Part {
    const en = translate(us, (ref) => nameCase(this.own.name(ref)), true);
    const said = this.own.say(us, `story/${i}`);
    return { title: this.all.parts[i]!.title, lines: en.map((e, k) => ({ en: e, words: said[k]! })) };
  }
}
