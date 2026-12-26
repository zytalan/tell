import { describe, expect, it } from 'vitest';
import * as kit from './fixtures/scripts.ts';
import type { Script, ScriptKind, Sign, SignToken } from '../src/script/types.ts';
import type { Doc, DocPlan, Genre } from '../src/text/types.ts';

/** Three worlds for what is quickly counted, the first of them for texts. */
const worlds = ['a', 'b', 'c'].map((seed) => ({ seed, ...kit.loadScripts(seed) }));
const { planet, history, tongues, scripts } = worlds[0]!;
const writers = kit.makeWriters(planet, history);
const corpus = kit.makeCorpus(writers, tongues, scripts);

/** The first few things that are wrong with a list, instead of ten thousand assertions. */
function faults<T>(things: Iterable<T>, what: (x: T) => string | false | undefined): string[] {
  const out: string[] = [];
  for (const x of things) {
    const bad = what(x);
    if (bad) out.push(bad);
    if (out.length >= 5) break;
  }
  return out;
}

const alive = (x: Sign, year: number): boolean => x.born <= year && (x.died < 0 || year < x.died);
const now = (x: Sign, year: number) => x.readings.filter((r) => r.from <= year && year < r.to);
const kindAt = (s: Script, year: number): ScriptKind => s.kind.filter((k) => k.from <= year).at(-1)!.kind;
const everySign = worlds.flatMap((w) => w.scripts.scripts.flatMap((s) => s.signs.map((x) => ({ w, s, x, at: `${w.seed}, sign ${x.id} of script ${s.id}` }))));

/** Some texts of each script, evenly spread over a third of the towns and all years. */
const LISTS = new Set<Genre>(['receipt', 'ration-list', 'inventory', 'label', 'contract', 'treaty', 'letter-merchant']);
const plans = history.settlements.filter((_, i) => i % 3 === 0).flatMap((s) => writers.plansOf(s.id));
function some(n: number, which: (p: DocPlan) => boolean): Doc[] {
  const fit = plans.filter(which);
  return Array.from({ length: Math.min(n, fit.length) }, (_, i) => corpus.doc(fit[Math.floor((i * fit.length) / Math.min(n, fit.length))]!.id));
}
const lists = (s: Script, which: (p: DocPlan) => boolean = () => true): Doc[] => some(14, (p) => p.versions[0]!.tradition === s.id && LISTS.has(p.genre) && which(p));
const texts = [...scripts.scripts.flatMap((s) => lists(s)), ...some(60, (p) => !LISTS.has(p.genre))];
const versions = texts.flatMap((d) => d.versions.map((v) => ({ d, v, tokens: v.lines.flat(), at: `text ${d.plan.id}` })));
const wordOf = (tokens: readonly SignToken[], i: number): SignToken[] => tokens.filter((t) => t.word === i);
const spelled = (tokens: readonly SignToken[]): string => tokens.map((t) => t.sign).join(' ');
const MASTER = { training: 1, care: 1, hand: 'a master' };

