/**
 * The one who still speaks it: that everything said on an evening is so in the simulated world, that nothing is said twice in
 * a game, and that an evening depends on nothing but the evenings before it.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import * as kit from './fixtures/speaker.ts';
import type { Evening, Leavings, Line, Own, Person, Scene, When } from './fixtures/speaker.ts';

interface Game {
  seed: string;
  key: string;
  person: Person;
  own: Own;
  past: Evening[];
  scenes: Scene[];
  took: number[];
  /** How one hears of it a few days later, and how in the next year. */
  late: { when: When; scene: Scene; box: Leavings }[];
}
const games: Game[] = [];

beforeAll(() => {
  for (const [seed, keys] of [['a', '1234'], ['b', '123'], ['c', '125']] as const) {
    const world = kit.World.of(kit.loadScripts(seed));
    for (const key of keys) {
      const person = kit.makeSpeaker(world, key);
      const g: Game = { seed, key, person, own: (person as unknown as { own: Own }).own, past: [], scenes: [], took: [], late: [] };
      for (let i = 0; i < 54; i++) {
        const when = { year: 1 + Math.floor(i / 6), evening: i % 6 };
        if (!person.alive(when)) {
          for (const w of [when, { year: when.year + 1, evening: 0 }]) g.late.push({ when: w, scene: person.passing(g.past, w), box: person.leavings(g.past, w) });
          break;
        }
        const asked = kit.parse(world, person, kit.PLAN[i % kit.PLAN.length]!);
        const t0 = performance.now();
        g.scenes.push(person.evening(g.past, asked, when));
        g.took.push(performance.now() - t0);
        g.past.push({ when, asked });
      }
      games.push(g);
    }
  }
}, 120_000);

const all = (g: Game): Scene[] => [...g.scenes, ...g.late.map((l) => l.scene)];
const spoken = (l: Line): string => l.text.replace(/\{(\d+)\}/g, (_, i: string) => l.said![Number(i)]!.join(' '));

