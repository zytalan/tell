/**
 * The texts of two worlds, read by the hundred: every genre is written, every word exists, every total adds up or is said to
 * be wrong, and what a text says of the world is held against what the chronicle knows.
 */
import { describe, expect, it } from 'vitest';
import * as kit from './fixtures/text.ts';
import type { Composition, DocPlan, NP } from './fixtures/text.ts';

type Text = Composition & { plan: DocPlan };

/** So many of a kind are read, spread over all towns and centuries. */
const READ = 110;

const worlds = ['a', 'c'].map((seed) => {
  const { planet, history } = kit.loadHistory(seed);
  const writers = kit.makeWriters(planet, history);
  const plans = history.settlements.filter((t) => t.id % 3 === 0).flatMap((t) => writers.plansOf(t.id));
  const texts: Text[] = kit.GENRES.flatMap((genre) => {
    const of = plans.filter((p) => p.genre === genre);
    return Array.from({ length: Math.min(READ, of.length) }, (_, i) => of[Math.floor((i * of.length) / Math.min(READ, of.length))]!);
  }).map((plan) => ({ ...writers.compose(plan), plan }));
  return { seed, planet, history, lore: new kit.Lore(planet, history), writers, plans, texts };
});
const each = (f: (w: (typeof worlds)[number], t: Text) => void): void => worlds.forEach((w) => w.texts.forEach((t) => f(w, t)));
const where = (w: { seed: string }, t: Text, utt = -1): string => `${w.seed} ${t.plan.id} ${t.plan.genre}${utt >= 0 ? `, line ${utt + 1}: ${t.english[utt]}` : ''}`;

