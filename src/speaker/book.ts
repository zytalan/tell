/**
 * The school notebook that stays in the house. What is written into it between two winters is worked out when it is handed back:
 * a walk along strings of words that hang on one another, begun and broken off as somebody begins and breaks off who has beans
 * on the stove. What had not come to mind on the evenings is among it.
 */
import type { ConceptId } from '../history/types.ts';
import { concept, CONCEPTS, hasConcept } from '../tongue/concepts/index.ts';
import type { Form } from '../tongue/types.ts';
import { ANYWHERE, BACK, BESIDE, CHAIN, COVER, EDGE, HOW, LEAVE, LEAVE_AGAIN, STARTS, STRINGS, THERE_IT_IS, THROUGH, WHERE_TO, type Back } from './lines/book.ts';
import { Pencil } from './pencil.ts';
import { close, open } from './scenes.ts';
import { aside, thread } from './sit.ts';
import { index, nameOf, type Memory, type Telling, type X } from './talk.ts';
import type { Jotting } from './types.ts';

const NEXT: ReadonlyMap<ConceptId, readonly ConceptId[]> = (() => {
  const out = new Map<ConceptId, ConceptId[]>();
  const tie = (a: ConceptId, b: ConceptId): void => {
    const list = out.get(a) ?? out.set(a, []).get(a)!;
    if (!list.includes(b)) list.push(b);
  };
  for (const s of STRINGS) {
    const ids = s.split(' ').filter(hasConcept);
    for (let i = 1; i < ids.length; i++) {
      tie(ids[i - 1]!, ids[i]!);
      tie(ids[i]!, ids[i - 1]!);
    }
  }
  return out;
})();

/** Words that somebody would write down who has nothing in mind: things and doings, not the small change of grammar. */
const PLAIN: readonly ConceptId[] = CONCEPTS.filter((c) => (c.pos === 'n' || c.pos === 'v' || c.pos === 'adj') && c.freq >= 6 && !c.needs).map((c) => c.id);

/** So many words get written in a year, by temper. */
const DILIGENCE = { cheerful: [36, 45], gentle: [30, 41], formal: [28, 38], dry: [24, 34], sly: [23, 33], brusque: [20, 26] } as const;

/** What has been written since the book was last looked at. `id` says which winter it is, `n` how many words. */
export function jot(x: X, mem: Memory, id: string, n: number): Jotting[] {
  const rng = x.rng.fork('book', id);
  const pencil = new Pencil(x.me.key);
  const { own } = x;
  const forms = new Set<Form>();
  const out: Jotting[] = [];
  // A few that one has already are among them: nobody looks up what has been said.
  let known = Math.floor(n * 0.2);
  const can = (c: ConceptId): boolean => own.has(c) && !mem.jotted.has(c) && !out.some((j) => j.concept === c) && !forms.has(own.form(c)) && (known > 0 || !mem.words.has(c));
  const missing = mem.missing.filter((m) => can(m.concept)).map((m) => m.concept);
  // Most of them come in the end, at least one, and each at some moment of its own.
  const back = missing.filter((c, i) => i === 0 || rng.fork('back', c).chance(0.7)).slice(0, 4);
  const moments = new Map(back.map((c) => [2 + rng.fork('moment', c).int(Math.max(1, n - 4)), c]));

  let at: ConceptId | undefined;
  let left = 0;
  const put = (c: ConceptId, fresh: boolean): void => {
    if (mem.words.has(c)) known--;
    const form = own.form(c);
    forms.add(form);
    out.push({ written: pencil.write(form, `${id}/${c}`), concept: c, form, ...(fresh ? { fresh: true as const } : {}) });
    at = c;
  };
  while (out.length < n) {
    const r = rng.fork('step', out.length);
    const due = moments.get(out.length);
    if (due && can(due)) {
      const hangs = at !== undefined && NEXT.get(at)?.includes(due) === true;
      if (!hangs) left = r.fork('length').between(2, 6);
      put(due, !hangs);
      continue;
    }
    const facts = at ? own.facts(at) : undefined;
    const ways: { c: ConceptId; w: number }[] = [];
    const add = (c: ConceptId, w: number): void => {
      if (can(c)) ways.push({ c, w: w * (mem.words.has(c) ? 0.35 : 1) });
    };
    if (at && left > 0) {
      for (const c of NEXT.get(at) ?? []) add(c, 1);
      // One hears one word in another, or one word instead of another.
      if (facts?.twin) add(facts.twin.concept, 0.4);
      for (const p of facts?.parts ?? []) add(p.concept, 0.5);
      if (ways.length === 0) for (const [d, w] of concept(at).drift ?? []) if (hasConcept(d) && w >= 0.15 && concept(d).pos !== 'func' && concept(d).pos !== 'cry') add(concept(d).id, w);
    }
    if (ways.length > 0) {
      left--;
      put(ways[Math.max(0, r.fork('way').weighted(ways.map((q) => q.w)))]!.c, false);
      continue;
    }
    const starts = STARTS.filter(can);
    const from = starts.length > 0 ? starts : PLAIN.filter(can);
    if (from.length === 0) break;
    left = r.fork('length').between(4, 11);
    put(r.fork('start').pick(from), out.length > 0);
  }
  margins(x, mem, id, out, pencil);
  return out;
}