describe('what is said', () => {
  it('has a form wherever a form is said, and is plain English', () => {
    for (const g of games)
      for (const s of all(g))
        for (const l of s.lines) {
          const at = `${g.seed} ${g.key}: ${l.text}`;
          for (const [, i] of l.text.matchAll(/\{(\d+)\}/g)) expect(l.said?.[Number(i)]?.join(''), at).toBeTruthy();
          expect((l.said ?? []).flat().every((f) => f !== ''), at).toBe(true);
          expect(spoken(l), at).not.toMatch(/undefined|NaN|\[object|!| {2}|\{|“|”|\p{Extended_Pictographic}/u);
          expect(spoken(l).trim(), at).toMatch(/[.?:…]$/);
        }
  });

  it('is so in the language: every word, every name', () => {
    for (const g of games)
      for (const s of g.scenes) {
        for (const w of s.told.words) expect(g.own.form(w.concept), `${g.seed} ${g.key} ${w.concept}`).toBe(w.form);
        for (const n of s.told.names) if (n.site !== undefined) expect(g.own.name({ t: 'settlement', id: n.site })).toBe(n.form);
        for (const e of [...s.told.sentences, ...(s.told.story?.lines ?? [])]) expect(e.words.length > 0 && e.words.every((w) => w.form !== '' && w.gloss !== ''), e.en).toBe(true);
      }
  });

  it('is not said twice in a game', () => {
    for (const g of games) {
      const seen = new Map<string, number>();
      // A part of the story can be asked for again, and then it is the same.
      g.scenes.forEach((s, i) => {
        if (s.told.story && g.scenes.slice(0, i).some((q) => q.told.story?.part === s.told.story!.part)) return;
        // So is a rhyme: what is said around it is not.
        const rhyme = new Set((s.told.rhymes ?? []).flatMap((r) => r.lines.map((x) => `${x.join(' ')}.`)));
        for (const l of s.lines) {
          const text = spoken(l);
          if (l.who === 'you' || text.length < 24 || rhyme.has(text)) continue;
          expect(seen.get(text), `${g.seed} ${g.key}, evenings ${seen.get(text)} and ${i}: ${text}`).toBeUndefined();
          seen.set(text, i);
        }
      });
    }
  });
});

describe('an evening', () => {
  it('depends on the evenings before it and on nothing else', () => {
    for (const g of [games[1]!, games[5]!]) {
      const again = kit.makeSpeaker(kit.World.of(kit.loadScripts(g.seed)), g.key);
      const i = g.past.length - 1;
      expect(again.evening(g.past.slice(0, i), g.past[i]!.asked, g.past[i]!.when)).toEqual(g.scenes[i]);
      const j = Math.floor(i / 2);
      expect(again.evening(g.past.slice(0, j), g.past[j]!.asked, g.past[j]!.when)).toEqual(g.scenes[j]);
      expect(again.leavings(g.past, g.late[0]!.when)).toEqual(g.late[0]!.box);
    }
  }, 30_000);

  it('is there at once', () => {
    const took = games.flatMap((g) => g.took.slice(1)).sort((a, b) => a - b);
    // On a machine that has nothing else to do it is a third of this.
    expect(took[Math.floor(took.length * 0.95)]).toBeLessThan(300);
  });
});

describe('an evening with drawings', () => {
  const shows = (): { g: Game; s: Scene; signs: readonly { name: string }[] }[] =>
    games.flatMap((g) => g.scenes.flatMap((s, i) => {
      const { asked } = g.past[i]!;
      return asked.t === 'show' ? [{ g, s, signs: asked.signs }] : [];
    }));

  it('gives an answer to every drawing, and the word for whatever was seen', () => {
    let [seen, blank] = [0, 0];
    for (const { g, s, signs } of shows()) {
      expect(s.told.saw?.map((x) => x.sign)).toEqual(signs.map((x) => x.name));
      for (const x of s.told.saw!) {
        const lines = s.lines.filter((l) => l.sign === x.sign);
        expect(lines.some((l) => l.who === 'speaker'), `${g.seed} ${g.key} ${x.sign}`).toBe(true);
        if (x.concept === undefined) blank++;
        else {
          seen++;
          expect(x.form).toBe(g.own.form(x.concept));
          expect(lines.some((l) => l.said?.some((f) => f.join('') === x.form)), `${g.seed} ${g.key} ${x.concept}`).toBe(true);
          expect(s.told.words.some((w) => w.concept === x.concept && w.note !== undefined)).toBe(true);
        }
      }
    }
    expect(shows().length).toBeGreaterThan(9);
    expect(seen).toBeGreaterThan(100);
    expect(blank).toBeGreaterThan(5);
  });

  it('has a plain drawing seen as what it is', () => {
    const { person, own } = games[0]!;
    const things = ['fish', 'sheep', 'jar', 'house', 'axe', 'goat'] as const;
    const signs = things.map((t) => ({ name: t, glyph: kit.pictogram(t)!.glyph }));
    const saw = person.evening([], { t: 'show', signs }, { year: 1, evening: 0 }).told.saw!;
    expect(saw.map((x) => x.concept)).toEqual(things.map((t) => (own.has(t) ? t : expect.any(String))));
  });
});

describe('the school notebook', () => {
  it('is made of words there are', () => {
    for (const c of [...kit.STARTS, ...kit.STRINGS.flatMap((s) => s.split(' '))]) expect(kit.hasConcept(c), c).toBe(true);
  });

  it('comes back once a winter, with twenty to forty-five words in an own spelling', () => {
    for (const g of games) {
      const left = g.past.findIndex((e) => e.asked.t === 'book');
      expect(left).toBeGreaterThanOrEqual(0);
      const back = g.scenes.map((s, i) => ({ s, i })).filter((q) => q.s.told.book);
      expect(back.map((q) => g.past[q.i]!.when)).toEqual(g.past.filter((e) => e.when.year > g.past[left]!.when.year && e.when.evening === 0).map((e) => e.when));
      const before = new Set<string>();
      for (const { s } of back) {
        const book = s.told.book!;
        expect(book.length).toBeGreaterThanOrEqual(20);
        expect(book.length).toBeLessThanOrEqual(45);
        for (const j of book) {
          expect(g.own.form(j.concept)).toBe(j.form);
          expect(j.written).toMatch(/^[a-z][a-z']*$/);
          expect(before.has(j.concept), j.concept).toBe(false);
          before.add(j.concept);
          expect(s.told.words.some((w) => w.concept === j.concept && w.note?.includes(j.written)), j.concept).toBe(true);
        }
        expect(book.filter((j) => j.margin).length).toBeGreaterThanOrEqual(1);
        expect(book.filter((j) => j.margin).length).toBeLessThanOrEqual(3);
        expect(book.some((j) => j.fresh)).toBe(true);
      }
    }
  });
});

describe('the end', () => {
  it('is a short scene, whether one comes a few days later or in the next year', () => {
    for (const g of games)
      for (const { scene } of g.late) {
        expect(scene.lines.length).toBeGreaterThanOrEqual(6);
        expect(scene.lines.length).toBeLessThanOrEqual(12);
        expect(new Set(scene.lines.map(spoken)).size).toBe(scene.lines.length);
        const text = scene.lines.map(spoken).join(' ');
        expect(/dog is with the neighbour/.test(text) && /dog (stands|gets) up/i.test(text), text).toBe(false);
      }
  });

  it('leaves a box, with the last pages, and a sheet if they were taught to write', () => {
    for (const g of games)
      for (const { box } of g.late) {
        expect(box.things.length).toBeGreaterThanOrEqual(4);
        expect(new Set(box.things).size).toBe(box.things.length);
        expect(box.words.length).toBeGreaterThanOrEqual(3);
        for (const w of box.words) expect(g.own.form(w.concept)).toBe(w.form);
        expect(box.book !== undefined).toBe(g.past.some((e) => e.asked.t === 'book'));
        const taught = g.past.flatMap((e) => (e.asked.t === 'write' ? e.asked.signs.map((s) => s.name) : []));
        expect(box.letter !== undefined).toBe(taught.length > 0);
        if (!box.letter) continue;
        const { lines, words, en } = box.letter;
        expect(lines.length).toBeGreaterThanOrEqual(5);
        expect(lines.length).toBeLessThanOrEqual(10);
        expect([words.length, en.length]).toEqual([lines.length, lines.length]);
        expect(new Set(en).size).toBe(en.length);
        for (const l of lines) for (const s of l) if (s.sign !== undefined) expect(taught).toContain(s.sign);
        expect(words.flat().every((w) => w.form !== '')).toBe(true);
        // What they were taught is most of what they write with.
        const named = lines.flat().filter((s) => s.sign !== undefined).length;
        expect(named / lines.flat().length).toBeGreaterThan(0.4);
      }
  });
});