describe('writers', () => {
  it('know every genre', () => {
    for (const { seed, plans } of worlds) for (const genre of kit.GENRES) expect(plans.filter((p) => p.genre === genre).length, `${genre} at ${seed}`).toBeGreaterThan(5);
  });

  it('write what they write whoever asks first', () => {
    for (const { planet, history, writers, seed } of worlds) {
      const towns = history.settlements.map((t) => t.id).filter((id) => id % 3 === 0 && writers.plansOf(id).length > 40);
      const some = [towns[0]!, towns[towns.length >> 1]!, towns[towns.length - 1]!];
      const others = kit.makeWriters(planet, history);
      for (const id of [...some].reverse()) {
        const [mine, theirs] = [writers.plansOf(id), others.plansOf(id)];
        expect(theirs, `plans of ${id} at ${seed}`).toEqual(mine);
        // From the last to the first, each of them twice.
        for (let i = mine.length - 1; i >= 0; i -= 5) {
          const text = JSON.stringify(others.compose(theirs[i]!));
          expect(text).toBe(JSON.stringify(writers.compose(mine[i]!)));
          expect(text).toBe(JSON.stringify(others.compose(theirs[i]!)));
        }
      }
    }
  }, 60_000);

  it('know what day it is', () => {
    const wrong = worlds.flatMap(({ seed, plans, lore }) => plans.filter((p) => !Number.isInteger(p.year) || !Number.isInteger(p.day) || p.day < 0 || p.day >= lore.yearDays).map((p) => `${seed} ${p.id} ${p.genre}: ${p.year}, day ${p.day}`));
    expect(wrong).toEqual([]);
  });

  it('are alive, and so is whoever does something in what they write', () => {
    const wrong: string[] = [];
    let n = 0;
    for (const w of worlds) {
      const folk = new kit.Folk(w.lore);
      const known = new Map<string, kit.Small>();
      for (const t of w.history.settlements)
        if (t.id % 3 === 0) for (const h of folk.houses(t.id)) for (const x of [h.father, h.mother, h.head, h.wife, h.brother, h.sister, h.bride, h.slave, h.rival, ...h.sons, ...h.daughters, ...h.circle]) known.set(x.ref.id, x);
      for (const p of w.plans) {
        // On graves and in letters laid into them the dead have the word; of some others the living speak as of the past.
        if (p.genre === 'epitaph' || p.place === 'tomb' || p.copyOf !== undefined || p.id % 3 !== 0) continue;
        const t = { ...w.writers.compose(p), plan: p };
        const seen = (x: unknown, utt: number): void => {
          if (typeof x !== 'object' || x === null) return;
          const head = (x as Partial<NP>).head;
          if (head?.t === 'name' && head.ref.t === 'small') {
            const who = known.get(head.ref.id);
            if (who) n++;
            // A matter that runs on over the turn of a year may outlive somebody by that much.
            if (who && (p.year < who.born || p.year > who.died + 1)) wrong.push(`${where(w, t, utt)}: ${who.born} to ${who.died}, in ${p.year}`);
          }
          // "Son of Karu" is said when Karu is long dead.
          for (const [k, y] of Object.entries(x)) if (k !== 'of' && k !== 'appos') seen(y, utt);
        };
        t.utterances.forEach((u, i) => seen(u, i));
      }
    }
    expect(n).toBeGreaterThan(10_000);
    // Somebody may still be laughed about, or be asked after by a brother who has not heard.
    expect(wrong.slice(0, 12), `${wrong.length} of ${n}`).toEqual([]);
  }, 60_000);

  it('copy what they copy', () => {
    const wrong: string[] = [];
    let n = 0;
    for (const w of worlds)
      for (const p of w.plans) {
        // Of a treaty each side has a wording of its own.
        if (p.copyOf === undefined || p.genre === 'treaty') continue;
        n++;
        const t = { ...w.writers.compose(p), plan: p };
        const [mine, model] = [t.utterances, w.writers.compose(w.writers.plan(p.copyOf)).utterances].map((us) => us.map((u) => JSON.stringify(u))) as [string[], string[]];
        // Of an exercise everybody writes as much as his sherd holds.
        const all = p.genre === 'school' ? Math.min(mine.length, model.length) : Math.max(mine.length, model.length);
        const k = mine.findIndex((x, i) => i < all && x !== model[i]);
        if (k >= 0 || (p.genre !== 'school' && mine.length !== model.length)) wrong.push(`${where(w, t, Math.max(0, k))}, copied from ${p.copyOf}`);
      }
    expect(wrong).toEqual([]);
    expect(n).toBeGreaterThan(200);
  }, 60_000);

  it('write to each other about the same treaty', () => {
    // The wording of the twins is not the same, the terms are.
    let n = 0;
    for (const { writers, plans, seed } of worlds)
      for (const p of plans) {
        if (p.copyOf === undefined || p.genre !== 'treaty') continue;
        const terms = (q: DocPlan): string[] => kit.counted(writers.compose(q).utterances).filter((x) => x.unit || (x.head.t === 'c' && x.head.id === 'year')).map((x) => `${x.count} ${x.unit ?? ''} ${x.head.t === 'c' ? x.head.id : ''}`).sort();
        expect(terms(p), `${seed} ${p.id}`).toEqual(terms(writers.plan(p.copyOf)));
        n++;
      }
    expect(n).toBeGreaterThan(40);
  }, 60_000);

  it('open their letters as everybody does there and then', () => {
    // "To ...", "Thus says ...", "The word of ...": one form in a town within a man's life. Only a scribbled note goes without.
    for (const { writers, plans, seed } of worlds) {
      const groups = new Map<string, string[]>();
      for (const p of plans) {
        if (p.genre !== 'letter-private' && p.genre !== 'letter-merchant') continue;
        const v = p.versions[0]!;
        const key = `${p.at}/${v.comm}/${v.tradition}/${Math.floor(p.year / 40)}`;
        (groups.get(key) ?? groups.set(key, []).get(key)!).push(writers.compose(p).english[0]!.split(' ')[0]!);
      }
      const big = [...groups.values()].filter((x) => x.length >= 5);
      expect(big.length).toBeGreaterThan(10);
      const usual = big.map((xs) => Math.max(...[...new Set(xs)].map((x) => xs.filter((y) => y === x).length)) / xs.length);
      expect(usual.reduce((a, b) => a + b, 0) / big.length, seed).toBeGreaterThan(0.8);
    }
  }, 60_000);

  it('come back from tablet to tablet', () => {
    for (const { plans, seed } of worlds) {
      const papers = new Map<string, number>();
      for (const p of plans) for (const x of [p.voice, p.to]) if (x?.t === 'small') papers.set(x.id, (papers.get(x.id) ?? 0) + 1);
      expect([...papers.values()].filter((n) => n >= 3).length, seed).toBeGreaterThan(150);
    }
  });
});

