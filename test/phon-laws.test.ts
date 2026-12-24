import { beforeAll, describe, expect, it } from 'vitest';
import { Rng } from '../src/kernel/index.ts';
import {
  FAMILIES,
  FLAVOUR_IDS,
  LAWS,
  advance,
  applyLaw,
  branch,
  check,
  coin,
  foundPhonology,
  inventoryOf,
  ipa,
  judge,
  pack,
  parse,
  proposeLaw,
  schemaOf,
  startState,
  syllableCount,
  withForms,
  type PhonState,
  type Verdict,
} from '../src/tongue/phon/index.ts';
import { Profile } from '../src/tongue/phon/profile.ts';
import { lawOf } from '../src/tongue/phon/schema.ts';
import type { Form, SoundLaw } from '../src/tongue/types.ts';

/** One language from its founding to the year 6000, without a single new word: the hardest case for homophones. */
interface Lineage {
  flavour: string;
  states: PhonState[];
  laws: { year: number; law: SoundLaw; verdict: Verdict }[];
  asked: number;
}

const YEARS = 6000;

function live(seed: number, words: number): Lineage {
  const rng = Rng.of('lineage', seed);
  const p = foundPhonology(rng.fork('sounds'), { flavour: FLAVOUR_IDS[seed % FLAVOUR_IDS.length]! });
  const taken = new Set<Form>();
  const r = rng.fork('words');
  while (taken.size < words) taken.add(coin(r, p, { taken }));
  let state = startState(rng.fork('state'), [...taken], p.stress);
  const out: Lineage = { flavour: p.flavour, states: [state], laws: [], asked: 0 };
  for (let year = 0; ; ) {
    year += rng.fork('pause', year).between(40, 100);
    if (year > YEARS) return out;
    out.asked++;
    const law = proposeLaw(rng.fork('law', year), state, { year });
    if (!law) continue;
    out.laws.push({ year, law, verdict: judge(state, law) });
    state = advance(state, law, year);
    out.states.push(state);
  }
}

let lineages: Lineage[] = [];
beforeAll(() => {
  lineages = Array.from({ length: 20 }, (_, k) => live(k, 350));
}, 120_000);

const share = (n: number, of: number): number => n / Math.max(1, of);
const mean = (l: readonly number[]): number => l.reduce((a, b) => a + b, 0) / l.length;

describe('the catalogue', () => {
  it('has well over a hundred kinds of change, each with a name and a language it is known from', () => {
    expect(LAWS.length).toBeGreaterThanOrEqual(250);
    expect(new Set(LAWS.map((s) => s.id)).size).toBe(LAWS.length);
    for (const s of LAWS) {
      expect(FAMILIES, s.id).toContain(s.family);
      expect(s.name, s.id).toMatch(/^\S.*[^.!]$/);
      expect(s.seen, s.id).toMatch(/^[A-Z]/);
      expect(schemaOf(s.id)).toBe(s);
    }
    for (const f of FAMILIES) expect(LAWS.filter((s) => s.family === f).length, f).toBeGreaterThanOrEqual(5);
  });

  it('writes rules that can be read, explains them in plain words, and every kind happens to some language', () => {
    const waiting = new Set(LAWS);
    const profile = new Profile();
    const look = (state: Pick<PhonState, 'forms' | 'stress'>, rng: Rng, only: Iterable<(typeof LAWS)[number]>): void => {
      profile.read(pack(state.forms), state.stress);
      for (const s of [...only]) {
        const w = s.weight(profile);
        expect(Number.isFinite(w) && w >= 0, s.id).toBe(true);
        if (w === 0) continue;
        for (const draft of s.instances(rng.fork(s.id), profile)) {
          const law = lawOf(s, draft);
          for (const r of law.rules) expect(check(r), `${s.id}: ${r}`).toBeNull();
          expect(law.rules.length, s.id).toBeGreaterThan(0);
          expect(law.gloss, `${s.id}: ${law.gloss}`).toMatch(/^[^\s!]+( [^\s!]+)*\.$/);
          // Either a word with a capital, or the sound itself, which has none.
          expect(law.gloss, s.id).toMatch(/^([A-Z][a-z]*|[^\s,]{1,3}),? /);
          if (applyLaw(law, state.forms).some((f, i) => f !== state.forms[i])) waiting.delete(s);
        }
      }
    };
    // Every kind is tried on every founder; those still waiting on later stages as well.
    for (const [k, l] of lineages.entries()) look(l.states[0]!, Rng.of('look', k), LAWS);
    for (const [k, l] of lineages.entries()) for (let i = 8; i < l.states.length; i += 8) look(l.states[i]!, Rng.of('later', k, i), waiting);
    // Sounds so rare that twenty lineages need not meet them where these changes look for them.
    const rare = ['ˈkoɽa', 'ˈmoɽi', 'ˈçima', 'ˈreçto', 'ˈlaxsa', 'ˈofsi', 'ˈtasfe', 'ˈnisxo', 'ˈruka', 'ˈpema', 'ˈtiʝo', 'ˈmara'].map(parse);
    look({ forms: rare, stress: { t: 'initial' } }, Rng.of('rare'), waiting);
    const rarer = ['ˈk͡pana', 'ˈɡ͡bosi', 'ˈm̥ali', 'ˈl̥ano', 'ˈpekʷe', 'ˈpenkʷe', 'ˈtakʷa', 'ˈmena'].map(parse);
    look({ forms: rarer, stress: { t: 'initial' } }, Rng.of('rarer'), waiting);
    const level = ['mana', 'tariko', 'senuma', 'kalipa', 'oritame', 'nasu', 'pelaku', 'umaneri'].map(parse);
    look({ forms: level, stress: { t: 'none' } }, Rng.of('level'), waiting);
    expect([...waiting].map((s) => s.id)).toEqual([]);
  });

  it('cannot do anything without the sounds it needs', () => {
    const profile = new Profile().read(pack(['mana', 'nama', 'mama', 'nana', 'ama', 'ana'].map(parse)), { t: 'none' });
    for (const id of ['grimm', 'palatal-loss', 'rhotacism', 'l-vocalisation', 'h-loss', 'great-shift', 'i-umlaut', 'final-devoicing'])
      expect(schemaOf(id)?.weight(profile) ?? 0, id).toBe(0);
  });
});

