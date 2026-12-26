/** An evening on which nothing is asked, and whatever else comes up by itself on the others. */
import { hash01, Rng } from '../kernel/index.ts';
import type { ConceptId } from '../history/types.ts';
import { concept, CONCEPTS } from '../tongue/concepts/index.ts';
import { ASIDES, NEVER, PROBES, QUIET, RARE, RECALL, SAYINGS, THREADS, type Thread } from './lines/index.ts';
import { again, comesUp } from './rhyming.ts';
import { close, open, word } from './scenes.ts';
import type { Say, Telling, X } from './talk.ts';
import type { Asked } from './types.ts';

/** Whether this person has this thread to tell at all. */
const mine = (x: X, th: Thread): boolean => (th.odds === undefined || x.chance(`thread/${th.id}`, th.odds / 100)) && (th.group === undefined || THREADS.find((o) => o.group === th.group && (o.odds === undefined || x.chance(`thread/${o.id}`, o.odds / 100)) && opens(x, o)) === th);
const opens = (x: X, th: Thread): boolean => {
  const s = th.steps[0]!;
  return typeof s !== 'function' || !!s(x);
};

/**
 * The next piece of a story: one that has to do with what was just talked about, or one that was begun in an earlier winter,
 * or one that is on their mind.
 */
export function thread(t: Telling, about: readonly string[], short = false): Thread | undefined {
  const { x, mem } = t;
  const open: { th: Thread; at: number; step: number; say: Say }[] = [];
  for (const th of THREADS) {
    const told = mem.threads.get(th.id);
    const step = told?.step ?? 0;
    if (step >= th.steps.length || (told && told.when.year >= x.when.year)) continue;
    if (!told && ((th.after ?? 0) > mem.evenings.length || !mine(x, th))) continue;
    const s = th.steps[step]!;
    const say = typeof s === 'function' ? s(x) : s;
    if (!say || !t.can(say)) continue;
    const size = typeof say === 'string' ? say.length : say.join('').length + say.length * 60;
    if (short && size > 330) continue;
    const touch = th.about.filter((a) => about.includes(a)).length;
    open.push({ th, step, say, at: touch * 0.45 + (told ? 0.4 : 0) + hash01(Rng.of('thread', x.me.key).key, THREADS.indexOf(th)) * 0.7 + x.rng.fork('thread', th.id).float() * 0.5 });
  }
  open.sort((a, b) => b.at - a.at);
  const best = open[0];
  if (!best) return undefined;
  t.put(best.say);
  mem.threads.set(best.th.id, { step: best.step + 1, when: x.when });
  return best.th;
}

/** Something everybody says. */
function saying(t: Telling): boolean {
  const { x, mem } = t;
  const all = x.story.sayings;
  const i = all.findIndex((_, k) => !mem.used.has(`saying-said/${k}`) && x.chance(`saying/${k}`, 0.8));
  if (i < 0) return false;
  const s = { line: x.quote(all[i]!), en: all[i]!.en };
  if (t.choose('saying', SAYINGS, (r) => r(x, s), (say) => t.put(say)) === undefined) return false;
  mem.used.add(`saying-said/${i}`);
  return true;
}

/** A word of an earlier winter that comes back. */
function recall(t: Telling): boolean {
  const { x, mem } = t;
  const known = [...mem.words].filter(([c, when]) => when.year < x.when.year && concept(c).pos === 'n' && concept(c).freq < 40 && !mem.used.has(`recalled/${c}`)).map(([c]) => c);
  if (known.length === 0) return false;
  const e = x.own.entry(x.rng.fork('recall').pick(known))!;
  mem.used.add(`recalled/${e.concept}`);
  return t.choose('recall', RECALL, (r) => r(x, e), (say) => t.put(say)) !== undefined;
}

/** A word nobody has asked for, with what there is to say about it. */
function stray(t: Telling): boolean {
  const { x, mem } = t;
  const list = CONCEPTS.filter((c) => c.pos === 'n' && c.freq < 14 && x.own.has(c.id) && !mem.words.has(c.id) && !mem.used.has(`stray/${c.id}`));
  for (const c of x.rng.fork('stray').sample(list, Math.min(12, list.length))) {
    mem.used.add(`stray/${c.id}`);
    if (word(t, x.own.facts(c.id as ConceptId)!, () => undefined)) return true;
  }
  return false;
}

/** Something nobody asked for, on an evening that was about something else. */
export function aside(t: Telling, about: readonly string[] = []): void {
  const { x, mem } = t;
  if (mem.sits === 0 && mem.evenings.length >= 9 && !mem.used.has('never') && t.draw('never', NEVER)) {
    mem.used.add('never');
    return;
  }
  const r = x.rng.fork('aside').float();
  if (r < 0.3 && thread(t, about, true)) return;
  if (r < 0.4 && mem.evenings.length > 3 && saying(t)) return;
  if (r < 0.5 && recall(t)) return;
  if (t.draw('aside', ASIDES)) return;
  if (!thread(t, about, true) && !saying(t)) t.draw('quiet', QUIET);
}

/** The evening on which a rhyme is asked for that has come up before. It does not take the whole of it. */
export function once(t: Telling, asked: Extract<Asked, { t: 'again' }>): void {
  if (!t.mem.rhymes.has(asked.which)) return sit(t);
  open(t);
  const about = again(t, asked.which) ?? [];
  if (t.lines.length < 20) thread(t, about, t.lines.length > 14);
  if (t.lines.length < 14) aside(t, about);
  close(t);
}

export function sit(t: Telling): void {
  const { x, mem } = t;
  mem.sits++;
  open(t);
  const rng = x.rng.fork('sit');
  // They talk longer when they are in the mood, and some people always are.
  const long = 3 + (x.is('cheerful') || x.is('gentle') ? 1 : 0) - (x.is('brusque') ? 1 : 0) + rng.fork('long').between(0, 1);
  let about: readonly string[] = [];
  let told = 0;
  // What nobody can ask for comes up when nothing is asked for: not as the first thing, and not every time.
  const when = rng.fork('relic').between(0, 1);
  for (let i = 0; i < long && t.lines.length < 19; i++) {
    if (i === when) about = comesUp(t) ?? about;
    const th = thread(t, about);
    if (!th) break;
    told++;
    about = th.about;
    if (i === long - 1 || t.lines.length > 16) break;
    const r = rng.fork('between', i).float();
    if (r < 0.26) t.draw('probe', PROBES);
    else if (r < 0.5) t.draw('quiet', QUIET);
    else if (r < 0.68) t.draw('rare', RARE);
    else if (r < 0.8) saying(t);
    else if (r < 0.88) recall(t);
  }
  // Whoever comes every evening of the winter finds that there is less to tell, and more to do.
  const enough = told >= 3 ? 7 : 9;
  for (let i = 0; i < 6 && t.lines.length < enough; i++) {
    const r = rng.fork('fill', i).float();
    if (r < 0.3 && t.draw('rare', RARE)) continue;
    if (r < 0.5 && saying(t)) continue;
    if (r < 0.7 && t.draw('aside', ASIDES)) continue;
    if (r < 0.82 && t.draw('quiet', QUIET)) continue;
    if (!stray(t) && !t.draw('aside', ASIDES)) t.draw('quiet', QUIET);
  }
  close(t);
}