describe('sign lists', () => {
  it('have as many signs as their kind needs', () => {
    const sizes: Record<ScriptKind, [number, number]> = { proto: [80, 200], logosyllabic: [150, 420], syllabary: [35, 110], abjad: [12, 34], abugida: [18, 60], alphabet: [16, 42] };
    const lists = worlds.flatMap((w) => w.scripts.scripts.flatMap((s) => s.kind.map((k) => ({ s, k, at: `${w.seed} ${s.id}` }))));
    expect(faults(lists, ({ s, k, at }) => {
      const n = s.signs.filter((x) => alive(x, k.from) && now(x, k.from).some((r) => ['sound', 'word', 'class'].includes(r.reading.t))).length;
      return (n < sizes[k.kind][0] || n > sizes[k.kind][1]) && `${at}: ${k.kind} of ${n}`;
    })).toEqual([]);
  });

  it('give every sign a pedigree', () => {
    expect(faults(everySign, ({ w, s, x, at }) => {
      const o = x.origin;
      const own = (id: number): boolean => w.scripts.sign(id).script === s.id && w.scripts.sign(id).born <= x.born;
      switch (o.t) {
        case 'picture':
          return !kit.pictogram((kit.hasConcept(o.concept) ? kit.concept(o.concept).pict : undefined) ?? o.concept) && `${at}: nobody can draw ${o.concept}`;
        case 'borrowed':
          return (w.scripts.sign(o.of).script !== s.parent || !alive(w.scripts.sign(o.of), x.born)) && `${at}: not from the neighbours`;
        case 'modified':
          return !own(o.of) && `${at}: made of nothing`;
        case 'compound':
          return !o.parts.every(own) && `${at}: made of nothing`;
        case 'tally':
          return x.readings.some((r) => r.reading.t !== 'num' && r.reading.t !== 'mark') && `${at}: strokes that say more than a number`;
        case 'invented':
          return false;
      }
    })).toEqual([]);
  });

  it('give every reading a cause', () => {
    expect(faults(everySign.flatMap((e) => e.x.readings.map((r) => ({ ...e, r }))), ({ x, r, at }) => {
      if (r.from < x.born || r.to <= r.from) return `${at}: read before its time`;
      if (r.reading.t === 'num' || r.reading.t === 'mark') return false;
      if (!r.why) return `${at}: read as it is for no reason`;
      if (r.why.t !== 'rebus' || r.reading.t !== 'sound') return false;
      // A rebus is a pun, and a pun may limp: every sound of the sign must be heard in the word, or one much like it.
      const word = [...r.why.word];
      return ![...r.reading.form].every((c) => word.some((x) => kit.unlike(c.charCodeAt(0), x.charCodeAt(0)) < 0.35)) && `${at}: a pun that nobody hears`;
    })).toEqual([]);
  });

  it('have a picture for what is counted, and it stays one', { timeout: 20_000 }, () => {
    for (const { scripts: c } of worlds) for (const s of c.scripts) expect(kit.goodsIn(s, s.died - 1).size, `script ${s.id}`).toBeGreaterThan(14);
    const far: number[] = [];
    for (const s of scripts.scripts) {
      const year = Math.min(s.died - 1, s.born + 1000);
      for (const x of new Set(kit.goodsIn(s, year).values())) {
        if (!kit.isPictured(x, scripts.sign)) continue;
        // Drawn on clay both times: what is asked is how far the drawing has gone, not what another tool does to it.
        far.push(kit.distance(kit.lookAt(scripts.picture(x.id, x.born, 'point-clay')), kit.lookAt(scripts.picture(x.id, year, 'point-clay'))));
      }
    }
    far.sort((a, b) => a - b);
    expect(far.length).toBeGreaterThan(250);
    // Below 0.25 two drawings may be one sign by two hands; above 0.35 readers no longer know it.
    expect(far[Math.floor(far.length * 0.5)]).toBeLessThan(0.2);
    expect(far[Math.floor(far.length * 0.95)]).toBeLessThan(0.35);
  });
});