describe('six thousand years of sound laws', () => {
  it('never leave a language without a next step', () => {
    for (const l of lineages) expect(share(l.laws.length, l.asked), l.flavour).toBeGreaterThan(0.95);
  });

  it('change some words each time, but not the whole language', () => {
    for (const l of lineages)
      for (const { law, verdict } of l.laws) {
        const says = `${l.flavour}: ${law.name}: ${law.rules.join('; ')} (${verdict.touched})`;
        expect(verdict.touched, says).toBeGreaterThanOrEqual(0.02);
        expect(verdict.touched, says).toBeLessThanOrEqual(schemaOf(law.schema)!.most ?? 0.6);
      }
    const usual = mean(lineages.flatMap((l) => l.laws.map((x) => x.verdict.touched)));
    expect(usual).toBeGreaterThan(0.05);
    expect(usual).toBeLessThan(0.15);
  });

  it('leave languages that people could speak', () => {
    for (const l of lineages)
      for (const s of l.states) {
        const says = `${l.flavour} in ${s.year}`;
        const { consonants, vowels } = inventoryOf(s.forms);
        const size = consonants.length + vowels.length;
        expect(size, says).toBe(s.inventory.length);
        expect(size, says).toBeGreaterThanOrEqual(11);
        expect(size, says).toBeLessThanOrEqual(55);
        const length = mean(s.forms.map((f) => f.length));
        expect(length, says).toBeGreaterThan(2);
        expect(length, says).toBeLessThan(9);
        const times = new Map<Form, number>();
        for (const f of s.forms) times.set(f, (times.get(f) ?? 0) + 1);
        const alike = s.forms.filter((f) => times.get(f)! > 1).length;
        expect(share(alike, s.forms.length), says).toBeLessThan(0.06);
        for (const f of s.forms) expect(syllableCount(f), `${says}: ${ipa(f)}`).toBeGreaterThan(0);
      }
    // Languages neither wear away nor swell: on the whole, words are about as long as they were.
    const start = mean(lineages.map((l) => mean(l.states[0]!.forms.map((f) => f.length))));
    const end = mean(lineages.map((l) => mean(l.states[l.states.length - 1]!.forms.map((f) => f.length))));
    expect(Math.abs(end - start)).toBeLessThan(0.8);
  });

  it('do not take back in one century what they did in the last', () => {
    for (const l of lineages)
      for (const s of [l.states[l.states.length - 1]!])
        for (const [i, late] of s.past.entries())
          for (const early of s.past.slice(i + 1)) {
            if (late.year - early.year > 250) break;
            const back = late.pairs.filter(([a, b]) => early.pairs.some(([x, y]) => x === b && y === a));
            expect(back, `${l.flavour}: ${early.schema} in ${early.year}, ${late.schema} in ${late.year}`).toEqual([]);
          }
  });

  it('take a different way in every language', () => {
    const used = new Map<string, number>();
    for (const l of lineages) for (const { law } of l.laws) used.set(law.schema, (used.get(law.schema) ?? 0) + 1);
    const total = [...used.values()].reduce((a, b) => a + b, 0);
    expect(used.size).toBeGreaterThan(190);
    expect(Math.max(...used.values()) / total).toBeLessThan(0.035);
    const kinds = lineages.map((l) => new Set(l.laws.map((x) => x.law.schema)));
    const common: number[] = [];
    kinds.forEach((a, i) => kinds.slice(i + 1).forEach((b) => common.push([...a].filter((x) => b.has(x)).length / Math.min(a.size, b.size))));
    expect(mean(common)).toBeLessThan(0.45);
    expect(Math.max(...common)).toBeLessThan(0.7);
  });

  it('keep drifting in one direction for a while', () => {
    // Laws that weaken consonants come in stretches: a second one follows sooner than chance would have it.
    let after = 0;
    let afterAll = 0;
    let ever = 0;
    let all = 0;
    for (const l of lineages) {
      const weak = l.laws.map((x) => schemaOf(x.law.schema)!.drift.strength ?? 0);
      weak.forEach((w, i) => {
        all++;
        if (w < 0) ever++;
        if (i > 0 && weak[i - 1]! > 0) {
          afterAll++;
          if (w < 0) after++;
        }
      });
    }
    expect(share(after, afterAll)).toBeLessThan(share(ever, all));
  });
});