describe('words', () => {
  it('exist, and are used as what they are', () => {
    const wrong = new Set<string>();
    each((_, t) => {
      for (const u of t.utterances)
        for (const { id, as } of kit.wordsOf(u)) {
          if (!kit.hasConcept(kit.conceptId(id))) wrong.add(`${id} does not exist`);
          else if (kit.concept(id).pos !== as) wrong.add(`${id} is ${kit.concept(id).pos}, used as ${as}`);
        }
    });
    expect([...wrong]).toEqual([]);
  });

  it('stand in English without holes', () => {
    const faults: [string, RegExp][] = [
      ['a hole', /undefined|NaN|\[object|\?\?|Infinity|\u0001|\bnull\b/],
      ['spaces', /\s{2,}|\s[,.;:?]|^\s|\s$/],
      ['marks', /[,.;:?]{2,}|[!\u2014]/],
      ['no beginning', /^[^A-Z0-9"]/],
      ['a word twice', /\b(?!her\b|had\b|that\b)([A-Za-z]+) \1\b(?!-)/],
      ['a before a vowel', /\ba (?!one\b|ewe\b|uni|use)[aeiou]\w/i],
      ['an before a consonant', /\ban (?!hour\b|heir\b|honest\b|honour)[bcdfghjklmnpqrstvwxyz]/i],
      ['two articles', /\b(?:the|an?|my|your|his|their|our) (?:the|an?|my|your|his|their|our)\b/i],
      ['a month twice', /month of \S+-Month/],
      ['a verb of somebody else', /\b(?:I is|I has|(?<!and )I are|you is|you was|he are|they is|they was|we is|we was)\b/],
    ];
    const wrong: string[] = [];
    each((w, t) => {
      if (t.english.length !== t.utterances.length || t.english.length === 0) wrong.push(`${where(w, t)}: ${t.utterances.length} sentences, ${t.english.length} in English`);
      for (const [i, en] of [t.title, ...t.english, ...t.claims.map((x) => x.truth ?? 'True')].entries()) {
        for (const [what, re] of faults) if (re.test(en)) wrong.push(`${where(w, t)}, ${what}: ${en}`);
        if (i > 0 && i <= t.english.length && !/[.,:?]$/.test(en)) wrong.push(`${where(w, t)}, no end: ${en}`);
      }
    });
    expect(wrong).toEqual([]);
  });
});

describe('figures', () => {
  it('add up, unless a claim says that they do not', () => {
    const wrong: string[] = [];
    let sums = 0;
    each((w, t) => {
      if (t.plan.genre === 'king-list' || t.plan.genre === 'annals') return;
      for (const x of kit.sumsOf(t)) {
        // Captives are counted and fed in one sum; there are no lines to add up.
        if (x.lines === 0) continue;
        sums++;
        if (x.owned === (x.says === x.lines)) wrong.push(`${where(w, t, x.utt)} says ${x.says}, the lines ${x.lines}`);
      }
    });
    expect(wrong).toEqual([]);
    expect(sums).toBeGreaterThan(200);
  });

  it('are wrong one time in forty', () => {
    let [sums, slips] = [0, 0];
    for (const { writers, plans } of worlds)
      for (const p of plans.filter((x) => x.genre === 'receipt' || x.genre === 'ration-list')) {
        if (p.id % 2 !== 0) continue;
        for (const x of kit.sumsOf(writers.compose(p))) {
          sums++;
          if (x.owned) slips++;
        }
      }
    expect(sums).toBeGreaterThan(1500);
    expect(slips / sums).toBeGreaterThan(0.012);
    expect(slips / sums).toBeLessThan(0.04);
  });

  it('of the lists of kings are those of the kings', () => {
    let lists = 0;
    for (const w of worlds)
      for (const p of w.plans.filter((x) => x.genre === 'king-list')) {
        const c = w.writers.compose(p);
        const t = { ...c, plan: p };
        // A copy was made long after the list.
        const written = p.copyOf === undefined ? p.year : w.writers.plan(p.copyOf).year;
        const [kings, years] = c.utterances.flatMap((u, i) => (u.t === 'sum' ? [{ i, n: u.np.count as number }] : []));
        if (!kings || !years) continue;
        lists++;
        const entries = c.claims.filter((x) => x.about === 'reign' && x.utt < kings.i && (x.person !== undefined || x.honesty === 'legend') && x.honesty !== 'omits');
        let men = 0;
        let long = 0;
        for (const x of entries) {
          const u = c.utterances[x.utt]!;
          const line = kit.counted(u);
          const of = (id: string): NP[] => line.filter((y) => y.head.t === 'c' && y.head.id === id);
          const house = kit.amount(of('king'));
          // "He died before he had sat on the throne for one year": that is none.
          const cut = u.t === 's' && u.cs.some((y) => y.sub?.some((z) => z.link === 'before'));
          const n = cut ? 0 : kit.amount(of('year'));
          men += house || 1;
          long += n;
          // A line about one king that is said to be true gives him the years he had.
          if (house || x.honesty !== 'true' || x.person === undefined || (n === 0 && !cut)) continue;
          const reigns = w.history.polities[x.polity!]!.reigns;
          const spans = reigns.flatMap((r, i) => (r.person === x.person ? [(reigns[i + 1]?.from ?? written) - r.from, written - r.from] : []));
          // A king of another house is counted to the end of his state.
          const end = w.history.polities[x.polity!]!.ended;
          if (end >= 0) spans.push(...reigns.filter((r) => r.person === x.person).map((r) => end - r.from));
          expect(spans, where(w, t, x.utt)).toContain(n);
        }
        expect(men, where(w, t, kings.i)).toBe(kings.n);
        // Who sits on the throne has not finished: his years so far are in the total and not in his line.
        const now = w.history.polities.flatMap((q) => q.reigns.filter((r) => r.person === entries[entries.length - 1]!.person)).map((r) => written - r.from);
        const slip = c.claims.some((x) => x.utt === years.i && x.about === 'quantity');
        if (!slip) expect([long, ...now.map((n) => long + n)], where(w, t, years.i)).toContain(years.n);
      }
    expect(lists).toBeGreaterThan(40);
  });
});

describe('claims', () => {
  it('belong to a sentence, and say what was really the case', () => {
    const wrong: string[] = [];
    each((w, t) => {
      for (const x of t.claims) {
        if (x.utt < 0 || x.utt >= t.utterances.length) wrong.push(`${where(w, t)}: a claim about no sentence`);
        if (x.honesty !== 'true' && !x.truth) wrong.push(`${where(w, t, x.utt)}: ${x.honesty}, but not what was`);
      }
    });
    expect(wrong).toEqual([]);
  });

  it('are about what had happened by then', () => {
    const wrong: string[] = [];
    let n = 0;
    let last = 0;
    each((w, t) => {
      // Kings write to each other before they marry or march, and the last words of a town are of the days before its end.
      const ahead = t.plan.genre === 'letter-royal' || t.plan.genre === 'last-word' ? 1 : 0;
      for (const x of t.claims) {
        if (x.event === undefined) continue;
        n++;
        const e = w.history.events[x.event];
        if (!e) wrong.push(`${where(w, t, x.utt)}: event ${x.event} does not exist`);
        else if (e.year > t.plan.year + ahead) wrong.push(`${where(w, t, x.utt)}: written in ${t.plan.year}, happened in ${e.year}`);
        else if (x.settlement !== undefined && 'settlement' in e && e.settlement !== x.settlement) wrong.push(`${where(w, t, x.utt)}: at ${x.settlement}, happened at ${e.settlement}`);
      }
      for (const id of t.plan.events) if (w.history.events[id]!.year > t.plan.year + ahead) wrong.push(`${where(w, t)}: knows event ${id} too early`);
      if (t.plan.genre !== 'last-word') return;
      last++;
      const e = w.history.events[t.plan.events[0]!]!;
      const days = (e.year - t.plan.year) * w.lore.yearDays + w.lore.dayOf(e) - t.plan.day;
      if (days < 1 || days > 12) wrong.push(`${where(w, t)}: written ${days} days before the end`);
    });
    expect(wrong).toEqual([]);
    expect(n).toBeGreaterThan(1500);
    expect(last).toBeGreaterThan(100);
  });

  it('count the dead as they were, or say that they are too many', () => {
    const wrong: string[] = [];
    let [plain, proud] = [0, 0];
    each((w, t) => {
      for (const x of t.claims) {
        const e = x.about === 'quantity' && x.event !== undefined ? w.history.events[x.event] : undefined;
        const real = e?.t === 'battle' || e?.t === 'sack' ? e.dead : e?.t === 'deportation' ? e.people : undefined;
        const said = kit.counted(t.utterances[x.utt]).map((y) => y.count as number);
        if (real === undefined || said.length === 0) continue;
        if (x.honesty === 'true') {
          plain++;
          if (!said.includes(real)) wrong.push(`${where(w, t, x.utt)}: there were ${real}`);
        } else if (x.honesty === 'inflated') {
          proud++;
          if (Math.max(...said) <= real || !x.truth!.replaceAll(',', '').includes(String(real))) wrong.push(`${where(w, t, x.utt)}: inflated, and there were ${real} (${x.truth})`);
        }
      }
    });
    expect(wrong).toEqual([]);
    expect(plain).toBeGreaterThan(30);
    expect(proud).toBeGreaterThan(30);
  });

  it('give kings the fathers they had', () => {
    const wrong: string[] = [];
    let n = 0;
    each((w, t) => {
      t.utterances.forEach((u, i) =>
        kit.walk(u, (y) => {
          const np = y as unknown as NP;
          if (np.t !== 'np' || np.head.t !== 'name' || np.head.ref.t !== 'person') return;
          const child = w.history.persons[np.head.ref.id]!;
          for (const x of np.appos ?? []) {
            if (x.head.t !== 'c' || !['son', 'daughter'].includes(x.head.id) || x.of?.head.t !== 'name' || x.of.head.ref.t !== 'person') continue;
            n++;
            const of = x.of.head.ref.id;
            if (child.father === of || child.mother === of) continue;
            if (t.claims.some((z) => z.honesty !== 'true' && z.honesty !== 'inflated' && (z.utt === i || z.person === child.id))) continue;
            wrong.push(`${where(w, t, i)}: he was no child of ${of}`);
          }
        }),
      );
    });
    expect(wrong).toEqual([]);
    expect(n).toBeGreaterThan(200);
  });
});

describe('stories', () => {
  it('fill the winter of the last speaker', () => {
    for (const { planet, history, seed } of worlds) {
      const story = kit.lastStory(planet, history);
      const names = kit.plainNames(planet, history);
      expect(story.parts.length, seed).toBeGreaterThanOrEqual(6);
      expect(story.parts.length, seed).toBeLessThanOrEqual(10);
      for (const part of story.parts) {
        // Between one minute and two. The sentences are short, so there are more of them than one would think.
        const words = kit.translate(part.utterances, names, true).join(' ').split(' ').length;
        expect(words, `${seed}: ${part.title}`).toBeGreaterThan(90);
        expect(words, `${seed}: ${part.title}`).toBeLessThan(220);
        for (const u of part.utterances) for (const { id } of kit.wordsOf(u)) expect(kit.hasConcept(kit.conceptId(id)), id).toBe(true);
      }
    }
  });
});
