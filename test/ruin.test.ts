import { describe, expect, it } from 'vitest';
import type { Find, Site } from '../src/ruin/types.ts';
import * as kit from './fixtures/ruins.ts';

/** A great brick tell, a timber city in the forest, a middling town, a village. */
const TOWNS = [29, 170, 220, 146];

const world = kit.loadScripts('a');
const fresh = () => {
  const corpus = kit.makeCorpus(kit.makeWriters(world.planet, world.history), world.tongues, world.scripts);
  return kit.makeRuins(world.planet, world.history, corpus, world.scripts);
};
const ruins = fresh();
const { corpus } = ruins;

const bytes = (x: ArrayBufferView): Buffer => Buffer.from(x.buffer, x.byteOffset, x.byteLength);
const flat = (f: Find): string => JSON.stringify({ ...f, outline: Array.from(f.outline) });
const area = (o: ArrayLike<number>): number => {
  let a = 0;
  for (let i = 0, n = o.length >> 1; i < n; i++) {
    const j = (i + 1) % n;
    a += o[i * 2]! * o[j * 2 + 1]! - o[j * 2]! * o[i * 2 + 1]!;
  }
  return Math.abs(a / 2);
};

describe('mounds', () => {
  it('are the same however one comes to them', () => {
    const other = fresh();
    // The other way round, and with questions in between.
    for (const id of [...TOWNS].reverse()) {
      other.finds(id);
      other.trench(id, 10);
    }
    for (const id of TOWNS) {
      const [p, q] = [ruins.site(id), other.site(id)];
      expect(q.strata).toEqual(p.strata);
      expect(bytes(q.thickness).equals(bytes(p.thickness))).toBe(true);
      expect(bytes(q.plan.squares).equals(bytes(p.plan.squares))).toBe(true);
      expect(other.finds(id).map(flat)).toEqual(ruins.finds(id).map(flat));
    }
  }, 120_000);

  it('lie in the order of time, in the whole and in every square', () => {
    for (const id of TOWNS) {
      const { site } = ruins.country.mound(id);
      const lived = site.strata.filter((s) => s.kind !== 'natural');
      for (let i = 1; i < lived.length; i++) expect(lived[i]!.to, `site ${id}, stratum ${lived[i]!.index}`).toBeLessThanOrEqual(lived[i - 1]!.to);
      const n = site.plan.w * site.plan.h;
      for (let q = 0; q < n; q += 37) {
        const { layers } = ruins.trench(id, q);
        for (let i = 1; i < layers.length; i++) {
          expect(layers[i]!.stratum).toBeGreaterThan(layers[i - 1]!.stratum);
          expect(layers[i]!.top).toBeCloseTo(layers[i - 1]!.bottom, 4);
        }
      }
    }
  });

  it('have a cause for every layer', () => {
    const { ch } = ruins.country;
    for (const id of TOWNS) {
      const { site } = ruins.country.mound(id);
      for (const s of site.strata) {
        expect(s.squares, `site ${id}, stratum ${s.index}`).toBeGreaterThan(0);
        if (s.kind !== 'destruction' || s.event === undefined) continue;
        const e = ch.event(s.event);
        expect(Math.abs(e.year - s.from)).toBeLessThanOrEqual(1);
        const there = 'settlement' in e ? e.settlement === id : 'settlements' in e ? e.settlements.includes(id) : true;
        expect(there, `site ${id}: ${e.t} of ${e.year}`).toBe(true);
      }
      // Every sack that burned the town left ash, unless nothing at all is left of that time.
      for (const e of ch.eventsOfTown(id)) if (e.t === 'sack' && e.burned) expect(site.strata.some((s) => s.kind === 'destruction' && s.event === e.id && s.ash > 0.05), `site ${id}, sack of ${e.year}`).toBe(true);
    }
  });

  it('are high where people built in mud and lived long, and low in the forest', () => {
    const h = (id: number): number => ruins.country.mound(id).site.height;
    expect(h(29)).toBeGreaterThan(20);
    expect(h(170)).toBeLessThan(8);
    expect(h(146)).toBeLessThan(6);
  });
});

