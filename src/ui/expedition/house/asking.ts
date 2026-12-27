/** What one can ask for on an evening, as sentences that are finished, and what was asked before. Pure. */
import type { AskedFor, DeskView, SpeakerView, View } from '../../../game/types.ts';
import type { NameTopic, Portrait, Relic, SentenceChange } from '../../../speaker/types.ts';
import type { Text, TypeId } from '../../../desk/types.ts';
import { TOPICS } from '../../../tongue/concepts/lists.ts';
import { SENTENCES } from '../../../tongue/sentences.ts';
import { byHeart, typeset } from '../words.tsx';

export const she = (who: Portrait): string => (who.sex === 'f' ? 'she' : 'he');
export const her = (who: Portrait): string => (who.sex === 'f' ? 'her' : 'him');

/** The ends of "what … are called". */
export const NAMED: readonly [NameTopic, string][] = [
  ['mounds', 'the hills'],
  ['land', 'the rivers and mountains'],
  ['stars', 'the stars'],
  ['months', 'the months'],
  ['gods', 'the gods'],
  ['people', 'people'],
];

/** What can be done to a sentence, as the end of "and what becomes of it when it is …". */
export const CHANGES: readonly [SentenceChange, string][] = [
  ['many', 'many'],
  ['yesterday', 'yesterday'],
  ['not', 'not so'],
  ['question', 'a question'],
  ['who', 'who'],
  ['you', 'you'],
  ['we', 'we'],
];

/** What they call a thing they say by heart, once it has come up. */
export const heartOf = (v: Pick<SpeakerView, 'rhymes'>, which: Relic): string => {
  const r = v.rhymes?.find((x) => x.which === which);
  return r ? byHeart(r.says) : 'what was said by heart';
};

export const topicOf = (id: string): string => TOPICS.find((t) => t.id === id)?.title ?? id;
export const sentenceOf = (n: number): string => typeset(SENTENCES[n]?.en ?? '');

