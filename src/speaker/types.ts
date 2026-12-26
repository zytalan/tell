/**
 * Contract of the speaker: one person, the evenings with them, and what they leave.
 *
 * A scene depends on the person, on the evenings there have been, and on what is asked now, on nothing else.
 */
import type { ConceptId, SettlementId } from '../history/types.ts';
import type { Glyph } from '../script/types.ts';
import type { Form } from '../tongue/types.ts';

/** Year of the expedition (1 = first) and evening of its winter (0 to 5). */
export interface When {
  year: number;
  evening: number;
}

export type SentenceChange = 'many' | 'yesterday' | 'not' | 'question' | 'who' | 'you' | 'we';
export type NameTopic = 'mounds' | 'land' | 'stars' | 'months' | 'gods' | 'people';

/** A stretch of a text as the player reads it aloud. */
export interface Aloud {
  /** What is said; empty where the player has no value. */
  form: Form;
  /** Some of its signs were left out. */
  gaps: boolean;
}

/** A sign the player teaches: how it looks and what the player believes it says. */
export interface TaughtSign {
  /** The player's name for it, "A 17". */
  name: string;
  glyph: Glyph;
  sound: Form;
}

/** A drawing of a sign that the player lays on the table: *What is this?* */
export interface ShownSign {
  /** The player's name for it, "A 17". */
  name: string;
  glyph: Glyph;
}

/** Drawings that somebody of eighty looks at on one evening. */
export const MOST_SHOWN = 12;

/** What goes on being said by people who no longer know what it is: the row of signs as children learnt it, the numbers of a lost language, the words at the door. */
export type Relic = 'row' | 'count' | 'door';

/** Something they know by heart and do not understand. */
export interface Rhyme {
  which: Relic;
  /** Line by line, one form for each beat: a sign of the row, a number, a word of the phrase. */
  lines: Form[][];
  /** What they take it for, in plain English: "what one says while washing one's hands". */
  says: string;
}

/** What the player asks for. */
export type Asked =
  | { t: 'words'; topic: string }
  | { t: 'sentence'; sentence: number; changes: SentenceChange[] }
  | { t: 'names'; of: NameTopic }
  | { t: 'reading'; lines: Aloud[][] }
  | { t: 'story'; part: number }
  | { t: 'write'; signs: TaughtSign[] }
  /** A school notebook is left in the house. On the first evening of every later winter it is handed back, with what stands in it since. */
  | { t: 'book' }
  /** Drawings of picture signs, at most `MOST_SHOWN`. They say what they see, and are sure of it. */
  | { t: 'show'; signs: ShownSign[] }
  /** A rhyme that has come up once, said slowly and line by line. */
  | { t: 'again'; which: Relic }
  | { t: 'sit' };

export interface Evening {
  when: When;
  asked: Asked;
}

export interface Line {
  /** `room` is what one sees or hears. */
  who: 'speaker' | 'you' | 'room';
  /** Plain English. Words of their language stand in it as `{0}`, `{1}` and are found in `said`. */
  text: string;
  /** Words or whole sentences (one form a word) of their language, as they are said, for the page and for the voice. */
  said?: Form[][];
  /** The drawing that is being looked at while this is said, by the player's name for it. Only on an evening with drawings. */
  sign?: string;
}

/** A line of the school notebook, in the order in which it was written: each word led to the next. */
export interface Jotting {
  /** In the letters of the other language, as they think that it is spelled. */
  written: string;
  concept: ConceptId;
  /** What they say when they read it out. */
  form: Form;
  /** What stands beside it, in the other language. */
  margin?: string;
  /** Nothing led to this one: they had put the pencil down. */
  fresh?: true;
}

/** What can be written down after an evening. Everything in it has really been said in the scene. */
export interface Told {
  words: { concept: ConceptId; form: Form; note?: string }[];
  names: { of: NameTopic; form: Form; is: string; site?: SettlementId }[];
  sentences: { en: string; words: { form: Form; gloss: string }[] }[];
  /** Words taken out of these sentences and out of the story, as a list would have them: small words too, for which nobody can be asked. */
  within?: { concept: ConceptId; form: Form }[];
  /** Part of the story that was told. */
  story?: { part: number; lines: { en: string; words: { form: Form; gloss: string }[] }[] };
  /** What they heard in a reading: which stretch, what they took it for. */
  heard: { line: number; place: number; concept?: ConceptId; site?: SettlementId; sure: number }[];
  /**
   * What they took each drawing for, in the order in which the drawings were laid out; the words are among `words` as well.
   * Without a concept they could make nothing of it. It is what they saw, not what it is.
   */
  saw?: { sign: string; concept?: ConceptId; form?: Form }[];
  /** Rhymes that came up, as far as they were said. */
  rhymes?: Rhyme[];
  /** The notebook, handed back. Its words are among `words` as well, with a note of how they are written there. */
  book?: Jotting[];
  /** What they wrote themselves, line by line, in their own hand: their name first. A sign without a name is one of their own. */
  written?: { sign?: string; glyph: Glyph; gap: boolean }[][];
}

export interface Scene {
  lines: Line[];
  told: Told;
  /** What was really the case with something that was said, by the number of its line. Not to be shown before the end. */
  truth?: { line: number; text: string }[];
}

export interface Portrait {
  name: Form;
  /** Transliterated. */
  called: string;
  sex: 'f' | 'm';
  age: number;
  trade: ConceptId;
  /** One plain paragraph, as the Institute describes them. */
  about: string;
  /** Their village, as they call it. */
  home: Form;
}

/** What was in the box. */
export interface Leavings {
  things: string[];
  /** The word list in their hand; `written` is how they spelled it. */
  words: { concept: ConceptId; form: Form; written?: string }[];
  /** The last pages of the school notebook, if one was left with them. */
  book?: Jotting[];
  /** If they were taught to write: lines of signs, by the player's names for them, or a shape of their own. */
  letter?: { lines: { sign?: string; glyph: Glyph; gap: boolean }[][]; words: { form: Form; gloss: string }[][]; en: string[] };
}

export interface Speaker {
  readonly who: Portrait;
  evening(past: readonly Evening[], asked: Asked, when: When): Scene;
  alive(when: When): boolean;
  /** How one learns of it. Only when they are not alive any more. `when` is the evening on which one comes; without it, the next one. */
  passing(past: readonly Evening[], when?: When): Scene;
  leavings(past: readonly Evening[], when?: When): Leavings;
  /** For the end of a game: when they were born, the year of the first winter, and how many spoke the language in which year. */
  readonly years: { born: number; now: number; spoke: [year: number, heads: number][] };
}