describe('finds', () => {
  const every = (f: (x: Find, site: Site) => void): void => {
    for (const id of TOWNS) for (const x of ruins.finds(id)) f(x, ruins.country.mound(id).site);
  };

  it('lie in a layer that is there, and never in one older than themselves', () => {
    every((f, site) => {
      const s = site.strata[f.stratum]!;
      const n = site.plan.w * site.plan.h;
      expect(site.thickness[f.stratum * n + f.square], `${f.id} in stratum ${f.stratum}`).toBeGreaterThan(0);
      expect(s.to, `${f.id}`).toBeGreaterThanOrEqual(Math.floor(corpus.writers.plan(f.doc).year));
    });
  });

  it('know how they came there', () => {
    every((f, site) => {
      const fate = ruins.fate(f.doc);
      expect(fate.end).toBe('found');
      expect(fate.pieces).toContain(f.id);
      const p = corpus.writers.plan(f.doc);
      if (f.displaced === 'booty') expect(p.at).not.toBe(f.site);
      if (p.at === f.site) expect(fate.taken).toBeUndefined();
      else {
        // Carried off by an army to the house of its king, wherever a later pit has moved it.
        const e = ruins.country.ch.event(fate.taken!);
        if (e.t !== 'sack') throw new Error(`${f.id} came from ${p.at} without an army`);
        expect(e.settlement).toBe(p.at);
        expect(e.year).toBeGreaterThanOrEqual(p.year);
        expect(ruins.country.ch.capitalOf(e.by, e.year)).toBe(f.site);
      }
      if (f.burnt && site.strata[f.stratum]!.kind === 'destruction') expect(site.strata[f.stratum]!.ash).toBeGreaterThan(0.05);
      for (const e of f.erased) expect(ruins.country.ch.eventsOfPerson(e.person).some((x) => x.t === 'erasure' && x.of === e.person)).toBe(true);
    });
  });

  it('fit together exactly', () => {
    const by = new Map<number, Find[]>();
    every((f) => by.set(f.doc, [...(by.get(f.doc) ?? []), f]));
    let joins = 0;
    for (const list of by.values()) {
      // Neighbours share their edge point for point; pieces never cover each other.
      const seen = new Map<string, number>();
      for (const f of list) {
        const own = new Set<string>();
        for (let i = 0; i < f.outline.length; i += 2) own.add(`${f.outline[i]},${f.outline[i + 1]}`);
        for (const k of own) seen.set(k, (seen.get(k) ?? 0) + 1);
      }
      if (list.length > 1) joins += [...seen.values()].filter((x) => x > 1).length > 2 ? 1 : 0;
      expect(list.reduce((a, f) => a + area(f.outline), 0)).toBeLessThanOrEqual(1.0001);
    }
    expect(joins).toBeGreaterThan(10);
  });

  it('are as many as the ground would give back', () => {
    expect(ruins.finds(170).length).toBeGreaterThan(60);
    expect(ruins.finds(170).length).toBeLessThan(260);
    expect(ruins.finds(29).length).toBeGreaterThan(60);
    expect(ruins.finds(29).length).toBeLessThan(200);
    expect(ruins.finds(220).length).toBeGreaterThan(5);
    expect(ruins.finds(146).length).toBe(0);
    // Unbaked clay does not outlast two thousand years of rain.
    const raw = ruins.finds(170).filter((f) => (f.support === 'tablet' || f.support === 'cylinder') && !f.burnt);
    expect(raw.length).toBeLessThan(ruins.finds(170).length / 20);
    for (const f of ruins.finds(170)) expect(['papyrus', 'leaf', 'skin'].includes(f.support), `${f.id} ${f.support}`).toBe(false);
  });

  it('were written before the houses fell on them', () => {
    // Letters of the last months of a town that was burned lie in its ashes, not in what was built over them; and what was
    // written after the fire does not lie under it.
    const { ch } = ruins.country;
    const lore = new kit.Lore(world.planet, world.history);
    let before = 0;
    for (const id of [...TOWNS, 18])
      for (const e of ch.eventsOfTown(id)) {
        if (e.t !== 'sack' || !e.burned) continue;
        const { site } = ruins.country.mound(id);
        const s = site.strata.find((x) => x.event === e.id);
        if (!s) continue;
        for (const f of ruins.finds(id)) {
          const p = corpus.writers.plan(f.doc);
          if (p.at !== id || p.year !== e.year || f.displaced !== 'no') continue;
          const note = `${f.id} of day ${p.day}, sack on day ${lore.dayOf(e)}`;
          if (p.day <= lore.dayOf(e)) {
            expect(f.stratum, note).toBeGreaterThanOrEqual(s.index);
            before++;
          } else expect(f.stratum, note).toBeLessThan(s.index);
        }
      }
    expect(before).toBeGreaterThan(0);
  });
});