/** One or two remarks at the edge, in the other language, none of them twice. */
function margins(x: X, mem: Memory, id: string, page: Jotting[], pencil: Pencil): void {
  const rng = x.rng.fork('margin', id);
  const say = (key: string, q: string | ((y: X) => string | false)): string | undefined => (mem.used.has(key) ? undefined : (typeof q === 'function' ? q(x) : q) || undefined);
  const found: { j: Jotting; text: string; key: string; at: number }[] = [];
  page.forEach((j, i) => {
    (BESIDE[j.concept] ?? []).forEach((q, k) => {
      const key = `beside/${j.concept}/${k}`;
      const text = say(key, q);
      if (text) found.push({ j, text, key, at: rng.fork(key).float() });
    });
    const f = x.own.facts(j.concept);
    if (f?.older && !mem.used.has('margin/older')) found.push({ j, text: `before: ${pencil.write(f.older, `${id}/older`)}`, key: 'margin/older', at: 0.3 * rng.fork('older', i).float() });
    if (f?.loan && !mem.used.has('margin/loan')) found.push({ j, text: `from the ${x.own.called({ t: 'people', id: f.loan.comm })}`, key: 'margin/loan', at: 0.3 * rng.fork('loan', i).float() });
    if (f?.twin && !mem.used.has('margin/twin')) found.push({ j, text: `not ${pencil.write(f.twin.form, `${id}/twin`)}, that is something else`, key: 'margin/twin', at: 0.45 * rng.fork('twin', i).float() });
  });
  const free = page.length > 0 ? rng.fork('where').pick(page) : undefined;
  if (free)
    ANYWHERE.forEach((q, k) => {
      const key = `anywhere/${k}`;
      const text = say(key, q);
      if (text) found.push({ j: free, text, key, at: 0.8 * rng.fork(key).float() });
    });
  const want = page.length < 12 ? 1 : 2;
  let n = 0;
  for (const f of found.sort((a, b) => b.at - a.at || (a.key < b.key ? -1 : 1))) {
    if (n >= want) break;
    if (f.j.margin || mem.used.has(f.key)) continue;
    f.j.margin = f.text;
    mem.used.add(f.key);
    n++;
  }
}

/** Whether the book is to be handed back tonight: on the first evening of every winter after the one in which it was left. */
export const due = (t: Telling): boolean => t.mem.book !== undefined && t.x.when.year > t.mem.book.year && !t.mem.evenings.some((e) => e.when.year === t.x.when.year);

