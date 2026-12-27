/**
 * The end: the truth beside what the player made of it. This is the only file of the game that may tell it, and it is asked only
 * after the last action. Every sentence here is looked up, none is a consolation.
 */
import { dlog2 } from '../kernel/index.ts';
import { read, textsOf } from '../desk/index.ts';
import type { HEvent, NameRef } from '../history/types.ts';
import { aText } from '../ruin/questions.ts';
import type { Find, Stratum, Witness } from '../ruin/types.ts';
import type { Reading } from '../script/types.ts';
import { relicsOf, SAYS, wayOf } from '../speaker/index.ts';
import { lastStory } from '../text/index.ts';
import { translate } from '../text/english.ts';
import { plainNames } from '../text/names.ts';
import type { DocId, Genre } from '../text/types.ts';
import { distance, has, SEG_MASK, similarity } from '../tongue/phon/index.ts';
import type { Form, LectId, WordToken } from '../tongue/types.ts';
import { notebookOf, type Desk } from './autumn.ts';
import type { Origin } from './evidence.ts';
import { labelOf } from './layers.ts';
import { english, questionsOf, said } from './seen.ts';
import { inFigures } from './spring.ts';
import type { State } from './state.ts';
import type { Table } from './table.ts';
import type { ChronicleReveal, LanguageReveal, QuestionReveal, Reveal, RhymeReveal, Said, SignReveal, WordReveal } from './types.ts';
import { rhymesOf } from './winter.ts';

/** A language counts as read when at least this share of its running words was read, and there were so many of them. */
export const READ_SHARE = 0.5;
export const READ_LEAST = 60;
/** So alike a word must sound to what was said to count as read. */
const HEARD = 0.72;

export function reveal(t: Table, s: State, d: Desk): Reveal {
  const words = readWords(t, s, d);
  const read_ = words.filter((w) => w.sound !== '');
  const questions = questionsOf(t, s).map((q, no) => questionReveal(t, s, q, no));
  const pick = (list: typeof read_, n: number): WordReveal[] => {
    const seen = new Set<string>();
    const out: WordReveal[] = [];
    for (const w of list) {
      const key = `${w.sound}/${w.truly}`;
      if (seen.has(key) || out.length >= n) continue;
      seen.add(key);
      out.push({ yours: w.sound, truly: w.truly, means: w.means, ...(w.gloss ? { gloss: w.gloss } : {}), alike: w.alike });
    }
    return out;
  };
  // A long word that sounds right is worth more than a short one; a strange one is one that was thought complete.
  const best = read_.slice().sort((a, b) => b.alike * Math.min(6, b.truly.length) - a.alike * Math.min(6, a.truly.length));
  const strange = read_.filter((w) => w.complete).sort((a, b) => a.alike - b.alike || b.truly.length - a.truly.length);
  const list = languages(t, words);
  const left = rhymes(t, s);
  return {
    questions,
    calibration: calibration(questions),
    signs: signTable(t, s, d),
    readings: { best: pick(best, 10), strangest: pick(strange, 10) },
    chronicle: t.mounds.flatMap((m) => chronicle(t, s, m.id) ?? []),
    fates: fates(t, s),
    story: story(t, s),
    recorders: s.sources.flatMap((x, source) => (x.notebook >= 0 ? [{ source, notes: t.chosen.notebooks[x.notebook]!.habits.map((h) => h.note) }] : [])),
    ...(left.length > 0 ? { rhymes: left } : {}),
    languages: { spoken: s.gone ? 0 : 1, read: list.filter((x) => x.read).length, list },
    house: { born: t.speaker.years.born, ...(s.gone ? { died: t.speaker.years.now + s.gone.year - 1 } : {}), spoke: t.speaker.years.spoke },
  };
}

// ---------------------------------------------------------------------------------------------------------------
// The questions
// ---------------------------------------------------------------------------------------------------------------

function questionReveal(t: Table, s: State, q: { text: Said; options: Said[]; chances?: number[] }, no: number): QuestionReveal {
  const { answer, ways, options } = t.chosen.questions[no]!;
  return {
    no,
    text: q.text,
    options: q.options,
    truth: answer,
    // Who gives no answer has said that any of them is as good.
    chances: q.chances ?? options.map(() => 1 / options.length),
    // What lies in one town as in the next is told once.
    ways: ways.map((w) => ({ how: w.how, witnesses: w.witnesses.map((x) => witness(t, s, x)).map((x, i, all) => (i > 0 && x.mound !== undefined && JSON.stringify(x.says) === JSON.stringify(all[i - 1]!.says) ? { ...x, says: { text: 'The same.' } } : x)) })),
  };
}

