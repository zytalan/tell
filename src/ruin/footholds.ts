/**
 * Words of a country whose meaning shows before anybody can read them, and which still live in a mouth or in a notebook: a number
 * said beside its figure, a ware beside its picture, what a date is counted in, the title beside a name, and the names that the
 * mounds bear to this day. Each has old signs on one side and a sound of today on the other, and some dozens of them open a script.
 *
 * And what a school leaves: the row of signs in the order in which it was learnt by heart, numbers and wares in lists. That is worth
 * something even where the words have died out, most of all if somebody still sings the row and does not know what it is.
 *
 * It looks at what was meant, so it serves the choice of a place to dig and never the desk.
 */
import type { ConceptId, SettlementId } from '../history/types.ts';
import type { ScriptId, SignId, SignToken } from '../script/types.ts';
import { countedIn } from '../text/counted.ts';
import type { Doc, DocVersion } from '../text/types.ts';
import { similarity } from '../tongue/phon/index.ts';
import type { LexemeId } from '../tongue/types.ts';
import type { Assay } from './assay.ts';
import type { FieldNotebook } from './types.ts';

export type HoldKind = 'town' | 'number' | 'ware' | 'measure' | 'date' | 'title';

export interface Footholds {
  script: ScriptId;
  /** Texts that were looked at. */
  texts: number;
  /** Different words, by what gives them away. */
  by: Map<HoldKind, number>;
  all: number;
  /** Share of the signs that say something which stand in rows, 0..1. */
  row: number;
  /** Different numbers and wares in the lists of pupils, whether anybody still says them or not. */
  numbers: number;
  wares: number;
}

/** What the last speaker says without knowing what it is, as far as it matters here: `relicsOf` in `src/speaker` gives it. */
export interface Rhyme {
  which: 'row' | 'count' | 'door';
  /** Everything as it was in its time. */
  whole: readonly { sign?: SignId }[];
  /** What is left of it: which places of `whole` are still heard. */
  lines: readonly (readonly { of: readonly number[] }[])[];
}

/** Rows from the ground beside the one that is still said: in which script, and how many of its signs have a sound in it. */
export interface Sung {
  script: ScriptId;
  signs: number;
}

const COUNTING = ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
const LARGE = new Map([[20, 'twenty'], [100, 'hundred'], [1000, 'thousand']]);
const DATES: ReadonlySet<ConceptId> = new Set(['day', 'month', 'year']);
const TITLES: ReadonlySet<ConceptId> = new Set(['king', 'queen', 'god', 'goddess', 'son', 'daughter', 'servant']);
/** So alike must a name of the map be to what stood in the text that one can see it is the same. */
const STILL_THE_NAME = 0.5;

const byWord = (v: DocVersion): Map<number, SignToken[]> => {
  const out = new Map<number, SignToken[]>();
  for (const l of v.lines) for (const t of l) if (t.word >= 0) out.set(t.word, [...(out.get(t.word) ?? []), t]);
  return out;
};

/** Whether a word is what somebody of today says for the same thing. */
function living(a: Assay, notebooks: readonly FieldNotebook[]): (lexeme: LexemeId, concept: ConceptId) => boolean {
  const speaker = a.tongues.speech(a.mine, a.now);
  const books = notebooks.map((n) => ({ has: new Set(n.words.map((w) => w.concept)), speech: a.tongues.speech(n.lect, n.year) }));
  return (lexeme, concept) => lexeme >= 0 && (speaker.word(concept) === lexeme || books.some((b) => b.has.has(concept) && b.speech.word(concept) === lexeme));
}

/** A sign with those it was made from in older scripts. */
function lineOf(a: Assay, sign: SignId): SignId[] {
  const out = [sign];
  for (let o = a.scripts.sign(sign).origin; o.t === 'borrowed'; o = a.scripts.sign(o.of).origin) out.push(o.of);
  return out;
}

/** The signs in a version that are only set out in their row, those of a second script beside them included. */
const recited = (d: Doc, v: DocVersion): SignId[] => [...byWord(v)].flatMap(([i, list]) => (d.utterances[v.words[i]!.utt]?.t === 'signs' ? list.filter((t) => t.reading.t === 'sound').map((t) => t.sign) : []));

/**
 * The row that children still say, as it can be laid beside rows from the ground. It is handed on with the signs, so a rhyme about
 * the letters of the daughter tells of those of the mother as well, and the other way round.
 */
export class Song {
  /** Signs that still have a sound in it. */
  private readonly heard: ReadonlySet<SignId>;
  /** Those from which they were made. */
  private readonly older: ReadonlySet<SignId>;
  /** Scripts whose row is this one, or what it was, or what became of it. */
  readonly scripts: ReadonlySet<ScriptId>;

