import { describe, expect, it } from 'vitest';
import { TECHS } from '../src/history/types.ts';
import { MINERALS } from '../src/planet/types.ts';
import { PICT_ALIASES, PICT_NAMES } from '../src/script/pictograms.ts';
import {
  ALIASES, concept, conceptId, CONCEPTS, CORE, DERIVATIONS, GRAM_PATHS, hasConcept, TOPICS, TRAVELLING, available,
} from '../src/tongue/concepts/index.ts';

const GOODS = 'grain wine oil wool cloth dye timber incense ivory horse fish honey pot papyrus fur spice glass bronze slave'.split(' ');
const DOMAINS = 'sky storm sun moon earth sea river grain herds love war death craft writing healing fire fate hunt trade'.split(' ');
const ROLES = 'ruler consort heir general governor priest scribe merchant rebel prophet'.split(' ');
const WORKS = 'temple palace wall canal archive granary harbour tomb market workshop stela'.split(' ');
const LANDMARKS = 'river lake range peak volcano desert plain plateau forest marsh sea gulf strait island cape valley'.split(' ');
const TRAITS =
  'white black red green blue big small long broad deep cold warm swift slow salt sweet reed fish smoke fire snow stone sand mud eagle wolf bear tree forest bright dark high low old two three horn tooth back head mouth hand'.split(' ');

describe('concepts', () => {
  it('have unique ids and only point to each other', () => {
    expect(new Set(CONCEPTS.map((c) => c.id)).size).toBe(CONCEPTS.length);
    expect(CONCEPTS.length).toBeGreaterThan(1100);
    const lost: string[] = [];
    const check = (from: string, id: string): void => {
      if (!hasConcept(id)) lost.push(`${from} > ${id}`);
    };
    for (const c of CONCEPTS) {
      for (const [to, w] of c.drift ?? []) {
        check(c.id, to);
        expect(w).toBeGreaterThan(0);
        expect(w).toBeLessThanOrEqual(1);
        expect(to).not.toBe(c.id);
      }
      for (const [parts] of c.build ?? []) for (const p of parts) check(c.id, p);
      for (const [, base] of c.derive ?? []) check(c.id, base);
    }
    for (const g of GRAM_PATHS) check('grammar', g.from);
    for (const [k, v] of Object.entries(ALIASES)) check(k, v);
    for (const [k, v] of Object.entries(TRAVELLING)) for (const id of v) check(k, id);
    for (const t of TOPICS) for (const id of [...t.concepts, ...t.more]) check(t.id, id);
    for (const id of CORE) check('core', id);
    expect(lost).toEqual([]);
  });

  it('cover what the other stages speak of', () => {
    const wanted = [...MINERALS, ...TECHS, ...GOODS, ...DOMAINS, ...ROLES, ...WORKS, ...LANDMARKS, ...TRAITS];
    expect(wanted.filter((id) => !hasConcept(conceptId(id)))).toEqual([]);
  });

  it('refer to pictograms that exist', () => {
    const drawn = new Set<string>([...PICT_NAMES, ...Object.keys(PICT_ALIASES)]);
    expect(CONCEPTS.filter((c) => c.pict && !drawn.has(c.pict)).map((c) => c.id)).toEqual([]);
  });

  it('have sane numbers and frames', () => {
    for (const c of CONCEPTS) {
      expect(c.keep, c.id).toBeGreaterThanOrEqual(0.3);
      expect(c.keep, c.id).toBeLessThanOrEqual(0.97);
      expect(c.freq, c.id).toBeGreaterThanOrEqual(1);
      expect(c.freq, c.id).toBeLessThanOrEqual(100);
      if (c.pos === 'v') expect(c.frame, c.id).toBeTruthy();
      if (c.pos === 'n') expect(c.sort, c.id).toBeTruthy();
    }
    expect(CORE.length).toBe(200);
    expect(new Set(CORE).size).toBe(200);
    expect(DERIVATIONS.length).toBeGreaterThan(12);
  });

  it('are said in correct English', () => {
    const v = (id: string): string => {
      const c = concept(id);
      return c.pos === 'v' ? `${c.en.past} ${c.en.pp} ${c.en.ing}` : '?';
    };
    expect(v('go')).toBe('went gone going');
    expect(v('take')).toBe('took taken taking');
    expect(v('write')).toBe('wrote written writing');
    expect(v('swear')).toBe('swore sworn swearing');
    expect(v('flee')).toBe('fled fled fleeing');
    expect(v('swim')).toBe('swam swum swimming');
    expect(v('die')).toBe('died died dying');
    const p = (id: string): string | undefined => {
      const c = concept(id);
      return c.pos === 'n' ? c.en.p : undefined;
    };
    expect(p('child')).toBe('children');
    expect(p('foot')).toBe('feet');
    expect(p('wife')).toBe('wives');
    expect(p('ox')).toBe('oxen');
    expect(p('enemy')).toBe('enemies');
    expect(p('gold')).toBeUndefined();
  });

  it('come and go with techniques and country', () => {
    const inland = new Set(available(['farming'], [], ['mountain']).map((c) => c.id));
    expect(inland.has('iron')).toBe(false);
    expect(inland.has('water')).toBe(true);
    expect(inland.has('whale')).toBe(false);
    const coast = new Set(available(['farming', 'iron', 'copper', 'sail'], ['town', 'state'], ['sea']).map((c) => c.id));
    expect(coast.has('iron')).toBe(true);
    expect(coast.has('king')).toBe(true);
  });
});
