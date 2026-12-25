import { describe, expect, it } from 'vitest';
import { makeHistory, type HEvent } from '../src/history/index.ts';
import { makePlanet } from '../src/planet/index.ts';
import { makeScripts } from '../src/script/index.ts';
import { makeTongues } from '../src/tongue/index.ts';
import { sentence, titleOf } from '../src/worker/queries/events.ts';
import { QUERIES } from '../src/worker/queries/index.ts';
import { isRef, plainText, type Kind, type Part, type Rich, type SheetModel } from '../src/worker/queries/rich.ts';
import { roman, Teller } from '../src/worker/queries/teller.ts';
import { World } from '../src/world.ts';

const planet = makePlanet('small', { freq: 24 });
const history = makeHistory(planet, { endYear: 3400, presentYear: 3900, founders: 9 });
const tongues = makeTongues(planet, history);
const w = World.of({ planet, history, tongues, scripts: makeScripts(planet, history, tongues) });
const YEAR = 2600;

const many: Partial<Record<Kind, number>> = {
  world: 1, people: history.communities.length, town: history.settlements.length, state: history.polities.length, person: history.persons.length, event: history.events.length, landmark: planet.landmarks.length, god: history.deities.length,
};

/** What is wrong with a sentence, if anything. */
function flaw(text: Rich, whole = true): string | undefined {
  const s = plainText(text);
  if (/undefined|null|NaN|\[object/.test(s)) return `says something odd: ${s}`;
  if (/ {2}| [,.;:]|,,|\.\.|^\s|\s$/.test(s)) return `is badly set: ${JSON.stringify(s)}`;
  if (whole && !/\.$/.test(s)) return `has no end: ${s}`;
  if (whole && !/^[\p{Lu}\p{N}ʼʔʕ'‘“]/u.test(s)) return `has no beginning: ${s}`;
  for (const b of text)
    if (isRef(b)) {
      const n = many[b.to];
      if (n === undefined || b.id < 0 || b.id >= n || !Number.isInteger(b.id)) return `names ${b.to} ${b.id}, which there is not: ${s}`;
      if (!b.text) return `names something without a name: ${s}`;
    }
  return undefined;
}

function flaws(m: SheetModel): string[] {
  const out: (string | undefined)[] = m.opening.map((t) => flaw(t));
  if (!m.title) out.push('has no title');
  const inside = (p: Part): (string | undefined)[] => {
    switch (p.t) {
      case 'prose':
        return p.text.map((t) => flaw(t));
      case 'annals':
      case 'chain':
        return (p.t === 'annals' ? p.rows : p.links).map((r) => flaw(r.text));
      case 'list':
        return p.rows.flatMap((r) => [flaw(r.text, false), flaw([r.left], false)]);
      case 'curve':
        return [p.values.every((v) => Number.isFinite(v) && v >= 0) && p.values.length > 0 ? undefined : 'has a curve that is none', ...p.marks.map((x) => (x.year < p.from || x.year > p.from + p.values.length * p.step ? `marks ${x.year} beside its curve` : undefined))];
      case 'spans':
        return p.rows.map((r) => (r.to > r.from && r.from >= p.from && r.to <= p.to && (r.ref || r.text) ? undefined : `has a bad span ${r.from}-${r.to}`));
      case 'kin':
        return [...p.parents, ...p.spouses, ...p.children].map((r) => flaw([r], false));
    }
  };
  out.push(...m.parts.flatMap(inside));
  return out.filter((x): x is string => x !== undefined).map((x) => `${m.kind} ${m.id} ${x}`);
}

const about = (kind: Kind, id: number, year = YEAR): SheetModel => QUERIES.sheet.run(w, { kind, id, year })!;

describe('what happened', () => {
  const t = new Teller(w, YEAR);
  it('is told in whole sentences, whatever it was', () => {
    const wrong: string[] = [];
    const kinds = new Set<HEvent['t']>();
    for (const e of history.events) {
      kinds.add(e.t);
      const bad = flaw(sentence(t, e)) ?? flaw(titleOf(t, e), false);
      if (bad) wrong.push(`${e.t} ${e.id} ${bad}`);
    }
    expect(wrong.slice(0, 5)).toEqual([]);
    expect(kinds.size).toBeGreaterThan(20);
  });
});

describe('sheets', () => {
  const sample = (n: number, all: number): number[] => Array.from({ length: Math.min(n, all) }, (_, i) => Math.floor((i * all) / Math.min(n, all)));
  for (const kind of ['world', 'people', 'town', 'state', 'person', 'event', 'landmark'] as const)
    it(`about a ${kind} say true things in good order, before its time, in it and after`, () => {
      const wrong: string[] = [];
      for (const id of sample(40, many[kind]!)) for (const year of kind === 'person' || kind === 'event' ? [YEAR] : [-200, 900, YEAR, 3700]) wrong.push(...flaws(about(kind, id, year)).map((x) => `${x} (${year})`));
      expect(wrong.slice(0, 5)).toEqual([]);
    });

  it('can be sent from the worker as they are, and are the same every time', () => {
    for (const [kind, id] of [['town', 0], ['state', 1], ['world', 0]] as const) {
      const m = about(kind, id);
      expect(structuredClone(m)).toEqual(m);
      expect(about(kind, id)).toEqual(m);
      expect(JSON.stringify(m).length).toBeLessThan(60_000);
    }
  });

  it('about nothing are empty', () => {
    expect(QUERIES.sheet.run(w, { kind: 'town', id: 99_999, year: 0 })).toBeNull();
    expect(QUERIES.sheet.run(w, { kind: 'sign', id: 0, year: 0 })).toBeNull();
  });

  it('tell the causes that the history knows, and nothing else', () => {
    const e = history.events.find((x) => x.causes.length > 1)!;
    const chain = about('event', e.id).parts.find((p) => p.t === 'chain' && p.head === 'What led to it');
    if (chain?.t !== 'chain') throw new Error('no chain');
    const direct = chain.links.filter((l) => l.depth === 1).map((l) => l.event);
    expect(new Set(direct)).toEqual(new Set(e.causes.filter((x) => direct.includes(x))));
    for (const l of chain.links) expect(l.year).toBeLessThanOrEqual(e.year);
  });
});

describe('the atlas', () => {
  it('has the same number of languages everywhere', () => {
    const f = QUERIES.film.run(w, {});
    const said = plainText(about('world', 0).parts.flatMap((p) => (p.t === 'prose' ? p.text : [])).find((x) => plainText(x).includes('They speak'))!);
    expect(said).toContain(`They speak ${f.spoken[Math.floor((YEAR - f.dawn) / 25)]} languages`);
  });
  it('names every town, state and people there is in a year', () => {
    const n = QUERIES.names.run(w, { year: YEAR });
    expect(n.towns.map(([id]) => id)).toEqual(w.chronicle.townsAt(YEAR));
    expect(n.states.map(([id]) => id)).toEqual(w.chronicle.statesAt(YEAR));
    expect(n.peoples.every(([, name]) => name.length > 0)).toBe(true);
  });
});

it('rulers are counted as historians count them', () => {
  expect([1, 2, 3, 4, 5, 9, 14, 19, 40, 48].map(roman)).toEqual(['I', 'II', 'III', 'IV', 'V', 'IX', 'XIV', 'XIX', 'XL', 'XLVIII']);
});
