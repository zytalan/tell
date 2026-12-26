/** What the student reads of the desk of a sensible player, beside the truth: the table of docs/notes/desk.md. */
import { lexis, Student, textsOf } from '../src/desk/index.ts';
import { near, soundsOfTypes } from '../src/desk/score.ts';
import { has, SEG_MASK } from '../src/tongue/phon/index.ts';
import type { Form } from '../src/tongue/types.ts';
import { mainScripts, realOf } from './clues.ts';
import { sameName, withNames, type Asked } from './names.ts';
import { NO_LESSONS, schoolDesk, type Lessons } from './school.ts';

/** First consonant and vowel of a value. */
const parts = (f: Form): [number, number] => {
  let c = 0, v = 0;
  for (let i = 0; i < f.length; i++) {
    const id = f.charCodeAt(i) & SEG_MASK;
    if (has(id, 'syllabic')) v ||= id;
    else if (v === 0) c ||= id;
  }
  return [c, v];
};

export interface Row {
  desk: string;
  texts: number;
  ms: number;
  /** Signs that write sounds, and how many of their uses. */
  signs: number;
  uses: number;
  /** Values said, right in consonant and vowel; by uses. */
  said: number;
  right: number;
  saidUses: number;
  rightUses: number;
  /** Running words claimed, and right; all running words. */
  words: number;
  wordsRight: number;
  allWords: number;
  /** Claims in ten steps of certainty, and how many of them hold. */
  sure: { value: [number, number][]; word: [number, number][] };
}

/** A value is claimed from here on. */
const CLAIM = 0.3;

export function readingOf(seed: string, year: number, scripts: number, verbose = false, asked: Asked = {}, lessons: Lessons = NO_LESSONS): Row[] {
  const k0 = schoolDesk(seed, year, lessons);
  const k = asked.months || asked.gods || asked.towns ? { ...k0, evidence: withNames(seed, k0, asked) } : k0;
  const sounds = soundsOfTypes(k.truth, k.signs);
  return mainScripts(k.evidence, k).slice(0, scripts).map((script): Row => {
    const s = new Student(k.evidence, k.signs, script, { seed });
    const t0 = Date.now();
    const t = s.tryThis();
    const ms = Date.now() - t0;
    const { laid, solution, equations } = t.data;
    // Read is what stands in all hands that the student takes for one with this script.
    const texts = s.whole().scripts.flatMap((x) => textsOf(k.evidence, k.signs, x));
    const r: Row = { desk: `${seed}, ${year} y, ${s.whole().scripts.map((x) => k.signs.scripts[x]!.name).join('+')}`, texts: texts.length, ms, signs: 0, uses: 0, said: 0, right: 0, saidUses: 0, rightUses: 0, words: 0, wordsRight: 0, allWords: 0,
      sure: { value: Array.from({ length: 10 }, () => [0, 0]), word: Array.from({ length: 10 }, () => [0, 0]) } };
    const uses = new Map<number, number>();
    for (const x of texts) for (const w of x.words) if (!w.figure && !w.picture) { r.allWords++; for (const y of w.types) if (y >= 0) uses.set(y, (uses.get(y) ?? 0) + 1); }
    const said = new Map(laid.types.map((x, i) => [x, solution.values[i]!]));
    for (const [type, n] of uses) {
      const x = sounds.get(type);
      if (!x || x.word) continue;
      r.signs++;
      r.uses += n;
      const v = said.get(type);
      if (!v || v.form === '' || v.sure < CLAIM) continue;
      const [c1, v1] = parts(x.form), [c2, v2] = parts(v.form);
      const ok = near(c1, c2, 0.25) && near(v1, v2, 0.2);
      [r.said, r.saidUses] = [r.said + 1, r.saidUses + n];
      if (ok) [r.right, r.rightUses] = [r.right + 1, r.rightUses + n];
      const b = r.sure.value[Math.min(9, Math.floor(10 * v.sure))]!;
      b[0]++;
      if (ok) b[1]++;
    }
    const count = new Map(lexis(texts).map((e) => [e.key, e.count]));
    const known = k.truth.open().known;
    const done = new Set<string>();
    for (const q of equations) {
      if (done.has(q.word)) continue;
      done.add(q.word);
      const real = realOf(k, texts, [q.word]);
      const ok = real !== undefined && (q.name ? sameName(seed, k, texts, q.word, q.name.form) : q.mound !== undefined ? real.mound === q.mound : real.lexeme >= 0 && real.lexeme === known[q.known!]);
      const n = count.get(q.word) ?? 0;
      r.words += n;
      if (ok) r.wordsRight += n;
      const b = r.sure.word[Math.min(9, Math.floor(10 * q.sure))]!;
      b[0]++;
      if (ok) b[1]++;
    }
    if (verbose) console.log(`${r.desk}: ${t.what} [${t.sure.toFixed(2)}]\n${t.why.map((x) => `   ${x}`).join('\n')}`);
    return r;
  });
}

const share = (x: number, y: number): string => (y === 0 ? '-' : `${((100 * x) / y).toFixed(1)} %`);

/** The experiment: for each desk what is said and what of it holds, and whether certainty means what it says. */
export function readingTable(seeds: readonly string[], years: readonly number[], scripts: number, verbose: boolean, asked: Asked = {}, lessons: Lessons = NO_LESSONS): void {
  const rows = seeds.flatMap((s) => years.flatMap((y) => readingOf(s, y, scripts, verbose, asked, lessons)));
  console.log('| desk | texts | sound signs | values said | right | uses of signs read rightly | running words | said | right | seconds |');
  console.log('| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |');
  for (const r of rows) console.log(`| ${r.desk} | ${r.texts} | ${r.signs} | ${r.said} | ${r.right} | ${share(r.rightUses, r.uses)} | ${r.allWords} | ${r.words} | ${r.wordsRight} (${share(r.wordsRight, r.allWords)}) | ${(r.ms / 1000).toFixed(1)} |`);
  for (const what of ['word', 'value'] as const) {
    const all = Array.from({ length: 10 }, (_, i) => rows.reduce(([a, b], r) => [a + r.sure[what][i]![0], b + r.sure[what][i]![1]], [0, 0]));
    console.log(`${what === 'word' ? 'Words' : 'Values'} by certainty: ${all.flatMap(([n, ok], i) => (n! > 0 ? [`${(i / 10).toFixed(1)} said ${n}, right ${share(ok!, n!)}`] : [])).join('; ')}`);
  }
}