function witness(t: Table, s: State, w: Witness): QuestionReveal['ways'][number]['witnesses'][number] {
  const says = said(t, w.says);
  if (w.t === 'word') {
    const mine = w.lect === t.assay.mine;
    const held = mine ? s.words.some((x) => s.sources[x.source]!.kind === 'speaker') : true;
    return { says, held, ...(held ? {} : { near: 'nobody asked' }) };
  }
  const mound = t.moundOf.get(w.site)!;
  if (w.t === 'name') return { says, mound, held: true };
  const squares = s.pits.filter((p) => p.mound === mound);
  if (w.t === 'layer') {
    const held = s.contexts.some((c) => c.mound === mound && (w.square === undefined || c.square === w.square) && t.square(mound, c.square).trench.layers[c.k]!.strata.includes(w.stratum));
    return { says, mound, held, ...(held ? {} : { near: squares.length === 0 ? 'nobody dug there' : 'your trenches there did not go so deep' }) };
  }
  const piece = s.pieces.findIndex((p) => p.find === w.find);
  if (piece >= 0) return { says, mound, held: true, piece };
  const f = t.ruins.find(w.find)!;
  const depth = t.square(mound, f.square).pieces.find((x) => x.find.id === f.id)?.depth;
  return { says, mound, held: false, near: nearest(t, s, mound, f), ...(squares.length > 0 && depth !== undefined ? { lies: { square: f.square, depth } } : {}) };
}

/** How near the player came to something that was not found. */
function nearest(t: Table, s: State, mound: number, f: Find): string {
  const pits = s.pits.filter((p) => p.mound === mound);
  if (pits.length === 0) return 'nobody dug there';
  const { w } = t.mound(mound).at.plan;
  const lies = t.square(mound, f.square).pieces.find((x) => x.find.id === f.id)?.depth ?? 0;
  const here = pits.find((p) => p.square === f.square);
  if (here) {
    const deep = Math.max(here.whole, here.sounding);
    return deep >= lies ? 'in your own square, a few metres beside the sounding' : `in your own square, ${(lies - deep).toFixed(1)} m deeper than you went`;
  }
  const away = Math.min(...pits.map((p) => Math.max(Math.abs((p.square % w) - (f.square % w)), Math.abs(Math.floor(p.square / w) - Math.floor(f.square / w)))));
  return away === 1 ? 'one square further' : `${inFigures(away)} squares from your nearest trench, ${lies.toFixed(1)} m down`;
}

// ---------------------------------------------------------------------------------------------------------------
// What was left without anybody knowing what it was
// ---------------------------------------------------------------------------------------------------------------

/** What the speaker carried from old schools and herds, and the way it came. Also what never came up on any evening. */
function rhymes(t: Table, s: State): RhymeReveal[] {
  const heard = rhymesOf(s);
  return relicsOf(t.world).map((r) => {
    const lines = heard.find((x) => x.which === r.which)?.lines;
    return {
      which: r.which,
      says: SAYS[r.use],
      ...(lines ? { heard: lines } : {}),
      now: r.lines.map((l) => l.map((b) => b.now)),
      was: r.breaks.map((from, i) => r.whole.slice(from, r.breaks[i + 1] ?? r.whole.length).map((b) => b.was)),
      way: wayOf(t.world, r),
    };
  });
}

/** Below this chance nobody would say that they were nearly sure. */
const SURE = 0.8;