  constructor(
    private readonly a: Assay,
    rhymes: readonly Rhyme[],
  ) {
    const signs = rhymes.filter((r) => r.which === 'row').flatMap((r) => r.lines.flat().flatMap((b) => b.of.flatMap((k) => r.whole[k]?.sign ?? [])));
    this.heard = new Set(signs);
    this.older = new Set(signs.flatMap((x) => lineOf(a, x)));
    const own = new Set(signs.map((x) => a.scripts.sign(x).script));
    const mothers = (id: ScriptId): ScriptId[] => (id < 0 ? [] : [id, ...mothers(a.scripts.scripts[id]!.parent)]);
    const older = new Set([...own].flatMap(mothers));
    this.scripts = new Set(a.scripts.scripts.map((s) => s.id).filter((id) => older.has(id) || mothers(id).some((x) => own.has(x))));
  }

  /** The script of whose rows in these texts it says most. */
  in(docs: Iterable<Doc>): Sung | undefined {
    const met = new Map<ScriptId, Set<SignId>>();
    for (const d of docs)
      for (const v of d.versions)
        for (const x of recited(d, v)) {
          const { script } = this.a.scripts.sign(x);
          if (!met.has(script)) met.set(script, new Set());
          if (this.older.has(x) || lineOf(this.a, x).some((y) => this.heard.has(y))) met.get(script)!.add(x);
        }
    return [...met].map(([script, signs]) => ({ script, signs: signs.size })).sort((x, y) => y.signs - x.signs || x.script - y.script)[0];
  }
}

interface Sheet {
  texts: number;
  words: Map<string, HoldKind>;
  /** Signs that say something in the years of the rows, and those that stand in one. */
  taught: Set<SignId>;
  row: Set<SignId>;
  numbers: Set<number>;
  wares: Set<ConceptId>;
}

/** What a heap of documents holds of this, script by script, the one with most of it first. */
export function footholds(a: Assay, docs: Iterable<Doc>, mounds: ReadonlySet<SettlementId>, notebooks: readonly FieldNotebook[]): Footholds[] {
  const lives = living(a, notebooks);
  const sheets = new Map<ScriptId, Sheet>();
  const sheetOf = (script: ScriptId): Sheet => {
    const known = sheets.get(script) ?? { texts: 0, words: new Map(), taught: new Set(), row: new Set(), numbers: new Set(), wares: new Set() };
    sheets.set(script, known);
    return known;
  };
  for (const d of docs)
    for (const v of d.versions) {
      const sheet = sheetOf(v.script);
      sheet.texts++;
      const signs = byWord(v);
      // A row may show the signs of another script beside its own.
      const rows = new Set(recited(d, v));
      for (const script of new Set([...rows].map((x) => a.scripts.sign(x).script))) {
        const other = sheetOf(script);
        for (const line of a.scripts.row(script, v.lect, d.plan.year)) for (const x of line) other.taught.add(x.sign);
      }
      for (const x of rows) sheetOf(a.scripts.sign(x).script).row.add(x);
      const has = (i: number, what: SignToken['reading']['t']): boolean => signs.get(i)?.some((t) => t.reading.t === what) ?? false;
      const hold = (i: number, kind: HoldKind, concept: ConceptId): void => {
        const { lexeme } = v.words[i]!;
        // A sign that stands for the whole word says nothing about its sound.
        if (has(i, 'sound') && !sheet.words.has(`${lexeme}`) && lives(lexeme, concept)) sheet.words.set(`${lexeme}`, kind);
      };
      v.words.forEach((w, i) => {
        if (w.name?.t === 'settlement') {
          const key = `town ${w.name.id}`;
          if (mounds.has(w.name.id) && has(i, 'sound') && !sheet.words.has(key) && similarity(w.form, a.present(w.name)) > STILL_THE_NAME) sheet.words.set(key, 'town');
        }
        if (d.lesson && w.num !== undefined && has(i, 'num')) sheet.numbers.add(w.num);
        if (w.num !== undefined && has(i, 'num')) hold(i, 'number', COUNTING[w.num - 1] ?? LARGE.get(w.num) ?? '');
        if (w.concept !== undefined && DATES.has(w.concept) && (has(i - 1, 'num') || has(i + 1, 'num'))) hold(i, 'date', w.concept);
        if (w.concept !== undefined && TITLES.has(w.concept) && (v.words[i - 1]?.name || v.words[i + 1]?.name)) hold(i, 'title', w.concept);
      });
      for (const { concept, noun, unit } of countedIn(d.utterances, v.words)) {
        if (!has(noun, 'goods')) continue;
        if (d.lesson) sheet.wares.add(concept);
        hold(noun, 'ware', concept);
        if (unit) hold(unit.word, 'measure', unit.concept);
      }
    }
  return [...sheets]
    .filter(([, x]) => x.texts > 0)
    .map(([script, { texts, words, taught, row, numbers, wares }]) => {
      const by = new Map<HoldKind, number>();
      for (const kind of words.values()) by.set(kind, (by.get(kind) ?? 0) + 1);
      return { script, texts, by, all: words.size, row: taught.size === 0 ? 0 : [...row].filter((x) => taught.has(x)).length / taught.size, numbers: numbers.size, wares: wares.size };
    })
    .sort((x, y) => y.all - x.all || y.texts - x.texts || x.script - y.script);
}