/** The nouns of a list as one says them: "many, yesterday and not so". */
const listed = (xs: readonly string[]): string => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs.at(-1)}`);
export const changesOf = (xs: readonly SentenceChange[]): string => listed(CHANGES.filter(([c]) => xs.includes(c)).map(([, name]) => name));

/** The sentence of the evening, finished: `begins` stands there already when one chooses, `ends` is what was chosen. */
export function sentence(asked: AskedFor, who: Portrait, told: { story: number; piece?: string; heart?: string; when?: 'tonight' | 'then' } = { story: 0 }): { begins: string; ends: string; stop: string } {
  const then = told.when === 'then';
  const ask = then ? 'You asked' : 'Tonight you ask';
  const you = then ? 'You' : 'Tonight you';
  const verb = (now: string, was: string): string => `${you} ${then ? was : now}`;
  switch (asked.t) {
    case 'words':
      return { begins: `${ask} about`, ends: topicOf(asked.topic), stop: '.' };
    case 'sentence': {
      const en = sentenceOf(asked.sentence);
      const how = changesOf(asked.changes);
      return { begins: `${ask} how one says:`, ends: en.replace(/[.]$/, ''), stop: how ? `, and what becomes of it with ${how}.` : /[?!]$/.test(en) ? '' : '.' };
    }
    case 'names':
      return { begins: `${ask} what`, ends: NAMED.find(([n]) => n === asked.of)?.[1] ?? asked.of, stop: ` ${then ? 'were' : 'are'} called.` };
    case 'reading':
      return { begins: `${verb('read', 'read')} to ${her(who)} from`, ends: told.piece ?? 'a tablet', stop: '.' };
    case 'story':
      return told.story === 0 ? { begins: `${ask} for`, ends: 'a story', stop: '.' } : { begins: `${ask} how`, ends: 'the story', stop: ` ${then ? 'went' : 'goes'} on.` };
    case 'write':
      return { begins: `${verb('show', 'showed')} ${her(who)}`, ends: 'the signs', stop: '.' };
    case 'show':
      return { begins: `${ask} what`, ends: asked.types.length === 1 ? 'this' : 'these', stop: asked.types.length === 1 ? ` ${then ? 'was' : 'is'}.` : ` ${then ? 'were' : 'are'}.` };
    case 'book':
      return { begins: `${verb('leave', 'left')} ${her(who)}`, ends: 'a notebook and a pencil', stop: '.' };
    case 'again':
      return { begins: `${ask} to hear`, ends: told.heart ?? 'that', stop: ' again.' };
    case 'sit':
      return { begins: `${verb('ask', 'asked')} for`, ends: 'nothing', stop: then ? '. You sat.' : '. You sit.' };
  }
}

/** The same evening in the list of winters: as short as it can be said. */
export function inShort(asked: AskedFor, nth: number, heart = ''): string {
  switch (asked.t) {
    case 'words':
      return topicOf(asked.topic);
    case 'sentence':
      return sentenceOf(asked.sentence);
    case 'names':
      return `what ${NAMED.find(([n]) => n === asked.of)?.[1] ?? asked.of} are called`;
    case 'reading':
      return 'read aloud';
    case 'story':
      return nth === 0 ? 'a story' : 'the story';
    case 'write':
      return 'the signs';
    case 'show':
      return 'the drawings';
    case 'book':
      return 'the notebook';
    case 'again':
      return `${heart}, again`;
    case 'sit':
      return 'nothing';
  }
}

/** What was asked for on earlier evenings. It can be asked again, and stands there a little fainter. */
export interface Before {
  topics: ReadonlySet<string>;
  sentences: ReadonlySet<number>;
  names: ReadonlySet<NameTopic>;
  texts: ReadonlySet<string>;
  shown: ReadonlySet<TypeId>;
  again: ReadonlySet<Relic>;
  book: boolean;
}

export const textKey = (t: { piece: number; block: number }): string => `${t.piece}/${t.block}`;

export function askedBefore(evenings: SpeakerView['evenings']): Before {
  const asked = evenings.map((e) => e.asked);
  return {
    topics: new Set(asked.flatMap((a) => (a.t === 'words' ? [a.topic] : []))),
    sentences: new Set(asked.flatMap((a) => (a.t === 'sentence' ? [a.sentence] : []))),
    names: new Set(asked.flatMap((a) => (a.t === 'names' ? [a.of] : []))),
    texts: new Set(asked.flatMap((a) => (a.t === 'reading' ? [textKey(a)] : []))),
    shown: new Set(asked.flatMap((a) => (a.t === 'show' ? a.types : []))),
    again: new Set(asked.flatMap((a) => (a.t === 'again' ? [a.which] : []))),
    book: asked.some((a) => a.t === 'book'),
  };
}

/** So many sentences are offered at first, the ones not asked yet before the others, a few of each kind. */
export function firstSentences(before: Before, most = 9): number[] {
  const fresh = SENTENCES.map((_, i) => i).filter((i) => !before.sentences.has(i));
  const step = Math.max(1, fresh.length / most);
  const out: number[] = [];
  for (let k = 0; k < most && Math.floor(k * step) < fresh.length; k++) out.push(fresh[Math.floor(k * step)]!);
  return out;
}

export interface Readable {
  text: Text;
  script: string;
  /** Share of its signs that have a sound. */
  share: number;
}

/** Texts of which something can be said aloud, the ones that can be said best before the others: a text of a few words says little, however well one can read it. */
export function readable(d: DeskView, enough = 6): Readable[] {
  const sounds = new Set(d.values.flatMap((x) => (x.value.t === 'sound' && x.value.form !== '' ? [x.type] : [])));
  const worth = (r: Readable): number => r.share * Math.min(1, r.text.words.length / enough);
  return d.scripts
    .flatMap((s) =>
      s.texts.map((text) => {
        const types = text.words.filter((w) => !w.figure && !w.picture).flatMap((w) => w.types);
        return { text, script: s.name, share: types.filter((t) => sounds.has(t)).length / Math.max(1, types.length) };
      }),
    )
    .filter((r) => r.share > 0)
    .sort((a, b) => worth(b) - worth(a));
}

/** Signs an old person can take in on one evening, and the fewest that are worth a lesson: as in `src/game/winter.ts`. */
const LESSON = 15;
const FEWEST = 5;

/** The signs that would be shown tonight, for every script of which enough have a sound: the engine takes the same ones. */
export function lessons(d: DeskView, taught: readonly string[]): { script: number; name: string; types: TypeId[] }[] {
  const old = new Set(taught);
  const sounds = new Set(d.values.flatMap((x) => (x.value.t === 'sound' && x.value.form !== '' ? [x.type] : [])));
  return d.scripts.flatMap((s) => {
    const types = d.signs.types
      .filter((x) => x.script === s.script && x.members.length > 0 && sounds.has(x.id))
      .sort((a, b) => Number(old.has(a.name)) - Number(old.has(b.name)) || b.members.length - a.members.length || a.id - b.id)
      .slice(0, LESSON)
      .map((x) => x.id);
    return types.length < FEWEST ? [] : [{ script: s.script, name: s.name, types }];
  });
}

/**
 * Drawings one would ask somebody about: signs that stand beside a number or a word and are not read, because they are pictures
 * of what is counted; after them the ones used most.
 */
export function drawings(d: DeskView): { script: string; types: TypeId[] }[] {
  return d.scripts.flatMap((s) => {
    const beside = new Map<TypeId, number>();
    for (const t of s.texts)
      for (const w of t.words) {
        if (w.shown !== undefined && w.shown >= 0) beside.set(w.shown, (beside.get(w.shown) ?? 0) + 1);
        if (w.picture) for (const x of w.types) if (x >= 0) beside.set(x, (beside.get(x) ?? 0) + 1);
      }
    const types = d.signs.types
      .filter((x) => x.script === s.script && x.members.length > 0)
      .sort((a, b) => (beside.get(b.id) ?? 0) - (beside.get(a.id) ?? 0) || b.members.length - a.members.length || a.id - b.id)
      .map((x) => x.id);
    return types.length === 0 ? [] : [{ script: s.name, types }];
  });
}

/** What can be written down after an evening: words and what they mean, each once, in the order in which they were said. */
export function noted(told: SpeakerView['evenings'][number]['scene']['told']): { form: string; means: string }[] {
  const out: { form: string; means: string }[] = [];
  const have = new Set<string>();
  const put = (form: string, means: string): void => {
    const key = `${form}/${means}`;
    if (form === '' || have.has(key)) return;
    have.add(key);
    out.push({ form, means });
  };
  // What stood in the notebook has its own page.
  const book = new Set((told.book ?? []).map((j) => j.form));
  for (const w of told.words) if (!book.has(w.form)) put(w.form, w.concept.replace(/-/g, ' '));
  for (const n of told.names) put(n.form, typeset(n.is));
  return out;
}

/** Winters with their evenings, the first one first. */
export function winters(v: Pick<View, 'speaker'>): { year: number; evenings: { index: number; evening: number; short: string }[] }[] {
  const out: { year: number; evenings: { index: number; evening: number; short: string }[] }[] = [];
  let stories = 0;
  v.speaker.evenings.forEach((e, index) => {
    let w = out.at(-1);
    if (w?.year !== e.when.year) out.push((w = { year: e.when.year, evenings: [] }));
    w.evenings.push({ index, evening: e.when.evening, short: inShort(e.asked, e.asked.t === 'story' ? stories++ : 0, e.asked.t === 'again' ? heartOf(v.speaker, e.asked.which) : undefined) });
  });
  return out;
}