export function calibration(questions: readonly { truth: number; chances: readonly number[]; options: readonly unknown[] }[]): Reveal['calibration'] {
  if (questions.length === 0) return { text: 'Nothing was asked.', loss: 0, blind: 0 };
  // A chance of nothing at all for what was the case would be an infinite mistake; nobody is asked to be as wrong as that.
  const loss = questions.reduce((a, q) => a - dlog2(Math.max(0.01, q.chances[q.truth]!)), 0) / questions.length;
  const blind = questions.reduce((a, q) => a + dlog2(q.options.length), 0) / questions.length;
  const sure = questions.filter((q) => Math.max(...q.chances) >= SURE);
  const right = sure.filter((q) => q.chances[q.truth]! >= SURE);
  const leaning = questions.filter((q) => !sure.includes(q) && Math.max(...q.chances) >= 0.45);
  const well = leaning.filter((q) => q.chances[q.truth]! === Math.max(...q.chances));
  const times = (n: number): string => (n === 1 ? 'once' : n === 2 ? 'twice' : `${inFigures(n)} times`);
  const said_: string[] = [];
  if (sure.length > 0) said_.push(`You said ${times(sure.length)} that you were nearly sure, and were ${sure.length === 1 ? (right.length === 1 ? 'right' : 'wrong') : `right ${right.length === sure.length ? 'each time' : right.length === 0 ? 'none of those times' : times(right.length)}`}.`);
  if (leaning.length > 0) said_.push(`${sure.length > 0 ? 'You leaned' : 'You were never nearly sure. You leaned'} one way ${times(leaning.length)}, and it was ${leaning.length === 1 ? (well.length === 1 ? 'so' : 'not so') : `so ${well.length === leaning.length ? 'each time' : well.length === 0 ? 'none of those times' : times(well.length)}`}.`);
  const open = questions.length - sure.length - leaning.length;
  if (open > 0) said_.push(`${inFigures(open).replace(/^./, (x) => x.toUpperCase())} you left open.`);
  said_.push(loss < 0.35 * blind ? 'Whoever builds on your word will stand well.' : loss < 0.8 * blind ? 'Your word was worth more than a guess.' : loss < 1.1 * blind ? 'A guess would have done as well.' : 'It would have been better to doubt more.');
  return { text: said_.join(' '), loss, blind };
}

// ---------------------------------------------------------------------------------------------------------------
// Signs and words
// ---------------------------------------------------------------------------------------------------------------

const truthOf = (r: Reading): { say: string; form?: Form } => {
  switch (r.t) {
    case 'sound':
      return r.form === '' ? { say: 'nothing: it was not spoken' } : { say: 'a sound', form: r.form };
    case 'word':
      return { say: `the word for ${english(r.concept)}` };
    case 'goods':
      return { say: `not spoken; a picture of what was counted: ${english(r.concept)}` };
    case 'class':
      return { say: `not spoken; it said that the word was something of the kind "${r.field}"` };
    case 'num':
      return { say: `the number ${r.n}` };
    case 'mark':
      return { say: 'a mark between words' };
  }
};

/** Consonant and vowel that carry a sign. */
function core(f: Form): [number, number] {
  let c = 0;
  let v = 0;
  for (let i = 0; i < f.length; i++) {
    const id = f.charCodeAt(i) & SEG_MASK;
    if (has(id, 'syllabic')) v ||= id & ~3;
    else c ||= id;
  }
  return [c, v];
}

/** Right enough that somebody of that time would have understood it: the same place and manner, the next vowel at most. */
export function rightSound(yours: Form, truly: Form): boolean {
  const near = (a: number, b: number, limit: number): boolean => (a === 0 || b === 0 ? a === b : distance(a, b) <= limit);
  const [a, b] = [core(yours), core(truly)];
  return near(a[0], b[0], 0.25) && near(a[1], b[1], 0.2);
}

function signTable(t: Table, s: State, d: Desk): SignReveal[] {
  const { typeOf, types } = d.signs;
  const uses = new Map<number, Map<string, { n: number; r: Reading }>>();
  typeOf.forEach((type, i) => {
    if (type < 0) return;
    const { reading } = d.drawings.origins[i]!.token;
    const m = uses.get(type) ?? uses.set(type, new Map()).get(type)!;
    const key = JSON.stringify(reading);
    const old = m.get(key);
    if (old) old.n++;
    else m.set(key, { n: 1, r: reading });
  });
  return [...uses]
    .map(([type, m]) => {
      const top = [...m].sort((a, b) => b[1].n - a[1].n || (a[0] < b[0] ? -1 : 1))[0]![1];
      const { say, form } = truthOf(top.r);
      const yours = s.values.get(type)?.value;
      const x = types[type]!;
      const out: SignReveal = { script: x.script, type, name: x.name, truly: say, uses: x.members.length, ...(form ? { form } : {}), ...(yours ? { yours } : {}) };
      if (yours) out.right = yours.t === 'sound' ? form !== undefined && rightSound(yours.form, form) : yours.t === 'num' ? top.r.t === 'num' && top.r.n === yours.n : yours.t === 'word' ? (top.r.t === 'word' || top.r.t === 'goods') && top.r.concept === yours.means : yours.t === 'divider' ? top.r.t === 'mark' : top.r.t === 'class';
      return out;
    })
    .sort((a, b) => a.script - b.script || b.uses - a.uses || a.type - b.type);
}

