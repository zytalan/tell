/** The sentences one can ask for, about people and places this person knows, and what becomes of them when one changes something. */
import type { NameRef } from '../history/types.ts';
import { english, newContext } from '../text/index.ts';
import type { Clause, NP, Utterance } from '../tongue/meaning.ts';
import { SENTENCES } from '../tongue/sentences.ts';
import { nameCase } from '../tongue/phon/index.ts';
import type { X } from './talk.ts';
import type { Said } from './own.ts';
import type { SentenceChange } from './types.ts';

/** The same with other names in it. */
export function recast<T>(u: T, to: (ref: NameRef) => NameRef): T {
  const walk = (x: unknown): unknown => {
    if (Array.isArray(x)) return x.map(walk);
    if (x === null || typeof x !== 'object') return x;
    const o = x as Record<string, unknown>;
    if (o.t === 'name' && o.ref) return { ...o, ref: to(o.ref as NameRef) };
    return Object.fromEntries(Object.entries(o).map(([k, v]) => [k, walk(v)]));
  };
  return walk(u) as T;
}

/** Whom the names in the example sentences stand for in this house. */
export function cast(x: X): (ref: NameRef) => NameRef {
  const { me, land, own } = x;
  const h = own.tongues.history;
  const men = me.souls.filter((s) => s.sex === 'm' && s.spoke);
  const women = me.souls.filter((s) => s.sex === 'f' && s.spoke);
  const by = (s: { ref: NameRef } | undefined, i: number): NameRef => s?.ref ?? { t: 'person', id: i };
  const near = h.silence.at(-1)?.comm ?? h.last;
  return (ref) => {
    switch (ref.t) {
      case 'person':
        return ref.id === 1 ? by(men[0], 0) : ref.id === 2 ? by(men[1] ?? men[0], 0) : ref.id === 3 ? by(women[1] ?? women[0], 0) : by(men[2] ?? men[0], 0);
      case 'settlement':
        return { t: 'settlement', id: land.mounds[ref.id === 1 ? 0 : 1]?.id ?? 0 };
      case 'people':
        return { t: 'people', id: near };
      case 'deity':
        return { t: 'deity', id: h.communities[h.last]!.pantheon.at(-1)?.gods[0] ?? 0 };
      default:
        return ref;
    }
  };
}

const again = (n: NP): NP => ({ ...n, num: 'pl', ...(typeof n.count === 'number' ? { count: n.count + 1 } : {}) });

function change(c: Clause, how: SentenceChange): Clause {
  const subject = c.a ? 'a' : c.s ? 's' : undefined;
  switch (how) {
    case 'many': {
      const at = c.p && c.p.head.t === 'c' ? 'p' : subject;
      return at && c[at] ? { ...c, [at]: again(c[at]!) } : c;
    }
    case 'yesterday':
      return { ...c, tense: 'past', adv: [...(c.adv ?? []).filter((a) => a !== 'today' && a !== 'now'), 'yesterday'] };
    case 'not':
      return { ...c, neg: !c.neg };
    case 'question':
      return { ...c, mood: 'q' };
    case 'who':
      return subject ? { ...c, mood: 'q', ask: 'who', [subject]: { t: 'np', head: { t: 'pro', p: 3 }, num: 'sg' } } : c;
    case 'you':
      return subject ? { ...c, [subject]: { t: 'np', head: { t: 'pro', p: 2 }, num: 'sg' } } : c;
    case 'we':
      return subject ? { ...c, [subject]: { t: 'np', head: { t: 'pro', p: 1 }, num: 'pl' } } : c;
  }
}

export function sentenceOf(x: X, i: number, changes: readonly SentenceChange[]): { u: Utterance; en: string; words: Said } {
  const { u } = SENTENCES[((i % SENTENCES.length) + SENTENCES.length) % SENTENCES.length]!;
  let v = recast(u, cast(x));
  if (v.t === 's') for (const how of changes) v = { ...v, cs: v.cs.map((c, k) => (k === 0 ? change(c, how) : c)) };
  const en = english(v, (ref) => nameCase(x.own.name(ref)), newContext());
  return { u: v, en, words: x.own.say([v], x.me.key)[0]! };
}
