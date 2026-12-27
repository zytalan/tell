/** The desk as far as it can be tried without a browser: what is typed, how texts are taken apart, what adds up. */
import { describe, expect, it } from 'vitest';
import type { Evidence, Text, TextWord, TypeId } from '../src/desk/types.ts';
import type { DeskView } from '../src/game/types.ts';
import { bare, ipa, parse, scholar } from '../src/tongue/phon/ipa.ts';
import { SEGMENTS } from '../src/tongue/phon/segments.ts';
import { company, concordance, corpusOf, endingsOf, formsOf, placeNames, sumsOf, type Corpus } from '../src/ui/expedition/desk/corpus.ts';
import { believed, candidatesFor, findMeanings, follow, illLaid, notebookOf, readWord, reasonsFor, shownIn, soundOf, soundsLike } from '../src/ui/expedition/desk/reading.ts';
import { noted, placeOf, thingOf } from '../src/ui/expedition/desk/state.ts';
import { rareLetters, readTyped, soundsIn } from '../src/ui/expedition/desk/typed.ts';

const heard = (...words: string[]): Set<number> => soundsIn(words.map(parse));
const typed = (text: string, known = new Set<number>()): string => ipa(readTyped(text, known).form);

describe('typed sounds', () => {
  it('are read back as the page writes them', () => {
    for (const s of SEGMENTS) {
      if (!s) continue;
      const form = String.fromCharCode(s.id);
      const back = readTyped(scholar(form)).form;
      // Two sounds share a letter here and there (ṭ, c̣, ġ): then it is one of them.
      expect(scholar(back), s.ipa).toBe(scholar(form));
    }
    for (const word of ['šamaḫ', 'ḳʷiṭu', 'āǰe', 'ŋgolā', 'čʰepu', 'ñoḏi']) expect(scholar(readTyped(word).form)).toBe(word);
  });

  it('may be plain letters', () => {
    expect(typed('sha')).toBe('ʃa');
    expect(typed('chi')).toBe('tʃi');
    expect(typed('ngo')).toBe('ŋo');
    expect(typed('ya')).toBe('ja');
    expect(typed('kaa')).toBe('kaː');
    expect(typed('Ka-ra ')).toBe('kara');
    expect(typed('atta')).toBe(ipa(parse('atta')));
    expect(typed('kwa')).toBe('kwa');
  });

  it('are taken in the light of what one has heard', () => {
    expect(typed('ri', heard('ɾiɾo'))).toBe('ɾi');
    expect(typed('ri', heard('ɾiɾo', 'ra'))).toBe('ri');
    expect(typed('kwa', heard('kʷa'))).toBe('kʷa');
    expect(typed('tha', heard('tʰa'))).toBe('tʰa');
    expect(typed('ře', heard('ra', 'e'))).toBe('ʁe');
    expect(readTyped('ta', heard('ta', 'ʈa')).others.map(ipa)).toEqual(['ʈa']);
  });

  it('keep tone when it is written, and say where they cannot be read', () => {
    const { form } = readTyped('ká');
    expect(ipa(form)).toBe(ipa(parse('ká')));
    expect(ipa(bare(form))).toBe('ka');
    expect(readTyped('ka$').wrong).toBe('$');
    expect(readTyped('  ').form).toBe('');
  });

  it('offer the letters that are on no keyboard', () => {
    expect(rareLetters(heard('ʃaɾu', 'taka'))).toEqual(['š', 'ɾ']);
  });
});

// ---------------------------------------------------------------------------------------------------------------
// A small heap of texts, written by hand
// ---------------------------------------------------------------------------------------------------------------

/** Strokes of figures: one is 90, ten is 91. The picture of a jar is 80. Everything else is a word. */
const [ONE, TEN, JAR] = [90, 91, 80];
const figure = (n: number): TypeId[] => [...Array<TypeId>(Math.floor(n / 10)).fill(TEN), ...Array<TypeId>(n % 10).fill(ONE)];

