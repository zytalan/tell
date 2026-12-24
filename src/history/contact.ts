/** Who deals with whom, and how closely: the record from which the tongue stage works out borrowing and convergence. */
import { clamp, clamp01, ramp } from '../kernel/index.ts';
import type { CommId, Contact, ContactKind } from './types.ts';
import type { World } from './world.ts';

/** A tie that was formed by an event and is felt for some generations: a foreign quarter, a cult, a royal marriage. */
export interface Tie {
  a: CommId;
  b: CommId;
  kind: ContactKind;
  strength: number;
  from: number;
  until: number;
  topics?: string[];
}

/** Contacts weaker than this leave no trace in a language. */
const FAINT = 0.05;

export class Contacts {
  /** Contact objects are shared between epochs when nothing about them has changed, which keeps six thousand years small. */
  private readonly pool = new Map<string, Contact>();

  record(w: World): void {
    const found = new Map<string, { a: CommId; b: CommId; kind: ContactKind; intensity: number; topics: Set<string> }>();
    const add = (a: CommId, b: CommId, kind: ContactKind, intensity: number, topics?: Iterable<string>): void => {
      if (a === b || intensity <= 0) return;
      const swap = kind !== 'rule' && a > b;
      const x = swap ? b : a;
      const y = swap ? a : b;
      const key = `${kind}:${x}:${y}`;
      let e = found.get(key);
      if (!e) {
        e = { a: x, b: y, kind, intensity: 0, topics: new Set() };
        found.set(key, e);
      }
      e.intensity = clamp01(e.intensity + intensity);
      if (topics) for (const t of topics) e.topics.add(t);
    };

    const total = new Map<CommId, number>();
    for (const f of w.liveFolks) {
      let s = 0;
      for (const v of f.beside.values()) s += v;
      total.set(f.id, s);
    }
    for (const f of w.liveFolks) {
      for (const [d, v] of f.beside) {
        if (d < f.id || !w.folk(d).alive) continue;
        const x = v / Math.max(1, total.get(f.id)!);
        const y = (w.folk(d).beside.get(f.id) ?? 0) / Math.max(1, total.get(d) ?? 1);
        // A long border counts for more than a short one, however large its share: tiny peoples meet few strangers.
        const long = ramp(v, 0, 9);
        add(f.id, d, 'neighbour', (0.55 * Math.max(x, y) + 0.5 * Math.min(x, y)) * (0.45 + 0.55 * long));
      }
      for (const [r, p] of f.under) {
        const lord = w.realm(r).people;
        if (lord !== f.id && w.folk(lord).alive) add(lord, f.id, 'rule', (0.95 * p) / Math.max(1, f.pop));
      }
    }
    for (const [key, people] of w.blended) {
      const a = Math.floor(key / 65536);
      const b = key % 65536;
      if (w.folk(a).alive && w.folk(b).alive) add(a, b, 'neighbour', 0.35 * ramp(people / Math.max(1, w.folk(a).pop), 0, 0.12));
    }
    for (const [key, t] of w.commerce) {
      const a = Math.floor(key / 65536);
      const b = key % 65536;
      if (w.folk(a).alive && w.folk(b).alive) add(a, b, 'trade', 0.8 * t.volume, [...t.goods].sort());
    }
    w.ties = w.ties.filter((t) => t.until > w.year);
    for (const t of w.ties) if (w.folk(t.a).alive && w.folk(t.b).alive) add(t.a, t.b, t.kind, t.strength, t.topics);
    for (const l of w.lessons) {
      if (!w.folk(l.from).alive || !w.folk(l.to).alive) continue;
      // An art comes by whichever door stands widest open.
      let best: string | undefined;
      for (const kind of ['trade', 'neighbour', 'rule', 'colony'] as const)
        for (const key of [`${kind}:${l.from}:${l.to}`, `${kind}:${l.to}:${l.from}`]) if (found.has(key) && (!best || found.get(key)!.intensity > found.get(best)!.intensity)) best = key;
      if (best) found.get(best)!.topics.add(l.tech);
      else add(l.from, l.to, 'trade', 0.1, [l.tech]);
    }

    const contacts: Contact[] = [];
    for (const e of found.values()) {
      if (e.intensity < FAINT && e.topics.size === 0) continue;
      const intensity = Math.max(1, Math.round(e.intensity * 20)) / 20;
      const prestige = Math.round(clamp(1.7 * (w.folk(e.a).prestige - w.folk(e.b).prestige), -1, 1) * 10) / 10 + 0;
      const topics = [...e.topics].sort();
      const key = `${e.kind}:${e.a}:${e.b}:${intensity}:${prestige}:${topics.join()}`;
      let c = this.pool.get(key);
      if (!c) {
        c = { a: e.a, b: e.b, kind: e.kind, intensity, prestige };
        if (topics.length > 0) c.topics = topics;
        this.pool.set(key, c);
      }
      contacts.push(c);
    }
    contacts.sort((p, q) => p.a - q.a || p.b - q.b || (p.kind < q.kind ? -1 : p.kind > q.kind ? 1 : 0));
    w.contacts.push({ year: w.year, contacts });
    w.lessons.length = 0;
    w.blended.clear();
  }
}
