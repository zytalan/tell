/** An evening with the story. It is told as it is always told, and the second time a little differently. */
import type { ConceptId } from '../history/types.ts';
import type { NP, Utterance } from '../tongue/meaning.ts';
import { IN_STORY, MEANING, STOPS, STORY_AGAIN, STORY_FIRST, STORY_NEXT, STORY_SKIP, VARY, WHAT_MEANS, WHERE, type Before, type Turn } from './lines/story.ts';
import { close, open } from './scenes.ts';
import { index, mark, nameOf, number, many, type Say, type Telling, type X } from './talk.ts';
import type { Asked } from './types.ts';

/** Which part it is, whatever it is called in this world. */
const KEYS: readonly [RegExp, string][] = [
  [/sisters/, 'sisters'],
  [/mud/, 'mud'],
  [/who counted/, 'counting'],
  [/goose/, 'goose'],
  [/two nights/, 'nights'],
  [/rain/, 'rain'],
  [/mountain/, 'mountain'],
  [/broom/, 'broom'],
  [/doors/, 'doors'],
  [/sea/, 'harbour'],
  [/himself/, 'scribe'],
  [/^Here$/, 'here'],
];
export const keyOf = (title: string): string => KEYS.find(([r]) => r.test(title))?.[1] ?? '';

/** Everything that is mentioned in a sentence, by the names of the contract: concepts, "other", "where". */
function mentioned(u: unknown, out = new Set<string>()): Set<string> {
  if (typeof u === 'string') out.add(u);
  else if (Array.isArray(u)) for (const v of u) mentioned(v, out);
  else if (u !== null && typeof u === 'object') for (const v of Object.values(u)) mentioned(v, out);
  return out;
}

/** What somebody says instead, when they tell it again. */
const INSTEAD: readonly (readonly [ConceptId, ConceptId])[] = [
  ['goat', 'hen'],
  ['sheep', 'goat'],
  ['ox', 'cow'],
  ['hen', 'goose'],
  ['silver', 'gold'],
  ['nail', 'rope'],
  ['milk', 'beer'],
  ['table', 'bed'],
  ['crow', 'bird'],
  ['reed', 'stick'],
  ['cloak', 'blanket'],
  ['arrow', 'stone'],
  ['pot', 'jar'],
];
const NUMBERS: Readonly<Record<number, readonly number[]>> = { 40: [30, 50], 7: [9, 5], 3: [4, 2] };
/** Things of which a number is told one by one afterwards, or that are counted again at the end. */
const FIXED = new Set(['door', 'house', 'king', 'man/7']);

/** Two or three things that are not as they were. */
function vary(x: X, key: string, us: readonly Utterance[], times: number): { us: Utterance[]; turns: Turn[] } {
  const rng = x.rng.fork('vary', key, times);
  const all = mentioned(us);
  const nps: NP[] = [];
  const walk = (u: unknown): void => {
    if (Array.isArray(u)) u.forEach(walk);
    else if (u !== null && typeof u === 'object') {
      if ((u as NP).t === 'np') nps.push(u as NP);
      Object.values(u).forEach(walk);
    }
  };
  walk(us);
  const turns: (Turn & { from: ConceptId; to?: ConceptId; n0?: number; n1?: number })[] = [];
  for (const [from, to] of INSTEAD)
    if (all.has(from) && !all.has(to) && x.own.has(from) && x.own.has(to) && !(key === 'goose' && from === 'hen')) {
      // As it is called in the sentence: one ox, or many goats.
      const plural = nps.some((n) => n.head.t === 'c' && n.head.id === from && (n.num === 'pl' || typeof n.count === 'number'));
      const say = (c: ConceptId): string => (plural ? many(c) : `a ${nameOf(c)}`.replace(/^a (?=[aeiou])/, 'an '));
      const mass = ['silver', 'milk'].includes(from);
      turns.push({ from, to, n: false, was: mass ? nameOf(from) : say(from), is: mass ? nameOf(to) : say(to), concept: to });
    }
  for (const n of nps)
    if (n.head.t === 'c' && typeof n.count === 'number' && n.count >= 3 && NUMBERS[n.count]) {
      const id = n.head.id;
      if (FIXED.has(id) || FIXED.has(`${id}/${n.count}`) || turns.some((t) => t.from === id)) continue;
      const to = rng.fork(id, n.count).pick(NUMBERS[n.count]!);
      turns.push({ from: id, n: true, was: `${number(n.count)} ${many(id)}`, is: `${number(to)}`, n0: n.count, n1: to });
    }
  const chosen = rng.shuffle(turns.slice()).slice(0, times % 2 === 1 ? 2 : 1);
  const change = (u: unknown): unknown => {
    if (Array.isArray(u)) return u.map(change);
    if (u === null || typeof u !== 'object') return u;
    let o = Object.fromEntries(Object.entries(u).map(([k, v]) => [k, change(v)])) as Record<string, unknown>;
    if (o.t === 'np') {
      const head = o.head as NP['head'];
      for (const t of chosen)
        if (head.t === 'c' && head.id === t.from) {
          if (t.to) o = { ...o, head: { ...head, id: t.to } };
          // "For seven years" and "in the seventh year" are one number.
          else o = { ...o, ...(o.count === t.n0 ? { count: t.n1 } : {}), ...(o.ord === t.n0 ? { ord: t.n1 } : {}) };
        }
    }
    return o;
  };
  return { us: change(us) as Utterance[], turns: chosen };
}