/** Lines of words: "1-2-3 *12" is a word and the figure 12, "+" the jar. */
function text(piece: number, mound: number, ...lines: string[]): Text {
  const words = lines.flatMap((l, line) =>
    l.split(' ').map((w): TextWord => {
      const types = w === '+' ? [JAR] : w.startsWith('*') ? figure(Number(w.slice(1))) : w.split('-').map(Number);
      return { types, signs: types.map(() => 0), line, figure: w.startsWith('*'), ...(w === '+' ? { picture: true as const } : {}) };
    }),
  );
  return { piece, block: 0, mound, words };
}

const texts = [
  text(0, 0, '1-2-3 + *4', '5-6 *3', '7-8 *7'),
  text(1, 0, '1-2-3 + *2', '1-2-4 *11', '7-8 *13'),
  text(2, 1, '9-10 5-6 1-2-3 + *5', '5-6-4 *31', '9-10 7-8 *36'),
  text(3, 1, '9-10 1-2 *1', '5-6 *2', '7-8 *3'),
  text(4, 1, '9-10 11-12 *2 11-12 *2', '11-12 *2'),
];
const corpus: Corpus = corpusOf({ script: 0, name: 'A', texts });
const says = (t: TypeId): number | undefined => (t === ONE ? 1 : t === TEN ? 10 : undefined);

const told: [source: number, form: string, means: string][] = [
  [0, 'kataku', 'jar'],
  [1, 'gadu', 'jar'],
  [0, 'liva', 'oil'],
  [0, 'katali', 'sheep'],
  [1, 'numeto', 'sheep'],
  [0, 'suru', 'two'],
  [0, 'a', 'oil'],
];
const evidence = {
  pieces: [],
  specimens: [],
  mounds: [
    { id: 0, name: parse('dara') },
    { id: 1, name: parse('nime') },
  ],
  sources: [
    { id: 0, kind: 'speaker', title: 'The speaker' },
    { id: 1, kind: 'notebook', title: 'Notebook 1' },
  ],
  words: told.map(([source, form, means], id) => ({ id, source, form: parse(form), means })),
} as unknown as Evidence;
const desk = { evidence, signs: { types: [] }, scripts: [], values: [], meanings: [], endings: [], equations: [], laws: [], joins: [], facts: [] } as unknown as DeskView;
const sound = (type: TypeId, form: string) => ({ t: 'value' as const, type, value: { t: 'sound' as const, form: parse(form) } });

describe('texts taken apart', () => {
  it('know every place of a word and what stands around it', () => {
    const at = concordance(corpus, '7-8');
    expect(at.map((x) => [x.piece, x.line])).toEqual([[0, 2], [1, 2], [2, 2], [3, 2]]);
    expect(at[2]!.left.at(-1)!.types).toEqual([9, 10]);
    expect(at[2]!.right[0]!.figure).toBe(true);
    expect(concordance(corpus, '1-1')).toEqual([]);
  });

  it('tell what company a word keeps', () => {
    const w = corpus.words.get('1-2-3')!;
    expect(w.beforeFigure).toBe(3);
    expect([...w.beside]).toEqual([[JAR, 3]]);
    const said = company(corpus, w, (m) => ['Tell Dar', 'Tell Nim'][m]!);
    expect(said.map((x) => x.text)).toContain('before a figure in all three places');
    expect(said.find((x) => x.picture === JAR)?.text).toBe('three times beside this sign');
    // It stands at both mounds.
    expect(said.some((x) => x.text.includes('Tell'))).toBe(false);
  });

  it('do not call a word at home where everything is', () => {
    const one = corpusOf({ script: 0, name: 'A', texts: [texts[2]!, texts[3]!, texts[4]!] });
    expect(company(one, one.words.get('9-10')!, () => 'Tell Nim').some((x) => x.text.includes('Tell'))).toBe(false);
    expect(placeNames(one)).toEqual([]);
    const many = corpusOf({ script: 0, name: 'A', texts: [...texts, ...Array.from({ length: 6 }, (_, i) => text(5 + i, 0, '1-2-3 7-8 *7 5-6 *9'))] });
    expect(placeNames(many)[0]).toMatchObject({ mound: 1, times: 4 });
    expect(placeNames(many)[0]!.w.key).toBe('9-10');
  });

  it('lay the forms of a word together', () => {
    const f = formsOf(corpus, '1-2-3')!;
    expect(f.stem).toEqual([1, 2]);
    expect(f.forms.map((x) => x.key)).toEqual(['1-2-3', '1-2', '1-2-4']);
    expect(formsOf(corpus, '7-8')).toBeUndefined();
    const many = corpusOf({ script: 0, name: 'A', texts: [text(0, 0, '1-2 1-2-4 3-5 3-5-4 6-7 6-7-4 8-9-4')] });
    expect(endingsOf(many)[0]).toMatchObject({ end: [4], also: 3 });
  });
});

