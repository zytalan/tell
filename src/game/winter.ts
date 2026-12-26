/** The evenings. The player says what to ask for; what is read aloud and what is taught comes out of the notebook as it stands. */
import { read, textsOf } from '../desk/index.ts';
import type { Glyph } from '../script/types.ts';
import { MOST_SHOWN, type Asked, type Aloud, type Rhyme, type Scene, type TaughtSign } from '../speaker/types.ts';
import { TOPICS } from '../tongue/concepts/index.ts';
import type { Desk } from './autumn.ts';
import { notebookOf } from './autumn.ts';
import type { State } from './state.ts';
import type { Table } from './table.ts';
import type { AskedFor } from './types.ts';

/** Signs that an old person can take in on one evening. */
const LESSON = 15;

/** A text as it sounds with the values of the notebook, line by line. */
export function aloud(s: State, d: Desk, piece: number, block: number): Aloud[][] | undefined {
  const script = d.signs.scripts.find((x) => x.blocks.some((b) => b.piece === piece && b.block === block));
  if (!script) return undefined;
  const at = d.signs.scripts.indexOf(script);
  const text = textsOf(d.evidence, d.signs, at).find((x) => x.piece === piece && x.block === block);
  if (!text) return undefined;
  return read(text, notebookOf(s, d.joins), d.evidence).map((l) => l.words.filter((w) => w.number === undefined).map((w) => ({ form: w.sound, gaps: !w.complete })));
}

export function askFor(t: Table, s: State, desk: () => Desk, a: AskedFor): Asked | string {
  switch (a.t) {
    case 'words':
      return TOPICS.some((x) => x.id === a.topic) ? { t: 'words', topic: a.topic } : 'One cannot ask about that.';
    case 'sentence':
      return { t: 'sentence', sentence: a.sentence, changes: a.changes };
    case 'names':
      return { t: 'names', of: a.of };
    case 'reading': {
      const lines = aloud(s, desk(), a.piece, a.block);
      if (!lines) return 'That text is not on the desk.';
      return { t: 'reading', lines };
    }
    case 'story':
      return { t: 'story', part: s.evenings.filter((e) => e.asked.t === 'story').length };
    case 'write': {
      const signs = lesson(s, desk(), a.script);
      return signs.length < 5 ? 'There are not enough signs with a sound yet to teach anybody.' : { t: 'write', signs };
    }
    case 'book':
      return s.evenings.some((e) => e.asked.t === 'book') ? 'The notebook is there already.' : { t: 'book' };
    case 'show': {
      const types = [...new Set(a.types)];
      if (types.length === 0) return 'Nothing has been laid out to be shown.';
      if (types.length > MOST_SHOWN) return `More than ${MOST_SHOWN} drawings are too many for one evening.`;
      const d = desk();
      if (types.some((id) => !d.signs.types[id]?.members.length)) return 'There is no such sign.';
      return { t: 'show', signs: types.map((id) => ({ name: d.signs.types[id]!.name, glyph: clearest(d, id) })) };
    }
    case 'again':
      return s.evenings.some((e) => e.scene.told.rhymes?.some((r) => r.which === a.which)) ? { t: 'again', which: a.which } : 'One cannot ask for what one has never heard.';
    case 'sit':
      return { t: 'sit' };
  }
}

/** The drawing of a sign that one would show somebody. */
const clearest = (d: Desk, type: number): Glyph => d.evidence.specimens[d.signs.types[type]!.best]!.glyph;

/** The signs that are used most among those with a sound, first those that were not taught yet. */
function lesson(s: State, d: Desk, script: number): TaughtSign[] {
  const taught = new Set(s.evenings.flatMap((e) => (e.evening.asked.t === 'write' ? e.evening.asked.signs.map((x) => x.name) : [])));
  return [...s.values]
    .flatMap(([type, { value }]) => {
      const x = d.signs.types[type];
      return value.t === 'sound' && value.form !== '' && x && x.script === script && x.members.length > 0 ? [{ x, form: value.form }] : [];
    })
    .sort((a, b) => Number(taught.has(a.x.name)) - Number(taught.has(b.x.name)) || b.x.members.length - a.x.members.length || a.x.id - b.x.id)
    .slice(0, LESSON)
    .map(({ x, form }) => ({ name: x.name, glyph: clearest(d, x.id), sound: form }));
}

/** Every rhyme that has come up, as fully as it was ever heard. */
export function rhymesOf(s: State): Rhyme[] {
  const out = new Map<string, Rhyme>();
  const beats = (r: Rhyme): number => r.lines.reduce((n, l) => n + l.length, 0);
  for (const e of s.evenings)
    for (const r of e.scene.told.rhymes ?? []) {
      const old = out.get(r.which);
      if (!old || beats(r) > beats(old)) out.set(r.which, r);
    }
  return [...out.values()];
}

/** What was said goes onto cards, each word once: the first time they said it. */
export function writeDown(t: Table, s: State, words: Scene['told']['words'], topic?: string): void {
  let source = s.sources.findIndex((x) => x.kind === 'speaker');
  if (source < 0) {
    source = s.sources.length;
    s.sources.push({ kind: 'speaker', title: 'The speaker', about: t.speaker.who.about, notebook: -1 });
  }
  const have = new Set(s.words.filter((w) => w.source === source).map((w) => `${w.means}/${w.form}`));
  for (const { concept, form, note } of words) {
    if (form === '' || have.has(`${concept}/${form}`)) continue;
    have.add(`${concept}/${form}`);
    s.words.push({ source, form, means: concept, ...(topic ? { topic } : {}), ...(note ? { note } : {}) });
  }
}

/** The box is opened when the winter is over. What stands on the last pages goes onto cards as well. */
export function unpack(t: Table, s: State): void {
  if (!s.gone) return;
  const { words } = t.speaker.leavings(s.evenings.map((e) => e.evening), s.gone);
  writeDown(t, s, words.map(({ concept, form, written }) => ({ concept, form, note: written ? `in their own hand, from the box: ${written}` : 'in their own hand, from the box' })));
}
