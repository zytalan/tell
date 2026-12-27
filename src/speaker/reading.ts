/**
 * A text of the ruins read aloud to somebody who is two thousand years too young for it. What is heard is whatever is like
 * a word of theirs; whether the likeness is inherited or an accident, nobody in the room can know.
 */
import type { ConceptId, SettlementId } from '../history/types.ts';
import { CONCEPTS } from '../tongue/concepts/index.ts';
import { bare, similarity } from '../tongue/phon/index.ts';
import type { Form } from '../tongue/types.ts';
import { BEFORE, CHANGED_READING, GAPS, HEAR_FAINT, HEAR_MAYBE, HEAR_SURE, NOTHING, STRANGE, VERDICT, whole, type Hearing } from './lines/reading.ts';
import type { Own } from './own.ts';
import { close, open } from './scenes.ts';
import { aside } from './sit.ts';
import { mark, type Say, type Shelf, type Telling, type X } from './talk.ts';
import type { Aloud, Asked } from './types.ts';

interface Word {
  concept: ConceptId;
  /** What is compared, without the tones, which nobody expects from a visitor. */
  sound: Form;
  /** What is said. */
  form: Form;
  site?: SettlementId;
  place?: string;
  freq: number;
}

const books = new WeakMap<Own, Word[][]>();
/** All they know, by length. */
function vocabulary(x: X): Word[][] {
  const { own } = x;
  let by = books.get(own);
  if (by) return by;
  by = [];
  const add = (w: Word): void => {
    (by![w.sound.length] ??= []).push(w);
  };
  for (const c of CONCEPTS) {
    if (c.pos === 'func' || c.pos === 'cry' || !own.has(c.id)) continue;
    const form = own.form(c.id);
    add({ concept: c.id, sound: bare(form), form, freq: c.freq });
    // The words of the old ones count as well; what is said is then today's.
    for (const l of own.speech.older(c.id).slice(0, 2)) {
      const old = own.speech.form(l);
      if (old !== form) add({ concept: c.id, sound: bare(old), form, freq: c.freq * 0.5 });
    }
  }
  for (const m of x.land.mounds) add({ concept: 'mound', sound: bare(m.name), form: m.name, site: m.id, place: m.called, freq: 5 });
  books.set(own, by);
  return by;
}

/** How like it has to be before anybody pricks up their ears: a short word is soon like another. */
const need = (n: number): number => (n <= 2 ? 0.99 : n === 3 ? 0.92 : n === 4 ? 0.885 : n === 5 ? 0.855 : n === 6 ? 0.835 : n === 7 ? 0.82 : 0.8);

export interface Match extends Hearing {
  line: number;
  at: number;
  site?: SettlementId;
}

/** What a stretch of sound reminds them of. */
export function hear(x: X, a: Aloud): Omit<Match, 'line' | 'at'> | undefined {
  const sound = bare(a.form);
  const n = sound.length;
  if (n < 2 || (a.gaps && n < 3)) return undefined;
  const by = vocabulary(x);
  let best: Word | undefined;
  let most = 0;
  let like = 0;
  for (let k = Math.max(2, n - 1); k <= n + 1; k++)
    for (const w of by[k] ?? []) {
      const s = similarity(sound, w.sound);
      // What is said every day comes to mind first.
      const v = s + Math.min(0.03, w.freq * 0.0006);
      if (v > most) [most, like, best] = [v, s, w];
    }
  const floor = need(n) + (a.gaps ? 0.03 : 0);
  if (!best || like < floor) return undefined;
  const sure = Math.min(1, 0.35 + ((like - floor) / (1.001 - floor)) * 0.6 + (n > 4 ? 0.05 : 0));
  return { read: a.form, form: best.form, concept: best.concept, sure, ...(best.site === undefined ? {} : { site: best.site, place: best.place! }) };
}

