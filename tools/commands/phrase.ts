import type { ConceptId, NameRef } from '../../src/history/types.ts';
import { originLine, owners, paradigm, realise, sketch, surprises, unfinished, type Paradigm, type SketchTable } from '../../src/tongue/grammar/index.ts';
import { toy } from '../../src/tongue/grammar/toy.ts';
import type { Utterance } from '../../src/tongue/meaning.ts';
import { ipa, nameCase, scholar } from '../../src/tongue/phon/index.ts';
import { SENTENCES, SENTENCE_NAMES } from '../../src/tongue/sentences.ts';
import type { Speech } from '../../src/tongue/speech.ts';
import type { Morph, Typology, WordToken } from '../../src/tongue/types.ts';
import { num, str, type Args, type Command } from '../args.ts';
import { castOf, fate, lectName, loadTongues, recast } from '../tongues.ts';

/** Width on the screen: marks above and below letters take no room. */
const wide = (s: string): number => [...s.normalize('NFD').replace(/\p{M}/gu, '')].length;
const pad = (s: string, n: number): string => s + ' '.repeat(Math.max(0, n - wide(s)));
const pieces = (morphs: readonly Morph[]): string => morphs.map((m) => ipa(m.form)).join('-');

/** The pieces of the words and what they mean, one line each, for those who read many. */
const brief = (words: readonly WordToken[]): string =>
  `   ${words.map((w) => w.morphs.map((m) => scholar(m.form)).join('-')).join(' ')}\n   ${words.map((w) => w.morphs.map((m) => (m.kind === 'stem' && w.name ? 'N' : m.gloss)).join('-')).join(' ')}`;

/** Words above their pieces above what the pieces mean. */
function interlinear(words: readonly WordToken[], width = 150): string {
  const rows = words.map((w) => [ipa(w.form), pieces(w.morphs), w.morphs.map((m) => m.gloss).join('-')]);
  const blocks: string[][] = [];
  let line = ['', '', ''];
  for (const r of rows) {
    const n = Math.max(...r.map(wide)) + 2;
    if (wide(line[0]!) + n > width) {
      blocks.push(line);
      line = ['', '', ''];
    }
    line = line.map((l, i) => l + pad(r[i]!, n));
  }
  blocks.push(line);
  return blocks.map((b) => b.map((l) => `   ${l.trimEnd()}`).join('\n')).join('\n');
}

/** The English with the names as they sound in the language. */
function english({ speech, cast }: Scene, en: string): string {
  let out = en;
  for (const [ref, name] of SENTENCE_NAMES) if (out.includes(name)) out = out.replaceAll(name, nameCase(speech.name(cast.find(([a]) => a === ref)?.[1] ?? ref).form));
  return out;
}

function printTable(t: SketchTable): void {
  const rows = t.rows.map((r) => [r.label, ...r.cells.map((c) => pieces(c.morphs))]);
  const head = ['', ...t.columns];
  const widths = head.map((h, i) => Math.max(wide(h), ...rows.map((r) => wide(r[i] ?? ''))) + 3);
  const line = (cells: readonly string[]): string => `   ${cells.map((x, i) => pad(x, widths[i]!)).join('')}`.trimEnd();
  console.log(`\n   ${t.caption}`);
  if (t.columns.some((x) => x !== '')) console.log(line(head));
  for (const r of rows) console.log(line(r));
}

const asTable = (p: Paradigm, caption: string): SketchTable => ({ caption, columns: p.columns.map((c) => c.label), rows: p.rows });

function printSketch(speech: Speech): void {
  for (const s of sketch(speech).sections) {
    console.log(`\n${s.title}\n`);
    for (const t of s.text) console.log(`   ${t}`);
    for (const x of s.examples) console.log(`\n${interlinear(x.words)}\n   ${x.en}`);
    for (const t of s.tables) printTable(t);
    for (const o of s.origins) console.log(`   ${originLine(o)}`);
  }
}

/** Every form of a word, and those a learner would get wrong. */
function printForms(speech: Speech, id: ConceptId, kind: 'n' | 'v'): void {
  const word = speech.word(id);
  if (word < 0) return console.log(`\n   No word for "${id}".`);
  printTable(asTable(paradigm(speech, word, kind), `${ipa(speech.form(word))} "${id}"`));
  const own = kind === 'n' ? owners(speech, word) : undefined;
  if (own) printTable(asTable(own, 'by owner'));
  const rest = kind === 'v' ? unfinished(speech, word) : [];
  if (rest.length > 0) printTable({ caption: 'other forms', columns: rest.map((r) => r.label), rows: [{ label: '', cells: rest.map((r) => r.form) }] });
  const odd = surprises(speech, word, kind);
  if (odd.length > 0) console.log(`\n   One would expect ${odd.map((o) => `${ipa(o.expected)} (${o.label})`).join(', ')}.`);
}

/** A language, and whom its sentences are about. */
interface Scene {
  speech: Speech;
  cast: readonly (readonly [NameRef, NameRef])[];
}

function toyScene(args: Args): Scene {
  const typ = Object.fromEntries(
    str(args, 'typ', '')
      .split(',')
      .filter(Boolean)
      .map((x) => x.split('=') as [string, string]),
  ) as Partial<Typology>;
  const years = num(args, 'years', 3000);
  return { speech: toy(str(args, 'toy', 'a'), { years, typ }).speech(num(args, 'year', years)), cast: [] };
}

/** A language of a world, by the number of the lect; without one, the first of those spoken in the year. */
function realScene(args: Args): Scene | undefined {
  const { tongues } = loadTongues(str(args, 'seed', 'a'));
  const year = num(args, 'year', 5000);
  const lect = num(args, 'lect', tongues.lexicon.spoken(year)[0]!);
  const l = tongues.lects[lect];
  if (!l) {
    console.log(`There is no language ${lect}; there are ${tongues.lects.length}.`);
    return undefined;
  }
  console.log(`${lectName(tongues, lect)} in ${year}; ${fate(tongues, lect)}.\n`);
  const cast = castOf(tongues, lect, year);
  return { speech: tongues.speech(lect, year), cast: SENTENCE_NAMES.map(([ref], i) => [ref, cast[i]!] as const) };
}

function run(args: Args): void {
  const scene = args.toy === undefined ? realScene(args) : toyScene(args);
  if (!scene) return;
  const { speech } = scene;
  if (args.sketch) return printSketch(speech);
  if (args.noun ?? args.verb) {
    if (typeof args.noun === 'string') for (const id of args.noun.split(',')) printForms(speech, id, 'n');
    if (typeof args.verb === 'string') for (const id of args.verb.split(',')) printForms(speech, id, 'v');
    return;
  }
  const options = { ...(typeof args.salt === 'string' ? { salt: args.salt } : {}), register: num(args, 'register', 0) };
  const only = str(args, 'only', '').split(',').filter(Boolean).map(Number);
  const list: readonly { u: Utterance; en: string }[] = only.length > 0 ? only.map((i) => SENTENCES[i - 1]!) : SENTENCES.slice(0, args.all ? SENTENCES.length : num(args, 'n', 12));
  const show = args.brief ? brief : interlinear;
  for (const { u, en } of list) console.log(`${show(realise([recast(u, scene.cast)], speech, options))}\n   ${args.brief ? en : english(scene, en)}\n`);
}

export default {
  name: 'phrase',
  summary: 'say things in a language, word by word: phrase [--seed x] --lect n --year y, or --toy a [--all] [--brief] [--sketch] [--noun king --verb give]',
  run,
} satisfies Command;
