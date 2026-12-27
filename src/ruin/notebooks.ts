/**
 * Word lists of languages that have fallen silent since, taken down by visitors in the last centuries. The words are the true
 * words of that year; what stands in the notebook is what this visitor heard.
 */
import { Rng } from '../kernel/index.ts';
import type { CommId } from '../history/types.ts';
import { concept as conceptOf, TOPICS } from '../tongue/concepts/index.ts';
import { has, SEG_MASK, STRESS_BIT, TONE_MASK } from '../tongue/phon/index.ts';
import { changed, type SegmentFeature } from '../tongue/phon/features.ts';
import type { Form, LectId } from '../tongue/types.ts';
import type { Assay } from './assay.ts';
import type { FieldNotebook } from './types.ts';

interface Habit {
  id: string;
  note: string;
  hear: (form: Form) => Form;
}

const each = (f: (code: number, i: number, form: Form) => number | undefined) => (form: Form): Form => {
  let out = '';
  for (let i = 0; i < form.length; i++) {
    const c = f(form.charCodeAt(i), i, form);
    if (c !== undefined) out += String.fromCharCode(c);
  }
  return out;
};

/** The sound with one feature taken away; tone and stress stay with it. */
const without = (feature: SegmentFeature, to?: SegmentFeature) =>
  each((code) => {
    if (!has(code, feature)) return code;
    const less = changed(code & SEG_MASK, feature, false);
    const x = less !== undefined && to && !has(less, to) ? changed(less, to, true) : less;
    return x === undefined ? code : x | (code & ~SEG_MASK);
  });

/** What people from elsewhere do not hear, or have no letter for. */
const HABITS: readonly Habit[] = [
  { id: 'no-tone', note: 'Writes no tones, and does not say that there are any.', hear: each((c) => c & ~TONE_MASK) },
  { id: 'no-length', note: 'Writes long vowels and short ones alike.', hear: without('long') },
  { id: 'no-stress', note: 'Does not mark which syllable is stressed.', hear: each((c) => c & ~STRESS_BIT) },
  { id: 'no-catch', note: 'Leaves out the catch in the throat.', hear: each((c) => (has(c, 'glottal') && has(c, 'stop') ? undefined : c)) },
  { id: 'no-breath', note: 'Hears no difference between a breathed stop and a plain one.', hear: without('aspirated') },
  { id: 'no-ejective', note: 'Writes the hard stops of the throat as common ones.', hear: without('ejective') },
  { id: 'no-lips', note: 'Leaves out the rounding after k and g.', hear: without('labialized') },
  { id: 'no-soft', note: 'Leaves out the softening of consonants.', hear: without('palatalized') },
  { id: 'back-is-k', note: 'Writes the k from far back like any other k.', hear: each((c) => (has(c, 'uvular') ? uvular(c) : c)) },
  {
    id: 'voice-between',
    note: 'Writes p, t, k between vowels as b, d, g.',
    hear: each((c, i, form) => {
      if (i === 0 || i === form.length - 1 || !has(c, 'stop') || has(c, 'voice') || !has(form.charCodeAt(i - 1), 'syllabic') || !has(form.charCodeAt(i + 1), 'syllabic')) return c;
      const x = changed(c & SEG_MASK, 'voice', true);
      return x === undefined ? c : x | (c & ~SEG_MASK);
    }),
  },
  { id: 'no-throat', note: 'Leaves out the sounds of the deep throat.', hear: each((c) => (has(c, 'pharyngeal') ? undefined : c)) },
];

function uvular(code: number): number {
  const x = changed(code & SEG_MASK, 'velar', true);
  return x === undefined ? code : x | (code & ~SEG_MASK);
}

/** Nobody came before so many years ago. Then the first languages had begun to fall silent, and people began to write them down. */
const VISITORS = 650;

/** A language that fell silent when visitors had long been coming: one of them has written it down. */
export interface Silent {
  comm: CommId;
  lect: LectId;
  lost: number;
  /** Where its last speakers lived, and how far that is from the last people of all. */
  cell: number;
  km: number;
  /** How near it is to the last people, by blood and by road. */
  wish: number;
}

/** What lies in the library of the Institute: every language that somebody could still be asked for, those of relatives and neighbours of the last people first. */
export function writtenDown(a: Assay): Silent[] {
  const { history, tongues, now } = a;
  const rows = new Map<LectId, Silent>();
  for (const { comm, lost } of history.silence) {
    if (lost <= now - VISITORS || lost >= now - 8) continue;
    const lect = tongues.lectOf(comm, lost - 1), had = rows.get(lect);
    if (lect === a.mine || (had && had.lost >= lost)) continue;
    const cell = homeOf(a, comm), km = a.ch.km(cell, a.home), parted = a.parted(lect, a.mine);
    rows.set(lect, { comm, lect, lost, cell, km, wish: (parted >= 0 ? 0.35 + 0.65 * Math.max(0, 1 - (now - parted) / 7000) : 0) + Math.max(0, 1 - km / 2500) });
  }
  return [...rows.values()].sort((p, q) => q.wish - p.wish || p.comm - q.comm);
}

/** Two dialects of one language would be one notebook. */
export const oneNotebook = (a: Assay, x: Silent, y: Silent): boolean => x.lect === y.lect || a.parted(x.lect, y.lect) > a.now - 900;

