/**
 * What has come down to people who do not know what it is: that each of it goes back to a school, a letter or a language there
 * was, that what is said today is what the sound laws made of it, and that it comes up by itself and can be asked for again.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import * as kit from './fixtures/speaker.ts';
import type { Evening, Legacy, Person, Scene, World } from './fixtures/speaker.ts';

const worlds = new Map<string, World>();
const list = (seed: string): Legacy[] => kit.relicsOf(worlds.get(seed)!);
const of = (seed: string, which: Legacy['which']): Legacy => list(seed).find((r) => r.which === which)!;

beforeAll(() => {
  for (const seed of ['b', 'j']) worlds.set(seed, kit.World.of(kit.loadScripts(seed)));
}, 120_000);

describe('what has come down', () => {
  it('is there where the history has it', () => {
    expect(list('b').map((r) => r.which)).toEqual(['count', 'door', 'row']);
    // Shepherds who never had towns: the children beside whom they lived went to school, and they gave up their own language.
    expect(list('j').map((r) => r.which)).toEqual(['count', 'row']);
    // The first look at a world takes seconds, and more of them on a busy machine.
  }, 60_000);

  it('is worked out the same every time', () => {
    const again = kit.World.of(kit.loadScripts('j'));
    expect(kit.relicsOf(again)).toEqual(list('j'));
  });

  it('is a row of signs in the order of the school, all of them in use in that year', () => {
    for (const seed of ['b', 'j']) {
      const r = of(seed, 'row');
      const { scripts, history: h } = worlds.get(seed)!;
      const script = scripts.scripts[r.tradition]!;
      expect(r.year).toBeGreaterThanOrEqual(script.born);
      expect(h.settlements[r.town as number]!.founded).toBeLessThanOrEqual(r.year);
      const signs = r.whole.map((b) => scripts.sign(b.sign!));
      expect(signs.length).toBeGreaterThan(11);
      expect(new Set(signs.map((x) => x.id)).size).toBe(signs.length);
      for (const x of signs) {
        expect(x.script).toBe(script.id);
        expect(x.born <= r.year && (x.died < 0 || x.died > r.year)).toBe(true);
      }
    }
  });

  it('has the numbers of the language that was given up', () => {
    for (const seed of ['b', 'j']) {
      const r = of(seed, 'count');
      const { annals } = worlds.get(seed)!.tongues;
      r.whole.forEach((b, i) => {
        expect(b.n).toBe(i + 1);
        expect(annals.formAt(r.lect, kit.at(b.concept!), r.year - 1)).toBe(b.was);
      });
    }
  });

  it('is said today as the sound laws have made it, with less in it than there was', () => {
    for (const seed of ['b', 'j'])
      for (const r of list(seed)) {
        const beats = r.lines.flat();
        const places = beats.flatMap((b) => b.of);
        expect(beats.every((b) => b.now !== '')).toBe(true);
        expect(new Set(places).size).toBe(places.length);
        expect(places.length).toBeLessThanOrEqual(r.whole.length);
        for (const c of r.changes) expect(c.year > r.year && c.year <= worlds.get(seed)!.history.options.presentYear).toBe(true);
        // What was lost is not said, and what is not said was lost.
        const lost = new Set(r.changes.filter((c) => c.what.endsWith('lost')).flatMap((c) => c.of));
        for (let i = 0; i < r.whole.length; i++) if (lost.has(i)) expect(places).not.toContain(i);
        // Numbers and words grow with their language like anything else in it.
        const { tongues, history: h } = worlds.get(seed)!;
        for (const b of beats) if (b.word) expect(tongues.annals.wordAt(tongues.lectOf(h.last, b.word.since), kit.at(b.word.concept), b.word.since)).toBe(b.word.lexeme);
      }
  });

  it('can be told from the first who said it to the last', () => {
    for (const seed of ['b', 'j'])
      for (const r of list(seed)) {
        const text = kit.wayOf(worlds.get(seed)!, r).join(' ');
        expect(text).toContain(String(r.year));
        expect(text).not.toMatch(/undefined|NaN|!| {2}/);
      }
  });
});

describe('an evening', () => {
  const played: { person: Person; scenes: Scene[]; past: Evening[] }[] = [];
  beforeAll(() => {
    for (const key of ['1', '2', '3', '4']) {
      const person = kit.makeSpeaker(worlds.get('b')!, key);
      const past: Evening[] = [];
      const scenes: Scene[] = [];
      const up: ('row' | 'count' | 'door')[] = [];
      for (let i = 0; i < 42; i++) {
        const when = { year: 1 + Math.floor(i / 6), evening: i % 6 };
        if (!person.alive(when)) break;
        const asked = i % 3 === 1 && up.length > 0 ? ({ t: 'again', which: up[i % up.length]! } as const) : i % 3 === 0 ? ({ t: 'sit' } as const) : kit.parse(worlds.get('b')!, person, kit.PLAN[i % 36]!);
        const s = person.evening(past, asked, when);
        past.push({ when, asked });
        scenes.push(s);
        for (const r of s.told.rhymes ?? []) if (!up.includes(r.which)) up.push(r.which);
      }
      played.push({ person, scenes, past });
    }
  }, 120_000);

  it('on which nothing is asked for brings them up by themselves', () => {
    for (const { scenes } of played) expect(scenes.slice(0, 18).some((s) => s.told.rhymes?.some((r) => r.which === 'row'))).toBe(true);
  });

  it('has them said as they are said, a part at first and then all of it', () => {
    for (const { scenes, past } of played) {
      const most = new Map<string, number>();
      scenes.forEach((s, i) => {
        for (const r of s.told.rhymes ?? []) {
          const now = of('b', r.which).lines.map((l) => l.map((b) => b.now));
          const beats = r.lines.flat().length;
          expect(beats).toBeGreaterThan(1);
          for (const l of r.lines) expect(now.some((n) => l.every((f, k) => n[k] === f))).toBe(true);
          expect(r.says.length).toBeGreaterThan(10);
          if (past[i]!.asked.t === 'again') expect(beats).toBeGreaterThanOrEqual(most.get(r.which) ?? 0);
          // Everything that is told of it has been heard in the lines.
          const heard = s.lines.flatMap((l) => l.said ?? []).map((f) => f.join(' '));
          for (const l of r.lines) expect(heard).toContain(l.join(' '));
          most.set(r.which, Math.max(beats, most.get(r.which) ?? 0));
        }
      });
    }
  });

  it('says what it really was, for the end', () => {
    for (const { scenes } of played) for (const s of scenes.filter((q) => q.told.rhymes).slice(0, 2)) expect((s.truth ?? []).length).toBeGreaterThan(0);
  });

  it('never has the same words around it twice', () => {
    for (const { scenes } of played) {
      const seen = new Set<string>();
      for (const s of scenes) {
        const rhyme = new Set((s.told.rhymes ?? []).flatMap((r) => r.lines.map((l) => `${l.join(' ')}.`)));
        for (const l of s.lines) {
          const text = l.text.replace(/\{(\d+)\}/g, (_, i: string) => l.said![Number(i)]!.join(' '));
          if (l.who === 'you' || text.length < 24 || rhyme.has(text)) continue;
          expect(seen.has(text), text).toBe(false);
          seen.add(text);
        }
      }
    }
  });
});
