import { census } from '../census.ts';
import { num, str, type Command } from '../args.ts';
import { columns, loadTongues } from '../tongues.ts';

const share = (x: number): string => x < 0 ? '-' : `${(100 * x).toFixed(x < 0.1 ? 1 : 0)} %`;

export default {
  name: 'tongues',
  summary: 'the languages of a world in numbers, beside what was hoped for: [--seed x] [--year y]',
  run(args): void {
    const year = num(args, 'year', 5000);
    const c = census(loadTongues(str(args, 'seed', 'a')).tongues, year);
    const g = c.grammar;
    console.log(`${c.lects} languages, ${c.spoken} of them spoken in ${year}; ${c.words} words, ${c.laws} sound laws.\n`);
    console.log(
      columns([
        ['', 'here', 'hoped for'],
        ['laws in 1000 years', c.pace.toFixed(1), '12 to 14'],
        ['  taken over from neighbours', share(c.heard), ''],
        ['  shared with the mother for 500 years, near her', share(c.near), 'about half'],
        ['  and far away', share(c.far), 'few'],
        ['basic words shared 1000 years after parting', share(c.kin[0]), '74 %'],
        ['  after 3000', share(c.kin[1]), '35 to 45 %'],
        ['  after 5000', share(c.kin[2]), '15 to 25 %'],
        ['  borrowed', share(c.core), 'below 8 %'],
        ['words of rule, trade and craft borrowed', share(c.ruling), '15 to 50 %'],
        ['sounds in a word', c.length.toFixed(1), '4 to 6.5'],
        ['words that sound like another', share(c.alike), 'below 4 %'],
        ['words out of nothing', share(c.coined), 'below 5 %'],
        ['meanings with a word, in the richest quarter', c.size.toFixed(0), '950 to 1350'],
        ['languages with cases', share(g.case), 'about half'],
        ['  with persons on the verb', share(g.person), 'two thirds'],
        ['  with a plural of the noun', share(g.plural), 'three quarters'],
        ['  with tense endings', share(g.tense), 'three fifths'],
        ['  with articles', share(g.article), 'a third'],
        ['  without any endings', share(g.none), 'some'],
        ['markers that are prefixes', share(g.prefixes), 'a fifth'],
      ]),
    );
  },
} satisfies Command;