export function handBack(t: Telling): void {
  const { x, mem } = t;
  const [lo, hi] = DILIGENCE[x.me.temper];
  const missing = new Set(mem.missing.map((m) => m.concept));
  const page = jot(x, mem, String(x.when.year), x.rng.fork('book', 'size').between(lo, hi));
  if (page.length < 5) return;
  const rng = x.rng.fork('hand-back');
  const b: Back = { n: page.length, first: page[0]!.concept, last: page.at(-1)!.concept };
  t.choose('book-back', BACK, (r) => r(x, b), (say) => t.put(say));
  t.draw('book-through', THROUGH);

  const word = (j: Jotting): string => x.w(j.concept);
  const four = (): void => {
    // Four that hang on one another, best where most of them are new.
    const runs = page.flatMap((_, i) => {
      const run = page.slice(i, i + 4);
      return run.length === 4 && run.slice(1).every((j) => !j.fresh) ? [{ run, at: run.filter((j) => !mem.words.has(j.concept)).length + rng.fork('run', i).float() * 1.5 }] : [];
    });
    const best = runs.sort((p, q) => q.at - p.at)[0]?.run;
    if (!best) return;
    const names = best.map((j) => nameOf(j.concept));
    t.choose('book-chain', CHAIN, (r) => r(x, best.map(word).join(', '), names.join(', '), names[0]!, names[3]!), (say) => t.put(say));
  };
  const found = page.find((j) => missing.has(j.concept));
  const edge = page.find((j) => j.margin !== undefined && j !== found);
  const beats: [number, () => void][] = [
    [rng.fork('four').float(), four],
    [found ? 1 + rng.fork('found').float() : -1, () => found && t.choose('book-found', THERE_IT_IS, (r) => r(x, word(found), nameOf(found.concept)), (say) => t.put(say))],
    [edge ? 0.35 + rng.fork('edge').float() * 0.7 : -1, () => edge && t.choose('book-edge', EDGE, (r) => r(x, edge.margin!, nameOf(edge.concept)), (say) => t.put(say))],
  ];
  // Two of the three: there is still an evening to come.
  for (const [at, say] of beats.sort((p, q) => q[0] - p[0]).slice(0, 2)) if (at >= 0) say();
  enter(t, page);
  mem.handed++;
}

/** All of it goes into the notebook of the visitor, with a note of how it is written there. */
function enter(t: Telling, page: Jotting[]): void {
  for (const j of page) {
    t.jotted(j.concept, j.form, j.margin ? `${j.written} (${j.margin})` : j.written);
    t.mem.jotted.add(j.concept);
  }
  t.told.book = page;
}

/** What was written after the last visit. */
export function lastPages(x: X, mem: Memory): Jotting[] {
  if (!mem.book) return [];
  const { end } = x.me;
  const lastSeen = mem.evenings.at(-1)!.when;
  // Between two evenings there is hardly time for a handful; a spring and a summer make some pages.
  const months = lastSeen.year < end.year ? 9 : { winter: 0, spring: 2, summer: 5, autumn: 8 }[end.season];
  const seen = mem.handed > 0 && lastSeen.year > mem.book.year ? 0 : Math.max(0, index(end) - index(mem.book));
  const n = Math.round(((DILIGENCE[x.me.temper][0] + DILIGENCE[x.me.temper][1]) / 2) * (months / 11)) + x.rng.fork('book', 'last').between(3, 6) + Math.min(4, seen);
  return jot(x, mem, 'last', n);
}

/** The evening on which it is left. */
export function book(t: Telling): void {
  const { x, mem } = t;
  open(t);
  if (mem.book) {
    t.draw('book-again', LEAVE_AGAIN);
  } else {
    mem.book = x.when;
    t.draw('book-leave', LEAVE);
    t.draw('book-how', HOW);
    const name = new Pencil(x.me.key).write(x.me.name, 'name');
    t.choose('book-cover', COVER, (r) => r(x, name.charAt(0).toUpperCase() + name.slice(1)), (say) => t.put(say));
    t.draw('book-where', WHERE_TO);
  }
  thread(t, ['school', 'words', 'things'], t.lines.length > 12);
  if (t.lines.length < 15) aside(t, ['words', 'school']);
  close(t);
}