export function reading(t: Telling, asked: Extract<Asked, { t: 'reading' }>): void {
  const { x, mem } = t;
  mem.readings++;
  open(t);
  const lines = asked.lines.map((l) => l.filter((a) => a.form !== '' || a.gaps)).filter((l) => l.length > 0);
  if (lines.length === 0) {
    t.put(['> I have brought something, but I cannot read any of it yet.', 'Then sit. I cannot read either.']);
    aside(t, ['words']);
    aside(t);
    aside(t);
    return close(t);
  }
  t.draw('before', BEFORE);

  const found: Match[] = [];
  asked.lines.forEach((l, line) =>
    l.forEach((a, at) => {
      const h = a.form === '' ? undefined : hear(x, a);
      if (h) found.push({ ...h, line, at });
    }),
  );
  // Not everything can be said. The surest of it is, in the order in which it came.
  const said = new Set(
    found
      .slice()
      .sort((a, b) => b.sure - a.sure || a.line - b.line || a.at - b.at)
      .filter((h, i, all) => all.findIndex((q) => q.concept === h.concept && q.form === h.form) === i)
      .slice(0, 6),
  );
  const use = (id: string, shelf: Shelf<(y: X, h: Hearing) => Say | false>, h: Match): boolean => t.choose(id, shelf, (r) => r(x, h), (say) => t.put(say)) !== undefined;
  const aloud = (l: readonly Aloud[]): string => {
    const out: string[] = [];
    let run: Form[] = [];
    const flush = (): void => {
      if (run.length > 0) out.push(mark('', ...run));
      run = [];
    };
    for (const a of l) {
      if (a.form !== '') run.push(a.form);
      if (a.gaps) {
        flush();
        out.push('...');
      }
    }
    flush();
    return out.join(' ').replace(/(\.\.\. )+\.\.\./g, '...');
  };

  /** A line that breaks off needs no full stop after it. */
  const aloudLine = (l: readonly Aloud[]): string => `> ${aloud(l)}.`.replace(/\.{4}$/, '...');

  let silent = 0;
  let gaps = false;
  for (let i = 0; i < asked.lines.length && t.lines.length < 17; i++) {
    const l = asked.lines[i]!;
    if (l.length === 0) continue;
    const here = found.filter((h) => h.line === i);
    const words = l.filter((a) => a.form !== '');
    // Once in a game a whole sentence comes through.
    if (!mem.used.has('whole') && words.length >= 3 && here.filter((h) => h.sure > 0.5).length >= Math.max(3, Math.ceil(words.length * 0.7))) {
      mem.used.add('whole');
      t.put(aloudLine(l));
      t.put(whole(x, words.map((a) => a.form), here));
      for (const h of here) t.told.heard.push({ line: i, place: h.at, ...(h.site === undefined ? { concept: h.concept } : { site: h.site }), sure: h.sure });
      close(t);
      return;
    }
    const now = here.filter((h) => said.has(h));
    if (now.length === 0) {
      if (l.some((a) => a.gaps)) gaps = true;
      if (i === 0) t.put(aloudLine(l));
      if (++silent % 3 === 1) t.draw('nothing', NOTHING);
      continue;
    }
    t.put(aloudLine(l));
    for (const h of now.slice(0, 2)) {
      const ok = h.sure > 0.72 ? use('hear-sure', HEAR_SURE, h) || use('hear-maybe', HEAR_MAYBE, h) : h.sure > 0.45 ? use('hear-maybe', HEAR_MAYBE, h) || use('hear-faint', HEAR_FAINT, h) : use('hear-faint', HEAR_FAINT, h) || use('hear-maybe', HEAR_MAYBE, h);
      if (!ok) t.put(`${mark(h.place ? '' : h.concept, h.form)}?`);
      t.told.heard.push({ line: i, place: h.at, ...(h.site === undefined ? { concept: h.concept } : { site: h.site }), sure: h.sure });
    }
  }
  if (gaps && t.lines.length < 18) t.draw('gaps', GAPS);
  if (t.told.heard.length === 0) t.draw('strange', STRANGE);
  else if (mem.readings > 1 && x.rng.fork('changed').chance(0.3) && mem.evenings.some((e) => e.asked.t === 'reading' && same(e.asked.lines, asked.lines))) t.draw('changed-reading', CHANGED_READING);
  else t.draw('verdict', VERDICT);
  if (t.lines.length < 20) aside(t, ['words', 'dead']);
  close(t);
}

/** The same text as before, by its shape: as many lines, and as many stretches in each, but not the same sounds. */
const same = (a: Aloud[][], b: Aloud[][]): boolean => a.length === b.length && a.every((l, i) => l.length === b[i]!.length) && JSON.stringify(a) !== JSON.stringify(b);
