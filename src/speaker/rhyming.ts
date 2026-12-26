/**
 * What is only said. A rhyme, a way of counting, a phrase at the door: nobody can ask for them, because nobody knows of them.
 * They come up by themselves, a line or two, on an evening on which nothing is asked for or on which one talks of the things they
 * belong to; and once one has come up it can be asked for, and is said slowly and as often as one likes.
 */
import type { ConceptId } from '../history/types.ts';
import { concept } from '../tongue/concepts/index.ts';
import type { NounEnglish } from '../tongue/concepts/types.ts';
import { at } from '../tongue/tables.ts';
import type { Form } from '../tongue/types.ts';
import { AFTER, ASKS, BETWEEN, COMES, FOUND_LINE, GAP, INSIDE, PLAIN, SAYS, SLOWLY, WHO, type Heard, type Rime } from './lines/rhymes.ts';
import type { Beat, Legacy } from './rhymes.ts';
import { mark, nameOf, type Say, type Telling, type X } from './talk.ts';
import type { Relic } from './types.ts';
import { firstWord, wayOf } from './way.ts';

/** What one has to talk of for it to come up, by the topics for words, and what it makes one think of afterwards. */
const NEAR: Record<Relic, Record<string, number>> = {
  row: { birth: 0.5, kin: 0.4, body: 0.35, kitchen: 0.3, heart: 0.25 },
  count: { flock: 0.6, yard: 0.5, counting: 0.6, craft: 0.45, store: 0.4 },
  door: { night: 0.6, house: 0.5, gods: 0.3, fire: 0.3 },
};
const LEADS: Record<Relic, readonly string[]> = { row: ['child', 'brother', 'mother', 'song'], count: ['counting', 'beast', 'father', 'work'], door: ['night', 'house', 'mother'] };

const forms = (line: readonly Beat[]): Form[] => line.map((b) => b.now);

/** The rhyme for a line that quotes from it, and what of it has been quoted. */
function rime(x: X, r: Legacy, asked: number): { r: Rime; heard: () => Form[][] } {
  const said = new Map<number, Form[]>();
  const all = r.lines.flat();
  const beast = x.beasts.find((c) => c !== 'hen' && c !== 'goose');
  const quote = (k: number, n: number): string => {
    const line = forms(r.lines[k] ?? []).slice(0, n);
    if (line.length > (said.get(k)?.length ?? 0)) said.set(k, line);
    return mark('', ...line);
  };
  return {
    r: {
      which: r.which, use: r.use, n: r.lines.length, beats: all.length, asked,
      l: (k) => quote(k, Infinity),
      beat: (k) => mark('', all[k]!.now),
      get some() {
        return quote(0, Math.max(2, Math.ceil(r.lines[0]!.length / 2)));
      },
      ...(beast ? { beast } : {}),
    },
    heard: () => [...said].sort((a, b) => a[0] - b[0]).map(([, l]) => l),
  };
}

/** Tries a shelf until one of its scenes is true and new, and says what of the rhyme was heard in it. */
function comes(t: Telling, r: Legacy): boolean {
  let last: ReturnType<typeof rime> | undefined;
  const say = t.choose(`comes/${r.use}`, COMES[r.use], (f) => f(t.x, (last = rime(t.x, r, 0)).r), (s) => t.put(s));
  if (say === undefined || !last) return false;
  t.told.rhymes = [{ which: r.which, lines: last.heard(), says: SAYS[r.use] }];
  t.behind(firstWord(t.x.world, r));
  t.mem.rhymes.set(r.which, { since: t.x.when, asked: 0 });
  return true;
}

/** What is still to come up. What children say lies nearest. */
function open(t: Telling): Legacy[] {
  const { x, mem } = t;
  const rank = (r: Legacy): number => (r.which === 'row' ? 0 : 1);
  return x.relics.filter((r) => !mem.rhymes.has(r.which)).sort((a, b) => rank(a) - rank(b));
}

/** One a winter comes easily, the second not so soon. */
const patience = (t: Telling): number => ([...t.mem.rhymes.values()].some((h) => h.since.year === t.x.when.year) ? 0.45 : 1);

/**
 * Something that is only said comes up by itself: on an evening on which nothing is asked for, or when one talks of what it
 * belongs to. Gives what one goes on to talk of, or nothing if it stays where it is.
 */
export function comesUp(t: Telling, topic?: string): readonly string[] | undefined {
  const { x, mem } = t;
  for (const r of open(t)) {
    // What the door is told is said at the door.
    if (r.which === 'door') continue;
    const near = topic === undefined ? 0.55 + 0.25 * (mem.sits - 1) : (NEAR[r.which][topic] ?? 0);
    if (!x.rng.fork('relic', r.which).chance(near * patience(t))) continue;
    if (comes(t, r)) return LEADS[r.which];
  }
  return undefined;
}