describe('figures', () => {
  it('that are the sum of those before are found', () => {
    expect(sumsOf(texts[0]!, says)).toMatchObject([{ total: 7, off: 0 }]);
    expect(sumsOf(texts[1]!, says)).toMatchObject([{ total: 13, off: 0 }]);
    expect(sumsOf(texts[4]!, says)).toEqual([]);
    // Without numbers under the strokes nothing adds up.
    expect(sumsOf(texts[0]!, () => undefined)).toEqual([]);
  });

  it('may close a list, and another begins', () => {
    const t = text(0, 0, '1-2 *4 1-2 *5 7-8 *9', '5-6 *2 5-6 *20 7-8 *22');
    expect(sumsOf(t, says).map((s) => s.total)).toEqual([9, 22]);
  });

  it('that nearly add up are told with what is missing', () => {
    expect(sumsOf(text(0, 0, '1-2 *14 1-2 *15 5-6 *12 7-8 *40'), says)).toMatchObject([{ total: 40, off: -1 }]);
    expect(sumsOf(text(0, 0, '1-2 *14 1-2 *15 5-6 *12 7-8 *11'), says)).toEqual([]);
  });
});

describe('words of the lists', () => {
  const empty = notebookOf(desk);

  it('are cut up under the signs, those of the last speaker first', () => {
    const list = candidatesFor(evidence, empty, '1-2-3', 'jar');
    expect(list.map((c) => c.source)).toEqual([0, 1]);
    expect(list[0]!.cut.map((x) => x && ipa(x))).toEqual(['ka', 'ta', 'ku']);
    expect(list[0]!.fits).toEqual(['new', 'new', 'new']);
    // Nothing of a word is lost between the signs.
    for (const c of list) expect(c.cut.map((x) => x ?? '').join('')).toBe(c.form);
  });

  it('come last when they cannot be laid under so many signs', () => {
    const list = candidatesFor(evidence, empty, '1-2-3', 'oil', 'jar');
    expect(list.map((c) => scholar(c.form))).toEqual(['liva', 'kataku', 'gadu', 'a']);
    expect(list.map(illLaid)).toEqual([false, false, false, true]);
  });

  it('come first when they agree with what the signs say', () => {
    const n = notebookOf([sound(1, 'ka'), sound(2, 'ta')].reduce((d, a) => noted(d, a)!, desk));
    const list = candidatesFor(evidence, n, '1-2-3', 'oil', 'jar');
    expect(ipa(list[0]!.form)).toBe('kataku');
    expect(list[0]!.fits).toEqual(['same', 'same', 'new']);
    expect(soundsLike(evidence, n, corpus.words.get('1-2-3')!, new Map())[0]).toMatchObject({ means: expect.stringMatching(/jar|sheep/) });
  });

  it('are shown with what would follow', () => {
    const f = follow(corpus, evidence, empty, new Map(), { word: '1-2-3', known: 0 }, String);
    expect(f.fresh).toBe(3);
    // 1-2 could be read to the end, 1-2-4 not.
    expect(f.open).toBe(1);
    expect(f.opens.map((o) => o.word)).toContain('1-2');
  });
});

