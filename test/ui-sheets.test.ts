import { describe, expect, it, vi } from 'vitest';
import { makeHistory, type HEvent } from '../src/history/index.ts';
import { makePlanet } from '../src/planet/index.ts';
import { makeScripts } from '../src/script/index.ts';
import { makeTongues } from '../src/tongue/index.ts';
import { sentence, titleOf } from '../src/worker/queries/events.ts';
import { QUERIES } from '../src/worker/queries/index.ts';
import { isRef, plainText, type Kind, type Later, type Part, type Rich, type SheetModel } from '../src/worker/queries/rich.ts';
import { fold, type FoundModel, type Shelf } from '../src/worker/queries/find.ts';
import { change, lettersOf } from '../src/worker/queries/letters.ts';
import { grow, sources } from '../src/worker/queries/descent.ts';
import { hasDocument } from '../src/worker/queries/sheets/document.ts';
import { hasWord } from '../src/worker/queries/sheets/word.ts';
import { roman, Teller, wordId, wordOf } from '../src/worker/queries/teller.ts';
import { ipa } from '../src/tongue/phon/index.ts';
import { CORE_INDEX, indexOf } from '../src/tongue/tables.ts';
import { weave } from '../src/ui/parts/weave.ts';
import { World } from '../src/world.ts';

// Some of these read hundreds of sheets, on a machine that others use as well.
vi.setConfig({ testTimeout: 60_000 });

const planet = makePlanet('small', { freq: 24 });
const history = makeHistory(planet, { endYear: 3400, presentYear: 3900, founders: 9 });
const tongues = makeTongues(planet, history);
const w = World.of({ planet, history, tongues, scripts: makeScripts(planet, history, tongues) });
const YEAR = 2600;

const many: Partial<Record<Kind, number>> = {
  world: 1, war: 1 + Math.max(...history.events.map((e) => (e.t === 'war' ? e.war : -1))), people: history.communities.length, town: history.settlements.length, state: history.polities.length, person: history.persons.length, event: history.events.length, landmark: planet.landmarks.length, god: history.deities.length,
  language: tongues.lects.length, script: w.scripts.scripts.length,
};
const there = (r: { to: Kind; id: number }): boolean => {
  if (r.to === 'word') return hasWord(w, r.id);
  if (r.to === 'sign') return w.scripts.sign(r.id) !== undefined;
  if (r.to === 'document') return hasDocument(w, r.id);
  return Number.isInteger(r.id) && r.id >= 0 && r.id < (many[r.to] ?? 0);
};