/** The notebook of the visitor who came to such a people. */
export function notebookOf(a: Assay, { comm, lect, lost }: Silent): FieldNotebook {
  const r = Rng.of(a.planet.seed, 'ruin', 'notebooks').fork(comm);
  return write(a, comm, lect, Math.max(a.now - VISITORS, lost - r.fork('before').between(1, 45)), lost, r);
}

/** Where a people lives in the end: its most populous country in the last picture there is of the world. */
function homeOf(a: Assay, comm: CommId): number {
  const { comm: who, pop } = a.history.snapshots.at(-1)!;
  let best = -1;
  let most = 0;
  who.forEach((c, i) => {
    if (c === comm && pop[i]! > most) [best, most] = [i, pop[i]!];
  });
  return best < 0 ? a.history.communities[comm]!.origin : a.history.landCells[best]!;
}

/** What a visitor asks for first: numbers, and what stands about and can be pointed at. */
const FIRST: ReadonlySet<string> = new Set(['counting', 'body', 'kin', 'house', 'yard', 'store', 'flock', 'field', 'kitchen', 'river', 'fire', 'sky']);

/** What turns up in every sentence. */
const SMALL = [
  'f:pro:1sg', 'f:pro:2sg', 'f:pro:3sg', 'f:pro:1pl', 'f:pro:2pl', 'f:pro:3pl', 'f:neg', 'f:cop', 'f:have', 'f:dem:this', 'f:dem:that', 'f:art:def', 'f:link:and', 'f:link:if', 'f:link:when', 'f:link:because',
  'f:link:that', 'f:adp:to', 'f:adp:from', 'f:adp:at', 'f:adp:with', 'f:adp:for', 'f:adp:in-time', 'f:adp:under', 'f:adp:over', 'f:adp:before', 'f:ask:who', 'f:ask:what', 'f:ask:where', 'f:quant:all', 'f:quant:many', 'f:rel', 'f:gen',
];

/** Topics in the order in which this visitor came to ask for them. */
function asked(r: Rng): (typeof TOPICS)[number][] {
  const pick = r.fork('topics');
  const left = [...TOPICS];
  const out: (typeof TOPICS)[number][] = [];
  while (left.length > 0) out.push(...left.splice(pick.weighted(left.map((t) => (FIRST.has(t.id) ? 5 : 1))), 1));
  return out;
}

function write(a: Assay, comm: CommId, lect: LectId, year: number, lost: number, r: Rng): FieldNotebook {
  const speech = a.tongues.speech(lect, year);
  const want = r.fork('size').between(340, 560);
  const words: FieldNotebook['words'] = [];
  const seen = new Set<string>();
  // One asks for what one can point at, a topic at a time, until the light goes or the speaker is tired.
  for (const topic of asked(r)) {
    if (words.length >= want) break;
    jot(speech, topic, r, seen, words);
  }
  // Nobody can be asked for these. They are picked out of the sentences that somebody said meanwhile.
  jot(speech, { id: 'small', title: 'small words', concepts: SMALL, more: [] }, r, seen, words);
  const useful = HABITS.map((h) => ({ h, at: words.filter((w) => h.hear(w.form) !== w.form).length / Math.max(1, words.length) })).filter((x) => x.at > 0.02 && x.at < 1.01);
  // Hardly anybody marks the stress, and that alone does not make a bad ear.
  const loud = useful.map((x) => x.h).filter((h) => h.id !== 'no-stress');
  const n = Math.min(loud.length, r.fork('ears').weighted([0.15, 0.4, 0.32, 0.13]));
  const habits = r.fork('habits').shuffle([...loud]).slice(0, n);
  const stress = useful.find((x) => x.h.id === 'no-stress');
  if (stress && r.fork('stress').chance(0.6)) habits.push(stress.h);
  for (const w of words) for (const h of habits) w.heard = h.hear(w.heard);
  return { lect, comm, year, lost, cell: homeOf(a, comm), habits: habits.map(({ id, note }) => ({ id, note })), words };
}

function jot(speech: ReturnType<Assay['tongues']['speech']>, topic: typeof TOPICS[number], r: Rng, seen: Set<string>, words: FieldNotebook['words']): void {
  const t = r.fork('topic', topic.id);
  for (const [i, id] of [...topic.concepts, ...topic.more].entries()) {
    // One asks less thoroughly towards the end of a list.
    if (seen.has(id) || t.fork(id).chance(i < topic.concepts.length ? 0.12 : 0.45)) continue;
    const lexeme = speech.word(conceptOf(id).id);
    if (lexeme < 0) continue;
    seen.add(id);
    const form = speech.form(lexeme);
    words.push({ topic: topic.id, concept: id, form, heard: form });
  }
}

/** The same visitor went on in another notebook, which lay in a drawer: the topics that had not found room in the first. */
export function secondNotebook(a: Assay, first: FieldNotebook, most = 160): FieldNotebook {
  const r = Rng.of(a.planet.seed, 'ruin', 'notebooks').fork(first.comm);
  const speech = a.tongues.speech(first.lect, first.year);
  const seen = new Set(first.words.map((w) => w.concept));
  const had = new Set(first.words.map((w) => w.topic));
  const words: FieldNotebook['words'] = [];
  for (const topic of asked(r)) if (!had.has(topic.id) && words.length < most) jot(speech, topic, r, seen, words);
  const ears = first.habits.map((h) => HABITS.find((x) => x.id === h.id)!);
  for (const w of words) for (const h of ears) w.heard = h.hear(w.heard);
  return { ...first, words };
}
