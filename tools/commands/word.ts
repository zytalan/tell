import { glossOf, type Babel, type LectId } from '../../src/tongue/index.ts';
import { ipa, scholar } from '../../src/tongue/phon/index.ts';
import { indexOf } from '../../src/tongue/tables.ts';
import { num, str, type Args, type Command } from '../args.ts';
import { columns, lectName, loadTongues } from '../tongues.ts';

/** The word for one thing in every language of a year, words of one origin together. */
function everywhere(t: Babel, concept: number, year: number): void {
  const { lexicon, archive } = t;
  const groups = new Map<number, ReturnType<typeof lexicon.words>>();
  for (const w of lexicon.words(concept, year)) {
    const key = lexicon.etymon(w.lexeme);
    groups.set(key, [...(groups.get(key) ?? []), w]);
  }
  for (const [key, list] of [...groups].sort((a, b) => b[1].length - a[1].length)) {
    const source = archive.words.get(key);
    console.log(`${scholar(source.form)} "${glossOf(indexOf(source.concept))}", ${lectName(t, source.lect)}, ${source.year}`);
    console.log(columns(list.map((w) => ['   ', lectName(t, w.lect), scholar(w.form), lexicon.origin(w.lexeme, w.lect, year, concept)])));
  }
}

/** The whole story of the word for something in one language. */
function story(t: Babel, concept: number, lect: LectId, year: number): void {
  const w = t.annals.wordAt(lect, concept, year);
  if (w < 0) {
    console.log(`${lectName(t, lect)} has no word for it in ${year}.`);
    return;
  }
  console.log(`${lectName(t, lect)}, ${year}: ${scholar(t.annals.formAt(lect, concept, year))} [${ipa(t.annals.formAt(lect, concept, year))}]\n`);
  console.log(columns(t.etymology(w, lect, year).map((s) => [String(s.year), lectName(t, s.lect), scholar(s.form), s.law ? `${s.what}: ${s.law.gloss}` : s.what])));
  const meanings = t.annals.meaningsAt(w, lect, year);
  if (meanings.length > 1) console.log(`\nMeans ${meanings.map((c) => `"${glossOf(c)}"`).join(', ')}.`);
  const kin = t.lexicon.relatives(w, year).filter((x) => x.lect !== lect);
  if (kin.length > 0) {
    console.log('\nElsewhere');
    console.log(columns(kin.map((x) => ['  ', lectName(t, x.lect), scholar(x.form), `"${glossOf(indexOf(x.concept))}"`, t.lexicon.isLoan(x.lexeme) ? 'borrowed' : ''])));
  }
}

export function showWord(t: Babel, args: Args): void {
  const id = args._[0];
  const concept = id === undefined ? -1 : indexOf(id);
  if (concept < 0) {
    console.log(id === undefined ? 'Which word? tell word river' : `There is no concept "${id}".`);
    return;
  }
  const year = num(args, 'year', 5000);
  if (args.lect === undefined) everywhere(t, concept, year);
  else story(t, concept, num(args, 'lect', 0), year);
}

export default {
  name: 'word',
  summary: 'a word in all languages of a year, or its history in one: <concept> [--seed x] [--year y] [--lect n]',
  run: (args) => showWord(loadTongues(str(args, 'seed', 'a')).tongues, args),
} satisfies Command;
