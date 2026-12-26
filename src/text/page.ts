/**
 * A text in the making: its sentences, and beside each claim about the world what was really the case. Authors in this
 * stage may lie as much as they like, but never without saying so here.
 */
import type { Claim } from './types.ts';
import type { Clause, NP, Oblique, Utterance } from './say.ts';
import { item, s, total } from './say.ts';

export type About = Claim['about'];
export type Honesty = Claim['honesty'];
type Things = Pick<Claim, 'event' | 'person' | 'polity' | 'settlement'>;

export class Page {
  readonly utterances: Utterance[] = [];
  readonly claims: Claim[] = [];
  title = '';
  /** Told from hearsay throughout: the listener is not reminded in every sentence. */
  hearsay = false;
  /** Somebody learns from it, so that nothing is left to the reader that others leave to him. */
  lesson = false;

  /** Each clause becomes a sentence of its own; ready-made utterances go in as they are. */
  say(...xs: (Clause | Utterance | undefined)[]): this {
    for (const x of xs) if (x) this.utterances.push(x.t === 'clause' ? s(x) : x);
    return this;
  }

  line(np: NP | undefined, ...obl: Oblique[]): this {
    this.utterances.push(item(np, ...obl));
    return this;
  }

  sum(np: NP): this {
    this.utterances.push(total(np));
    return this;
  }

  /** Marks what the last sentence says about the world. */
  claim(about: About, honesty: Honesty, truth?: string, things: Things = {}): this {
    const utt = this.utterances.length - 1;
    const told = truth && truth.charAt(0).toUpperCase() + truth.slice(1);
    this.claims.push(told === undefined ? { utt, about, ...things, honesty } : { utt, about, ...things, honesty, truth: told });
    return this;
  }

  true(about: About, things: Things = {}, truth?: string): this {
    return this.claim(about, 'true', truth, things);
  }

  get length(): number {
    return this.utterances.length;
  }

  /** Clauses about what is or was the case carry how the writer knows it: with their own eyes, unless said otherwise. */
  finish(): void {
    const usual = this.hearsay ? 'heard' : 'seen';
    for (const u of this.utterances)
      if (u.t === 's') for (const c of u.cs) if (!c.evid && (c.mood ?? 'ind') === 'ind' && (c.tense === 'past' || c.tense === 'pres')) c.evid = usual;
  }
}
