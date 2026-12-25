/**
 * Words of a country whose meaning shows before anybody can read them, and which still live in a mouth or in a notebook: a number
 * said beside its figure, a ware beside its picture, what a date is counted in, the title beside a name, and the names that the
 * mounds bear to this day. Each has old signs on one side and a sound of today on the other, and some dozens of them open a script.
 *
 * It looks at what was meant, so it serves the choice of a place to dig and never the desk.
 */
import type { ConceptId, SettlementId } from '../history/types.ts';
import type { ScriptId, SignToken } from '../script/types.ts';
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

/** What a heap of documents holds of this, script by script, the one with most of it first. */
export function footholds(a: Assay, docs: Iterable<Doc>, mounds: ReadonlySet<SettlementId>, notebooks: readonly FieldNotebook[]): Footholds[] {
  const lives = living(a, notebooks);
  const sheets = new Map<ScriptId, { texts: number; words: Map<string, HoldKind> }>();
  for (const d of docs)
    for (const v of d.versions) {
      const sheet = sheets.get(v.script) ?? { texts: 0, words: new Map<string, HoldKind>() };
      sheets.set(v.script, sheet);
      sheet.texts++;
      const signs = byWord(v);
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
        if (w.num !== undefined && has(i, 'num')) hold(i, 'number', COUNTING[w.num - 1] ?? LARGE.get(w.num) ?? '');
        if (w.concept !== undefined && DATES.has(w.concept) && (has(i - 1, 'num') || has(i + 1, 'num'))) hold(i, 'date', w.concept);
        if (w.concept !== undefined && TITLES.has(w.concept) && (v.words[i - 1]?.name || v.words[i + 1]?.name)) hold(i, 'title', w.concept);
      });
      for (const { concept, noun, unit } of countedIn(d.utterances, v.words)) {
        if (!has(noun, 'goods')) continue;
        hold(noun, 'ware', concept);
        if (unit) hold(unit.word, 'measure', unit.concept);
      }
    }
  return [...sheets]
    .map(([script, { texts, words }]) => {
      const by = new Map<HoldKind, number>();
      for (const kind of words.values()) by.set(kind, (by.get(kind) ?? 0) + 1);
      return { script, texts, by, all: words.size };
    })
    .sort((x, y) => y.all - x.all || y.texts - x.texts || x.script - y.script);
}