describe('schools', () => {
  const { country } = ruins;
  const places = [170, 153, 105, 29];
  const rooms = places.flatMap((id) => country.schoolrooms(id).map((x) => ({ id, ...x })));

  it('have benches that are too low and a box, where the pupils lost their sherds, and nowhere else', () => {
    expect(rooms.length).toBeGreaterThan(6);
    const low = (id: number, q: number, s: number): boolean => {
      const things = country.trench(id, q).layers.find((l) => l.stratum === s)?.things ?? [];
      const seat = things.find((x) => x.thing === 'seat');
      return seat !== undefined && /too low for grown men/.test(seat.note ?? '') && things.some((x) => x.thing === 'box');
    };
    const shown = rooms.filter((x) => low(x.id, x.square, x.stratum));
    // Where the rain has taken the floor it has taken the benches.
    expect(shown.length).toBeGreaterThan(0.6 * rooms.length);
    for (const x of rooms) if (!shown.includes(x)) expect(country.mound(x.id).gone[x.stratum * country.mound(x.id).site.plan.w * country.mound(x.id).site.plan.h + x.square]).toBeGreaterThan(0);
    for (const id of places) {
      const { w, h } = country.mound(id).site.plan;
      for (let q = 5; q < w * h; q += 41) if (!rooms.some((x) => x.id === id && x.square === q)) expect(country.trench(id, q).layers.some((l) => l.things.some((x) => x.thing === 'seat'))).toBe(false);
    }
  });

  it('keep what was written in them together, on whatever outlasts the climate', () => {
    let here = 0;
    let all = 0;
    for (const id of places)
      for (const f of ruins.finds(id)) {
        const plan = corpus.writers.plan(f.doc);
        if (plan.genre !== 'school' || plan.place !== 'school' || f.site !== plan.at) continue;
        all++;
        if (rooms.some((x) => x.id === id && x.square === f.square && plan.scribe.hand.startsWith(`${id}/${x.house.key}/`))) here++;
        // Raw clay is mud again where it rains.
        if (country.mound(id).country.damp > 0.95) expect(f.support === 'tablet' && !f.burnt).toBe(false);
      }
    expect(all).toBeGreaterThan(50);
    expect(here / all).toBeGreaterThan(0.45);
    expect(here / all).toBeLessThan(0.95);
  }, 60_000);
});

describe('the piece in the hand', () => {
  it('can be drawn, and shows only what is on it', () => {
    const some = ruins.finds(29).filter((_, i) => i % 9 === 0);
    for (const f of some) {
      const spec = ruins.objectSpec(f);
      const doc = corpus.doc(f.doc);
      expect(spec.support).toBe(f.support);
      expect(spec.marks.length).toBe(doc.versions.reduce((n, v) => n + v.lines.reduce((m, l) => m + l.length, 0), 0));
      const [x0, y0, x1, y1] = kit.FIELD[f.support];
      for (const m of spec.marks) {
        expect(m.x / spec.width).toBeGreaterThan(x0 - 0.08);
        expect((m.x + m.glyph.width * m.size) / spec.width).toBeLessThan(x1 + 0.08);
        expect(m.y / spec.height).toBeGreaterThan(y0 - 0.08);
        expect((m.y + m.size) / spec.height).toBeLessThan(y1 + 0.08);
      }
      for (const s of ruins.signs(f)) {
        expect(s.legible).toBeGreaterThanOrEqual(0);
        expect(s.legible).toBeLessThanOrEqual(1);
        expect(doc.versions[s.version]!.lines[s.line]![s.nth]).toBe(s.token);
      }
    }
  }, 120_000);

  it('has the name of the forgotten hacked out where it stood', () => {
    // Which stones outlived the chisel changes with every change of the texts, so they are looked for where kings are known
    // to have struck names, until some have been met.
    const { ch } = ruins.country;
    const strikers = new Set(world.history.events.flatMap((e) => (e.t === 'erasure' ? [e.polity] : [])));
    const towns = world.history.settlements.filter((t) => t.rule.some((r) => strikers.has(r.polity)) && ch.eventsOfTown(t.id).length > 12).map((t) => t.id);
    let stones = 0;
    for (const id of towns) {
      for (const f of [...ruins.papers.ends(id).values()].flatMap((e) => e.finds)) {
        if (f.erased.length === 0) continue;
        const doc = corpus.doc(f.doc);
        let struck = 0;
        for (const s of ruins.signs(f)) {
          const name = s.token.word < 0 ? undefined : doc.versions[s.version]!.words[s.token.word]?.name;
          if (name?.t !== 'person' || !f.erased.some((e) => e.person === name.id)) continue;
          expect(s.legible, `sign ${s.nth} of line ${s.line} on ${f.id}`).toBeLessThan(0.35);
          struck++;
        }
        if (struck > 0) stones++;
      }
      if (stones >= 3) break;
    }
    expect(stones).toBeGreaterThanOrEqual(3);
  }, 120_000);
});

describe('cost', () => {
  it('of a site stays small once the machine is warm', () => {
    const other = fresh();
    for (const id of TOWNS) for (const p of other.corpus.writers.plansOf(id)) void p;
    const t = performance.now();
    for (const id of TOWNS) {
      other.country.mound(id);
      other.papers.ends(id);
    }
    // Four of them, the texts of other people's stage not counted; under 300 ms each on a quiet machine.
    expect(performance.now() - t).toBeLessThan(4 * 700);
  }, 60_000);
});