export interface WordRead {
  lect: LectId;
  sound: Form;
  truly: Form;
  means: string;
  gloss?: string;
  complete: boolean;
  alike: number;
  /** Read by sound, or its meaning known. */
  known: boolean;
}

/** Every running word on the desk as the notebook reads it, beside what stands there. */
export function readWords(t: Table, s: State, d: Desk): WordRead[] {
  const n = notebookOf(s, d.joins);
  const names = t.keep('plain names', () => plainNames(t.world.planet, t.world.history));
  const out: WordRead[] = [];
  d.signs.scripts.forEach((x, script) => {
    if (x.blocks.length === 0) return;
    for (const text of textsOf(d.evidence, d.signs, script))
      for (const line of read(text, n, d.evidence))
        for (const w of line.words) {
          const truth = wordAt(t, d.drawings.origins, w.signs);
          if (!truth) continue;
          const { token, lect } = truth;
          if (token.num !== undefined) continue;
          const alike = w.sound === '' ? 0 : similarity(w.sound, token.form);
          const means = token.name ? names(token.name) : token.concept ? english(token.concept) : '';
          const right = w.gloss !== undefined && token.concept !== undefined && w.gloss === token.concept;
          const place = w.gloss !== undefined && token.name?.t === 'settlement' && w.gloss === `Mound ${(t.moundOf.get(token.name.id) ?? -2) + 1}`;
          out.push({ lect, sound: w.sound, truly: token.form, means, ...(w.gloss ? { gloss: w.gloss } : {}), complete: w.complete, alike, known: (w.complete && alike >= HEARD) || right || place });
        }
  });
  return out;
}

/** The word that most of these drawings help to write. */
function wordAt(t: Table, origins: readonly Origin[], signs: readonly number[]): { token: WordToken; lect: LectId } | undefined {
  const votes = new Map<string, { n: number; o: Origin }>();
  for (const i of signs) {
    const o = origins[i]!;
    if (o.token.word < 0) continue;
    const key = `${o.version}/${o.token.word}`;
    const old = votes.get(key);
    if (old) old.n++;
    else votes.set(key, { n: 1, o });
  }
  const best = [...votes.values()].sort((a, b) => b.n - a.n)[0];
  if (!best) return undefined;
  const v = t.corpus.doc(t.ruins.find(best.o.find)!.doc).versions[best.o.version]!;
  return { token: v.words[best.o.token.word]!, lect: v.lect };
}

/**
 * Which languages can be read: of their running words on the desk at least half were read, that is, sound as they sounded or
 * are known by their meaning, and there were enough of them that this is no accident.
 */
export function languages(t: Table, words: readonly WordRead[]): LanguageReveal[] {
  const by = new Map<LectId, WordRead[]>();
  for (const w of words) (by.get(w.lect) ?? by.set(w.lect, []).get(w.lect)!).push(w);
  const { lects } = t.world.tongues;
  return [...by]
    .sort((a, b) => b[1].length - a[1].length || a[0] - b[0])
    .map(([lect, list]) => {
      const share = list.filter((w) => w.known).length / list.length;
      const info = lects[lect]!;
      return { name: t.world.tongues.name({ t: 'people', id: info.comm }, lect, Math.max(info.born, Math.min(info.born + 200, info.died < 0 ? Infinity : info.died - 1))).form, words: list.length, share, read: share >= READ_SHARE && list.length >= READ_LEAST };
    });
}

/** How a game stands against the truth, for measuring the balance: never for a player before the end. */
export interface Tally {
  pieces: number;
  signs: number;
  /** Signs that have been given a sound, and those of them that would have been understood. */
  sounds: [right: number, said: number];
  languages: LanguageReveal[];
  /** Per question the way of which most is in hand: witnesses held, of how many, and whether what is written on them must be read. */
  questions: { held: number; of: number; reading: boolean; how: string }[];
}