/** When one goes: whether something is said to the door, to the dark or to the lamp. */
export function atTheDoor(t: Telling): boolean {
  const { x, mem } = t;
  const r = open(t).find((q) => q.which === 'door');
  if (!r || mem.evenings.length < 2) return false;
  const near = t.topic === undefined ? 0.2 : (NEAR.door[t.topic] ?? 0.12);
  return x.rng.fork('relic', 'door').chance(near * patience(t)) && comes(t, r);
}

/** A beat that is a word one still understands. */
function plain(x: X, r: Legacy, b: Beat): Heard | undefined {
  const { annals } = x.own.tongues;
  const lexeme = b.word?.lexeme ?? (b.of.length === 1 ? r.whole[b.of[0]!]!.lexeme : undefined);
  if (lexeme === undefined) return undefined;
  for (const c of [b.word?.concept, b.word ? undefined : r.whole[b.of[0]!]!.concept]) {
    if (c === undefined || c.startsWith('f:') || !x.own.has(c) || concept(c).pos !== 'n' || annals.wordAt(x.own.lect, at(c), x.own.year) !== lexeme) continue;
    return { it: x.own.form(c) === b.now ? mark(c, b.now) : mark('', b.now), en: nameOf(c), a: article(c) };
  }
  return undefined;
}
function article(c: ConceptId): string {
  const { s, mass, plural } = concept(c).en as NounEnglish;
  return mass || plural ? s : `${/^[aeiou]/.test(s) ? 'an' : 'a'} ${s}`;
}

/** Said once more, slowly, line by line. */
export function again(t: Telling, which: Relic): readonly string[] | undefined {
  const { x, mem } = t;
  const r = x.relics.find((q) => q.which === which);
  const seen = mem.rhymes.get(which);
  if (!r || !seen) return undefined;
  const rng = x.rng.fork('again', which);
  const asked = seen.asked;
  const it = rime(x, r, asked).r;
  const say = (id: string, shelf: Parameters<Telling['choose']>[1]): boolean => t.choose(id, shelf, (f) => (f as unknown as (x: X, r: Rime) => Say | false)(x, it), (s) => t.put(s)) !== undefined;

  const asks = ASKS[r.use](it);
  t.put(asks[asked % asks.length]);
  say(`slowly/${which}`, SLOWLY[which]);
  // Whoever has not said it for a lifetime does not have all of it at once.
  const hole = which === 'row' && r.lines.length >= 5 && x.chance('hole', 0.6) ? x.num('hole', 2, r.lines.length - 2) : -1;
  const heard: Form[][] = [];
  let since = 0, words = 0, remarks = 0;
  const most = asked === 0 ? 5 : asked === 1 ? 3 : 1;
  r.lines.forEach((line, k) => {
    if (k === hole && asked === 0) {
      say('gap', GAP);
      since = 0;
      return;
    }
    if (k === hole && asked === 1) say('found-line', FOUND_LINE);
    heard.push(forms(line));
    t.tell(`${mark('', ...forms(line))}.`);
    since++;
    const inside = line.map((b) => (b.word ? plain(x, r, b) : undefined)).find((w) => w !== undefined);
    if (inside && words < 2 && (asked < 2 || rng.fork('inside', k).chance(0.3)) && t.choose('inside', INSIDE, (f) => f(x, it, inside), (s) => t.put(s)) !== undefined) {
      words++;
      since = 0;
      return;
    }
    // Not after every line, or it is not a rhyme any more.
    const last = k === r.lines.length - 1;
    if (!last && remarks < most && since >= 1 && rng.fork('between', k).chance(since === 1 ? 0.35 : 0.75) && say(`between/${which}`, BETWEEN[which])) {
      remarks++;
      since = 0;
    }
  });
  if (r.lines.length <= 2) while (remarks < Math.min(2, most) && say(`between/${which}`, BETWEEN[which])) remarks++;
  if (which === 'door') {
    for (const b of r.lines.flat()) {
      const first = r.whole[b.of[0]!]!;
      if (first.name && !b.word && t.choose('who', WHO, (f) => f(x, it, mark('', b.now)), (s) => t.put(s)) !== undefined) break;
      const w = plain(x, r, b);
      if (w && t.choose('plain', PLAIN, (f) => f(x, it, w), (s) => t.put(s)) !== undefined) break;
    }
  }
  say(`after/${which}`, AFTER[which]);
  if (asked === 0) t.behind(wayOf(x.world, r).join(' '));
  t.told.rhymes = [{ which, lines: heard, says: SAYS[r.use] }];
  mem.rhymes.set(which, { ...seen, asked: asked + 1 });
  return LEADS[which];
}
