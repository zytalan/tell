/**
 * What the words of a language are built like in any year, for those who fit a foreign name into it. A few hundred words
 * are followed through the whole life of a lect, which is far quicker than running the lect itself.
 */
import { Lru, lastAtOrBefore } from '../kernel/index.ts';
import type { Annals } from './annals.ts';
import { learn, type Phonotactics } from './phon/index.ts';
import type { Replay } from './replay.ts';
import { unpackInto } from './run.ts';
import { FORGET, SENSE, SOUND, STRIDE, kindOf, type Archive } from './store.ts';
import { SIZE } from './tables.ts';
import type { Form, LectId } from './types.ts';

/** Every so many concepts of the dictionary one is followed, so that common and rare, short and long words are among them. */
const STRIDE_OVER = 5;
const FOLLOWED = Math.ceil(SIZE / STRIDE_OVER);

/** The forms of these words at the birth of a lect, and after each of its sound laws. */
interface Book {
  years: number[];
  forms: Form[][];
}

export class Builds {
  private readonly archive: Archive;
  private readonly replay: Replay;
  private readonly annals: Annals;
  private readonly books: (Book | undefined)[] = [];
  private readonly learnt = new Lru<number, Phonotactics>(1200);

  constructor(archive: Archive, replay: Replay, annals: Annals) {
    this.archive = archive;
    this.replay = replay;
    this.annals = annals;
  }

  at(lect: LectId, year: number): Phonotactics {
    const l = this.replay.ancestorAt(lect, year);
    const book = this.book(l);
    const i = Math.max(0, lastAtOrBefore(book.years, year, (y) => y));
    return this.learnt.getOrCompute(l * 10_000 + i, () =>
      learn(
        book.forms[i]!.filter((f) => f !== ''),
        this.annals.stressAt(l, book.years[i]!),
      ),
    );
  }

  private book(lect: LectId): Book {
    const known = this.books[lect];
    if (known) return known;
    const { infos, logs, words } = this.archive;
    const { parent, born } = infos[lect]!;
    const now: Form[] = new Array<Form>(FOLLOWED).fill('');
    if (parent >= 0) {
      const mother = this.book(parent);
      mother.forms[Math.max(0, lastAtOrBefore(mother.years, born, (y) => y))]!.forEach((f, k) => (now[k] = f));
    }
    const book: Book = { years: [born], forms: [now.slice()] };
    const log = logs[lect]!;
    for (let o = 0; o < log.length; o += STRIDE) {
      const [year, kind, a, b] = [log[o]!, kindOf(log[o + 1]!), log[o + 2]!, log[o + 3]!];
      if (kind === SOUND) {
        unpackInto(now, [this.archive.ready(a)]);
        book.years.push(year);
        book.forms.push(now.slice());
      } else if ((kind === SENSE || kind === FORGET) && a % STRIDE_OVER === 0) {
        now[a / STRIDE_OVER] = kind === FORGET ? '' : this.replay.evolve(words.form[b]!, lect, words.year[b]!, year);
        // The first words of a founder are there from its first day.
        if (year === born) book.forms[0]![a / STRIDE_OVER] = now[a / STRIDE_OVER]!;
      }
    }
    return (this.books[lect] = book);
  }
}