export function story(t: Telling, asked: Extract<Asked, { t: 'story' }>): void {
  const { x, mem } = t;
  const n = Math.max(0, Math.min(x.story.length - 1, Math.floor(asked.part)));
  const times = mem.parts.get(n) ?? 0;
  const before = Math.max(-1, ...mem.parts.keys());
  const first = mem.parts.size === 0;
  mem.parts.set(n, times + 1);
  const rng = x.rng.fork('story', n);
  open(t);

  const key = keyOf(x.story.part(n).title);
  const { us, turns } = times > 0 ? vary(x, key, x.story.utterances(n), times) : { us: x.story.utterances(n), turns: [] };
  const part = turns.length > 0 ? x.story.tell(n, us) : x.story.part(n);
  const about: Before = { parts: x.story.length, title: part.title, last: n > 0 ? x.story.part(n - 1).lines.at(-1)!.en : '' };
  const shelf = times > 0 ? STORY_AGAIN : n === 0 || (first && n > 0) ? STORY_FIRST : n === before + 1 || mem.parts.has(n - 1) ? STORY_NEXT : STORY_SKIP;
  if (first && n > 0) t.choose('story-skip', STORY_SKIP, (r) => r(x, about), (say) => t.put(say));
  else t.choose('story-pre', shelf, (r) => r(x, about), (say) => t.put(say));

  // Where it stops. Never in the last sentences, and not twice in one breath.
  const said = us.map((u) => mentioned(u));
  const stops = new Map<number, Say>();
  const order = rng.fork('stops').shuffle(STOPS.map((s, i) => ({ s, i })));
  order.sort((a, b) => Number(b.s.key === key) - Number(a.s.key === key) || Number(b.s.at !== undefined) - Number(a.s.at !== undefined));
  const wanted = us.length > 32 ? 2 : 2 + Number(rng.fork('third').chance(0.35));
  for (const { s, i } of order) {
    if (stops.size >= wanted) break;
    if (mem.used.has(`stop/${i}`) || (s.key && s.key !== key)) continue;
    const say = typeof s.say === 'function' ? s.say(x) : s.say;
    if (!say || !t.can(say)) continue;
    const at = s.at ? said.findIndex((q, k) => k > 0 && s.at!.every((c) => q.has(c)) && ![...stops.keys()].some((m) => Math.abs(m - k) < 4)) : 5 + rng.fork('at', i).int(Math.max(1, us.length - 10));
    if (at < 0 || [...stops.keys()].some((m) => Math.abs(m - at) < 4)) continue;
    stops.set(at, say);
    mem.used.add(`stop/${i}`);
  }
  // A word that was missing some evenings ago may be sitting in here.
  const missed = mem.missing.find((m) => index(m.when) < index(x.when) && said.some((q) => q.has(m.concept)) && x.own.has(m.concept));

  const size = Math.max(2, Math.ceil(us.length / (times > 0 ? 9 : 11)));
  let row: string[] = [];
  const flush = (): void => {
    if (row.length > 0) t.tell(row.join(' '));
    row = [];
  };
  const motifs = x.story.motifs(n);
  const sites = x.land.mounds;
  part.lines.forEach((l, k) => {
    row.push(`${mark('', ...l.words.map((w) => w.form))}. ${l.en}`);
    const truth = motifs.find((m) => m.utt === k);
    // The second time the sentences are taken in other breaths, as nobody breathes twice in the same places.
    const full = row.length >= size + (times > 0 ? (k + times) % 2 : 0);
    if (stops.has(k) || full || k === part.lines.length - 1) flush();
    if (truth && row.length === 0) t.behind(truth.changed);
    const word = missed && said[k]!.has(missed.concept) && mem.missing.includes(missed) ? missed : undefined;
    if (word) {
      flush();
      t.choose('in-story', IN_STORY, (r) => r(x, x.w(word.concept), nameOf(word.concept)), (say) => t.put(say));
    } else if (stops.has(k)) t.put(stops.get(k)!);
  });

  for (const v of turns.slice(0, 1)) t.choose('vary', VARY, (r) => r(x, v), (say) => t.put(say));
  // Whether people here have a name for the place where it happened.
  const event = motifs.map((m) => x.own.tongues.history.events[m.event]).find((e) => e && 'settlement' in e && sites.some((s) => s.id === e.settlement));
  const site = event && 'settlement' in event ? sites.find((s) => s.id === event.settlement) : undefined;
  const asks = site && times === 0 && !mem.used.has(`where/${site.id}`) && t.lines.length < 21;
  if (asks) {
    mem.used.add(`where/${site.id}`);
    const name = x.own.called({ t: 'settlement', id: site.id });
    if (t.choose('where', WHERE, (r) => r(x, name), (say) => t.put(say)) !== undefined) t.behind(`${motifs.find((m) => x.own.tongues.history.events[m.event] === event)!.changed}`);
  }
  if (t.lines.length < 22) {
    const list = (MEANING[key] ?? []).map((m, i) => ({ say: typeof m === 'function' ? m(x) : m, i })).filter((m) => !!m.say && !mem.used.has(`means/${key}/${m.i}`));
    const m = list.length > 0 ? list[rng.fork('means').int(list.length)] : undefined;
    if (m && m.say) {
      const say = typeof m.say === 'string' ? [m.say] : [...m.say];
      if (t.put(say[0]!.startsWith('> ') || rng.fork('ask').chance(0.4) ? say : [rng.fork('what').pick(WHAT_MEANS), ...say])) mem.used.add(`means/${key}/${m.i}`);
    }
  }
  t.told.story = { part: n, lines: part.lines };
  close(t);
}
