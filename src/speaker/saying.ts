/** An evening with one sentence, and with what becomes of it when one changes something. */
import { SENTENCES } from '../tongue/sentences.ts';
import type { Form } from '../tongue/types.ts';
import { ASK, CHANGED, POINT, REPLIES } from './lines/sentence.ts';
import type { Said } from './own.ts';
import { close, open } from './scenes.ts';
import { sentenceOf } from './sentence.ts';
import { aside, thread } from './sit.ts';
import type { Telling } from './talk.ts';
import type { Asked } from './types.ts';

export function sentence(t: Telling, asked: Extract<Asked, { t: 'sentence' }>): void {
  const { x, mem } = t;
  open(t);
  const i = ((asked.sentence % SENTENCES.length) + SENTENCES.length) % SENTENCES.length;
  const plain = sentenceOf(x, i, []);
  const before = mem.sentences.get(String(i)) ?? 0;
  mem.sentences.set(String(i), before + 1);
  const note = (s: { en: string; words: Said }): void => {
    if (!t.told.sentences.some((q) => q.en === s.en)) t.told.sentences.push({ en: s.en, words: s.words });
  };
  const pick = <T>(id: string, list: readonly T[]): T => x.rng.fork('sentence', id).pick(list);

  t.put(`> ${pick('ask', ASK)} ${plain.en}`);
  const reply = (REPLIES[i] ?? []).map((r) => (typeof r === 'function' ? r(x) : r)).filter((r) => !!r && t.can(r))[0];
  const first = x.sentence(plain.words) + '.';
  // Sometimes the sentence is answered before it is said.
  if (reply && typeof reply === 'string' && !reply.startsWith('~') && pick('answer', [true, false, false])) {
    t.put(reply);
    t.put(pick('insist', ['> I only want to know how one says it.', '> It is only an example.', '> It is out of a book.']));
    t.put(pick('oh', ['I see.', 'So nobody did it.', 'Then you should say so.']));
    t.put(first);
  } else if (before > 0) t.put(`${first} As I said.`);
  else if (reply && typeof reply === 'string' && !reply.startsWith('~')) t.put(`${first} ${reply}`);
  else {
    t.put(first);
    t.put(reply);
  }
  note(plain);

  if (asked.changes.length > 0) {
    const other = sentenceOf(x, i, asked.changes);
    if (other.en !== plain.en) {
      t.put(`> ${pick('and', ['And:', 'And if one says:', 'Now:'])} ${other.en}`);
      t.put(`${x.sentence(other.words)}.`);
      note(other);
      const forms = (s: Said): Form[] => s.map((w) => w.form);
      const [a, b] = [forms(plain.words), forms(other.words)];
      const d = { new_: b.filter((f) => !a.includes(f)), gone: a.filter((f) => !b.includes(f)), longer: b.length - a.length };
      t.choose('changed', CHANGED, (r) => r(x, d), (say) => t.put(say));
    } else t.put('That is what I said.');
  }
  const word = plain.words.filter((w) => /^[a-z]{3,}$/.test(w.gloss) && w.form.length > 1);
  if (word.length > 0) t.choose('point', POINT, (r) => r(x, pick('point', word)), (say) => t.put(say));
  // The rest of the evening belongs to them.
  thread(t, ['words'], false);
  aside(t, ['words']);
  if (t.lines.length < 8) aside(t, []);
  close(t);
}