describe('reasons for a meaning', () => {
  const withJar = notebookOf(noted(desk, { t: 'value', type: JAR, value: { t: 'word', means: 'jar' } })!);
  const at = (t: number, w: number): number | undefined => (corpus.texts[t]!.words[w]?.figure ? corpus.texts[t]!.words[w]!.types.reduce((a, x) => a + says(x)!, 0) : undefined);
  const sums = new Map(texts.map((t, i) => [i, sumsOf(t, says)] as const));
  const reasons = (key: string) => reasonsFor(corpus, corpus.words.get(key)!, shownIn(corpus, withJar, new Map()), sums, at);

  it('come from the picture, and from what is brought in jars', () => {
    const [r] = reasons('1-2-3');
    expect(r).toMatchObject({ picture: JAR });
    expect(r!.means.slice(0, 2)).toEqual(['jar', 'oil']);
  });

  it('come from sums and from figures that are always the same', () => {
    expect(reasons('7-8').map((r) => r.means[0])).toContain('f:total');
    expect(reasons('11-12').map((r) => r.means[0])).toEqual(['two']);
    expect(reasons('5-6')).toEqual([]);
  });
});

describe('the notebook', () => {
  it('takes a line at once, and says what a word reads', () => {
    let d = [sound(7, 'pa'), { t: 'value' as const, type: 8, value: { t: 'sound' as const, form: parse('ro') }, hand: 'pencil' as const }].reduce((x, a) => noted(x, a)!, desk);
    d = noted(d, { t: 'equate', word: '7-8', known: 3 })!;
    const r = readWord({ types: [7, 8], figure: false }, believed(evidence, notebookOf(d)));
    expect(r.cells.map((c) => c.hand)).toEqual(['ink', 'pencil']);
    expect(ipa(soundOf(r)!)).toBe('paro');
    expect(r.means).toBe('sheep');
    d = noted(noted(d, { t: 'value', type: 8 })!, { t: 'unequate', word: '7-8' })!;
    expect(soundOf(readWord({ types: [7, 8], figure: false }, believed(evidence, notebookOf(d))))).toBeUndefined();
    expect(readWord({ types: [TEN, ONE, ONE], figure: true }, believed(evidence, notebookOf([{ t: 'value' as const, type: TEN, value: { t: 'num' as const, n: 10 } }, { t: 'value' as const, type: ONE, value: { t: 'num' as const, n: 1 } }].reduce((x, a) => noted(x, a)!, desk)))).number).toBe(12);
    // What moves drawings about only the engine can answer.
    expect(noted(d, { t: 'merge', into: 1, type: 2 })).toBeUndefined();
  });

  it('finds a meaning by its beginning, told ones first', () => {
    const [first, ...rest] = findMeanings(evidence, 'jar');
    expect(first).toMatchObject({ means: 'jar', lists: 2 });
    expect(rest.every((m) => m.en.includes('jar'))).toBe(true);
    expect(findMeanings(evidence, 'xyzzy')).toEqual([]);
    // What kinds of words there are can be looked up as well.
    expect(findMeanings(evidence, 'name').map((m) => m.means)).toContain('name:person');
  });
});

describe('addresses', () => {
  it('name the sheet, the piece and the card', () => {
    for (const thing of [[], ['piece', '12'], ['piece', '12', 'word', '3.4.5'], ['signs', 'sign', '7'], ['told']]) expect(thingOf(placeOf(thing))).toEqual(thing);
    expect(placeOf(['nonsense', 'piece', 'x'])).toEqual({ sheet: 'text' });
  });
});