describe('words in signs', () => {
  it('are covered by their signs from beginning to end', () => {
    let sounds = 0;
    let lost = 0;
    expect(faults(versions, ({ v, tokens, at }) => {
      const { habits } = scripts.scripts[v.script]!;
      return faults(v.words.keys(), (i) => {
        const { form } = v.words[i]!;
        const mine = wordOf(tokens, i);
        const spans = mine.flatMap((t) => (t.span ? [t.span] : []));
        // Beside a word sign the endings may be left to the reader.
        if (spans.length === 0 || mine.some((t) => t.slip || t.reading.t === 'word')) return false;
        if (spans.some(([a, b], k) => a < 0 || b > form.length || a > b || (k > 0 && a < spans[k - 1]![0]))) return `${at}: signs for what is not there in ${form}`;
        const heard = new Set(spans.flatMap(([a, b]) => Array.from({ length: b - a }, (_, k) => a + k)));
        // What is left out on purpose: vowels, closing consonants, the second of two that are alike.
        const said = [...form].map((c, k) => ({ c, k })).filter(({ c, k }) => (habits.vowels === 'all' || !kit.isVowel(c.charCodeAt(0))) && c !== form[k - 1] && c !== form[k + 1]);
        if (habits.coda === 'left-out') return false;
        sounds += said.length;
        lost += said.filter(({ k }) => !heard.has(k)).length;
        return false;
      })[0];
    })).toEqual([]);
    expect(sounds).toBeGreaterThan(5000);
    expect(lost / sounds).toBeLessThan(0.02);
  });

  it('can be read back where every sound has its letter', () => {
    let good = 0;
    let all = 0;
    for (const { d, v } of versions) {
      const s = scripts.scripts[v.script]!;
      const std = scripts.standard(v.script, v.lect, d.plan.year);
      if (!std || s.habits.vowels !== 'all' || !['alphabet', 'abugida'].includes(kindAt(s, s.born))) continue;
      const says = new Set(scripts.sounds(v.script, v.lect, std.from, 'learnt').flatMap((x) => [...x.form]));
      const then = tongues.speech(v.lect, std.soundsOf);
      for (const w of v.words) {
        if (w.name || w.lexeme < 0 || w.num !== undefined || then.born(w.lexeme) > std.soundsOf) continue;
        const before = tongues.inflect(w.lexeme, w.features ?? {}, v.lect, std.soundsOf);
        const form = kit.plainForm(before.form);
        if (![...form].every((c) => says.has(c))) continue;
        const read = scripts.write([{ ...w, form: before.form, morphs: [...before.morphs] }], v.script, v.lect, std.from, MASTER, { terse: 0 });
        if (read.some((t) => t.slip)) continue;
        all++;
        // A script that does not write a sound twice does not say that it is said twice.
        const seen = s.habits.doubled === 'twice' ? form : form.replace(/(.)\1/gsu, (two, one: string) => (kit.isVowel(one.charCodeAt(0)) ? two : one));
        if (read.map((t) => (t.reading.t === 'sound' ? t.reading.form : '')).join('') === seen) good++;
      }
    }
    expect(all).toBeGreaterThan(100);
    expect(good / all).toBeGreaterThan(0.97);
  });

  it('are spelled as they were said when the spelling was fixed', () => {
    let old = 0;
    let changed = 0;
    for (const { d, v } of versions) {
      const s = scripts.scripts[v.script]!;
      const std = scripts.standard(v.script, v.lect, d.plan.year);
      if (!std || d.plan.versions[0]!.asOf !== undefined || d.plan.year - std.soundsOf < 300 || std.soundsOf < s.born) continue;
      const then = tongues.speech(v.lect, std.soundsOf);
      for (const w of v.words) {
        if (w.name || w.lexeme < 0 || w.num !== undefined || then.born(w.lexeme) > std.soundsOf) continue;
        const before = tongues.inflect(w.lexeme, w.features ?? {}, v.lect, std.soundsOf);
        // An ending that has come up since is written as it is said, and so is one that has gone.
        if (before.morphs.length !== w.morphs.length || before.morphs.some((m, k) => m.lexeme !== w.morphs[k]!.lexeme)) continue;
        const word = { ...w, form: before.form, morphs: [...before.morphs] };
        const [a, b] = [scripts.write([w], v.script, v.lect, d.plan.year, MASTER, { terse: 0 }), scripts.write([word], v.script, v.lect, std.from, MASTER, { terse: 0 })];
        // Even a master makes a slip in a thousand signs.
        if (scripts.standard(v.script, v.lect, std.from)?.from !== std.from || [...a, ...b].some((t) => t.slip)) continue;
        expect(spelled(a), `${w.concept} in text ${d.plan.id}`).toBe(spelled(b));
        old++;
        if (before.form !== w.form) changed++;
      }
      if (old > 1500) break;
    }
    expect(old).toBeGreaterThan(300);
    // And meanwhile people have gone on talking.
    expect(changed / old).toBeGreaterThan(0.1);
  });

  it('go wrong only where a slip is marked', () => {
    let wrong = 0;
    for (const { d, v, tokens, at } of versions.filter((x) => !LISTS.has(x.d.plan.genre)).slice(0, 30)) {
      const right = scripts.write(v.words, v.script, v.lect, d.plan.versions[0]!.asOf ?? d.plan.year, MASTER, { terse: TERSE });
      const mine = scripts.write(v.words, v.script, v.lect, d.plan.versions[0]!.asOf ?? d.plan.year, { ...d.plan.scribe, training: 0.1, care: 0.1 }, { terse: TERSE });
      expect(tokens.length).toBeGreaterThan(0);
      expect(faults(v.words.keys(), (i) => {
        const [a, b] = [wordOf(right, i), wordOf(mine, i)];
        if (b.some((t) => t.slip)) wrong++;
        return ![...a, ...b].some((t) => t.slip) && spelled(a) !== spelled(b) && `${at}: ${v.words[i]!.concept} is wrong and nobody says so`;
      })).toEqual([]);
    }
    expect(wrong).toBeGreaterThan(50);
  });
});
const TERSE = 0.4;

