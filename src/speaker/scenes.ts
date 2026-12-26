/** The evenings, one function for each thing that can be asked for. */
import type { ConceptId } from '../history/types.ts';
import { concept, TOPICS } from '../tongue/concepts/index.ts';
import { AGAIN, BLANKS, BY_CONCEPT, byFacts, CLOSINGS, FIRST, FOUND, LEAVING, LISTS, NONE, NOT, OPENINGS, RETURN } from './lines/index.ts';
import { due, handBack } from './book.ts';
import type { Facts } from './own.ts';
import { atTheDoor, comesUp } from './rhyming.ts';
import { aside } from './sit.ts';
import { Cap, mark, nameOf, strip, type Say, type Telling } from './talk.ts';
import type { Asked } from './types.ts';

type Of<T extends Asked['t']> = Extract<Asked, { t: T }>;

/** So many words are read out from the list when there is nothing to tell about them; for so few nobody takes up the list. */
const LIST = 26;
const FEW = 3;

export function open(t: Telling): void {
  const { x, mem } = t;
  if (mem.evenings.length === 0 && t.draw('first', FIRST)) return;
  const back = due(t);
  if (!(x.when.year > 1 && !mem.evenings.some((e) => e.when.year === x.when.year) && t.draw('return', RETURN))) t.draw('open', OPENINGS);
  if (back) handBack(t);
}

export function close(t: Telling): void {
  if (t.x.when.evening === 5 && t.x.rng.fork('leaving').chance(0.75) && t.draw('leaving', LEAVING)) return;
  if (!t.told.rhymes && atTheDoor(t)) return;
  t.draw('close', CLOSINGS);
}

/** A word that would not come some evenings ago. */
function comesBack(t: Telling): void {
  const { x, mem } = t;
  const m = mem.missing.find((q) => x.when.year > q.when.year || x.when.evening > q.when.evening);
  if (!m || !x.rng.fork('back', m.concept).chance(0.5)) return;
  const f = x.own.facts(m.concept)!;
  t.choose('found', FOUND, (r) => r(x, f), (say) => t.put(say));
}

const HOLD = '{it}';

/** What can be said about a word, with the word itself. */
export function word(t: Telling, f: Facts, plain: () => void): boolean {
  const { x } = t;
  const name = Cap(nameOf(f.concept));
  const it = mark(f.concept, f.form);
  const add = (say: Say): boolean => {
    const list = (typeof say === 'string' ? [say] : [...say]).map((l) => l.replaceAll(HOLD, it));
    const first = list[0]!;
    // A remark that begins with "=" holds the word itself; one that begins with the visitor asks for it.
    const heads = [`${name}. ${it}.`, `${name}. ${it}.`, `${it}. ${name}.`];
    const head = heads[Math.floor(x.rng.fork('head', f.concept).float() * heads.length)]!;
    const whole = first.startsWith('=') ? [first.slice(1), ...list.slice(1)] : /^[~>] /.test(first) ? [head, ...list] : [`${head} ${first}`, ...list.slice(1)];
    if (!t.can(whole)) return false;
    plain();
    t.put(whole);
    t.margin(f.concept, whole.filter((l) => !/^[~>] /.test(l)).map(strip).join(' ').replace(name, '').replace(/^[\s.]+/, ''));
    return true;
  };
  const own = BY_CONCEPT[f.concept];
  if (own && t.choose(`word/${f.concept}`, own, (r) => r(x, f), add) !== undefined) return true;
  return byFacts(t, f, add, concept(f.concept).freq < 8 ? 0.5 : 0.08);
}