describe('choosing a law', () => {
  const start = (words = 300): PhonState => {
    const rng = Rng.of('choosing');
    const p = foundPhonology(rng.fork('sounds'), { flavour: 'river' });
    const taken = new Set<Form>();
    const r = rng.fork('words');
    while (taken.size < words) taken.add(coin(r, p, { taken }));
    return startState(rng.fork('state'), [...taken], p.stress);
  };

  it('gives the same law for the same seed, whatever was asked before', () => {
    const s = start();
    const ask = (): (SoundLaw | null)[] => [1, 2, 3, 4, 5].map((k) => proposeLaw(Rng.of('ask', k), s, { year: 100 * k }));
    const first = ask();
    live(3, 60);
    expect(ask()).toEqual(first);
    expect(new Set(first.map((l) => l?.schema)).size).toBeGreaterThan(2);
  });

  it('leaves the old state alone, so that daughters can go their own ways', () => {
    const s = start();
    const copy = structuredClone(s);
    const rng = Rng.of('daughters');
    let a = branch(rng.fork('a'), s);
    let b = branch(rng.fork('b'), s);
    for (let year = 70; year < 2500; year += 70) {
      const x = proposeLaw(rng.fork('a', year), a, { year });
      const y = proposeLaw(rng.fork('b', year), b, { year });
      if (x) a = advance(a, x, year);
      if (y) b = advance(b, y, year);
    }
    expect(s).toEqual(copy);
    const same = a.forms.filter((f, i) => f === b.forms[i]).length;
    expect(same / a.forms.length).toBeLessThan(0.4);
  });

  it('avoids what it is told to avoid', () => {
    const s = start();
    for (let k = 0; k < 20; k++) {
      const law = proposeLaw(Rng.of('avoid', k), s)!;
      expect(proposeLaw(Rng.of('avoid', k), s, { avoid: [law.schema] })?.schema).not.toBe(law.schema);
    }
  });

  it('moves towards the sounds of the neighbours', () => {
    const s = start();
    const theirs = [...s.inventory.filter((id) => id !== parse('p').charCodeAt(0)), ...['x', 'ɣ', 'y', 'ø', 'z', 'ʒ', 'ʃ', 'tʃ', 'ts'].map((x) => parse(x).charCodeAt(0))];
    const gain = (neighbours: number[][]): number => {
      let n = 0;
      for (let k = 0; k < 150; k++) {
        const law = proposeLaw(Rng.of('contact', k), s, { neighbours });
        if (!law) continue;
        const now = new Set(advance(s, law, 0).inventory);
        n += theirs.filter((id) => now.has(id)).length - theirs.filter((id) => s.inventory.includes(id)).length;
      }
      return n;
    };
    expect(gain([theirs])).toBeGreaterThan(gain([]));
  });

  it('judges a law from elsewhere', () => {
    const s = withForms(start(), ['ˈpata', 'ˈtaka', 'ˈkapa', 'ˈbada', 'ˈdaɡa', 'ˈɡaba', 'ˈmana', 'ˈnama', 'ˈlama', 'ˈrana'].map(parse));
    const law = (rules: string[]): SoundLaw => ({ schema: 'voicing', name: '', rules, gloss: '' });
    expect(judge(s, law(['p t k > b d g / V_V']))).toMatchObject({ touched: 0.3, homophones: 0 });
    expect(judge(s, law(['p t k > b d g / V_V'])).fit).toBe(true);
    expect(judge(s, law(['x > k'])).fit).toBe(false);
    expect(judge(s, law(['p t k b d g m n l r > t'])).fit).toBe(false);
  });
});