describe('pictures of wares', () => {
  it('stand only in lists, beside what is counted, and show it', () => {
    let n = 0;
    expect(faults(versions, ({ d, v, tokens, at }) => {
      const drawn = tokens.filter((t) => t.reading.t === 'goods');
      if (drawn.length === 0) return false;
      if (!LISTS.has(d.plan.genre) && !d.lesson) return `${at}: a picture in a ${d.plan.genre}`;
      const counted = kit.countedIn(d.utterances, v.words);
      return faults(drawn, (t) => {
        n++;
        const { concept } = t.reading as { concept: string };
        const c = counted.find((x) => x.noun === t.word || x.unit?.word === t.word);
        if (!c || (c.noun === t.word ? c.concept : c.unit!.concept) !== concept) return `${at}: ${concept} is not what is counted`;
        if (!now(scripts.sign(t.sign), d.plan.year).some((r) => (r.reading.t === 'goods' || r.reading.t === 'word') && r.reading.concept === concept)) return `${at}: sign ${t.sign} does not show ${concept}`;
        return !tokens.some((x) => x.reading.t === 'num' && x.word >= c.figure[0] && x.word < c.figure[1]) && `${at}: ${concept} without a figure`;
      })[0];
    })).toEqual([]);
    expect(n).toBeGreaterThan(300);
  });

  it('are not written for sounds, except where they are the signs for words', () => {
    expect(faults(everySign, ({ x, at }) => kit.isGoods(x) && x.readings.some((r) => r.reading.t !== 'goods') && `${at} is a picture and a letter`)).toEqual([]);
  });

  it('give the word away: there are texts with the word and its picture in every script with figures and sounds', () => {
    // Before a script had sounds nobody could write the word, so only what was written since is asked.
    const since = scripts.scripts.flatMap((s) => lists(s, (p) => kindAt(s, p.year) !== 'proto'));
    let asked = 0;
    for (const s of kit.countKeys(since, scripts, history).scripts)
      if (s.texts >= 14) {
        expect(s.entries.both, `script ${s.script}`).toBeGreaterThan(5);
        asked++;
      }
    expect(asked).toBeGreaterThan(5);
    const keys = kit.countKeys(texts, scripts, history);
    // Counting heaps apart or together makes no difference.
    const [a, b] = [kit.countKeys(texts.slice(0, 60), scripts, history), kit.countKeys(texts.slice(60), scripts, history)];
    const sum = (k: typeof keys): number => k.scripts.reduce((n, s) => n + s.entries.both + s.entries.picture + s.entries.word, 0);
    expect(a.texts + b.texts).toBe(keys.texts);
    expect(sum(a) + sum(b)).toBe(sum(keys));
  });
});