/** What is wrong with a sentence, if anything. */
function flaw(text: Rich, whole = true): string | undefined {
  const s = plainText(text);
  if (/undefined|null|NaN|\[object/.test(s)) return `says something odd: ${s}`;
  if (/ {2}| [,.;:]|,,|\.\.|^\s|\s$/.test(s)) return `is badly set: ${JSON.stringify(s)}`;
  if (whole && !/\.$/.test(s)) return `has no end: ${s}`;
  if (whole && !/^[\p{Lu}\p{N}ʼʔʕ'‘“\u2212]/u.test(s)) return `has no beginning: ${s}`;
  for (const b of text)
    if (isRef(b)) {
      if (!there(b)) return `names ${b.to} ${b.id}, which there is not: ${s}`;
      if (!b.text) return `names something without a name: ${s}`;
    }
  return undefined;
}

/** Whether a part that asks for itself later asks about something there is. */
function asks(l: Later): boolean {
  switch (l.query) {
    case 'grammar':
      return l.args.lect < tongues.lects.length;
    case 'signs':
      return there({ to: 'script', id: l.args.script });
    case 'papers':
      return there({ to: 'town', id: l.args.town });
    case 'standsIn':
      return there({ to: 'sign', id: l.args.sign });
    case 'voices':
      return there({ to: l.args.about, id: l.args.id });
    case 'relics':
      return l.args.script === undefined || there({ to: 'script', id: l.args.script });
    case 'object':
    case 'wording':
      return there({ to: 'document', id: l.args.doc });
    case 'strokes':
      return there({ to: 'sign', id: l.args.sign });
  }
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
        return [...p.rows.flatMap((r) => [flaw(r.text, false), flaw([r.left], false)]), p.note && flaw(p.note)];
      case 'curve':
        return [p.values.every((v) => Number.isFinite(v) && v >= 0) && p.values.length > 0 ? undefined : 'has a curve that is none', ...p.marks.map((x) => (x.year < p.from || x.year > p.from + p.values.length * p.step ? `marks ${x.year} beside its curve` : undefined))];
      case 'spans':
        return p.rows.map((r) => (r.to > r.from && r.from >= p.from && r.to <= p.to && (r.ref || r.text) ? undefined : `has a bad span ${r.from}-${r.to}`));
      case 'kin':
        return [...p.parents, ...p.spouses, ...p.children].map((r) => flaw([r], false));
      case 'lines':
        return [...p.text.map((t) => flaw(t)), ...p.rows.map((r, i) => (r.up < i && (r.up < 0) === (i === 0) && r.from <= r.to && (i === 0 || (r.from >= p.rows[r.up]!.from && r.from <= p.rows[r.up]!.to)) ? flaw([r.ref], false) : `has a branch that hangs in the air: ${r.ref.text}`))];
      case 'sounds':
        return [...p.text.map((t) => flaw(t)), p.rows.every((r) => r.cells.length === p.places.length) && p.vowels.length > 0 ? undefined : 'has a language without vowels'];
      case 'laws':
        return p.groups.flatMap((g) => [
          flaw([g.as], false),
          ...g.rows.flatMap((r, i) => [flaw([r.gloss], false), flaw([r.name], false), r.from && flaw([r.from], false), r.example && flaw([r.example.ref], false), i > 0 && r.year < g.rows[i - 1]!.year ? 'has laws out of order' : undefined]),
        ]);
      case 'compare':
        return [...p.text.map((t) => flaw(t)), ...p.columns.map((c) => flaw([c.ref], false)), ...p.rows.flatMap((r) => r.cells.flatMap((c) => c?.refs.map((x) => flaw([x], false)) ?? []))];
      case 'glossary':
        return p.words.map((x) => flaw([x], false));
      case 'gloss':
        return [...p.text.map((t) => flaw(t)), ...p.sentences.map((x) => (x.words.every((y) => y.parts.length > 0 && y.say) ? undefined : 'has a word without parts'))];
      case 'endings':
        return [...p.text.map((t) => flaw(t)), ...p.origins.map((o) => flaw(o.text, false)), ...p.tables.map((x) => (x.rows.every((r) => r.cells.length === x.columns.length) ? undefined : 'has a crooked table'))];
      case 'path':
        return p.strands.flatMap((x, k) => [
          x.joins.every((j) => j < k) ? undefined : 'has a word made of a later one',
          ...x.rows.flatMap((r, i) => [flaw(r.text, false), r.border && flaw([r.border], false), i > 0 && r.year < x.rows[i - 1]!.year ? 'goes back in time' : undefined, r.word ? undefined : 'has a stage without a word']),
        ]);
      case 'reflexes':
        return p.rows.flatMap((r) => [flaw([r.language], false), flaw([r.word], false), r.cells.length === p.letters.length + 2 ? undefined : 'has a crooked row', r.cells.join('') === '' ? 'has a word without letters' : undefined]);
      case 'shapes':
        return [...p.text.map((t) => flaw(t)), ...p.columns.map((c) => c.script && flaw([c.script], false)), ...p.rows.flatMap((r) => [flaw([r.sign], false), r.glyphs.length === p.columns.length ? undefined : 'has a crooked row of shapes'])];
      case 'signs':
        return [...p.text.map((t) => flaw(t)), ...p.groups.flatMap((g) => g.signs.map((x) => (x.glyph.d ? flaw([x.ref], false) : 'has a sign without a shape')))];
      case 'figures':
        return [...p.text.map((t) => flaw(t)), ...p.units.map((u) => flaw([u.sign], false)), ...p.samples.map((x) => (x.glyphs.length > 0 ? undefined : 'has a number without signs'))];
      case 'strokes':
        return p.rows.flatMap((r, i) => [flaw(r.text), r.border && flaw([r.border], false), i > 0 && r.year < p.rows[i - 1]!.year ? 'has a sign that goes back in time' : undefined]);
      case 'object':
        return [flaw(p.caption), p.size.every((x) => x > 0) ? undefined : 'has an object without a size'];
      case 'says':
        return [...p.text.map((t) => flaw(t)), ...p.lines.flatMap((l) => [flaw(l.text), ...l.flaws.map((f) => flaw(f.truth))])];
      case 'words':
        return p.versions.flatMap((v) => [flaw([v.language], false), flaw([v.script], false), ...v.lines.flatMap((l) => l.map((x) => (x.signs.every((g) => v.signs[g]) ? undefined : 'has a word with a sign that is not drawn')))]);
      case 'papers':
        return [...p.text.map((t) => flaw(t)), ...p.rows.map((r) => flaw([r.ref], false))];
      case 'table':
        return [...p.columns.map((c) => flaw(c, false)), ...p.rows.flatMap((r) => [r.cells.length === p.columns.length ? undefined : 'has a crooked table', ...r.cells.map((c) => flaw(c, false))]), p.note && flaw(p.note)];
      case 'voices':
        return [...p.text.map((t) => flaw(t)), p.rows.length > 0 ? undefined : 'has nobody who speaks', ...p.rows.flatMap((r) => [flaw(r.says, false), flaw([r.ref], false), flaw(r.what, false)])];
      case 'row':
        return [...p.text.map((t) => flaw(t)), ...p.lines.flatMap((l) => (l.length === 0 ? ['has an empty line'] : l.map((x) => (x.glyph.d && x.text ? flaw([x.ref], false) : 'has a sign that says nothing'))))];
      case 'rhyme':
        return [...p.text.map((t) => flaw(t)), ...p.after.map((t) => flaw(t)), ...p.lines.flatMap((l) => l.map((b) => (b.first.length > 0 && (b.now === undefined) !== (b.lost === undefined) ? undefined : 'has a piece that is neither there nor lost')))];
      case 'later':
        return [asks(p.ask) ? undefined : 'asks for nothing'];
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
  for (const kind of ['world', 'people', 'town', 'state', 'person', 'war', 'god', 'event', 'landmark'] as const)
    it(`about a ${kind} say true things in good order, before its time, in it and after`, () => {
      const wrong: string[] = [];
      for (const id of sample(40, many[kind]!)) for (const year of kind === 'person' || kind === 'event' || kind === 'war' ? [YEAR] : [-200, 900, YEAR, 3700]) wrong.push(...flaws(about(kind, id, year)).map((x) => `${x} (${year})`));
      expect(wrong.slice(0, 5)).toEqual([]);
    });

  it('about writing say true things in good order', () => {
    const wrong: string[] = [];
    const scripts = sample(8, w.scripts.scripts.length);
    const signs = scripts.flatMap((id) => about('script', id).parts.flatMap((p) => (p.t === 'shapes' ? p.rows.slice(0, 3).map((r) => r.sign.id) : [])));
    for (const id of scripts) wrong.push(...flaws(about('script', id)), ...flaws({ kind: 'script', id, title: 'x', opening: [], parts: QUERIES.signs.run(w, { script: id, year: YEAR }) }));
    for (const id of signs) wrong.push(...flaws(about('sign', id)));
    expect(wrong.slice(0, 5)).toEqual([]);
  });

  it('let people speak for themselves, and say so when nobody wrote', () => {
    const wrong: string[] = [];
    let heard = 0;
    for (const [about, n] of [['war', 25], ['god', 25], ['event', 60], ['person', 40]] as const)
      for (const id of sample(n, many[about]!)) {
        const parts = QUERIES.voices.run(w, { about, id });
        for (const p of parts) if (p.t === 'voices') heard += p.rows.length;
        wrong.push(...flaws({ kind: about, id, title: 'x', opening: [], parts }));
      }
    expect(wrong.slice(0, 5)).toEqual([]);
    expect(heard).toBeGreaterThan(10);
  });

  it('follow what is still said and no longer understood back to those who knew what it was', () => {
    const parts = QUERIES.relics.run(w, {});
    expect(flaws({ kind: 'language', id: 0, title: 'x', opening: [], parts })).toEqual([]);
    for (const p of parts) {
      if (p.t !== 'rhyme') throw new Error('something else');
      // What is said today is what is left in the table, piece by piece.
      const left = p.lines.flat().flatMap((b) => (b.now ? [b.now.text] : []));
      expect(p.today.flatMap((l) => l.words.map((x) => x.text)).sort()).toEqual([...left].sort());
    }
  });

  it('about a language say true things in good order, before its time, in it and after', () => {
    const wrong: string[] = [];
    for (const id of sample(30, tongues.lects.length)) for (const year of [-200, 900, YEAR, 3700]) wrong.push(...flaws(about('language', id, year)).map((x) => `${x} (${year})`));
    expect(wrong.slice(0, 5)).toEqual([]);
  });

  /** Words of every kind of language, for things everybody has a word for. */
  const words = sample(24, tongues.lects.length).flatMap((lect, k) => {
    const y = tongues.lects[lect]!.died < 0 ? 3300 : tongues.lects[lect]!.died;
    return [0, 1, 2].flatMap((n) => {
      const lexeme = tongues.annals.wordAt(lect, CORE_INDEX[(k * 7 + n * 31) % CORE_INDEX.length]!, y);
      return lexeme < 0 ? [] : [wordId(lexeme, lect)];
    });
  });
  it('about a word say true things in good order', () => {
    const wrong: string[] = [];
    for (const id of words) wrong.push(...flaws(about('word', id)));
    expect(words.length).toBeGreaterThan(50);
    expect(wrong.slice(0, 5)).toEqual([]);
  });

  it('follow every sound of a word from the first form to the last', () => {
    for (const id of words) {
      const { lexeme, lect } = wordOf(id);
      const until = tongues.lects[lect]!.died < 0 ? 3300 : tongues.lects[lect]!.died;
      const strands = grow(w, lexeme, lect, until);
      // What the drawing ends with is what the language says.
      expect(strands.at(-1)!.rows.at(-1)!.form).toBe(tongues.evolve(tongues.archive.words.form[lexeme]!, lect, tongues.archive.words.year[lexeme]!, until));
      for (const s of strands)
        s.rows.forEach((r, i) => {
          const above = i > 0 ? s.rows[i - 1]!.letters.length : s.joins.length > 0 ? s.joins.reduce((n, j) => n + strands[j]!.rows.at(-1)!.letters.length, 0) : r.letters.length;
          for (const l of r.letters) expect(l.from).toBeLessThan(above);
          expect(r.letters.length).toBe(r.form.length);
        });
      expect(sources(strands)).toHaveLength(strands.at(-1)!.rows.at(-1)!.letters.length);
      const p = about('word', id).parts.find((x) => x.t === 'path')!;
      if (p.t !== 'path') throw new Error('no path');
      for (const width of [330, 428, 1000]) {
        const drawn = weave(p.strands, width);
        expect(drawn.text.left + drawn.text.width).toBeLessThanOrEqual(drawn.width + 1);
        if (width > 420) expect(drawn.width).toBeLessThanOrEqual(width + 1);
        drawn.slots.forEach((x, i) => expect(x.y).toBeGreaterThan(i > 0 ? drawn.slots[i - 1]!.y + 20 : 0));
      }
    }
  });

  it('spell a word letter by letter as the notation does', () => {
    for (const id of words) {
      const { lexeme } = wordOf(id);
      const form = tongues.archive.words.form[lexeme]!;
      expect(lettersOf(form).map((l) => (l.stress ? 'ˈ' : '') + l.ipa).join('')).toBe(ipa(form).replaceAll('.', ''));
      expect(change(form, form).after.some((l) => l.fresh || l.stress === 'moved')).toBe(false);
    }
  });

  it('take a language apart on demand', () => {
    for (const lect of sample(8, tongues.lects.length)) {
      const year = tongues.lects[lect]!.born;
      const parts = QUERIES.grammar.run(w, { lect, year });
      const m: SheetModel = { kind: 'language', id: lect, title: 'x', opening: [], parts };
      expect(flaws(m).slice(0, 3)).toEqual([]);
      expect(parts.map((p) => p.t)).toContain('gloss');
      const all = QUERIES.dictionary.run(w, { lect, year }).flatMap((f) => f.words);
      expect(all.length).toBeGreaterThan(300);
      expect(all.every((x) => there(x) && x.say)).toBe(true);
    }
  });

  it('come part by part where they take long, and what is there already stays', () => {
    const script = w.scripts.scripts.length - 1;
    const war = history.events.find((e) => e.t === 'war')!;
    const ask = { signs: { script, year: YEAR }, voices: { about: 'war', id: (war as { war: number }).war }, relics: {}, tree: undefined, names: { year: YEAR } } as const;
    for (const [name, args] of Object.entries(ask)) {
      const q = QUERIES[name as 'signs'];
      const steps = q.steps!(w, args as { script: number; year: number });
      let before: unknown[] = [];
      let last = steps.next();
      for (; !last.done; last = steps.next()) {
        if (last.value === undefined) continue;
        expect(last.value.doing, name).toMatch(/^\p{Lu}.*\.$/u);
        if (!Array.isArray(last.value.value)) continue;
        expect(last.value.value.length, name).toBeGreaterThanOrEqual(before.length);
        before = last.value.value;
      }
      expect(last.value, name).toEqual(q.run(w, args as { script: number; year: number }));
    }
  });

  it('can be sent from the worker as they are, and are the same every time', () => {
    for (const [kind, id] of [['town', 0], ['state', 1], ['world', 0], ['language', 3], ['word', words[5]!]] as const) {
      const m = about(kind, id);
      expect(structuredClone(m)).toEqual(m);
      expect(about(kind, id)).toEqual(m);
      expect(JSON.stringify(m).length).toBeLessThan(60_000);
    }
  });

  it('about nothing are empty', () => {
    expect(QUERIES.sheet.run(w, { kind: 'town', id: 99_999, year: 0 })).toBeNull();
    expect(QUERIES.sheet.run(w, { kind: 'sign', id: 99_999_999, year: 0 })).toBeNull();
    expect(QUERIES.sheet.run(w, { kind: 'war', id: 99_999, year: 0 })).toBeNull();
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

describe('the river of languages', () => {
  const m = QUERIES.tree.run(w, {});
  it('knows all of them, mothers before daughters, and counts everybody once', () => {
    expect(m.lects.map((l) => l.id)).toEqual(tongues.lects.map((l) => l.id));
    for (const l of m.lects) {
      expect(l.parent).toBeLessThan(l.id);
      expect(l.died).toBeGreaterThanOrEqual(l.born);
      expect(l.name).not.toBe('');
      for (const [from, to] of l.written) expect(to).toBeGreaterThanOrEqual(from);
    }
    const year = 2500;
    const counted = history.snapshots.find((s) => s.year === year)!;
    const people = [...counted.pop].reduce((sum, n, i) => sum + (counted.comm[i]! >= 0 ? n : 0), 0) * 10;
    expect(m.lects.reduce((sum, l) => sum + (l.heads[(year - l.first) / m.step] ?? 0), 0) / people).toBeCloseTo(1, 5);
  });
  it('lets words flow between languages that met', () => {
    for (const x of m.loans) {
      expect(x.from).not.toBe(x.to);
      expect(x.until).toBeGreaterThanOrEqual(x.since);
    }
  });
  it('says one thing in every one of them, from its first year on', () => {
    expect(m.core.length).toBe(CORE_INDEX.length);
    expect(m.core.every((c) => c.text !== '')).toBe(true);
    const { forms } = QUERIES.said.run(w, { concept: 'water' });
    m.lects.forEach((l) => {
      const said = forms[l.id]!;
      expect(said[0]?.[0], `${l.name} from ${l.born}`).toBe(l.born);
      said.slice(1).forEach(([year, form], i) => {
        expect(year).toBeGreaterThanOrEqual(said[i]![0]);
        expect(form).not.toBe('');
      });
    });
    expect(QUERIES.said.run(w, { concept: 'nothing of the kind' }).forms.every((f) => f.length === 0)).toBe(true);
  });
});

describe('looking up', () => {
  const look = (text: string, steps = 0, open?: Shelf): FoundModel => QUERIES.find.run(w, { text, year: YEAR, steps, ...(open ? { open } : {}) });
  const on = (m: FoundModel, shelf: Shelf) => m.groups.find((g) => g.shelf === shelf);
  const t = new Teller(w, YEAR);

  it('reads letters as one types them', () => {
    expect(fold('Šŋəḍé ʼAḫu')).toBe('snede ahu');
    expect(fold('  “King’s”  ROAD ')).toBe('kings road');
  });

  it('knows more with every question, and says what it does not know yet', () => {
    expect(look('', 1).missing).toBe('names');
    const missing = new Set<string>();
    for (let i = 0; i < 20_000; i++) {
      const m = look('', 5).missing;
      if (!m) break;
      missing.add(m.replace(/[\d\u2009]+/g, 'n'));
    }
    expect(look('').missing).toBeUndefined();
    expect([...missing].slice(0, 2)).toEqual(['names', 'words']);
    expect(missing.size).toBeGreaterThan(2);
  });

  it('finds whatever has a name, under the name that it has now', () => {
    for (const lect of tongues.lects.filter((l) => l.born <= YEAR && l.died >= YEAR)) expect(on(look(t.language(lect.id).text, 0, 'language'), 'language')!.hits.map((h) => h.ref.id)).toContain(lect.id);
    for (const id of w.chronicle.townsAt(YEAR).slice(0, 20)) expect(on(look(t.town(id).text, 0, 'town'), 'town')!.hits.map((h) => h.ref.id)).toContain(id);
    for (const d of history.deities.slice(0, 10)) expect(on(look(t.god(d.id).text, 0, 'god'), 'god')!.hits.map((h) => h.ref.id)).toContain(d.id);
  });

  it('gives all words of one meaning, each in a language that is spoken', () => {
    const g = on(look('to die', 0, 'words'), 'words')!;
    expect(g.concept).toBe('die');
    expect(g.hits.length).toBe(g.all);
    const lects = g.hits.map((h) => wordOf(h.ref.id).lect);
    expect(new Set(lects).size).toBe(lects.length);
    for (const h of g.hits) expect(tongues.annals.wordAt(wordOf(h.ref.id).lect, indexOf('die'), YEAR)).toBe(wordOf(h.ref.id).lexeme);
  });

  it('leads to things there are, and says what they were', () => {
    for (const text of ['a', 'ka', 'wat', 'king', 'war', 'hymn', 'letter', '2412', '3000', 'zzzzzz'])
      for (const g of look(text).groups) {
        expect(g.all).toBeGreaterThanOrEqual(g.hits.length);
        for (const h of g.hits) {
          if (g.shelf === 'meanings') expect(on(look(h.ref.text), 'words')).toBeDefined();
          else expect(there(h.ref), `${text}: ${h.ref.to} ${h.ref.id}`).toBe(true);
          expect(/undefined|null|NaN|\[object| {2}|\.\.|^\s|\s$/.test(`${h.ref.text}|${h.line}|`), `${text}: ${h.ref.text}, ${h.line}`).toBe(false);
        }
      }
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