export function tally(t: Table, s: State, d: Desk): Tally {
  const sounds = signTable(t, s, d).filter((x) => x.yours?.t === 'sound');
  return {
    pieces: s.pieces.length,
    signs: d.signs.typeOf.reduce((n, x) => n + (x >= 0 ? 1 : 0), 0),
    sounds: [sounds.filter((x) => x.right).length, sounds.length],
    languages: languages(t, readWords(t, s, d)),
    questions: questionsOf(t, s).map((q, no) => {
      const ways = questionReveal(t, s, q, no).ways.map((w) => ({ how: w.how, held: w.witnesses.filter((x) => x.held).length, of: w.witnesses.length }));
      return { ...ways.sort((a, b) => b.held / b.of - a.held / a.of || b.held - a.held)[0]!, reading: t.chosen.questions[no]!.reading };
    }),
  };
}

// ---------------------------------------------------------------------------------------------------------------
// What happened
// ---------------------------------------------------------------------------------------------------------------

function chronicle(t: Table, s: State, mound: number): ChronicleReveal | undefined {
  const order = s.order[mound]!;
  if (order.length === 0) return undefined;
  const { at, site } = t.mound(mound);
  const names = t.keep('plain names', () => plainNames(t.world.planet, t.world.history));
  const { ch } = t.assay;
  const town = t.world.history.settlements[site]!;
  const lect = t.world.tongues.lectOf(town.people[0]!.comm, town.founded + 30);
  const layers = order.map((layer) => {
    const strata = [...new Set(s.contexts.filter((c) => c.layer === layer).flatMap((c) => t.square(mound, c.square).trench.layers[c.k]!.strata))].map((k) => at.strata[k]!);
    const from = Math.min(...strata.map((x) => x.from));
    const to = Math.max(...strata.map((x) => x.to));
    return { label: labelOf(s, layer), from, to, what: past(strata, names, (id) => ch.event(id)) };
  });
  // The page is read from above, and the same people under one another need their name only once.
  layers.reduce((above, l) => {
    const who = /^lived in by ([^,;]+)/.exec(l.what)?.[1] ?? '';
    if (who !== '' && who !== 'nobody' && who === above) l.what = l.what.replace(who, 'the same people');
    return who;
  }, '');
  return { mound, town: site, was: t.world.tongues.name({ t: 'settlement', id: site }, lect, town.founded + 30).form, plain: names({ t: 'settlement', id: site }), layers };
}

/** What a layer is, from its bottom to its top: who lived there and under whom, then what befell it, and when. */
function past(strata: readonly Stratum[], names: (ref: NameRef) => string, event: (id: number) => HEvent): string {
  const lived = new Map<string, string[]>();
  const befell = new Map<string, number[]>();
  for (const x of [...strata].sort((a, b) => a.from - b.from)) {
    if (x.kind === 'occupation') {
      const people = x.people >= 0 ? names({ t: 'people', id: x.people }) : 'nobody';
      const under = lived.get(people) ?? lived.set(people, []).get(people)!;
      const lord = x.polity >= 0 ? names({ t: 'polity', id: x.polity }) : 'nobody';
      if (under.at(-1) !== lord) under.push(lord);
    } else {
      const what = happened(x, names, event);
      befell.set(what, [...new Set([...(befell.get(what) ?? []), x.from])]);
    }
  }
  const homes = [...lived].map(([people, under]) => `lived in by ${people}${under.length === 1 && under[0] === 'nobody' ? '' : `, under ${under.slice(0, 4).join(', then ')}`}`);
  const blows = [...befell].map(([what, years]) => (DATED.test(what) ? `${what} in ${years.length < 2 ? years[0]! : `${years.slice(0, -1).join(', ')} and ${years.at(-1)!}`}` : what));
  return [...homes, ...blows].slice(0, 4).join('; ');
}
/** What happened in one year, and not over centuries. */
const DATED = /^(taken|burnt|shaken|destroyed|under|given)/;