describe('the row of signs', () => {
  const rows = worlds.flatMap((w) =>
    w.scripts.scripts.flatMap((s) => {
      const year = Math.min(s.died - 1, (s.schools?.from ?? s.born) + 40);
      const { lect } = s.standards.filter((x) => x.from <= year).at(-1) ?? { lect: s.lect };
      const row = kindAt(s, year) === 'proto' ? [] : w.scripts.row(s.id, lect, year);
      return row.length > 0 ? [{ w, s, lect, year, row, at: `${w.seed}, script ${s.id} in ${year}` }] : [];
    }),
  );

  it('has every sign that says something once, and nothing else', () => {
    expect(rows.length).toBeGreaterThan(15);
    expect(faults(rows, ({ w, s, lect, year, row, at }) => {
      const mine = row.flat().map((x) => x.sign);
      if (new Set(mine).size !== mine.length) return `${at}: a sign stands twice`;
      const known = new Set(w.scripts.sounds(s.id, lect, year, 'learnt').filter((v) => (v.form !== '' || v.mark) && alive(w.scripts.sign(v.sign), year)).map((v) => v.sign));
      return (known.size !== mine.length || mine.some((id) => !known.has(id))) && `${at}: ${mine.length} signs in the row, ${known.size} that say something`;
    })).toEqual([]);
  });

  it('can be sung where teachers have thought of it: one consonant, the vowels always in the same order', () => {
    const sung = worlds.flatMap((w) => w.scripts.scripts.filter((s) => s.schools?.rows && s.schools.from > s.born).map((s) => ({ w, s, at: `${w.seed}, script ${s.id}` })));
    expect(sung.length).toBeGreaterThan(3);
    // And some never do.
    expect(worlds.some((w) => w.scripts.scripts.some((s) => s.schools && !s.schools.rows))).toBe(true);
    let lines = 0;
    expect(faults(sung, ({ w, s, at }) => {
      const { from, rows: song } = s.schools!;
      const says = (id: number): string => now(w.scripts.sign(id), from).filter((r) => r.reading.t === 'sound').sort((a, b) => b.weight - a.weight).map((r) => kit.plainForm((r.reading as { form: string }).form))[0]!;
      const open = song!.map((l) => l.map(says)).filter((l) => l.every((x) => x.length === 2 && !kit.isVowel(x.charCodeAt(0)) && kit.isVowel(x.charCodeAt(1))));
      const after = new Map<string, Set<string>>();
      const heard = new Set<string>();
      for (const l of open) {
        lines++;
        if (l.some((x) => x[0] !== l[0]![0])) return `${at}: two consonants in one line`;
        // The second signs for a sound stand at the end and keep no order.
        if (l.some((x) => heard.has(x))) continue;
        for (const x of l) heard.add(x);
        l.forEach((x, i) => l.slice(i + 1).forEach((y) => after.set(x[1]!, (after.get(x[1]!) ?? new Set()).add(y[1]!))));
      }
      return [...after].some(([x, ys]) => [...ys].some((y) => after.get(y)?.has(x))) && `${at}: the vowels change places`;
    })).toEqual([]);
    expect(lines).toBeGreaterThan(40);
  });

  it('keeps its order from one century to the next and in the daughter scripts', () => {
    expect(faults(rows, ({ w, s, lect, year, row, at }) => {
      const later = w.scripts.row(s.id, lect, Math.min(s.died - 1, year + 300)).flat().filter((x) => x.on === undefined).map((x) => x.sign);
      const before = row.flat().filter((x) => x.on === undefined).map((x) => x.sign);
      return before.filter((x) => later.includes(x)).join() !== later.filter((x) => before.includes(x)).join() && `${at}: another order 300 years later`;
    })).toEqual([]);
    const daughters = worlds.flatMap((w) => w.scripts.scripts.filter((s) => s.parent >= 0).map((s) => ({ w, s })));
    expect(faults(daughters, ({ w, s }) => {
      const mother = kit.orderIn(w.scripts.scripts[s.parent]!, s.born);
      const of = kit.orderIn(s, s.born).flatMap((id) => {
        const x = w.scripts.sign(id);
        return x.origin.t === 'borrowed' && x.born === s.born && now(x, s.born).some((r) => r.reading.t === 'sound') ? [mother.indexOf(x.origin.of)] : [];
      });
      return of.some((x, i) => i > 0 && x < of[i - 1]!) && `${w.seed}, script ${s.id}: another order than in script ${s.parent}`;
    })).toEqual([]);
  });

  it('is written down with slips by children, and by masters without', () => {
    let slips = 0;
    expect(faults(rows, ({ w, s, lect, year, row, at }) => {
      const what = { from: 0, most: 40, wide: 8, salt: 'test' };
      const signs = row.flat().filter((x) => x.on === undefined).slice(0, 40).map((x) => x.sign);
      const right = w.scripts.recite(s.id, lect, year, MASTER, what).flatMap((x) => (x.word || x.signs.length > 1 ? [] : x.signs)).map((t) => t.sign);
      if (right.join() !== signs.join()) return `${at}: a master writes another row`;
      const child = w.scripts.recite(s.id, lect, year, { training: 0.1, care: 0.1, hand: 'a child' }, { ...what, most: 100 });
      slips += child.filter((x) => x.signs.some((t) => t.slip)).length;
      const free = child.slice(0, signs.length).findIndex((x, i) => x.signs[0]!.sign !== signs[i]);
      return free >= 0 && !child.slice(0, free + 1).some((x) => x.signs.some((t) => t.slip)) && `${at}: a mistake that nobody marks`;
    })).toEqual([]);
    expect(slips).toBeGreaterThan(20);
  }, 60_000);
});