export function words(t: Telling, asked: Of<'words'>): void {
  const { x, mem } = t;
  const topic = TOPICS.find((q) => q.id === asked.topic) ?? TOPICS[0]!;
  mem.topics.set(topic.id, (mem.topics.get(topic.id) ?? 0) + 1);
  t.topic = topic.id;
  open(t);
  comesBack(t);
  const rng = x.rng.fork('words');
  const by = (a: ConceptId, b: ConceptId): number => concept(b).freq - concept(a).freq || (a < b ? -1 : 1);
  const all = topic.concepts.filter((c) => !mem.words.has(c) && !(mem.used.has(`not/${c}`)));
  const has = all.filter((c) => x.own.has(c)).sort(by);
  const not = all.filter((c) => !x.own.has(c)).sort(by);
  t.put(rng.fork('ask').pick([`> ${Cap(topic.title)}.`, `> Tonight, ${topic.title}.`, `> I wanted to ask about ${topic.title}.`, `> Could we do ${topic.title}?`]));
  const more = topic.more.filter((c) => x.own.has(c) && !mem.words.has(c)).sort(by);
  if (has.length === 0 && more.length <= FEW) {
    t.draw('again', AGAIN);
    const again = topic.concepts.filter((c) => x.own.has(c));
    for (let i = 0; i < again.length; i += 4) t.put(again.slice(i, i + 4).map((c) => `${Cap(nameOf(c))} ${x.w(c)}`).join(', ') + '.');
  }

  let row: ConceptId[] = [];
  let remarks = 0;
  let blanks = 0;
  let gone = 0;
  // Words about which there is nothing to say come in one breath.
  const plain = (): void => {
    if (row.length === 0) return;
    const w = row.map((c) => mark(c, x.own.form(c)));
    const e = row.map(nameOf);
    const frames =
      row.length === 1
        ? [[`> And ${e[0]}?`, `${w[0]}.`], [`${Cap(e[0]!)}. ${w[0]}.`], [`${w[0]}. ${Cap(e[0]!)}.`]]
        : row.length === 2
          ? [[`${Cap(e[0]!)} ${w[0]}, ${e[1]} ${w[1]}.`], [`${w[0]} is ${e[0]}, and ${w[1]} is ${e[1]}.`], [`> ${Cap(e[0]!)}, ${e[1]}.`, `${w[0]}. ${w[1]}.`]]
          : [[row.map((_, i) => `${i === 0 ? Cap(e[i]!) : e[i]} ${w[i]}`).join(', ') + '.'], [`> ${Cap(e.join(', '))}.`, w.join('. ') + '.'], [w.map((q, i) => `${q}, ${e[i]}`).join('. ') + '.']];
    t.put(rng.fork('frame', row[0]!).pick(frames));
    row = [];
  };
  // With the notebook on the table there is less room for the rest.
  const list = has.slice(0, t.told.book ? 7 : 11);
  list.forEach((c, i) => {
    const f = x.own.facts(c)!;
    const left = list.length - i;
    if (i > 1 && blanks < 1 && concept(c).freq < 16 && rng.fork('blank', c).chance(0.13)) {
      if (t.choose('blank', BLANKS, (r) => r(x, f), (say) => (plain(), t.put(say))) !== undefined) {
        mem.missing.push({ concept: c, when: x.when });
        blanks++;
        return;
      }
    }
    // About seven of them have something to them. The others are only words.
    const quiet = remarks >= 7 || (remarks > left && rng.fork('quiet', c).chance(0.4)) || rng.fork('mute', c).chance(0.16);
    if (!quiet && word(t, f, plain)) remarks++;
    else row.push(c);
    if (row.length === 3) plain();
    // What there is no word for is asked for in between, once or twice in an evening.
    const no = not[gone];
    if (no && gone < 2 && (i === 3 || i === 7 || i === list.length - 1)) {
      plain();
      absent(t, no);
      gone++;
    }
  });
  plain();
  if (list.length === 0) for (const c of not.slice(0, 2)) absent(t, c);
  // The rest of the list are words and nothing else: one asks, it is said, one writes it down. Now and then one does not come.
  const rest = [...has.slice(list.length), ...more].filter((c) => !mem.words.has(c) && !rng.fork('slip', c).chance(0.1)).slice(0, t.told.book ? 9 : LIST);
  if (rest.length > FEW) {
    t.choose('list', LISTS, (r) => r(x, rest.length), (say) => t.put(say));
    for (const c of rest) t.listed(c);
  }
  if (!comesUp(t, topic.id) && t.lines.length < 20) aside(t, TOUCH[topic.id] ?? []);
  close(t);
}

/** What a topic makes one think of. */
const TOUCH: Record<string, string[]> = {
  river: ['water', 'road'], sea: ['water', 'weather'], mountain: ['road', 'weather'], sky: ['weather'], night: ['night'], year: ['weather', 'winter'], fire: ['fire', 'house'], kitchen: ['food', 'mother'],
  body: ['body'], pain: ['body', 'nurse'], kin: ['mother', 'father', 'brother', 'child'], birth: ['child', 'names'], marriage: ['love', 'feast'], death: ['dead'], house: ['house'], village: ['village', 'quarrel'],
  field: ['field', 'work'], garden: ['food', 'field'], flock: ['beast'], yard: ['beast'], store: ['food', 'things'], metal: ['money', 'things'], beasts: ['beast', 'dog'], birds: ['beast'], craft: ['work', 'things'], market: ['money', 'town'], counting: ['counting', 'money'], road: ['road', 'town'],
  war: ['dead', 'town'], kings: ['town', 'money'], gods: ['night', 'priest'], words: ['words', 'joke', 'song'], writing: ['words', 'school', 'visitor'], heart: ['love', 'quarrel'], colours: ['clothes', 'things'],
};

function absent(t: Telling, c: ConceptId): void {
  const { x, mem } = t;
  const f: Facts = { concept: c, lexeme: -1, form: '', also: [] };
  const put = (say: Say): boolean => t.put((typeof say === 'string' ? [say] : [...say]).map((l) => l.replaceAll(HOLD, () => x.around(c))));
  t.put(`> And ${nameOf(c)}?`);
  if (t.choose(`not/${c}`, NOT[c] ?? [], (r) => r(x, f), put) === undefined) t.choose('none', NONE, (r) => r(x, f), put);
  mem.used.add(`not/${c}`);
}