function happened(x: Stratum, names: (ref: NameRef) => string, event: (id: number) => HEvent): string {
  const e = x.event === undefined ? undefined : event(x.event);
  switch (x.kind) {
    case 'occupation':
      return 'lived in';
    case 'destruction':
      // An army has a state behind it, raiders have only their people.
      if (e?.t === 'raid') return `burnt by raiders of the ${names({ t: 'people', id: e.by })}`;
      if (e?.t === 'sack') return `${e.burned ? 'taken and burnt' : 'taken'}${e.by >= 0 ? ` by ${names({ t: 'polity', id: e.by })}` : ''}`;
      return x.cause === 'fire' ? 'burnt by accident' : x.cause === 'quake' ? 'shaken down' : 'destroyed';
    case 'flood':
      return 'under water';
    case 'ashfall':
      return 'under ash from a mountain';
    case 'abandonment':
      return 'given up';
    case 'drift':
      return 'wind and rain';
    case 'topsoil':
      return 'grass';
    case 'natural':
      return 'before anybody came';
  }
}

const ENDED: Partial<Record<string, string>> = {
  lime: 'went into a lime kiln', 'broken up': 'was cut up for a wall', burnt: 'burned', melted: 'was melted down', remade: 'was wetted and used again', dissolved: 'turned back into mud', 'carried off': 'was carried off', rotted: 'rotted', 'washed away': 'was washed away', 'thrown away': 'was thrown away',
};

const upper = (x: string): string => x.replace(/^./, (c) => c.toUpperCase());

/** What people take the trouble to cut or to keep says more than a receipt. */
const WEIGHTY: ReadonlySet<Genre> = new Set<Genre>(['royal-inscription', 'treaty', 'annals', 'letter-royal', 'king-list', 'law', 'boundary', 'epitaph', 'dedication', 'lament', 'last-word']);

/** For every question a document of this country that spoke of the same thing and is no more. */
function fates(t: Table, s: State): Reveal['fates'] {
  const { writers } = t.corpus;
  const names = t.keep('plain names', () => plainNames(t.world.planet, t.world.history));
  const country = t.mounds.flatMap((m) => writers.plansOf(m.site));
  const told = new Set<DocId>();
  const out: Reveal['fates'] = [];
  t.chosen.questions.forEach((q, question) => {
    const docs = q.ways.flatMap((w) => w.witnesses.flatMap((x) => (x.t === 'find' ? [writers.plan(t.ruins.find(x.find)!.doc)] : [])));
    const seen = new Set(docs.map((p) => p.id));
    // The nearest first; whether something is left of it has to be looked up, and most have come to nothing.
    const kin = country
      .flatMap((o) => {
        if (seen.has(o.id) || told.has(o.id)) return [];
        const far = docs.flatMap((p) => {
          const same = o.events.some((e) => p.events.includes(e));
          const voice = o.voice !== undefined && p.voice !== undefined && JSON.stringify(o.voice) === JSON.stringify(p.voice);
          return same || voice ? [{ far: Math.abs(o.year - p.year) + (same ? 0 : 300) + (WEIGHTY.has(o.genre) ? 0 : 150), same }] : [];
        });
        return far.length === 0 ? [] : [{ o, ...far.reduce((a, b) => (b.far < a.far ? b : a)) }];
      })
      .sort((a, b) => a.far - b.far || a.o.id - b.o.id);
    for (const { o, same } of kin.slice(0, 40)) {
      const f = t.ruins.fate(o.id);
      const end = ENDED[f.end];
      if (!end) continue;
      told.add(o.id);
      const [kind, year, mound] = [upper(aText(o.genre)), Math.floor(o.year), t.moundOf.get(o.at)! + 1];
      const about = same ? `, written in ${year} at mound ${mound} about the same thing,` : ` of ${year} at mound ${mound}, in which ${names(o.voice!)} speaks as well,`;
      out.push({ question, text: `${kind}${about} ${end} in ${Math.floor(f.year)}.` });
      break;
    }
  });
  return out;
}

/** What the speaker told, part by part, beside what it remembers. */
function story(t: Table, s: State): Reveal['story'] {
  const told = s.evenings.filter((e) => e.asked.t === 'story').length;
  if (told === 0) return [];
  const names = plainNames(t.world.planet, t.world.history);
  return lastStory(t.world.planet, t.world.history)
    .parts.slice(0, told)
    .flatMap((p) => {
      const en = translate(p.utterances, names);
      return p.motifs.map((m) => {
        const { year } = t.assay.ch.event(m.event);
        return { told: en[m.utt] ?? p.title, was: m.changed.includes(String(year)) ? m.changed : `${m.changed} It was the year ${year}.` };
      });
    });
}