describe('figures', () => {
  it('add up to the number that was meant', () => {
    for (const { seed, scripts: c } of worlds)
      for (const { id, numerals } of c.scripts) {
        const zero = numerals.units.some((u) => u.n === 0);
        for (const n of [1, 2, 7, 9, 10, 12, 19, 20, 36, 59, 60, 61, 99, 100, 144, 365, 600, 999, 1000, 3661, 7200]) {
          const parts = writeNumber(n, numerals);
          let value = 0;
          if (numerals.kind === 'additive') value = parts.reduce((a, x) => a + x, 0);
          else if (numerals.kind === 'multiplicative') {
            let small = 0;
            for (const x of parts) {
              if (x >= numerals.base) {
                value += Math.max(1, small) * x;
                small = 0;
              } else small += x;
            }
            value += small;
          } else {
            // Without a sign for nothing the empty place has to be guessed, as in Babylon.
            const digits: number[] = [];
            for (let r = n; r > 0; r = Math.floor(r / numerals.base)) digits.push(r % numerals.base);
            if (!zero && digits.includes(0)) continue;
            expect(parts.reduce((a, x) => a + x, 0), `${seed} ${id}: digits of ${n}`).toBe(digits.reduce((a, x) => a + x, 0));
            continue;
          }
          if (numerals.kind === 'multiplicative' && n >= numerals.base * numerals.base) continue;
          expect(value, `${seed} ${id}: ${numerals.kind} by ${numerals.base}`).toBe(n);
        }
      }
  });

  it('say in deeds what the words beside them say', () => {
    let said = 0;
    for (const { d, v, tokens } of versions) {
      if (d.plan.genre !== 'contract' && d.plan.genre !== 'treaty') continue;
      for (const { figure: [from, to], n } of kit.countedIn(d.utterances, v.words)) {
        const mine = tokens.filter((t) => t.word >= from && t.word < to);
        const figure = mine.flatMap((t) => (t.reading.t === 'num' ? [t.reading.n] : []));
        if (scripts.scripts[v.script]!.numerals.kind === 'additive') expect(figure.reduce((a, b) => a + b, 0)).toBe(n);
        if (mine.some((t) => t.reading.t === 'sound' || t.reading.t === 'word')) said++;
      }
    }
    expect(said).toBeGreaterThan(20);
  });
});

function writeNumber(n: number, numerals: Script['numerals']): number[] {
  return kit.writeNumber(n, numerals).map((x) => x.n);
}

describe('the same world', () => {
  it('writes the same scripts every time', { timeout: 30_000 }, () => {
    const again = kit.makeScripts(planet, history, tongues);
    expect(JSON.stringify(kit.dehydrateScripts(again))).toBe(JSON.stringify(kit.dehydrateScripts(scripts)));
  });

  it('writes and draws one text the same, whatever was asked for before', { timeout: 20_000 }, () => {
    const fresh = kit.hydrateScripts(structuredClone(kit.dehydrateScripts(scripts)), planet, history, tongues);
    const alone = kit.makeCorpus(kit.makeWriters(planet, history), tongues, fresh);
    let drawn = 0;
    // The last first: nothing may hang on the order in which years are asked for.
    for (const { d } of [...versions].reverse().filter((_, i) => i % 20 === 0)) {
      const one = alone.doc(d.plan.id);
      expect(JSON.stringify(one.versions)).toBe(JSON.stringify(d.versions));
      for (const v of one.versions) {
        // Long lists take seconds to wear down and differ from short ones in nothing else (see test/glyphs).
        if (scripts.scripts[v.script]!.signs.length > 150) continue;
        drawn++;
        for (const t of v.lines.flat().slice(0, 12)) {
          const { year, scribe } = d.plan;
          expect(JSON.stringify(fresh.glyph(t.sign, year, v.tool, scribe))).toBe(JSON.stringify(scripts.glyph(t.sign, year, v.tool, scribe)));
          expect(JSON.stringify(fresh.picture(t.sign, year))).toBe(JSON.stringify(scripts.picture(t.sign, year)));
        }
      }
    }
    expect(drawn).toBeGreaterThan(3);
  });
});
